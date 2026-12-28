import { randomUUID } from 'node:crypto';
import { flushPromises, mount } from '@vue/test-utils';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { fail, ok } from '@/shared/errors';
import { send, type MessageOf, type MessageType } from '@/shared/messages';
import type { ConfigView, ImportDraft, PendingImport } from '@/shared/types';
import PopupApp from '@/ui/popup/App.vue';
import SummaryView from '@/ui/popup/SummaryView.vue';
import { draft } from '../contract/orchestrator-harness';
import { loadCatalog } from './i18n-harness';

/** Popup shell: routing at opening, progress messages, lock, and the outcome of a submitted import. */
vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

const fr = loadCatalog('fr');
const PAGE = 'https://www.amazon.fr/your-orders/order-details?orderID=999-0000000-0000001';
const view = (over: Partial<ConfigView> = {}): ConfigView => ({
  configured: true,
  instances: [
    {
      id: 'inst-a',
      name: 'Maison',
      baseUrl: 'https://homebox.example.com',
      maskedKey: 'hb_••••a1b2',
      lastCheck: null,
      keyState: 'ready',
    },
  ],
  defaultInstanceId: 'inst-a',
  locked: false,
  needsPassphrase: false,
  ...over,
});
const pending = (over: Partial<PendingImport> = {}): PendingImport => ({
  id: 'p1',
  instanceId: 'inst-a',
  tabId: 7,
  pageUrl: 'https://www.amazon.fr/your-orders/order-details',
  draft: draft({ documents: [] }),
  entityId: null,
  steps: { create: 'failed', update: 'pending', attachments: {}, photo: 'unavailable' },
  photoError: null,
  photoAttempted: false,
  status: 'failed',
  error: 'CREATE_FAILED',
  ...over,
});

type Reply = (msg: MessageOf<MessageType>) => unknown;
function serve(replies: Partial<Record<MessageType, unknown | Reply>>) {
  vi.mocked(send).mockImplementation(((msg: MessageOf<MessageType>) => {
    const r = replies[msg.type];
    return Promise.resolve(typeof r === 'function' ? (r as Reply)(msg) : r);
  }) as never);
}
const sent = (type: MessageType) =>
  vi
    .mocked(send)
    .mock.calls.map(([m]) => m)
    .filter((m) => m.type === type);
const useTab = (tab: { id?: number; url?: string } | undefined) =>
  vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue((tab ? [tab] : []) as never);
const progress = (p: PendingImport) =>
  fakeBrowser.runtime.onMessage.trigger({ type: 'import/progress', pending: p }, {}, () => {});
const SUBMIT = (over: Record<string, unknown> = {}) => ({
  instanceId: 'inst-a',
  drafts: [draft({ documents: [] })] as ImportDraft[],
  manualFiles: [],
  orderLocationId: null,
  ...over,
});

/** Opens on the summary (SummaryView stubbed: its own behavior is covered elsewhere). */
async function openSummary(reply: Partial<Record<MessageType, unknown | Reply>> = {}) {
  serve({ 'session/open': view(), 'import/pending': [], ...reply });
  useTab({ id: 7, url: PAGE });
  const w = mount(PopupApp, { global: { stubs: { SummaryView: true } }, attachTo: document.body });
  await flushPromises();
  return w;
}
const submit = async (w: ReturnType<typeof mount>, payload = SUBMIT()) => {
  w.findComponent(SummaryView).vm.$emit('submit', payload);
  await flushPromises();
};

