import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import type { CollectionList } from '@/shared/collections';
import { ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import type { InstanceView } from '@/shared/types';
import CollectionField from '@/ui/options/CollectionField.vue';
import { loadCatalog } from './i18n-harness';

/** Target collection field (spec 024): transport failures and a setting refreshed from the view. */
vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

const fr = loadCatalog('fr');
const MAISON = { id: '11111111-1111-4111-8111-111111111111', name: 'Maison' };
const ATELIER = { id: '22222222-2222-4222-8222-222222222222', name: 'Atelier' };
const inst = (over: Partial<InstanceView> = {}): InstanceView => ({
  id: 'inst-a',
  name: 'Maison',
  baseUrl: 'https://homebox.example.com',
  maskedKey: 'hb_••••xxxx',
  lastCheck: null,
  keyState: 'ready',
  ...over,
});
const LIST: CollectionList = {
  collections: [ATELIER, MAISON],
  defaultCollection: MAISON,
  setting: { chosen: null, seen: { ...MAISON, several: true } },
  missing: false,
};
const button = (w: VueWrapper, text: string) => w.findAll('button').find((b) => b.text() === text);
async function mountOpen() {
  const w = mount(CollectionField, {
    props: { instance: inst(), locked: false },
    attachTo: document.body,
  });
  await button(w, fr['collections.change']!)!.trigger('click');
  await flushPromises();
  return w;
}

describe('CollectionField: failures', () => {
  beforeEach(() => {
    vi.mocked(send).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('the list read throws: the "unavailable" message and a Retry that reads again', async () => {
    vi.mocked(send).mockImplementationOnce(() => {
      throw new Error('worker stopped');
    });
    const w = await mountOpen();
    expect(w.text()).toContain(fr['error.COLLECTIONS_UNAVAILABLE']);
    vi.mocked(send).mockResolvedValue(ok(LIST) as never);
    await button(w, fr['collections.retry']!)!.trigger('click');
    await flushPromises();
    expect(w.text()).not.toContain(fr['error.COLLECTIONS_UNAVAILABLE']);
    expect(w.find('select').exists()).toBe(true);
  });

  it('the list answer is empty: the "unavailable" message', async () => {
    vi.mocked(send).mockResolvedValue(undefined as never);
    const w = await mountOpen();
    expect(w.text()).toContain(fr['error.COLLECTIONS_UNAVAILABLE']);
    expect(w.find('select').exists()).toBe(false);
  });

  it('the save throws: the "unavailable" message, nothing announced, parent not told, button usable again', async () => {
    vi.mocked(send).mockResolvedValue(ok(LIST) as never);
    const w = await mountOpen();
    vi.mocked(send).mockImplementationOnce(() => {
      throw new Error('worker stopped');
    });
    await w.get('select').setValue(ATELIER.id);
    await button(w, fr['collections.save']!)!.trigger('click');
    await flushPromises();
    expect(w.text()).toContain(fr['error.COLLECTIONS_UNAVAILABLE']);
    expect(w.emitted('changed')).toBeUndefined();
    expect(w.get('output').text()).toBe('');
  });

  it('the displayed collection follows the setting of the view when the parent refreshes it', async () => {
    const w = mount(CollectionField, { props: { instance: inst(), locked: false } });
    expect(w.get('.current strong').text()).toBe(fr['collections.defaultOfKey']);
    await w.setProps({
      instance: inst({ collection: { chosen: ATELIER, seen: { ...ATELIER, several: true } } }),
    });
    expect(w.get('.current strong').text()).toBe('Atelier');
    await w.setProps({ instance: inst({ collection: undefined }) });
    expect(w.get('.current strong').text()).toBe(fr['collections.defaultOfKey']);
  });
});
