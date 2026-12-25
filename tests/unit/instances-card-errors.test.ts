import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { requestOrigin } from '@/platform';
import { fail, ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import type { CollectionList } from '@/shared/collections';
import type { ConfigView, InstanceView } from '@/shared/types';
import InstancesCard from '@/ui/options/InstancesCard.vue';
import { loadCatalog, makeGetMessage } from './i18n-harness';

/** Instance cards of the options: transport failures, toggles and the events they forward. Fictitious values only. */
vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  requestOrigin: vi.fn(),
}));

const fr = loadCatalog('fr');
const tr = makeGetMessage(fr);
const inst = (over: Partial<InstanceView> = {}): InstanceView => ({
  id: 'inst-a',
  name: 'Maison',
  baseUrl: 'https://homebox.example.com',
  maskedKey: 'hb_••••xxxx',
  lastCheck: null,
  keyState: 'ready',
  ...over,
});
const B = inst({ id: 'inst-b', name: 'Atelier', baseUrl: 'https://inventaire.example.org' });
const view: ConfigView = {
  configured: true,
  locked: false,
  needsPassphrase: false,
  instances: [inst(), B],
  defaultInstanceId: 'inst-a',
  maxInstances: 10,
};
const MAISON = { id: '11111111-1111-4111-8111-111111111111', name: 'Maison' };
const ATELIER = { id: '22222222-2222-4222-8222-222222222222', name: 'Atelier' };
const COLLECTIONS: CollectionList = {
  collections: [ATELIER, MAISON],
  defaultCollection: MAISON,
  setting: { chosen: null, seen: { ...MAISON, several: true } },
  missing: false,
};

/** Every message answers `ok(undefined)` (the child settings read nothing), except the overrides. */
function serve(overrides: Record<string, () => unknown> = {}) {
  vi.mocked(send).mockImplementation(((msg: { type: string }) => {
    const r = overrides[msg.type];
    if (r) return Promise.resolve(r());
    if (msg.type === 'instance/collections') return Promise.resolve(ok(COLLECTIONS));
    if (msg.type === 'instance/set-collection') return Promise.resolve(ok(COLLECTIONS));
    return Promise.resolve(ok(undefined));
  }) as never);
}
const thrown = () => {
  throw new Error('worker stopped');
};
async function mountCards() {
  const w = mount(InstancesCard, { props: { view }, attachTo: document.body });
  await flushPromises();
  return w;
}
const card = (w: VueWrapper, name: string) =>
  w.findAll('section[role="group"]').find((c) => c.get('h2').text() === name)!;
const inCard = (w: VueWrapper, name: string, text: string) =>
  card(w, name)
    .findAll('button')
    .find((b) => b.text() === text)!;
const cardError = (w: VueWrapper, name: string) => card(w, name).get('[role="alert"]').text();
const DENIED = tr('common.instanceError', ['Atelier', fr['error.PERMISSION_DENIED']!]);
const BAD = tr('common.instanceError', ['Atelier', fr['error.BAD_MESSAGE']!]);