describe('popup App: unfinished import and the order the page shows (#260)', () => {
  const A = '999-0000000-0000001';
  const B = '999-0000000-0000002';
  /** An import of the order `n`, recorded with the page address without its query string. */
  const started = (n: string, over: Partial<PendingImport> = {}) =>
    pending({
      id: n,
      draft: draft({
        name: `Article ${n}`,
        orderNumber: n,
        detectedOrderNumber: n,
        documents: [],
      }),
      ...over,
    });
  /** Reply of `detect/numbers` for a page showing these order numbers. */
  const shows = (...numbers: (string | null)[]) => ok(numbers);

  beforeEach(() => {
    fakeBrowser.reset();
    vi.mocked(send).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('another order at the same address opens the summary, not the old import', async () => {
    const w = await openSummary({ 'import/pending': [started(A)], 'detect/numbers': shows(B) });
    expect(sent('detect/numbers')).toEqual([{ type: 'detect/numbers', tabId: 7 }]);
    // Never the full detection: its shop requests are for the summary, once.
    expect(sent('detect/run')).toEqual([]);
    expect(w.findComponent(SummaryView).exists()).toBe(true);
  });

  it('only the import of the order on the page is offered', async () => {
    const w = await openSummary({
      'import/pending': [started(A), started(B)],
      'detect/numbers': shows(B),
    });
    expect(w.text()).toContain(`Article ${B}`);
    expect(w.text()).not.toContain(`Article ${A}`);
  });

  it('a list of orders without that order opens the summary', async () => {
    const w = await openSummary({
      'import/pending': [started(A)],
      'detect/numbers': shows(B, '999-0000000-0000003'),
    });
    expect(w.findComponent(SummaryView).exists()).toBe(true);
  });

  it.each([
    ['the same order', shows(A)],
    ['a list containing it', shows(B, A)],
    ['an unreadable page', fail('NOT_AN_ORDER_PAGE')],
    ['a read that is rejected', () => Promise.reject(new Error('closed'))],
    ['an order without a number', shows(null)],
  ])('still offered with %s', async (_, reply) => {
    const w = await openSummary({ 'import/pending': [started(A)], 'detect/numbers': reply });
    expect(w.findComponent(SummaryView).exists()).toBe(false);
    expect(w.text()).toContain(`Article ${A}`);
  });

  it('a corrected order number does not hide the import on its own page', async () => {
    const corrected = draft({ orderNumber: B, detectedOrderNumber: A, documents: [] });
    const w = await openSummary({
      'import/pending': [started(A, { draft: corrected })],
      'detect/numbers': shows(A),
    });
    expect(w.findComponent(SummaryView).exists()).toBe(false);
  });

  it('a running import is shown without reading the page', async () => {
    const w = await openSummary({
      'import/pending': [started(A, { status: 'running', error: null })],
    });
    expect(sent('detect/numbers')).toEqual([]);
    expect(w.findComponent(SummaryView).exists()).toBe(false);
  });

  it('a page that never answers does not keep the resume away', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      const w = await openSummary({
        'import/pending': [started(A)],
        'detect/numbers': () => new Promise(() => {}),
      });
      expect(w.text()).toContain(fr['popup.loading']);
      await vi.advanceTimersByTimeAsync(10_000);
      await flushPromises();
      expect(w.text()).toContain(`Article ${A}`);
    } finally {
      vi.useRealTimers();
    }
  });

  it('locking while the page is read keeps the popup locked', async () => {
    let read!: (reply: unknown) => void;
    const w = await openSummary({
      'import/pending': [started(A)],
      'detect/numbers': () => new Promise((resolve) => (read = resolve)),
      'session/lock': view({ locked: true }),
    });
    expect(w.text()).toContain(fr['popup.loading']);
    await w.get(`button[aria-label="${fr['popup.lockAria']}"]`).trigger('click');
    await flushPromises();
    read(shows(B));
    await flushPromises();
    expect(w.find('input[type="password"]').exists()).toBe(true);
    expect(w.findComponent(SummaryView).exists()).toBe(false);
  });
});

