import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { randomUUID } from 'node:crypto';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { requestOrigin } from '@/platform';
import { fail, ok } from '@/shared/errors';
import { send, type MessageOf, type MessageType } from '@/shared/messages';
import type { ConfigView, InstanceView } from '@/shared/types';
import OptionsApp from '@/ui/options/App.vue';
import { loadCatalog } from './i18n-harness';

vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  requestOrigin: vi.fn(),
}));

/** Options page: single instance actions. Fictitious values, secrets generated at run time. */
const fr = loadCatalog('fr');
const INSTANCE: InstanceView = {
  id: 'inst-a',
  name: 'Maison',
  baseUrl: 'https://homebox.example.com',
  maskedKey: 'hb_••••xxxx',
  lastCheck: null,
  keyState: 'ready',
};
const view = (over: Partial<ConfigView> = {}): ConfigView => ({
  configured: true,
  locked: false,
  needsPassphrase: false,
  instances: [INSTANCE],
  defaultInstanceId: INSTANCE.id,
  maxInstances: 10,
  ...over,
});

let current = view();
let replies: Partial<Record<MessageType, () => unknown>> = {};
let mounted: VueWrapper | null = null;

async function options() {
  mounted = mount(OptionsApp, { attachTo: document.body });
  await flushPromises();
  return mounted;
}
const button = (w: VueWrapper, text: string) => w.findAll('button').find((b) => b.text() === text)!;
async function click(w: VueWrapper, key: string) {
  await button(w, fr[key]!).trigger('click');
  await flushPromises();
}
const sent = (type: MessageType) =>
  vi.mocked(send).mock.calls.filter(([m]) => m.type === type).length;
function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  fakeBrowser.reset();
  current = view();
  replies = {};
  vi.mocked(requestOrigin).mockReset();
  vi.mocked(send).mockReset();
  vi.mocked(send).mockImplementation(((msg: MessageOf<MessageType>) => {
    const custom = replies[msg.type];
    if (custom) return Promise.resolve(custom());
    if (msg.type === 'config/get' || msg.type === 'session/open') return Promise.resolve(current);
    if (msg.type === 'session/get-policy')
      return Promise.resolve({ v: 1, policy: 'browser-close' });
    if (msg.type === 'history/list')
      return Promise.resolve(ok({ state: 'locked', enabled: true, entries: [] }));
    return Promise.resolve(ok(undefined));
  }) as never);
});
afterEach(() => {
  mounted?.unmount();
  mounted = null;
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('Options: session', () => {
  it('« Lock » locks and shows the locked state', async () => {
    replies['session/lock'] = () => view({ locked: true });
    const w = await options();
    await click(w, 'options.lock');
    expect(sent('session/lock')).toBe(1);
    expect(w.get('.chip').text()).toBe(fr['options.locked']);
  });

  it('the view is read again only when the page comes back to sight, and never once closed', async () => {
    const w = await options();
    const before = sent('config/get');
    setVisibility('hidden');
    expect(sent('config/get')).toBe(before);
    setVisibility('visible');
    expect(sent('config/get')).toBe(before + 1);
    w.unmount();
    mounted = null;
    setVisibility('visible');
    expect(sent('config/get')).toBe(before + 1);
  });
});

describe('Options: first installation', () => {
  it('an instance saved but refused by HomeBox shows the error, never a success', async () => {
    current = { configured: false };
    replies['instance/add'] = () => fail('UNAUTHORIZED');
    vi.mocked(requestOrigin).mockResolvedValue(true);
    const w = await options();
    const passphrase = randomUUID();
    const form = w.get('form.instance-form');
    await form.get('input[name="baseUrl"]').setValue(INSTANCE.baseUrl);
    await form.get('input[name="apiKey"]').setValue(randomUUID());
    await form.get('input[name="passphrase"]').setValue(passphrase);
    await form.get('input[name="confirmation"]').setValue(passphrase);
    await form.trigger('submit');
    await flushPromises();
    expect(sent('instance/add')).toBe(1);
    expect(w.text()).toContain(fr['error.UNAUTHORIZED']);
    expect(w.text()).not.toContain(fr['options.savedAndConnected']);
  });
});

describe('Options: single instance actions', () => {
  it('without the instance in the view, « Test » sends nothing', async () => {
    current = view({ instances: [] });
    const w = await options();
    await click(w, 'options.test');
    expect(sent('instance/test')).toBe(0);
  });

  it('a successful test says why the collection could not be read', async () => {
    replies['instance/collections'] = () => fail('UNAUTHORIZED');
    const w = await options();
    await click(w, 'options.test');
    expect(w.get('.collection-note').text()).toBe(fr['error.UNAUTHORIZED']);
  });

  it('access refused by the browser: the error stays', async () => {
    replies['instance/test'] = () => fail('PERMISSION_DENIED');
    vi.mocked(requestOrigin).mockRejectedValue(new Error('no gesture'));
    const w = await options();
    await click(w, 'options.test');
    await click(w, 'instances.requestAccess');
    expect(requestOrigin).toHaveBeenCalledWith(INSTANCE.baseUrl);
    expect(w.text()).toContain(fr['error.PERMISSION_DENIED']);
  });

  it('the instance gone after the test: no permission is asked for', async () => {
    replies['instance/test'] = () => {
      current = view({ instances: [] });
      return fail('PERMISSION_DENIED');
    };
    const w = await options();
    await click(w, 'options.test');
    await click(w, 'instances.requestAccess');
    expect(requestOrigin).not.toHaveBeenCalled();
  });

  it('a declined deletion keeps the configuration', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    const w = await options();
    await click(w, 'options.deleteConfig');
    expect(confirm).toHaveBeenCalledWith(fr['options.confirmDelete']);
    expect(sent('config/delete')).toBe(0);
  });
});
