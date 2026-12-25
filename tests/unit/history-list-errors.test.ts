import { flushPromises, mount } from '@vue/test-utils';
import { fail, ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import type { HistoryEntryView, HistoryListView, InstanceView } from '@/shared/types';
import HistoryList from '@/ui/components/HistoryList.vue';
import { loadCatalog } from './i18n-harness';

vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

const fr = loadCatalog('fr');
const BASE = 'https://homebox.example.com';
const INSTANCES: InstanceView[] = [
  {
    id: 'inst-a',
    name: 'homebox.example.com',
    baseUrl: BASE,
    maskedKey: 'hb_••••a1b2',
    lastCheck: null,
    keyState: 'ready',
  },
];
const entry = (over: Partial<HistoryEntryView> = {}): HistoryEntryView => ({
  v: 1,
  instanceId: null,
  id: 'h1',
  importedAt: '2026-11-12T10:00:00.000Z',
  name: 'Clavier sans fil Exemple Pro',
  merchantId: 'amazon.fr',
  orderNumber: null,
  purchaseDate: '2026-10-22',
  instance: BASE,
  entityId: 'entity-1',
  status: 'complete',
  missing: [],
  reason: null,
  resumable: false,
  ...over,
});
const ready = (entries: HistoryEntryView[]): HistoryListView => ({
  state: 'ready',
  enabled: true,
  entries,
});

/** `history/list` answers `view`; every other message answers `other`. */
function serve(view: unknown, other: unknown = ok(undefined)) {
  vi.mocked(send).mockImplementation(
    (msg) => Promise.resolve(msg.type === 'history/list' ? view : other) as never,
  );
}
async function mountList(view: unknown, other?: unknown) {
  serve(view, other);
  const w = mount(HistoryList, {
    props: { instances: INSTANCES, variant: 'popup' },
    attachTo: document.body,
  });
  await flushPromises();
  return w;
}

describe('HistoryList: failures', () => {
  beforeEach(() => {
    vi.mocked(send).mockReset();
  });

  it('a refused list read shows the load error and hides the toolbar', async () => {
    const w = await mountList(fail('NOT_CONFIGURED'));
    expect(w.find('[role="alert"]').text()).toBe('L’historique n’a pas pu être lu.');
    expect(w.find('.clear-all').exists()).toBe(false);
  });

  it('a list read that throws shows the load error and emits nothing', async () => {
    vi.mocked(send).mockImplementation(() => {
      throw new Error('worker stopped');
    });
    const w = mount(HistoryList, { props: { instances: INSTANCES } });
    await flushPromises();
    expect(w.get('[role="alert"]').text()).toBe(fr['history.loadError']);
    expect(w.emitted('loaded')).toBeUndefined();
  });

  it('a refused delete keeps the entry on screen and shows the error, without emitting "changed"', async () => {
    const w = await mountList(ok(ready([entry()])), fail('NOT_CONFIGURED'));
    await w.get('button.delete').trigger('click');
    await flushPromises();
    expect(w.findAll('li.entry')).toHaveLength(1);
    expect(w.get('[role="alert"]').text()).toBe(fr['history.loadError']);
    expect(w.emitted('changed')).toBeUndefined();
  });

  it('a refused "clear all" closes the confirmation, keeps the entries and shows the error', async () => {
    const w = await mountList(ok(ready([entry()])), fail('NOT_CONFIGURED'));
    await w.get('button.clear-all').trigger('click');
    await w.get('button.confirm').trigger('click');
    await flushPromises();
    expect(w.find('.confirm-box').exists()).toBe(false);
    expect(w.findAll('li.entry')).toHaveLength(1);
    expect(w.get('[role="alert"]').text()).toBe(fr['history.loadError']);
    expect(w.emitted('changed')).toBeUndefined();
  });

  it('the reason of a completed item never says the item was created', async () => {
    const failed = entry({ status: 'failed', reason: 'UPDATE_FAILED', completed: true });
    const plain = entry({ id: 'h2', status: 'failed', reason: 'UPDATE_FAILED' });
    const w = await mountList(ok(ready([failed, plain])));
    const [done, other] = w.findAll('p.reason').map((p) => p.text());
    expect(done).toBeTruthy();
    expect(done).not.toBe(other);
  });
});

describe('HistoryList: several instances and late answers', () => {
  it('each entry matched to an instance names it, the others do not', async () => {
    serve(ok(ready([entry(), entry({ id: 'h2', instance: 'https://gone.example.org' })])));
    const w = mount(HistoryList, {
      props: {
        instances: [
          { ...INSTANCES[0]!, name: 'Maison' },
          { ...INSTANCES[0]!, id: 'inst-b', name: 'Atelier', baseUrl: 'https://b.example.org' },
        ],
      },
    });
    await flushPromises();
    expect(w.findAll('.instance-name').map((p) => p.text())).toEqual([
      fr['history.instanceName']!.replace('$1', 'Maison'),
    ]);
  });

  it('closed while a deletion is pending: the focus is left where it is', async () => {
    let answer!: (v: unknown) => void;
    const pending = new Promise((resolve) => (answer = resolve));
    const w = await mountList(ok(ready([entry()])), pending);
    const outside = document.createElement('button');
    document.body.append(outside);
    await w.get('button.delete').trigger('click');
    w.unmount();
    outside.focus();
    answer(ok(undefined));
    await flushPromises();
    expect(document.activeElement).toBe(outside);
  });
});