describe('popup App: routing at opening', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.mocked(send).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('an unfinished import of this page is offered for resume instead of the summary', async () => {
    const w = await openSummary({ 'import/pending': [pending()] });
    expect(sent('import/pending')).toEqual([{ type: 'import/pending', tabId: 7 }]);
    expect(w.findComponent(SummaryView).exists()).toBe(false);
    expect(w.text()).toContain(fr['recovery.retry']);
  });

  it('successful imports and imports of another page do not block the summary', async () => {
    const w = await openSummary({
      'import/pending': [
        pending({ id: 'ok', status: 'success', error: null }),
        pending({ id: 'other', pageUrl: 'https://www.amazon.fr/another-page' }),
      ],
    });
    expect(w.findComponent(SummaryView).exists()).toBe(true);
  });

  it('an import without recorded page (manual) is offered on any tab', async () => {
    const w = await openSummary({ 'import/pending': [pending({ pageUrl: null })] });
    expect(w.findComponent(SummaryView).exists()).toBe(false);
  });

  it('no active tab: the summary is shown without asking for pending imports', async () => {
    serve({ 'session/open': view() });
    useTab(undefined);
    const w = mount(PopupApp, { global: { stubs: { SummaryView: true } } });
    await flushPromises();
    expect(sent('import/pending')).toEqual([]);
    expect(w.findComponent(SummaryView).exists()).toBe(false);
  });

  it('locked: the unlock screen, and no tab is read', async () => {
    serve({ 'session/open': view({ locked: true }) });
    const query = useTab({ id: 7, url: PAGE });
    const w = mount(PopupApp, { global: { stubs: { SummaryView: true } } });
    await flushPromises();
    expect(query).not.toHaveBeenCalled();
    expect(w.find('input[type="password"]').exists()).toBe(true);
  });
});

