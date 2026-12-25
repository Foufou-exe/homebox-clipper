import { flushPromises, mount } from '@vue/test-utils';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import type { ConfigView, DetectedProduct, DetectedPurchase, ImportDraft } from '@/shared/types';
import DocumentPicker from '@/ui/components/DocumentPicker.vue';
import TemplatePicker from '@/ui/components/TemplatePicker.vue';
import SummaryView from '@/ui/popup/SummaryView.vue';
import { loadCatalog } from './i18n-harness';

/** Summary: no target instance, failed reads, and documents. Fictitious values only. */
vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

const fr = loadCatalog('fr');
const A = {
  id: 'inst-a',
  name: 'Maison',
  baseUrl: 'https://homebox.example.com',
  maskedKey: 'hb_••••xxxx',
  lastCheck: null,
  keyState: 'ready' as const,
};
const CONFIG: ConfigView = { configured: true, instances: [A], defaultInstanceId: 'inst-a' };
const NO_TARGET: ConfigView = { configured: true, instances: [], defaultInstanceId: null };

const found = <T>(value: T) => ({ value, selector: 'x' });
const ROMAN: DetectedProduct = {
  key: 'a',
  name: found('Roman exemple'),
  unitPrice: found(9.9),
  currency: found('EUR'),
  quantity: found(1),
  imageUrl: { value: null, reason: 'not_found' },
};
const purchase = (): DetectedPurchase => ({
  source: 'amazon.fr',
  pageUrl: 'https://www.amazon.fr/your-orders/order-details',
  orderNumber: found('999-0000000-0000001'),
  orderDate: found('2026-11-03'),
  seller: found('Amazon EU S.à r.l.'),
  products: [ROMAN],
  documents: [
    { id: 'detected-0', origin: 'detected', kind: 'invoice', label: 'facture-999.pdf', size: 2048 },
  ],
});
const LOCATIONS = [{ id: 'loc-1', name: 'Bureau', path: ['Maison', 'Bureau'] }];
const OPTIONS = [
  { id: 'tpl-1', name: 'Livre', description: '' },
  { id: 'tpl-2', name: 'Jeu', description: '' },
];

type Handler = (msg: { type: string } & Record<string, unknown>) => unknown;
/** Default answers; `over` replaces the answer of a message type (a function may throw: a transport failure). */
async function mountSummary(
  over: Record<string, Handler> = {},
  config = CONFIG,
  attachTo = document.body,
) {
  vi.mocked(send).mockImplementation(((msg: { type: string } & Record<string, unknown>) => {
    const custom = over[msg.type];
    if (custom) return Promise.resolve().then(() => custom(msg));
    switch (msg.type) {
      case 'detect/run':
        return Promise.resolve(ok({ purchase: purchase(), warnings: [] }));
      case 'duplicate/check':
        return Promise.resolve(
          ok({ matches: [], similar: [], moreSimilar: false, incomplete: false }),
        );
      case 'tag/list':
        return Promise.resolve(ok({ tags: [] }));
      case 'location/list':
        return Promise.resolve(ok({ locations: LOCATIONS, lastUsedId: null }));
      case 'template/list':
        return Promise.resolve(
          ok({ templates: OPTIONS, defaultTemplate: null, defaultState: 'none' }),
        );
      case 'template/get-default':
        return Promise.resolve(ok({ defaultTemplate: null }));
      default:
        return Promise.resolve(ok(undefined));
    }
  }) as never);
  const w = mount(SummaryView, { props: { tabId: 1, config }, attachTo });
  await flushPromises();
  return w;
}
type Mounted = Awaited<ReturnType<typeof mountSummary>>;
const addButton = (w: Mounted) => w.get('.footer button.primary');
const sent = (type: string) =>
  vi
    .mocked(send)
    .mock.calls.map((c) => c[0] as { type: string })
    .filter((m) => m.type === type);
const submitted = (w: Mounted) =>
  (w.emitted('submit')?.[0] as [{ drafts: ImportDraft[] }] | undefined)?.[0];
const boom = () => {
  throw new Error('worker stopped');
};

describe('SummaryView: no target instance', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.mocked(send).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('nothing is read from HomeBox, the location is reported as not configured', async () => {
    const w = await mountSummary({}, NO_TARGET);
    expect(sent('location/list')).toEqual([]);
    expect(sent('template/list')).toEqual([]);
    expect(w.text()).toContain(fr['error.NOT_CONFIGURED']);
  });

  it('confirming sends nothing and shows NOT_CONFIGURED (no fallback to another instance)', async () => {
    const w = await mountSummary({}, NO_TARGET);
    await addButton(w).trigger('click');
    await flushPromises();
    expect(sent('duplicate/check')).toEqual([]);
    expect(w.emitted('submit')).toBeUndefined();
    expect(w.text()).toContain(fr['error.NOT_CONFIGURED']);
  });
});