describe('InstancesCard: failures and toggles', () => {
  beforeEach(() => {
    vi.mocked(send).mockReset();
    vi.mocked(requestOrigin).mockReset();
    serve();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('rename: a second click on « Renommer » closes the field without sending anything', async () => {
    const w = await mountCards();
    await inCard(w, 'Atelier', fr['instances.rename']!).trigger('click');
    expect(card(w, 'Atelier').find('form.rename').exists()).toBe(true);
    await inCard(w, 'Atelier', fr['instances.rename']!).trigger('click');
    expect(card(w, 'Atelier').find('form.rename').exists()).toBe(false);
    expect(vi.mocked(send).mock.calls.some(([m]) => m.type === 'instance/rename')).toBe(false);
  });

  it('rename: a transport failure is shown on the card, the field stays open and usable', async () => {
    serve({ 'instance/rename': thrown });
    const w = await mountCards();
    await inCard(w, 'Atelier', fr['instances.rename']!).trigger('click');
    await card(w, 'Atelier').get('form.rename input').setValue('Garage');
    await inCard(w, 'Atelier', fr['instances.saveName']!).trigger('click');
    await flushPromises();
    expect(cardError(w, 'Atelier')).toBe(BAD);
    expect(card(w, 'Atelier').find('form.rename').exists()).toBe(true);
    expect(inCard(w, 'Atelier', fr['instances.saveName']!).attributes('disabled')).toBeUndefined();
    expect(w.emitted('changed')).toBeUndefined();
  });

  it('test: a transport failure is shown on the card and the button is usable again', async () => {
    serve({ 'instance/test': thrown });
    const w = await mountCards();
    await inCard(w, 'Atelier', fr['options.test']!).trigger('click');
    await flushPromises();
    expect(cardError(w, 'Atelier')).toBe(BAD);
    expect(inCard(w, 'Atelier', fr['options.test']!).attributes('disabled')).toBeUndefined();
  });

  it('delete: a transport failure is shown on the card, nothing is announced nor emitted', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    serve({ 'instance/delete': thrown });
    const w = await mountCards();
    await inCard(w, 'Atelier', fr['instances.delete']!).trigger('click');
    await flushPromises();
    expect(cardError(w, 'Atelier')).toBe(BAD);
    expect(w.emitted('changed')).toBeUndefined();
  });

  it('delete: a refusal from the service worker is shown on the card', async () => {
    vi.stubGlobal(
      'confirm',
      vi.fn(() => true),
    );
    serve({ 'instance/delete': () => fail('INSTANCE_BUSY') });
    const w = await mountCards();
    await inCard(w, 'Atelier', fr['instances.delete']!).trigger('click');
    await flushPromises();
    expect(cardError(w, 'Atelier')).toBe(
      tr('common.instanceError', ['Atelier', fr['error.INSTANCE_BUSY']!]),
    );
    expect(w.emitted('changed')).toBeUndefined();
  });

  it('edit: the same button toggles the form, and Escape closes it', async () => {
    const w = await mountCards();
    await inCard(w, 'Atelier', fr['instances.edit']!).trigger('click');
    expect(card(w, 'Atelier').find('form.instance-edit-form').exists()).toBe(true);
    await inCard(w, 'Atelier', fr['instances.edit']!).trigger('click');
    expect(card(w, 'Atelier').find('form.instance-edit-form').exists()).toBe(false);
    await inCard(w, 'Atelier', fr['instances.edit']!).trigger('click');
    await card(w, 'Atelier').get('form.instance-edit-form').trigger('keydown', { key: 'Escape' });
    expect(card(w, 'Atelier').find('form.instance-edit-form').exists()).toBe(false);
  });

  it('access withdrawn: the error stays when the browser refuses again, and goes away when granted', async () => {
    serve({ 'instance/test': () => fail('PERMISSION_DENIED') });
    const w = await mountCards();
    await inCard(w, 'Atelier', fr['options.test']!).trigger('click');
    await flushPromises();
    vi.mocked(requestOrigin).mockResolvedValueOnce(false);
    await inCard(w, 'Atelier', fr['instances.requestAccess']!).trigger('click');
    await flushPromises();
    expect(cardError(w, 'Atelier')).toContain(DENIED);
    vi.mocked(requestOrigin).mockResolvedValueOnce(true);
    await inCard(w, 'Atelier', fr['instances.requestAccess']!).trigger('click');
    await flushPromises();
    expect(card(w, 'Atelier').find('[role="alert"]').exists()).toBe(false);
  });

  it('access request that throws counts as refused', async () => {
    serve({ 'instance/test': () => fail('PERMISSION_DENIED') });
    const w = await mountCards();
    await inCard(w, 'Atelier', fr['options.test']!).trigger('click');
    await flushPromises();
    vi.mocked(requestOrigin).mockRejectedValueOnce(new Error('denied'));
    await inCard(w, 'Atelier', fr['instances.requestAccess']!).trigger('click');
    await flushPromises();
    expect(cardError(w, 'Atelier')).toContain(DENIED);
  });

  it('a collection saved from a card tells the page to reload the view', async () => {
    const w = await mountCards();
    const field = card(w, 'Atelier');
    await field
      .findAll('button')
      .find((b) => b.text() === fr['collections.change'])!
      .trigger('click');
    await flushPromises();
    await field.get('select').setValue(ATELIER.id);
    await field
      .findAll('button')
      .find((b) => b.text() === fr['collections.save'])!
      .trigger('click');
    await flushPromises();
    expect(w.emitted('changed')).toHaveLength(1);
  });
});