describe('popup App: progress, lock and submit', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.mocked(send).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('progress of this tab updates the list in place, a new one is added, another tab is ignored', async () => {
    const w = await openSummary({ 'import/pending': [pending()] });
    expect(w.text()).toContain(fr['error.CREATE_FAILED']);
    progress(pending({ id: 'p1', status: 'running', error: null }));
    await flushPromises();
    expect(w.text()).not.toContain(fr['error.CREATE_FAILED']);
    progress(pending({ id: 'p2', draft: draft({ name: 'Second produit', documents: [] }) }));
    await flushPromises();
    expect(w.text()).toContain('Second produit');
    progress(
      pending({ id: 'p3', tabId: 99, draft: draft({ name: 'Autre onglet', documents: [] }) }),
    );
    await flushPromises();
    expect(w.text()).not.toContain('Autre onglet');
  });

  it('the lock button locks, forgets the imports on screen and shows the unlock screen', async () => {
    const w = await openSummary({
      'import/pending': [pending()],
      'session/lock': view({ locked: true }),
    });
    await w.get(`button[aria-label="${fr['popup.lockAria']}"]`).trigger('click');
    await flushPromises();
    expect(sent('session/lock')).toHaveLength(1);
    expect(w.find('input[type="password"]').exists()).toBe(true);
    expect(w.text()).not.toContain(fr['recovery.retry']);
  });

  it('unlocking from the unlock screen routes again to the summary', async () => {
    const w = await openSummary({
      'session/lock': view({ locked: true }),
      'session/unlock': ok(view()),
    });
    await w.get(`button[aria-label="${fr['popup.lockAria']}"]`).trigger('click');
    await flushPromises();
    await w.get('input[type="password"]').setValue(randomUUID());
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(w.findComponent(SummaryView).exists()).toBe(true);
  });

  it('the options button opens the options page', async () => {
    const open = vi.spyOn(fakeBrowser.runtime, 'openOptionsPage').mockResolvedValue(undefined);
    const w = await openSummary();
    await w.get(`button[aria-label="${fr['popup.optionsLabel']}"]`).trigger('click');
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('submit: import/start with the target, the tab and the drafts; the results are listed', async () => {
    const w = await openSummary({
      'import/start': ok([pending({ id: 'new', status: 'success', error: null, entityId: 'e1' })]),
    });
    await submit(w, SUBMIT({ entityTypesRead: true }));
    expect(sent('import/start')).toEqual([
      expect.objectContaining({ instanceId: 'inst-a', tabId: 7, entityTypesRead: true }),
    ]);
    expect(w.findComponent(SummaryView).exists()).toBe(false);
    expect(
      w.findAll('a').some((a) => a.attributes('href') === 'https://homebox.example.com/item/e1'),
    ).toBe(true);
  });

  it('submit without a target instance: NOT_CONFIGURED, nothing sent', async () => {
    const w = await openSummary();
    await submit(w, SUBMIT({ instanceId: '' }));
    expect(sent('import/start')).toEqual([]);
    expect(w.text()).toContain(fr['error.NOT_CONFIGURED']);
  });

  it('submit refused as locked: the banner offers the unlock screen', async () => {
    const w = await openSummary({ 'import/start': fail('LOCKED') });
    await submit(w);
    expect(w.text()).toContain(fr['error.LOCKED']);
    await w
      .findAll('button')
      .find((b) => b.text() === fr['unlock.submit'])!
      .trigger('click');
    expect(w.find('input[type="password"]').exists()).toBe(true);
  });

  it('submit refused as unauthorized: the banner offers to check the configuration (options page)', async () => {
    const open = vi.spyOn(fakeBrowser.runtime, 'openOptionsPage').mockResolvedValue(undefined);
    const w = await openSummary({ 'import/start': fail('UNAUTHORIZED') });
    await submit(w);
    await w
      .findAll('button')
      .find((b) => b.text() === fr['popup.checkConfiguration'])!
      .trigger('click');
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('a duplicate check that failed is announced on the result screen', async () => {
    const w = await openSummary({
      'import/start': ok([pending({ id: 'new', status: 'success', error: null })]),
    });
    await submit(w, SUBMIT({ duplicateCheckFailed: true }));
    expect(w.text()).toContain(fr['error.DUPLICATE_CHECK_FAILED']);
  });
});

describe('popup App: views and tabs with missing data', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.mocked(send).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('a view without instance list still offers the resume, without any link to HomeBox', async () => {
    const bare = { configured: true, locked: false, needsPassphrase: false };
    const w = await openSummary({
      'session/open': bare,
      'import/pending': [pending({ entityId: 'e1' })],
    });
    expect(w.text()).toContain(fr['recovery.retry']);
    expect(w.findAll('a').filter((a) => a.attributes('href')?.includes('/item/'))).toEqual([]);
  });

  it('a tab whose address cannot be read only gets the imports without a recorded page', async () => {
    serve({
      'session/open': view(),
      'import/pending': [
        pending({ id: 'paged', draft: draft({ name: 'Avec page', documents: [] }) }),
        pending({
          id: 'free',
          pageUrl: null,
          draft: draft({ name: 'Sans page', documents: [] }),
        }),
      ],
    });
    useTab({ id: 7 });
    const w = mount(PopupApp, { global: { stubs: { SummaryView: true } } });
    await flushPromises();
    expect(w.text()).toContain('Sans page');
    expect(w.text()).not.toContain('Avec page');
  });

  it('abandoning the interrupted imports one by one ends on the summary', async () => {
    const w = await openSummary({
      'import/pending': [
        pending({ id: 'p1', draft: draft({ name: 'Premier', documents: [] }) }),
        pending({ id: 'p2', draft: draft({ name: 'Second', documents: [] }) }),
      ],
    });
    const abandon = async () => {
      await w
        .findAll('button')
        .find((b) => b.text() === fr['recovery.abandon'])!
        .trigger('click');
      await flushPromises();
    };
    await abandon();
    expect(w.text()).not.toContain('Premier');
    expect(w.text()).toContain('Second');
    expect(w.findComponent(SummaryView).exists()).toBe(false);
    await abandon();
    expect(sent('import/abandon')).toEqual([
      { type: 'import/abandon', pendingId: 'p1' },
      { type: 'import/abandon', pendingId: 'p2' },
    ]);
    expect(w.findComponent(SummaryView).exists()).toBe(true);
  });
});

describe('popup App: unlock screen', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.mocked(send).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('a refused passphrase shows the error, empties the field and stays locked', async () => {
    serve({
      'session/open': { configured: true, locked: true },
      'session/unlock': fail('WRONG_PASSPHRASE'),
    });
    const query = useTab({ id: 7, url: PAGE });
    const w = mount(PopupApp, { global: { stubs: { SummaryView: true } } });
    await flushPromises();
    const field = w.get('input[type="password"]');
    const passphrase = randomUUID();
    await field.setValue(passphrase);
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(sent('session/unlock')).toEqual([{ type: 'session/unlock', passphrase }]);
    expect(w.text()).toContain(fr['error.WRONG_PASSPHRASE']);
    expect((field.element as HTMLInputElement).value).toBe('');
    expect(query).not.toHaveBeenCalled();
  });
});