describe('SummaryView: reads that fail never block the summary', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.mocked(send).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('a location list that throws is reported as unavailable, the product is still shown', async () => {
    const w = await mountSummary({ 'location/list': boom });
    expect(w.text()).toContain(fr['error.LOCATIONS_UNAVAILABLE']);
    expect((w.get('input[maxlength="255"]').element as HTMLInputElement).value).toBe(
      'Roman exemple',
    );
  });

  it('a malformed location answer is reported as unavailable', async () => {
    const w = await mountSummary({ 'location/list': () => ok({ locations: null }) });
    expect(w.text()).toContain(fr['error.LOCATIONS_UNAVAILABLE']);
  });

  it('a template list that throws: no picker, the import without template stays possible', async () => {
    const w = await mountSummary({ 'template/list': boom });
    expect(w.findComponent(TemplatePicker).exists()).toBe(false);
    await addButton(w).trigger('click');
    await flushPromises();
    expect(submitted(w)?.drafts).toHaveLength(1);
    expect(submitted(w)?.drafts[0]?.template).toBeUndefined();
  });

  it('a template detail the service worker cannot give (malformed): back to « Aucun » with the unavailable message', async () => {
    const w = await mountSummary({ 'template/get': () => ok({ template: { id: 'tpl-1' } }) });
    w.findComponent(TemplatePicker).vm.$emit('update:modelValue', 'tpl-1');
    await flushPromises();
    expect(w.findComponent(TemplatePicker).props('modelValue')).toBeNull();
    expect(w.text()).toContain(fr['error.TEMPLATES_UNAVAILABLE']);
  });
});

describe('SummaryView: documents', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.mocked(send).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  const manual = {
    id: 'manual-1',
    origin: 'manual' as const,
    kind: 'manual' as const,
    label: 'notice.pdf',
    size: 1024,
  };
  const file = { name: 'notice.pdf', mimeType: 'application/pdf', base64: 'JVBERi0=' };

  it('a manual document can be added then removed; the detected one stays', async () => {
    const w = await mountSummary();
    w.findComponent(DocumentPicker).vm.$emit('add', { doc: manual, file, replaceDetected: false });
    await flushPromises();
    expect(w.text()).toContain('notice.pdf');
    const remove = w.findAll('ul.docs button.link').find((b) => b.text() === fr['summary.remove'])!;
    await remove.trigger('click');
    expect(w.text()).not.toContain('notice.pdf');
    expect(w.text()).toContain('facture-999.pdf');
  });

  it('without any selected document, a confirmation asks before creating; « Retour » closes it and sends nothing', async () => {
    const w = await mountSummary();
    await w.get('ul.docs input[type="checkbox"]').setValue(false);
    await addButton(w).trigger('click');
    await flushPromises();
    expect(w.get('[role="alertdialog"]').text()).toContain(fr['summary.noInvoicePrompt']);
    // The question is in view (issue #238): it replaces the form and takes the focus.
    expect((w.get('.form').element as HTMLElement).style.display).toBe('none');
    expect(document.activeElement?.textContent?.trim()).toBe(fr['summary.back']);
    await w
      .findAll('.dialog button')
      .find((b) => b.text() === fr['summary.back'])!
      .trigger('click');
    await flushPromises();
    expect(w.find('[role="alertdialog"]').exists()).toBe(false);
    expect((w.get('.form').element as HTMLElement).style.display).toBe('');
    expect(document.activeElement?.textContent?.trim()).toBe(fr['summary.add']);
    expect(w.emitted('submit')).toBeUndefined();
    expect(sent('duplicate/check')).toEqual([]);
  });

  // `.content` scrolls in a full-size popup; in a lower window it is `visible` and the page scrolls (App.vue).
  it.each([
    ['the popup content scrolls', 'auto'],
    ['the window is low, the page scrolls', 'visible'],
  ])(
    'a question is read from its top, then the form comes back where it was: %s',
    async (_case, overflowY) => {
      const content = document.body.appendChild(document.createElement('div'));
      content.className = 'content';
      content.style.overflowY = overflowY;
      const scroller = overflowY === 'auto' ? content : document.documentElement;
      const w = await mountSummary({}, CONFIG, content.appendChild(document.createElement('div')));
      await w.get('ul.docs input[type="checkbox"]').setValue(false);
      scroller.scrollTop = 250;
      await addButton(w).trigger('click');
      await flushPromises();
      expect(scroller.scrollTop).toBe(0);
      await w
        .findAll('.dialog button')
        .find((b) => b.text() === fr['summary.back'])!
        .trigger('click');
      await flushPromises();
      expect(scroller.scrollTop).toBe(250);
      scroller.scrollTop = 0;
    },
  );
});
