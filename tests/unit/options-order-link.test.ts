import { flushPromises, mount } from '@vue/test-utils';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { fail, ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import type { InstanceView } from '@/shared/types';
import OrderLinkSettings from '@/ui/options/OrderLinkSettings.vue';
import { loadCatalog } from './i18n-harness';

/** Order page link setting per instance in the settings (spec 025, Q-U2, contracts/ui.md §1). Fictitious values only. */
vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

const fr = loadCatalog('fr');
const en = loadCatalog('en');
const inst = (over: Partial<InstanceView> = {}): InstanceView => ({
  id: 'inst-a',
  name: 'Maison',
  baseUrl: 'https://homebox.example.com',
  maskedKey: 'hb_••••xxxx',
  lastCheck: null,
  keyState: 'ready',
  ...over,
});

let stored: Record<string, { enabled: boolean }> = {};
function serve(over: Record<string, (m: Record<string, unknown>) => unknown> = {}) {
  vi.mocked(send).mockImplementation(((msg: Record<string, unknown>) => {
    const custom = over[msg.type as string];
    if (custom) return Promise.resolve(custom(msg));
    if (msg.type === 'order-link/get')
      return Promise.resolve(
        ok({ settings: stored[msg.instanceId as string] ?? { enabled: false } }),
      );
    if (msg.type === 'order-link/set') {
      stored[msg.instanceId as string] = msg.settings as { enabled: boolean };
      return Promise.resolve(ok({ settings: msg.settings }));
    }
    return Promise.resolve(ok(undefined));
  }) as never);
}
const sent = (type: string) =>
  vi
    .mocked(send)
    .mock.calls.map(([m]) => m as unknown as Record<string, unknown>)
    .filter((m) => m.type === type);
const mountField = async (locked = false, instance = inst()) => {
  const w = mount(OrderLinkSettings, { props: { instance, locked }, attachTo: document.body });
  await flushPromises();
  return w;
};
const box = (w: Awaited<ReturnType<typeof mountField>>) =>
  w.get<HTMLInputElement>('input[type="checkbox"]');

beforeEach(() => {
  fakeBrowser.reset();
  vi.mocked(send).mockReset();
  stored = {};
});
afterEach(() => {
  document.body.innerHTML = '';
});

describe('order link setting (spec 025)', () => {
  it('S1: off by default; reads the setting of this instance only', async () => {
    serve();
    const w = await mountField();
    expect(box(w).element.checked).toBe(false);
    expect(sent('order-link/get')).toEqual([{ type: 'order-link/get', instanceId: 'inst-a' }]);
    expect(w.get('label').text()).toBe(fr['orderLink.optionLabel']);
  });

  it('S2: the help says the link points to the merchant site and is stored in HomeBox (EN and FR)', () => {
    expect(en['orderLink.optionHelp']).toMatch(/stored in HomeBox/);
    expect(en['orderLink.optionHelp']).toMatch(/off by default/i);
    expect(fr['orderLink.optionHelp']).toMatch(/enregistré dans HomeBox/);
    expect(fr['orderLink.optionHelp']).toMatch(/désactivé par défaut/i);
  });

  it('S3: the help is shown and tied to the box (aria-describedby)', async () => {
    serve();
    const w = await mountField();
    const id = box(w).attributes('aria-describedby')!;
    expect(w.get(`#${CSS.escape(id)}`).text()).toBe(fr['orderLink.optionHelp']);
  });

  it('S4: checking the box sends, at once, order-link/set for this instance', async () => {
    serve();
    const w = await mountField();
    await box(w).setValue(true);
    await flushPromises();
    expect(sent('order-link/set')).toEqual([
      { type: 'order-link/set', instanceId: 'inst-a', settings: { enabled: true } },
    ]);
    expect(w.get('output').text()).toBe(fr['orderLink.saved']);
  });

  it('S5: a stored setting is shown checked', async () => {
    stored = { 'inst-a': { enabled: true } };
    serve();
    const w = await mountField();
    expect(box(w).element.checked).toBe(true);
  });

  it('S6: works locked (no key, no network message other than get/set)', async () => {
    serve();
    const w = await mountField(true);
    await box(w).setValue(true);
    await flushPromises();
    expect(sent('order-link/set')).toHaveLength(1);
    const types = vi.mocked(send).mock.calls.map(([m]) => (m as { type: string }).type);
    expect(new Set(types)).toEqual(new Set(['order-link/get', 'order-link/set']));
  });

  it('S7: a failed save shows the error and no confirmation', async () => {
    serve({ 'order-link/set': () => fail('INSTANCE_NOT_FOUND') });
    const w = await mountField();
    await box(w).setValue(true);
    await flushPromises();
    expect(w.find('output').text()).toBe('');
    expect(w.text()).toContain(fr['error.INSTANCE_NOT_FOUND']!.slice(0, 20));
    // The box shows what is stored.
    expect(box(w).element.checked).toBe(false);
  });

  it('S8: a failed read keeps the default (off)', async () => {
    serve({ 'order-link/get': () => fail('BAD_MESSAGE') });
    const w = await mountField();
    expect(box(w).element.checked).toBe(false);
  });

  it('S9: another instance has its own setting', async () => {
    stored = { 'inst-b': { enabled: true } };
    serve();
    const a = await mountField(false, inst());
    const b = await mountField(false, inst({ id: 'inst-b', name: 'Atelier' }));
    expect(box(a).element.checked).toBe(false);
    expect(box(b).element.checked).toBe(true);
  });

  it('S10: two quick changes both refused: the switch shows what is stored', async () => {
    serve({ 'order-link/set': () => fail('INSTANCE_NOT_FOUND') });
    const w = await mountField();
    void box(w).setValue(true);
    void box(w).setValue(false);
    await flushPromises();
    expect(sent('order-link/set')).toHaveLength(2);
    expect(box(w).element.checked).toBe(false);
  });

  it('S11: a change made before the first read ends stays shown while it is saved', async () => {
    let read!: (r: unknown) => void;
    let write!: (r: unknown) => void;
    serve({
      'order-link/get': () => new Promise((resolve) => (read = resolve)),
      'order-link/set': () => new Promise((resolve) => (write = resolve)),
    });
    const w = await mountField();
    await box(w).setValue(true);
    read(ok({ settings: { enabled: false } }));
    await flushPromises();
    expect(box(w).element.checked).toBe(true);
    write(ok({ settings: { enabled: true } }));
    await flushPromises();
    expect(box(w).element.checked).toBe(true);
  });

  it.each([
    [
      'refused then saved',
      [fail('INSTANCE_NOT_FOUND'), ok({ settings: { enabled: false } })],
      true,
    ],
    [
      'saved then refused',
      [ok({ settings: { enabled: true } }), fail('INSTANCE_NOT_FOUND')],
      false,
    ],
  ])(
    'S12: two quick changes, %s: only the last result is shown',
    async (_label, replies, saved) => {
      serve({ 'order-link/set': () => replies.shift() });
      const w = await mountField();
      void box(w).setValue(true);
      void box(w).setValue(false);
      await flushPromises();
      expect(w.get('output').text()).toBe(saved ? fr['orderLink.saved'] : '');
      expect(w.text().includes(fr['error.INSTANCE_NOT_FOUND']!)).toBe(!saved);
    },
  );
});

describe('OrderLinkSettings: lost answers', () => {
  it.each([
    ['a lost message', () => Promise.reject(new Error('closed'))],
    ['no answer', () => undefined],
  ])('%s when saving: the error is shown and the switch is put back', async (_case, reply) => {
    serve({ 'order-link/set': reply });
    const w = await mountField();
    await box(w).setValue(true);
    await flushPromises();
    expect(w.text()).toContain(fr['error.BAD_MESSAGE']);
    expect(box(w).element.checked).toBe(false);
  });
});
