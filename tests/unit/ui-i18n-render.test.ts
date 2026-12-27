import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { fail, ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import type {
  ConfigView,
  InstanceView,
  DetectedProduct,
  DetectedPurchase,
  DocumentRef,
  DraftPhoto,
  ImportDraft,
  LocationChoice,
  LocationOption,
  PendingImport,
} from '@/shared/types';
import AppHeader from '@/ui/components/AppHeader.vue';
import DocumentPicker from '@/ui/components/DocumentPicker.vue';
import ErrorBanner from '@/ui/components/ErrorBanner.vue';
import FieldEditor from '@/ui/components/FieldEditor.vue';
import WarrantyField from '@/ui/components/WarrantyField.vue';
import InstanceBadge from '@/ui/components/InstanceBadge.vue';
import OptionsApp from '@/ui/options/App.vue';
import PopupApp from '@/ui/popup/App.vue';
import RecoveryView from '@/ui/popup/RecoveryView.vue';
import ResultView from '@/ui/popup/ResultView.vue';
import SummaryView from '@/ui/popup/SummaryView.vue';
import UnlockView from '@/ui/popup/UnlockView.vue';
import LocationPicker from '@/ui/components/LocationPicker.vue';
import { IDENTICAL_OK, loadCatalog, setTestLanguage } from './i18n-harness';
import { ERROR_CODES } from '@/shared/errors';
import { MERCHANT_CATALOG } from '@/content/merchants/catalog';
import HistoryList from '@/ui/components/HistoryList.vue';
import HistoryCard from '@/ui/options/HistoryCard.vue';
import type { HistoryEntryView, HistoryListView } from '@/shared/types';
import { formatDate, formatDateTime } from '@/ui/i18n';

// The `@/platform/i18n` mock (setup-i18n.ts) serves the real fr.yml catalog: the rendering must therefore
// only display catalog values, apart from data (props, fields) neutralized by DATA.
vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

const catalog = loadCatalog('fr');
const DATA = '__DATA__';
// At least two letters: a "v" before a version number is not translatable text.
const LETTER = /[A-Za-zÀ-ÿ]{2,}/;

/** Catalog value → anchored expression; `$n` accepts any data. */
const patterns = Object.values(catalog)
  // ADAPTED (007): also the variant without file size, as the English helper does, because `visibleTexts`
  // strips sizes ("5 Mo") and `result.stepDocument` ("$1 ($2) : $3") no longer matches by accident.
  .flatMap((v) => [
    v,
    v
      .replace(/ ?\b\d+(?:\.\d)? (?:o|Ko|Mo|B|KB|MB)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
  ])
  .filter((v) => v.replace(/\$\d/g, '').trim().length >= 1)
  .map(
    (v) =>
      new RegExp(`^${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\$\d/g, '.*')}$`, 's'),
  );

/** Exceptions: non-translatable technical examples (address format and HomeBox key prefix). */
// ADAPTED (014): the store brand proposed as a tag (« Amazon », CatalogEntry.tagName) is data shown by TagPicker,
// a proper noun like DATA, not a catalog text.
const TECHNICAL_EXAMPLES = new Set([
  'https://homebox.example.com',
  'hb_…',
  ...MERCHANT_CATALOG.map((e) => e.tagName),
]);

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
/** File size (formatSize, common.size* values) attached to the label in the same text node. */
const SIZE = / ?\b\d+(?:\.\d)? (?:o|Ko|Mo|B|KB|MB)\b/g;

/** Rendered static texts, aria-label, title, placeholder and alt (apart from data). */
function visibleTexts(wrapper: VueWrapper, data: string[] = []): string[] {
  const out: string[] = [];
  const strip = (s: string) =>
    clean(data.reduce((acc, d) => acc.split(d).join(DATA), clean(s).replace(SIZE, '')));
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) out.push(strip(node.textContent ?? ''));
    if (node instanceof Element) {
      for (const attr of ['aria-label', 'title', 'placeholder', 'alt']) {
        const v = node.getAttribute(attr);
        if (v) out.push(strip(v));
      }
      node.childNodes.forEach(walk);
    }
  };
  walk(wrapper.element);
  return out.filter((s) => s !== '');
}

function expectCatalogTexts(wrapper: VueWrapper, data: string[] = []) {
  const unknown = visibleTexts(wrapper, data).filter(
    (s) =>
      !TECHNICAL_EXAMPLES.has(s) &&
      LETTER.test(s.split(DATA).join('')) &&
      !patterns.some((p) => p.test(s)),
  );
  expect(unknown, 'textes visibles absents de fr.yml').toEqual([]);
}

const config = (over: Partial<ConfigView> = {}): ConfigView => ({
  configured: true,
  // ADAPTED (016): the view lists the instances and names the default one (the target of the messages).
  instances: [
    {
      id: 'inst-a',
      name: 'homebox.example.com',
      baseUrl: DATA,
      maskedKey: 'hb_••••a1b2',
      lastCheck: null,
      keyState: 'ready',
    },
  ],
  defaultInstanceId: 'inst-a',
  // ADAPTED (016, T100): no top-level compatibility fields (baseUrl, maskedKey, lastCheck) any more.
  ...over,
});

// ADAPTED (016, T071): the badge, the result, the resume and the history receive instances (InstanceView) instead of
// one address or the whole configuration; with one instance at DATA, the rendering is the same as before.
const instanceOf = (over: Partial<InstanceView> = {}): InstanceView => ({
  id: 'inst-a',
  name: 'homebox.example.com',
  baseUrl: DATA,
  maskedKey: 'hb_••••a1b2',
  lastCheck: { status: 'ok', version: DATA, at: '2026-10-22T10:00:00Z' },
  keyState: 'ready',
  ...over,
});
const ONE = [instanceOf()];

const draft = (over: Partial<ImportDraft> = {}): ImportDraft => ({
  name: DATA,
  description: DATA,
  purchasePrice: 1,
  currency: 'EUR',
  purchaseDate: '2026-10-22',
  purchaseFrom: DATA,
  orderNumber: DATA,
  quantity: 1,
  pageUrl: null,
  documents: [],
  photo: null,
  location: null,
  ...over,
});

const detectedDoc: DocumentRef = {
  id: 'd1',
  origin: 'detected',
  kind: 'invoice',
  label: DATA,
  size: 2048,
};
const manualDoc: DocumentRef = {
  id: 'm1',
  origin: 'manual',
  kind: 'order_document',
  label: DATA,
  size: 12,
};

const found = <T>(value: T) => ({ value, selector: 'x' });
const product = (key: string): DetectedProduct => ({
  key,
  name: found(DATA),
  unitPrice: found(9.9),
  currency: found('EUR'),
  quantity: found(1),
  imageUrl: { value: null, reason: 'not_found' },
});
const purchase = (products: DetectedProduct[]): DetectedPurchase => ({
  source: 'amazon.fr',
  pageUrl: 'https://www.amazon.fr/x',
  orderNumber: found(DATA),
  orderDate: found('2026-10-22'),
  seller: found(DATA),
  products,
  documents: [detectedDoc, manualDoc],
});

const pending = (over: Partial<PendingImport> = {}): PendingImport => ({
  id: 'p1',
  tabId: 1,
  pageUrl: null,
  draft: draft({ documents: [detectedDoc, manualDoc] }),
  entityId: 'e1',
  steps: {
    create: 'done',
    update: 'failed',
    attachments: { d1: 'pending', m1: 'failed' },
    photo: 'unavailable',
  },
  photoError: null,
  photoAttempted: false,
  status: 'partial',
  error: 'UPDATE_FAILED',
  ...over,
});

describe('interface texts: everything comes from fr.yml (FR-004)', () => {
  it('ErrorBanner', () => {
    expectCatalogTexts(mount(ErrorBanner, { props: { code: 'UNAUTHORIZED' } }));
  });

  it('InstanceBadge, adresse HTTPS', () => {
    expectCatalogTexts(mount(InstanceBadge, { props: { instance: instanceOf() } }), [DATA]); // ADAPTED (016)
  });

  it('N10: InstanceBadge on a local-network http: address displays the catalog warning', () => {
    const wrapper = mount(InstanceBadge, {
      props: { instance: instanceOf({ baseUrl: 'http://192.0.2.10:7745' }) },
    }); // ADAPTED (016)
    const warning = wrapper.find('.http');
    expect(warning.exists()).toBe(true);
    expect(warning.text()).toBe(catalog['common.httpWarning']);
    expect(warning.attributes('title')).toBe(catalog['common.httpWarningHint']);
    expect(warning.text()).toBe('HTTP non chiffré');
  });

  it('AppHeader', () => {
    const wrapper = mount(AppHeader, { props: { subtitle: DATA } });
    expect(wrapper.find('.name').text()).toBe('HomeBox Clipper');
    expectCatalogTexts(wrapper, []);
  });

  it('FieldEditor: undetected fields, foreign currency and validation errors', () => {
    const wrapper = mount(FieldEditor, {
      props: {
        modelValue: draft({
          name: '',
          currency: 'USD',
          quantity: 0,
          purchaseDate: '2999-01-01',
          purchasePrice: -1,
        }),
        missing: ['name', 'purchasePrice', 'purchaseDate', 'orderNumber', 'purchaseFrom'],
      },
    });
    expectCatalogTexts(wrapper, ['USD']);
    expect(wrapper.text()).toContain(
      'Devise détectée : USD. HomeBox enregistrera le montant tel quel, sans conversion.',
    );
  });

  describe('NOT_AN_ORDER_PAGE: list of the stores and Support invitation (006, US3, FR-012, FR-016, Q-U13)', () => {
    const mountDetect = async (result: unknown) => {
      vi.mocked(send).mockImplementation(
        (msg) =>
          Promise.resolve(
            msg.type === 'detect/run' ? result : fail('LOCATIONS_UNAVAILABLE'),
          ) as never,
      );
      const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
      await flushPromises();
      return wrapper;
    };
    const expectedList = (cat: Record<string, string>) =>
      MERCHANT_CATALOG.map((e) =>
        e.status === 'testing'
          ? cat['summary.storeTesting']!.replace('$1', e.displayName)
          : e.displayName,
      ).join(', ');

    it('the 8 stores in the order of the table, "(en test)" for each testing store, none for Amazon.fr', async () => {
      const wrapper = await mountDetect(fail('NOT_AN_ORDER_PAGE'));
      const list = expectedList(catalog);
      expect(list.startsWith('Amazon.fr, Amazon.de (en test), ')).toBe(true);
      expect(list).not.toContain('Amazon.fr (en test)');
      const texts = wrapper.findAll('p.muted').map((p) => p.text());
      expect(texts).toContain(catalog['summary.supportedStores']!.replace('$1', list));
      expect(texts).toContain(catalog['summary.reportHint']);
      expect(texts).toContain(catalog['summary.manualHint']);
      expect(wrapper.text()).toContain(catalog['error.NOT_AN_ORDER_PAGE']);
      expect(wrapper.findAll('a').length).toBe(0);
      expectCatalogTexts(wrapper, [DATA, list]);
    });

    it.each(['UNAUTHORIZED', 'HOMEBOX_UNREACHABLE', 'PRODUCT_NOT_FOUND'] as const)(
      '%s: no list, no invitation',
      async (code) => {
        const wrapper = await mountDetect(fail(code));
        const texts = wrapper.findAll('p.muted').map((p) => p.text());
        expect(
          texts.some((t) => t.startsWith(catalog['summary.supportedStores']!.split('$1')[0]!)),
        ).toBe(false);
        expect(texts).not.toContain(catalog['summary.reportHint']);
        expect(texts).toContain(catalog['summary.manualHint']);
      },
    );

    it('purchase detected: no list', async () => {
      const wrapper = await mountDetect(ok({ purchase: purchase([product('a')]), warnings: [] }));
      expect(wrapper.text()).not.toContain(catalog['summary.reportHint']);
    });
  });

  describe('currency warning before confirmation (006, US2, SC-004, Q-U14)', () => {
    const storePurchase = (
      source: DetectedPurchase['source'],
      origin: string,
      currencies: string[],
    ): DetectedPurchase => ({
      ...purchase(currencies.map((c, i) => ({ ...product(`p${i}`), currency: found(c) }))),
      source,
      pageUrl: `${origin}/your-orders/order-details`,
    });
    const mountWith = async (p: DetectedPurchase) => {
      vi.mocked(send).mockImplementation(
        (msg) =>
          Promise.resolve(
            msg.type === 'detect/run'
              ? ok({ purchase: p, warnings: [] })
              : fail('LOCATIONS_UNAVAILABLE'),
          ) as never,
      );
      const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
      await flushPromises();
      return wrapper;
    };

    it.each([
      ['amazon.co.uk', 'https://www.amazon.co.uk', 'GBP'],
      ['amazon.com', 'https://www.amazon.com', 'USD'],
    ] as const)(
      '%s: warning shown in the summary, before any click on "Ajouter"',
      async (source, origin, currency) => {
        const wrapper = await mountWith(storePurchase(source, origin, [currency]));
        const notes = wrapper.findAll('p.warn[role="note"]');
        expect(notes.map((n) => n.text())).toEqual([
          catalog['fields.currencyWarning']!.replace('$1', currency),
        ]);
        expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'import/start' }));
        expectCatalogTexts(wrapper, [DATA, currency]);
      },
    );

    it('EUR: no warning', async () => {
      const wrapper = await mountWith(storePurchase('amazon.de', 'https://www.amazon.de', ['EUR']));
      expect(wrapper.findAll('p.warn[role="note"]')).toHaveLength(0);
    });

    it('follows the rows: one warning per foreign-currency row, gone when the row is deselected', async () => {
      const wrapper = await mountWith(
        storePurchase('amazon.co.uk', 'https://www.amazon.co.uk', ['GBP', 'EUR']),
      );
      expect(wrapper.findAll('p.warn[role="note"]')).toHaveLength(1);
      await wrapper.findAll('label.pick input[type="checkbox"]')[0]!.setValue(false);
      expect(wrapper.findAll('p.warn[role="note"]')).toHaveLength(0);
    });
  });

  it('DocumentPicker', () => {
    expectCatalogTexts(mount(DocumentPicker, { props: { allowReplace: true } }));
  });

  it('UnlockView', () => {
    expectCatalogTexts(mount(UnlockView, { props: { config: config() } }), [DATA]);
  });

  it('ResultView: import in progress, partial and successful', () => {
    const running = pending({
      status: 'running',
      error: null,
      steps: { create: 'done', update: 'pending', attachments: {}, photo: 'pending' },
    });
    const done = pending({ id: 'p2', status: 'success', error: null });
    const wrapper = mount(ResultView, {
      props: { pendings: [running, done, pending({ id: 'p3' })], instances: ONE, running: false }, // ADAPTED (016)
    });
    expectCatalogTexts(wrapper, [DATA]);
    expect(
      mount(ResultView, { props: { pendings: [], instances: [], running: true } }).text(),
    ).toBe('Import en cours…'); // ADAPTED (016)
  });

  it('ResultView: object added (singular and plural)', () => {
    const ok1 = pending({ status: 'success', error: null });
    const props = { instances: ONE, running: false }; // ADAPTED (016)
    expect(mount(ResultView, { props: { ...props, pendings: [ok1] } }).text()).toContain(
      'Objet ajouté à HomeBox.',
    );
    const many = mount(ResultView, { props: { ...props, pendings: [ok1, { ...ok1, id: 'p2' }] } });
    expect(many.text()).toContain('2 objets ajoutés à HomeBox.');
    expectCatalogTexts(many, [DATA]);
  });

  it('RecoveryView: object created then object not created', () => {
    const created = mount(RecoveryView, { props: { pending: pending(), instance: ONE[0]! } }); // ADAPTED (016)
    expectCatalogTexts(created, [DATA]);
    expect(created.text()).toContain('a été créé dans HomeBox');
    const notCreated = mount(RecoveryView, {
      props: { pending: pending({ entityId: null, error: 'CREATE_FAILED' }), instance: null }, // ADAPTED (016)
    });
    expectCatalogTexts(notCreated, [DATA]);
    expect(notCreated.text()).toContain("n'a pas été créé.");
    // Uncertain creation: never claim that the object does not exist.
    for (const state of [{ createUncertain: true }, { orphaned: true, createAttempted: true }]) {
      const uncertain = mount(RecoveryView, {
        props: {
          pending: pending({ entityId: null, error: 'DUPLICATE_SUSPECTED', ...state }),
          instance: null,
        }, // ADAPTED (016)
      });
      expect(uncertain.text()).toContain('a peut-être été créé');
      expect(uncertain.text()).not.toContain("n'a pas été créé.");
    }
  });

  describe('SummaryView', () => {
    it('purchase detected (several products), then "aucune facture" box', async () => {
      vi.mocked(send).mockResolvedValue(
        ok({
          purchase: { ...purchase([product('a'), product('b')]), documents: [] },
          warnings: ['INVOICE_MISSING'],
        }) as never,
      );
      const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
      await flushPromises();
      expectCatalogTexts(wrapper, [DATA]);
      await wrapper.find('button.primary').trigger('click');
      await flushPromises();
      expect(wrapper.text()).toContain("Aucune facture ne sera jointe. Créer l'objet quand même ?");
      expectCatalogTexts(wrapper, [DATA]);
    });

    it('detection impossible: manual entry and local/detected documents', async () => {
      vi.mocked(send).mockResolvedValue(fail('NOT_AN_ORDER_PAGE') as never);
      const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
      expect(wrapper.text()).toContain("Détection de l'achat…");
      await flushPromises();
      expectCatalogTexts(wrapper, [DATA]);
      expect(wrapper.text()).toContain('Saisissez les informations et joignez un PDF si besoin.');
    });

    it('documents and suspected duplicate', async () => {
      vi.mocked(send).mockImplementation(
        (msg) =>
          Promise.resolve(
            msg.type === 'detect/run'
              ? ok({ purchase: purchase([product('a')]), warnings: [] })
              : // ADAPTED (015): the duplicate/check reply also carries similar, moreSimilar and incomplete.
                ok({
                  matches: [{ id: 'x', name: DATA, url: DATA }],
                  similar: [],
                  moreSimilar: false,
                  incomplete: false,
                }),
          ) as never,
      );
      const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
      await flushPromises();
      // ADAPTED (007, research.md R6.2, FR-007): the kind of a document is no longer a static label but a
      // drop-down list, so the visible text of a row no longer holds the kind outside the list. The kind is
      // asserted on the value of the row's <select>, the origin and the size on the text.
      const kinds = wrapper
        .findAll('ul.docs select')
        .map((s) => (s.element as HTMLSelectElement).value);
      expect(kinds).toEqual(['invoice', 'order_document']);
      expect(wrapper.text()).toContain('détectée sur la page 2 Ko');
      expect(wrapper.text()).toContain('fichier local 12 o');
      await wrapper.find('button.primary').trigger('click');
      await flushPromises();
      expectCatalogTexts(wrapper, [DATA]);
      expect(wrapper.find('[role="alertdialog"]').exists()).toBe(true);
    });
  });

  describe('product photo (US1)', () => {
    const PHOTO = 'https://m.media-amazon.com/images/I/test-1._SL1000_.jpg';
    const withPhoto = (key: string): DetectedProduct => ({
      ...product(key),
      imageUrl: found(PHOTO),
    });
    const mountSummary = async (products: DetectedProduct[]) => {
      // ADAPTED (018): template/list answers an instance without templates (no picker, no banner).
      vi.mocked(send).mockImplementation(
        (msg) =>
          Promise.resolve(
            msg.type === 'template/list'
              ? ok({ templates: [], defaultTemplate: null, defaultState: 'none' })
              : ok({ purchase: purchase(products), warnings: [] }),
          ) as never,
      );
      const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
      await flushPromises();
      return wrapper;
    };
    const submitted = (wrapper: VueWrapper) =>
      (wrapper.emitted('submit')?.[0]?.[0] as { drafts: ImportDraft[] }).drafts;

    it('SummaryView: 64 px image and checkbox checked by default (scenario 1, FR-001, FR-002)', async () => {
      const wrapper = await mountSummary([withPhoto('a')]);
      const img = wrapper.find('.photo img');
      expect(img.attributes('src')).toBe(PHOTO);
      expect(img.attributes('width')).toBe('64');
      expect(img.attributes('height')).toBe('64');
      const box = wrapper.find('.photo input[type="checkbox"]');
      expect((box.element as HTMLInputElement).checked).toBe(true);
      expect(wrapper.find('.photo').text()).toBe("Envoyer cette photo avec l'objet");
      expectCatalogTexts(wrapper, [DATA]);
    });

    it('SummaryView: the checkbox is reflected in draft.photo.include at submission (FR-002)', async () => {
      vi.mocked(send).mockImplementation(
        (msg) =>
          Promise.resolve(
            msg.type === 'detect/run'
              ? ok({ purchase: purchase([withPhoto('a')]), warnings: [] })
              : // ADAPTED (015): the duplicate/check reply also carries similar, moreSimilar and incomplete.
                ok({ matches: [], similar: [], moreSimilar: false, incomplete: false }),
          ) as never,
      );
      const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
      await flushPromises();
      await wrapper.find('.photo input[type="checkbox"]').setValue(false);
      await wrapper.find('button.primary').trigger('click');
      await flushPromises();
      expect(submitted(wrapper)[0]?.photo).toEqual({
        url: PHOTO,
        merchantId: 'amazon.fr',
        include: false,
      } satisfies DraftPhoto);
    });

    it('SummaryView: photo checked → draft.photo.include true, with the URL and the merchant', async () => {
      vi.mocked(send).mockImplementation(
        (msg) =>
          Promise.resolve(
            msg.type === 'detect/run'
              ? ok({ purchase: purchase([withPhoto('a')]), warnings: [] })
              : // ADAPTED (015): the duplicate/check reply also carries similar, moreSimilar and incomplete.
                ok({ matches: [], similar: [], moreSimilar: false, incomplete: false }),
          ) as never,
      );
      const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
      await flushPromises();
      await wrapper.find('button.primary').trigger('click');
      await flushPromises();
      expect(submitted(wrapper)[0]?.photo).toEqual({
        url: PHOTO,
        merchantId: 'amazon.fr',
        include: true,
      });
    });

    it('SummaryView: without a photo, summary.photoNone and draft.photo = null (scenario 4)', async () => {
      vi.mocked(send).mockImplementation(
        (msg) =>
          Promise.resolve(
            // ADAPTED (015): the duplicate/check reply also carries similar, moreSimilar and incomplete.
            msg.type === 'detect/run'
              ? ok({ purchase: purchase([product('a')]), warnings: [] })
              : ok({ matches: [], similar: [], moreSimilar: false, incomplete: false }),
          ) as never,
      );
      const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
      await flushPromises();
      expect(wrapper.find('.photo input').exists()).toBe(false);
      expect(wrapper.text()).toContain('Aucune photo disponible pour ce produit.');
      expectCatalogTexts(wrapper, [DATA]);
      await wrapper.find('button.primary').trigger('click');
      await flushPromises();
      expect(submitted(wrapper)[0]?.photo).toBeNull();
    });

    it('SummaryView: @error on the image unchecks the box and displays summary.photoLoadFailed', async () => {
      vi.mocked(send).mockImplementation(
        (msg) =>
          Promise.resolve(
            msg.type === 'detect/run'
              ? ok({ purchase: purchase([withPhoto('a')]), warnings: [] })
              : // ADAPTED (015): the duplicate/check reply also carries similar, moreSimilar and incomplete.
                ok({ matches: [], similar: [], moreSimilar: false, incomplete: false }),
          ) as never,
      );
      const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
      await flushPromises();
      await wrapper.find('.photo img').trigger('error');
      expect(wrapper.text()).toContain(
        "La photo n'a pas pu être affichée : elle ne sera pas envoyée.",
      );
      expect(
        (wrapper.find('.photo input[type="checkbox"]').element as HTMLInputElement).checked,
      ).toBe(false);
      expectCatalogTexts(wrapper, [DATA]);
      await wrapper.find('button.primary').trigger('click');
      await flushPromises();
      // D3: the user unchecked nothing, the photo is unavailable (FR-009), not "not requested".
      expect(submitted(wrapper)[0]?.photo).toBeNull();
    });

    it('SummaryView: without a click on "Ajouter", no import/start or network request (FR-022)', async () => {
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);
      const wrapper = await mountSummary([withPhoto('a')]);
      vi.mocked(send).mockImplementation(
        (msg) =>
          // ADAPTED (015): the duplicate/check reply also carries similar, moreSimilar and incomplete.
          Promise.resolve(
            msg.type === 'duplicate/check'
              ? ok({ matches: [], similar: [], moreSimilar: false, incomplete: false })
              : ok({ purchase: purchase([withPhoto('a')]), warnings: [] }),
          ) as never,
      );
      await wrapper.find('.photo img').trigger('error');
      await flushPromises();
      expect(wrapper.emitted('submit')).toBeUndefined();
      // Only the summary reads are sent (detection, location list): no import/start.
      // ADAPTED (014): the tag list is also read at opening (contracts/ui.md), still no import/start.
      // ADAPTED (018): the template list is also read at opening (contracts/ui.md §1.1).
      // ADAPTED (019): the order-fields setting is also read at opening (local, no HomeBox request; contracts/ui.md §2.1).
      expect(
        vi
          .mocked(send)
          .mock.calls.map(([m]) => m.type)
          .sort(),
      ).toEqual([
        'detect/run',
        'entity-type/list',
        'instance/currency',
        'location/list',
        'order-fields/get',
        'tag/list',
        'template/list',
      ]); // ADAPTED (023): item types; (#249): collection currency read at opening
      expect(fetchSpy).not.toHaveBeenCalled();
      await wrapper.find('button.primary').trigger('click');
      await flushPromises();
      expect(wrapper.emitted('submit')).toHaveLength(1);
      vi.unstubAllGlobals();
    });

    it('SummaryView: the thumbnail does not send a referrer (referrerpolicy=no-referrer)', async () => {
      const wrapper = await mountSummary([withPhoto('a')]);
      expect(wrapper.find('.photo img').attributes('referrerpolicy')).toBe('no-referrer');
    });

    it('ResultView: "avec sa facture" is separated from the product name (D2)', () => {
      const one = pending({
        status: 'success',
        error: null,
        draft: draft({ documents: [detectedDoc] }),
      });
      const many = pending({
        id: 'p2',
        status: 'success',
        error: null,
        draft: draft({ documents: [detectedDoc, manualDoc] }),
      });
      const wrapper = mount(ResultView, {
        props: { pendings: [one, many], instances: ONE, running: false },
      }); // ADAPTED (016)
      const text = wrapper.text();
      expect(text).toContain(`${DATA} avec sa facture —`);
      expect(text).toContain(`${DATA} avec ses documents —`);
    });

    it('SummaryView: several products, one photo per row', async () => {
      const wrapper = await mountSummary([withPhoto('a'), product('b')]);
      expect(wrapper.findAll('.photo img')).toHaveLength(1);
      expect(wrapper.text()).toContain('Aucune photo disponible pour ce produit.');
      expectCatalogTexts(wrapper, [DATA]);
    });

    const withPhotoStep = (
      photo: PendingImport['steps']['photo'],
      over: Partial<PendingImport> = {},
    ) =>
      pending({
        status: 'success',
        error: null,
        steps: { create: 'done', update: 'done', attachments: { d1: 'done', m1: 'done' }, photo },
        ...over,
      });

    it('ResultView: result.stepPhoto line during the import', () => {
      const running = pending({
        status: 'running',
        error: null,
        steps: { create: 'done', update: 'done', attachments: {}, photo: 'sending' },
      });
      const wrapper = mount(ResultView, {
        props: { pendings: [running], instances: ONE, running: true },
      }); // ADAPTED (016)
      expect(wrapper.text()).toContain('Photo : en attente');
      expectCatalogTexts(wrapper, [DATA]);
    });

    it.each([
      ['done', 'Photo ajoutée.'],
      ['not_requested', 'Photo non demandée.'],
      ['unavailable', 'Aucune photo disponible.'],
    ] as const)('ResultView : résultat par produit, photo %s (FR-009)', (step, text) => {
      const wrapper = mount(ResultView, {
        props: { pendings: [withPhotoStep(step)], instances: ONE, running: false },
      }); // ADAPTED (016)
      expect(wrapper.text()).toContain(text);
      expectCatalogTexts(wrapper, [DATA]);
    });

    it('ResultView: photo failed → photoFailed, with a resume of the photo alone', () => {
      const failed = withPhotoStep('failed', {
        status: 'partial',
        error: 'PHOTO_UPLOAD_FAILED',
        photoError: 'PHOTO_UPLOAD_FAILED',
        photoAttempted: true,
      });
      const wrapper = mount(ResultView, {
        props: { pendings: [failed], instances: ONE, running: false },
      }); // ADAPTED (016)
      expect(wrapper.text()).toContain("Échec de l'envoi de la photo.");
      expect(wrapper.text()).toContain("Réessayer l'envoi de la photo");
      expectCatalogTexts(wrapper, [DATA]);
    });

    it('RecoveryView: photoError separate from error, and recovery.retryPhoto when only the photo remains', () => {
      const onlyPhoto = withPhotoStep('failed', {
        status: 'partial',
        error: 'PHOTO_TOO_LARGE',
        photoError: 'PHOTO_TOO_LARGE',
      });
      const wrapper = mount(RecoveryView, { props: { pending: onlyPhoto, instance: ONE[0]! } }); // ADAPTED (016)
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(1); // no error / photoError duplicate
      expect(wrapper.text()).toContain("La photo dépasse 5 Mo : elle n'a pas été envoyée.");
      expect(wrapper.find('button.primary').text()).toBe("Réessayer l'envoi de la photo");
      expectCatalogTexts(wrapper, [DATA]);

      const both = withPhotoStep('failed', {
        status: 'partial',
        error: 'ATTACHMENT_FAILED',
        photoError: 'PHOTO_UNAVAILABLE',
        steps: {
          create: 'done',
          update: 'done',
          attachments: { d1: 'failed', m1: 'done' },
          photo: 'failed',
        },
      });
      const wrapper2 = mount(RecoveryView, { props: { pending: both, instance: ONE[0]! } }); // ADAPTED (016)
      expect(wrapper2.findAll('[role="alert"]')).toHaveLength(2);
      expect(wrapper2.find('button.primary').text()).toBe('Réessayer');
      expectCatalogTexts(wrapper2, [DATA]);
    });
  });

  describe('resume after a service worker restart (R8)', () => {
    const interrupted = (over: Partial<PendingImport> = {}) =>
      pending({
        status: 'partial',
        error: null,
        orphaned: true,
        steps: {
          create: 'done',
          update: 'pending',
          attachments: { d1: 'pending', m1: 'pending' },
          photo: 'pending',
        },
        ...over,
      });

    it('orphaned partial: interruption message and generic resume', () => {
      const wrapper = mount(ResultView, {
        props: { pendings: [interrupted()], instances: ONE, running: false },
      }); // ADAPTED (016)
      expect(wrapper.text()).toContain("L'import a été interrompu avant la fin.");
      expect(wrapper.find('button.primary').text()).toBe('Réessayer');
      expectCatalogTexts(wrapper, [DATA]);
    });

    it('orphaned failed without object: retry of the full import', () => {
      const failed = interrupted({ status: 'failed', entityId: null });
      const wrapper = mount(ResultView, {
        props: { pendings: [failed], instances: ONE, running: false },
      }); // ADAPTED (016)
      expect(wrapper.text()).toContain("n'a pas été créé.");
      expect(wrapper.find('button.primary').text()).toBe("Réessayer l'import");
      expectCatalogTexts(wrapper, [DATA]);
    });

    it('DUPLICATE_SUSPECTED on resume: the refusal is displayed, no more "Réessayer" (no loop), abandon offered', async () => {
      const orphan = interrupted({
        status: 'failed',
        entityId: null,
        draft: draft({ documents: [detectedDoc] }),
        steps: {
          create: 'pending',
          update: 'pending',
          attachments: { d1: 'pending' },
          photo: 'pending',
        },
      });
      vi.mocked(send).mockResolvedValue(fail('DUPLICATE_SUSPECTED') as never);
      const wrapper = mount(RecoveryView, { props: { pending: orphan, instance: ONE[0]! } }); // ADAPTED (016)
      await wrapper.find('button.primary').trigger('click');
      await flushPromises();
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'import/retry', pendingId: 'p1' }),
      );
      expect(wrapper.text()).toContain('Un objet semblable existe déjà dans HomeBox.');
      expect(wrapper.text()).toContain('un second objet peut être créé sans nouvelle confirmation');
      expect(wrapper.find('button.primary').exists()).toBe(false);
      const abandon = wrapper.findAll('button').find((b) => b.text() === 'Abandonner');
      expect(abandon?.exists()).toBe(true);
      expectCatalogTexts(wrapper, [DATA]);

      vi.mocked(send).mockResolvedValue(ok(undefined) as never);
      await abandon!.trigger('click');
      await flushPromises();
      expect(wrapper.emitted('abandoned')).toEqual([['p1']]);
    });
  });

  describe('popup App', () => {
    it('not configured', async () => {
      vi.mocked(send).mockResolvedValue({ configured: false } as never);
      const wrapper = mount(PopupApp);
      await flushPromises();
      expect(wrapper.text()).toContain('Configurez votre instance HomeBox pour commencer.');
      const settings = wrapper.find('button[aria-label="Configuration"]');
      // ADAPTED (#264): the extension's own tooltip, not the browser's `title`.
      expect(settings.attributes('title')).toBeUndefined();
      expect(settings.element.parentElement?.textContent).toBe('Configuration');
      expectCatalogTexts(wrapper, [DATA]);
    });

    it('project footer: texts from fr.yml', async () => {
      vi.mocked(send).mockResolvedValue({ configured: false } as never);
      const wrapper = mount(PopupApp);
      await flushPromises();
      expect(wrapper.find('footer').text()).toContain('Support');
      expectCatalogTexts(wrapper.findComponent({ name: 'ProjectLinks' }) as unknown as VueWrapper, [
        DATA,
      ]);
    });

    it('migrated key to protect (configuration screen)', async () => {
      vi.mocked(send).mockResolvedValue(config({ needsPassphrase: true, locked: true }) as never);
      const wrapper = mount(PopupApp);
      await flushPromises();
      expect(wrapper.text()).toContain(
        'Votre clé API doit être ressaisie et protégée par une phrase de passe.',
      );
      expectCatalogTexts(wrapper, [DATA]);
    });

    it('locked', async () => {
      vi.mocked(send).mockResolvedValue(config({ locked: true }) as never);
      const wrapper = mount(PopupApp);
      await flushPromises();
      expect(wrapper.text()).toContain('Phrase de passe');
      expectCatalogTexts(wrapper, [DATA]);
    });

    it('unlocked: lock button and unprotected-key notice', async () => {
      vi.mocked(send).mockResolvedValue(config({ needsPassphrase: true, locked: false }) as never);
      const wrapper = mount(PopupApp);
      await flushPromises();
      expect(wrapper.find('button[aria-label="Verrouiller la clé API"]').exists()).toBe(false); // needsPassphrase
      expectCatalogTexts(wrapper, [DATA]);
    });
  });

  describe('options App', () => {
    const mountOptions = async (view: ConfigView) => {
      vi.mocked(send).mockResolvedValue(view as never);
      const wrapper = mount(OptionsApp);
      await flushPromises();
      return wrapper;
    };

    it('Help and project section: texts from fr.yml', async () => {
      const wrapper = await mountOptions({ configured: false });
      expect(wrapper.text()).toContain('Aide et projet');
      expect(wrapper.text()).toContain('Un bug ou un nouveau marchand à demander ?');
      expectCatalogTexts(wrapper, [DATA]);
    });

    it('first configuration', async () => {
      const wrapper = await mountOptions({ configured: false });
      expect(wrapper.text()).toContain('Phrase de passe (nouvelle)');
      expect(wrapper.text()).toContain('Au moins 10 caractères.');
      expectCatalogTexts(wrapper, [DATA]);
    });

    it('configured and unlocked', async () => {
      // ADAPTED (016, T100): the masked key is the one of the instance (no top-level compatibility field).
      const wrapper = await mountOptions(
        config({ instances: [{ ...config().instances![0]!, maskedKey: 'hb_…abcd' }] }),
      );
      expect(wrapper.text()).toContain('Nécessaire pour déchiffrer la clé actuelle.');
      expect(wrapper.text()).toContain('Supprimer la configuration');
      expectCatalogTexts(wrapper, [DATA, 'hb_…abcd']);
    });

    it('configured and locked, migrated key', async () => {
      const wrapper = await mountOptions(config({ locked: true, needsPassphrase: true }));
      // ADAPTED (016, T100): the key placeholder is the masked key of the instance (data), no longer « hb_… ».
      expectCatalogTexts(wrapper, [DATA, 'hb_••••a1b2']);
      expect(wrapper.text()).toContain('Apparence');
    });
  });
});

describe('location choice (US2, US3)', () => {
  const NAMES = ['Maison', 'Garage', 'Atelier'];
  const MAISON: LocationOption = { id: 'm', name: 'Maison', path: ['Maison'] };
  const GARAGE: LocationOption = { id: 'g', name: 'Garage', path: ['Maison', 'Garage'] };
  const ATELIER: LocationOption = { id: 'a', name: 'Atelier', path: ['Atelier'] };
  const LOCATIONS = [ATELIER, MAISON, GARAGE];
  const choice = (o: LocationOption): LocationChoice => ({ id: o.id, path: o.path });
  const PHOTO = 'https://m.media-amazon.com/images/I/test-1._SL1000_.jpg';
  const named = (key: string, name: string, imageUrl?: string): DetectedProduct => ({
    ...product(key),
    name: found(name),
    imageUrl: imageUrl ? found(imageUrl) : { value: null, reason: 'not_found' },
  });

  type ListReply = ReturnType<typeof ok> | ReturnType<typeof fail> | Promise<never>;
  const listOk = (lastUsedId: string | null = null, locations = LOCATIONS): ListReply =>
    ok({ locations, lastUsedId }) as ListReply;

  /** `send` mocked per message type; each call is recorded by `vi.mocked(send)`. */
  function wire(
    opts: {
      products?: DetectedProduct[];
      list?: ListReply;
      duplicates?: DetectedProduct[] | 'found';
    } = {},
  ) {
    const products = opts.products ?? [named('a', 'Clavier'), named('b', 'Souris')];
    vi.mocked(send).mockImplementation((msg) => {
      if (msg.type === 'detect/run')
        return Promise.resolve(ok({ purchase: purchase(products), warnings: [] })) as never;
      if (msg.type === 'location/list') return Promise.resolve(opts.list ?? listOk()) as never;
      // ADAPTED (014): the summary reads the tag list at opening; a readable empty list, like a real instance.
      if (msg.type === 'tag/list') return Promise.resolve(ok({ tags: [] })) as never;
      // ADAPTED (018): the summary reads the template list at opening; an instance without templates.
      if (msg.type === 'template/list')
        return Promise.resolve(
          ok({ templates: [], defaultTemplate: null, defaultState: 'none' }),
        ) as never;
      if (msg.type === 'duplicate/check') {
        const matches = opts.duplicates === 'found' ? [{ id: 'x', name: DATA, url: DATA }] : [];
        // ADAPTED (015): the duplicate/check reply also carries similar, moreSimilar and incomplete.
        return Promise.resolve(
          ok({ matches, similar: [], moreSimilar: false, incomplete: false }),
        ) as never;
      }
      return Promise.resolve(ok(undefined)) as never;
    });
  }
  const mountSummary = async () => {
    const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
    await flushPromises();
    return wrapper;
  };
  type PickerWrapper = VueWrapper<InstanceType<typeof LocationPicker>>;
  const orderPicker = (w: VueWrapper) =>
    w.findComponent('.order-location') as unknown as PickerWrapper;
  const pick = async (picker: ReturnType<typeof orderPicker>, o: LocationOption | null) => {
    picker.vm.$emit('update:modelValue', o ? choice(o) : null);
    await flushPromises();
  };
  const editButtons = (w: VueWrapper) => w.findAll('button').filter((b) => b.text() === 'Modifier');
  const confirm = async (w: VueWrapper) => {
    await w.find('button.primary').trigger('click');
    await flushPromises();
    return w.emitted('submit')?.[0]?.[0] as {
      drafts: ImportDraft[];
      orderLocationId: string | null;
    };
  };

  describe('SummaryView', () => {
    it('loads location/list in parallel with detect/run, without blocking the summary ("loading" state)', async () => {
      wire({ list: new Promise<never>(() => undefined) });
      const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
      // Both calls are sent before either is resolved.
      // ADAPTED (014): the tag list is read in parallel too (contracts/ui.md).
      // ADAPTED (018): the template list is read in parallel too (contracts/ui.md §1.1).
      // ADAPTED (019): the order-fields setting is read in parallel too (local, no HomeBox request; contracts/ui.md §2.1).
      expect(
        vi
          .mocked(send)
          .mock.calls.map(([m]) => m.type)
          .sort(),
      ).toEqual([
        'detect/run',
        'entity-type/list',
        'instance/currency',
        'location/list',
        'order-fields/get',
        'tag/list',
        'template/list',
      ]); // ADAPTED (023): item types; (#249): collection currency read at opening
      await flushPromises();
      expect(wrapper.text()).toContain('Chargement des emplacements…');
      expect(wrapper.find('button.primary').attributes('disabled')).toBeUndefined();
      expectCatalogTexts(wrapper, [DATA, ...NAMES, 'Clavier', 'Souris']);
    });

    it('an order choice applies to all rows; orderLocationId carries it', async () => {
      wire();
      const wrapper = await mountSummary();
      await pick(orderPicker(wrapper), GARAGE);
      const { drafts, orderLocationId } = await confirm(wrapper);
      expect(drafts.map((d) => d.location)).toEqual([choice(GARAGE), choice(GARAGE)]);
      expect(orderLocationId).toBe('g');
    });

    it('no choice: location = null everywhere, orderLocationId = null, import possible (FR-012)', async () => {
      wire();
      const wrapper = await mountSummary();
      const { drafts, orderLocationId } = await confirm(wrapper);
      expect(drafts.map((d) => d.location)).toEqual([null, null]);
      expect(orderLocationId).toBeNull();
    });

    it("several products: without an own choice, each product states that it shares the others' location (FR-015)", async () => {
      wire();
      const wrapper = await mountSummary();
      // Nothing chosen: the mention says so.
      for (const row of wrapper.findAll('.product-location'))
        expect(row.text()).toContain('Aucun emplacement');
      await pick(orderPicker(wrapper), GARAGE);
      const rows = wrapper.findAll('.product-location');
      expect(rows).toHaveLength(2);
      for (const row of rows) {
        // The mention names the followed location, without repeating the full path of the order field.
        expect(row.text()).toContain('Même emplacement que les autres produits : Garage');
        expect(row.text()).not.toContain('Maison › Garage');
        expect(row.text()).not.toContain('Emplacement de ce produit');
      }
      expectCatalogTexts(wrapper, [DATA, ...NAMES, 'Clavier', 'Souris']);
    });

    it('a single product: a single "Emplacement (facultatif)" picker, no per-product row, no "Modifier"', async () => {
      wire({ products: [named('a', 'Clavier')] });
      const wrapper = await mountSummary();
      expect(wrapper.findAllComponents(LocationPicker)).toHaveLength(1);
      expect(wrapper.findAll('.product-location')).toHaveLength(0);
      expect(editButtons(wrapper)).toHaveLength(0);
      expect(wrapper.text()).not.toContain('Emplacement de ce produit');
      expect(wrapper.text()).not.toContain('Emplacement des produits');
      expect(wrapper.text()).not.toContain('Emplacement pour cette commande');
      expect(orderPicker(wrapper).props('label')).toBe('Emplacement (facultatif)');
      expect(orderPicker(wrapper).get('label').text()).toBe('Emplacement (facultatif)');
      await pick(orderPicker(wrapper), GARAGE);
      const { drafts, orderLocationId } = await confirm(wrapper);
      expect(drafts.map((d) => d.location)).toEqual([choice(GARAGE)]);
      expect(orderLocationId).toBe('g');
    });

    it('manual entry (no product detected): a single picker, last-location preselection kept', async () => {
      wire({ products: [], list: listOk('a') });
      const wrapper = await mountSummary();
      await wrapper.get('input[required]').setValue('Perceuse');
      expect(wrapper.findAllComponents(LocationPicker)).toHaveLength(1);
      expect(wrapper.findAll('.product-location')).toHaveLength(0);
      const { drafts, orderLocationId } = await confirm(wrapper);
      expect(drafts.map((d) => d.location)).toEqual([choice(ATELIER)]);
      expect(orderLocationId).toBe('a');
    });

    it('several products: the order field, labelled and explained, comes before the products', async () => {
      wire();
      const wrapper = await mountSummary();
      const html = wrapper.html();
      const orderAt = html.indexOf('order-location');
      expect(orderAt).toBeGreaterThan(-1);
      expect(orderAt).toBeLessThan(html.indexOf('class="line"'));
      expect(orderPicker(wrapper).props('label')).toBe('Emplacement des produits');
      expect(wrapper.text()).toContain(
        'Chaque objet est rangé à un seul emplacement. Vous pouvez en choisir un autre pour un produit.',
      );
      // The hint is linked to the field.
      const help = wrapper.get('#' + orderPicker(wrapper).props('describedBy'));
      expect(help.text()).toContain('Chaque objet est rangé à un seul emplacement');
      expectCatalogTexts(wrapper, [DATA, ...NAMES, 'Clavier', 'Souris']);
    });

    it('own choice: "Emplacement de ce produit : X" and "Utiliser celui de la commande" naming the product', async () => {
      wire();
      const wrapper = await mountSummary();
      await pick(orderPicker(wrapper), GARAGE);
      await editButtons(wrapper)[1]!.trigger('click');
      (wrapper.findComponent('.line-location') as unknown as PickerWrapper).vm.$emit(
        'update:modelValue',
        choice(ATELIER),
      );
      await flushPromises();
      const rows = wrapper.findAll('.product-location');
      expect(rows[0]!.text()).toContain('Même emplacement que les autres produits');
      expect(rows[1]!.text()).toContain('Emplacement de ce produit');
      expect(rows[1]!.text()).toContain('Atelier');
      expect(rows[1]!.text()).not.toContain('Même emplacement');
      const back = wrapper
        .findAll('button')
        .filter((b) => b.text() === 'Utiliser celui de la commande');
      expect(back).toHaveLength(1);
      expect(back[0]!.attributes('aria-label')).toBe(
        "Utiliser l'emplacement de la commande pour Souris",
      );
      expect(editButtons(wrapper)[1]!.attributes('aria-label')).toBe(
        "Modifier l'emplacement de Souris",
      );
    });

    it(`"Utiliser celui de la commande": back to inheritance, the submitted draft takes the order's location`, async () => {
      wire();
      const wrapper = await mountSummary();
      await pick(orderPicker(wrapper), GARAGE);
      await editButtons(wrapper)[1]!.trigger('click');
      (wrapper.findComponent('.line-location') as unknown as PickerWrapper).vm.$emit(
        'update:modelValue',
        choice(ATELIER),
      );
      await flushPromises();
      await wrapper
        .findAll('button')
        .find((b) => b.text() === 'Utiliser celui de la commande')!
        .trigger('click');
      expect(
        wrapper.findAll('button').some((b) => b.text() === 'Utiliser celui de la commande'),
      ).toBe(false);
      expect(wrapper.findAll('.product-location')[1]!.text()).toContain(
        'Même emplacement que les autres produits',
      );
      // Inheriting again: it follows the order's changes once more.
      await pick(orderPicker(wrapper), MAISON);
      const { drafts, orderLocationId } = await confirm(wrapper);
      expect(drafts.map((d) => d.location)).toEqual([choice(MAISON), choice(MAISON)]);
      expect(orderLocationId).toBe('m');
    });

    it(`back to inheritance after an own "Retirer": the order's location comes back (not null)`, async () => {
      wire();
      const wrapper = await mountSummary();
      await pick(orderPicker(wrapper), GARAGE);
      await editButtons(wrapper)[0]!.trigger('click');
      (wrapper.findComponent('.line-location') as unknown as PickerWrapper).vm.$emit(
        'update:modelValue',
        null,
      );
      await flushPromises();
      await wrapper
        .findAll('button')
        .find((b) => b.text() === 'Utiliser celui de la commande')!
        .trigger('click');
      const { drafts } = await confirm(wrapper);
      expect(drafts.map((d) => d.location)).toEqual([choice(GARAGE), choice(GARAGE)]);
    });

    it('the per-product pickers and buttons carry the product name in their accessible label', async () => {
      wire();
      const wrapper = await mountSummary();
      const buttons = editButtons(wrapper);
      expect(buttons.map((b) => b.attributes('aria-label'))).toEqual([
        "Modifier l'emplacement de Clavier",
        "Modifier l'emplacement de Souris",
      ]);
      await buttons[1]!.trigger('click');
      const picker = wrapper.findComponent('.line-location') as unknown as PickerWrapper;
      expect(picker.props('label')).toBe('Emplacement de Souris');
      expect(picker.get('label').text()).toBe('Emplacement de Souris');
      expectCatalogTexts(wrapper, [DATA, ...NAMES, 'Clavier', 'Souris']);
    });

    it('"Modifier" opens a row-specific picker: the other product keeps the order choice (FR-014)', async () => {
      wire();
      const wrapper = await mountSummary();
      await pick(orderPicker(wrapper), GARAGE);
      await editButtons(wrapper)[1]!.trigger('click');
      const linePickers = wrapper.findAllComponents('.line-location') as unknown as PickerWrapper[];
      expect(linePickers).toHaveLength(1);
      linePickers[0]!.vm.$emit('update:modelValue', choice(ATELIER));
      await flushPromises();
      const { drafts, orderLocationId } = await confirm(wrapper);
      expect(drafts.map((d) => d.location)).toEqual([choice(GARAGE), choice(ATELIER)]);
      // The memory (orderLocationId) follows the order, not a single product's change.
      expect(orderLocationId).toBe('g');
    });

    it('"Retirer" on a row: this product has no location (null), the others follow the order', async () => {
      wire();
      const wrapper = await mountSummary();
      await pick(orderPicker(wrapper), GARAGE);
      await editButtons(wrapper)[0]!.trigger('click');
      (wrapper.findComponent('.line-location') as unknown as PickerWrapper).vm.$emit(
        'update:modelValue',
        null,
      );
      await flushPromises();
      const { drafts } = await confirm(wrapper);
      expect(drafts.map((d) => d.location)).toEqual([null, choice(GARAGE)]);
    });

    it('a row that follows the order also follows its later changes', async () => {
      wire();
      const wrapper = await mountSummary();
      await pick(orderPicker(wrapper), GARAGE);
      await pick(orderPicker(wrapper), ATELIER);
      const { drafts, orderLocationId } = await confirm(wrapper);
      expect(drafts.map((d) => d.location)).toEqual([choice(ATELIER), choice(ATELIER)]);
      expect(orderLocationId).toBe('a');
    });

    it('an unchecked product is not submitted, but the order choice remains', async () => {
      wire();
      const wrapper = await mountSummary();
      await pick(orderPicker(wrapper), GARAGE);
      await wrapper.findAll('.pick input[type="checkbox"]')[0]!.setValue(false);
      const { drafts } = await confirm(wrapper);
      expect(drafts).toHaveLength(1);
    });

    it('list unavailable: ErrorBanner + hint, no picker, import possible without location (scenario 16, FR-017)', async () => {
      wire({ list: fail('LOCATIONS_UNAVAILABLE') });
      const wrapper = await mountSummary();
      expect(wrapper.text()).toContain("La liste des emplacements n'a pas pu être obtenue.");
      expect(wrapper.text()).toContain('Vous pouvez importer sans emplacement.');
      expect(wrapper.findComponent(LocationPicker).exists()).toBe(false);
      expectCatalogTexts(wrapper, [DATA, 'Clavier', 'Souris']);
      const { drafts, orderLocationId } = await confirm(wrapper);
      expect(drafts.map((d) => d.location)).toEqual([null, null]);
      expect(orderLocationId).toBeNull();
    });

    it.each(['UNAUTHORIZED', 'HOMEBOX_UNREACHABLE'] as const)(
      '%s on the list: same handling, import possible',
      async (code) => {
        wire({ list: fail(code) });
        const wrapper = await mountSummary();
        expect(wrapper.find('[role="alert"]').exists()).toBe(true);
        expect(wrapper.text()).toContain('Vous pouvez importer sans emplacement.');
        expect(wrapper.find('button.primary').attributes('disabled')).toBeUndefined();
      },
    );

    it('empty list: invitation to create a location in HomeBox, import possible (scenario 17)', async () => {
      wire({ list: listOk(null, []) });
      const wrapper = await mountSummary();
      expect(wrapper.text()).toContain(
        'Aucun emplacement dans HomeBox. Créez-en un dans HomeBox, ou importez sans emplacement.',
      );
      expect(wrapper.findComponent(LocationPicker).exists()).toBe(false);
      expectCatalogTexts(wrapper, [DATA, 'Clavier', 'Souris']);
      const { drafts } = await confirm(wrapper);
      expect(drafts.map((d) => d.location)).toEqual([null, null]);
    });

    it('purchase not detected (manual entry): the location choice is still offered', async () => {
      vi.mocked(send).mockImplementation(
        (msg) =>
          Promise.resolve(
            msg.type === 'location/list' ? listOk() : fail('NOT_AN_ORDER_PAGE'),
          ) as never,
      );
      const wrapper = await mountSummary();
      expect(orderPicker(wrapper).exists()).toBe(true);
    });

    it('scenario 28: probable duplicate + photo + location → warning unchanged', async () => {
      wire({ products: [named('a', 'Clavier', PHOTO)], duplicates: 'found' });
      const wrapper = await mountSummary();
      await pick(orderPicker(wrapper), GARAGE);
      await wrapper.find('button.primary').trigger('click');
      await flushPromises();
      expect(wrapper.find('[role="alertdialog"]').text()).toContain(
        'Un objet semblable existe déjà dans HomeBox.',
      );
      // The duplicate check sends neither location nor photo.
      const dup = vi
        .mocked(send)
        .mock.calls.map(([m]) => m)
        .find((m) => m.type === 'duplicate/check');
      expect(dup).toEqual({
        type: 'duplicate/check',
        instanceId: 'inst-a',
        orderNumber: DATA,
        name: 'Clavier',
      }); // ADAPTED (016)
      expect(wrapper.emitted('submit')).toBeUndefined();
      const create = wrapper.findAll('.dialog button').find((b) => b.text() === 'Créer quand même');
      await create!.trigger('click');
      const { drafts } = wrapper.emitted('submit')![0]![0] as { drafts: ImportDraft[] };
      expect(drafts[0]).toMatchObject({ location: choice(GARAGE), photo: { include: true } });
    });

    describe('last location used (US3, SC-009)', () => {
      it('preselects lastUsedId when it exists in the list', async () => {
        wire({ list: listOk('g') });
        const wrapper = await mountSummary();
        const { drafts, orderLocationId } = await confirm(wrapper);
        expect(drafts.map((d) => d.location)).toEqual([choice(GARAGE), choice(GARAGE)]);
        expect(orderLocationId).toBe('g');
      });

      it('the path comes from the list (never from a remembered name)', async () => {
        wire({ list: listOk('g') });
        const wrapper = await mountSummary();
        expect(wrapper.text()).toContain('Maison › Garage');
      });

      it('the user can change it', async () => {
        wire({ list: listOk('g') });
        const wrapper = await mountSummary();
        await pick(orderPicker(wrapper), ATELIER);
        const { drafts } = await confirm(wrapper);
        expect(drafts.map((d) => d.location)).toEqual([choice(ATELIER), choice(ATELIER)]);
      });

      it('the user can remove it: draft.location becomes null (US3-4)', async () => {
        wire({ list: listOk('g') });
        const wrapper = await mountSummary();
        await pick(orderPicker(wrapper), null);
        const { drafts, orderLocationId } = await confirm(wrapper);
        expect(drafts.map((d) => d.location)).toEqual([null, null]);
        expect(orderLocationId).toBeNull();
      });

      it('lastUsedId null (other instance or disappeared location): no preselection, no error', async () => {
        wire({ list: listOk(null) });
        const wrapper = await mountSummary();
        expect(wrapper.find('[role="alert"]').exists()).toBe(false);
        const { drafts } = await confirm(wrapper);
        expect(drafts.map((d) => d.location)).toEqual([null, null]);
      });

      it('lastUsedId absent from the received list: ignored without error', async () => {
        wire({ list: listOk('disparu') });
        const wrapper = await mountSummary();
        expect(wrapper.find('[role="alert"]').exists()).toBe(false);
        const { orderLocationId } = await confirm(wrapper);
        expect(orderLocationId).toBeNull();
      });

      it('a choice made before the list arrives is not overwritten by the preselection', async () => {
        let release!: () => void;
        const gate = new Promise<void>((r) => (release = r));
        vi.mocked(send).mockImplementation((msg) => {
          if (msg.type === 'detect/run')
            return Promise.resolve(
              ok({ purchase: purchase([named('a', 'Clavier')]), warnings: [] }),
            ) as never;
          if (msg.type === 'location/list') return gate.then(() => listOk('g')) as never;
          // ADAPTED (015): the duplicate/check reply also carries similar, moreSimilar and incomplete.
          return Promise.resolve(
            ok({ matches: [], similar: [], moreSimilar: false, incomplete: false }),
          ) as never;
        });
        const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
        await flushPromises();
        release();
        await flushPromises();
        expect(orderPicker(wrapper).props('modelValue')).toEqual(choice(GARAGE));
      });
    });
  });

  describe('LocationPicker : textes', () => {
    it('all rendered text comes from the catalog (open list, chosen value, no result)', async () => {
      const wrapper = mount(LocationPicker, {
        props: {
          modelValue: choice(GARAGE),
          options: LOCATIONS,
          label: 'Emplacement des produits',
        },
      });
      expectCatalogTexts(wrapper, [DATA, ...NAMES]);
      await wrapper.get('input').setValue('ma');
      expectCatalogTexts(wrapper, [DATA, ...NAMES]);
      await wrapper.get('input').setValue('zzz');
      expectCatalogTexts(wrapper, [DATA, ...NAMES]);
    });
  });

  describe('ResultView', () => {
    it('displays the retained location per product (result.locationAt)', () => {
      const withLoc = pending({
        status: 'success',
        error: null,
        draft: draft({ location: choice(GARAGE) }),
      });
      const wrapper = mount(ResultView, {
        props: { pendings: [withLoc], instances: ONE, running: false },
      }); // ADAPTED (016)
      expect(wrapper.text()).toContain('Emplacement : Maison › Garage');
      expectCatalogTexts(wrapper, [DATA, ...NAMES]);
    });

    it('nothing without a location', () => {
      const none = pending({ status: 'success', error: null });
      const wrapper = mount(ResultView, {
        props: { pendings: [none], instances: ONE, running: false },
      }); // ADAPTED (016)
      expect(wrapper.text()).not.toContain('Emplacement');
    });
  });

  describe('RecoveryView on LOCATION_NOT_FOUND (scenario 18, FR-018)', () => {
    const gone = () =>
      pending({
        entityId: null,
        status: 'failed',
        error: 'LOCATION_NOT_FOUND',
        instanceId: 'inst-a', // ADAPTED (016): the handler records the target instance of the import
        steps: {
          create: 'failed',
          update: 'pending',
          attachments: { d1: 'pending', m1: 'pending' },
          photo: 'unavailable',
        },
        draft: draft({ documents: [detectedDoc], location: choice(GARAGE) }),
      });

    const mountGone = async () => {
      vi.mocked(send).mockImplementation((msg) => {
        if (msg.type === 'location/list') return Promise.resolve(listOk()) as never;
        return Promise.resolve(ok(pending({ status: 'success', error: null }))) as never;
      });
      const wrapper = mount(RecoveryView, { props: { pending: gone(), instance: ONE[0]! } }); // ADAPTED (016)
      await flushPromises();
      return wrapper;
    };

    // 016 (review T039): a resume without instanceId (older version) only uses the default instance when it is the
    // only one; otherwise nothing is sent (mirror of the refusal of import/retry in the service worker).
    // ADAPTED (016, T098): the instance of the import is the prop `instance` (resolved by ResultView: the single
    // instance for a state without instanceId, null with several), no longer an injected `singleInstanceId`.
    it.each([
      ['single instance → its id', ONE[0]!, [{ type: 'location/list', instanceId: 'inst-a' }]],
      ['several instances → nothing sent', null, []],
    ] as const)('pending without instanceId: %s', async (_label, single, expected) => {
      vi.mocked(send).mockImplementation(() => Promise.resolve(listOk()) as never);
      const old = { ...gone() };
      delete old.instanceId;
      mount(RecoveryView, { props: { pending: old, instance: single } });
      await flushPromises();
      const calls = vi
        .mocked(send)
        .mock.calls.map(([m]) => m)
        .filter((m) => m.type === 'location/list');
      expect(calls).toEqual(expected);
    });

    it('reloads location/list, displays the message, offers a picker and "Importer sans emplacement"', async () => {
      const wrapper = await mountGone();
      expect(send).toHaveBeenCalledWith({ type: 'location/list', instanceId: 'inst-a' }); // ADAPTED (016)
      expect(wrapper.text()).toContain("Cet emplacement n'existe plus dans HomeBox.");
      expect(wrapper.findComponent(LocationPicker).exists()).toBe(true);
      expect(wrapper.findAll('button').some((b) => b.text() === 'Importer sans emplacement')).toBe(
        true,
      );
      expectCatalogTexts(wrapper, [DATA, ...NAMES]);
    });

    it('the picker does not offer the old choice: a new one must be made before retrying', async () => {
      const wrapper = await mountGone();
      expect(wrapper.findComponent(LocationPicker).props('modelValue')).toBeNull();
      expect(wrapper.find('button.primary').attributes('disabled')).toBeDefined();
    });

    it('new choice → import/retry passes this choice', async () => {
      const wrapper = await mountGone();
      wrapper.findComponent(LocationPicker).vm.$emit('update:modelValue', choice(ATELIER));
      await flushPromises();
      await wrapper.find('button.primary').trigger('click');
      await flushPromises();
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'import/retry',
          pendingId: 'p1',
          location: choice(ATELIER),
        }),
      );
      expect(wrapper.emitted('updated')).toHaveLength(1);
    });

    it('"Importer sans emplacement" → import/retry with location: null', async () => {
      const wrapper = await mountGone();
      await wrapper
        .findAll('button')
        .find((b) => b.text() === 'Importer sans emplacement')!
        .trigger('click');
      await flushPromises();
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'import/retry', location: null }),
      );
    });

    it('list unavailable: import without location remains possible', async () => {
      vi.mocked(send).mockImplementation(
        (msg) =>
          Promise.resolve(
            msg.type === 'location/list' ? fail('LOCATIONS_UNAVAILABLE') : ok(pending()),
          ) as never,
      );
      const wrapper = mount(RecoveryView, { props: { pending: gone(), instance: ONE[0]! } }); // ADAPTED (016)
      await flushPromises();
      expect(wrapper.findComponent(LocationPicker).exists()).toBe(false);
      expect(wrapper.findAll('button').some((b) => b.text() === 'Importer sans emplacement')).toBe(
        true,
      );
    });

    it('reloads the list on every new LOCATION_NOT_FOUND, not only the first', async () => {
      const wrapper = await mountGone();
      const listCalls = () =>
        vi.mocked(send).mock.calls.filter(([m]) => m.type === 'location/list').length;
      expect(listCalls()).toBe(1);
      await wrapper.setProps({ pending: gone() });
      await flushPromises();
      expect(listCalls()).toBe(2);
    });

    it('a failure other than LOCATION_NOT_FOUND does not load the list', async () => {
      vi.mocked(send).mockResolvedValue(ok(undefined) as never);
      mount(RecoveryView, { props: { pending: pending(), instance: ONE[0]! } }); // ADAPTED (016)
      await flushPromises();
      expect(send).not.toHaveBeenCalled();
    });

    it('an ordinary retry does not send a location (choice unchanged)', async () => {
      vi.mocked(send).mockResolvedValue(ok(pending()) as never);
      const plain = pending({ draft: draft({ documents: [detectedDoc] }) });
      const wrapper = mount(RecoveryView, { props: { pending: plain, instance: ONE[0]! } }); // ADAPTED (016)
      await wrapper.find('button.primary').trigger('click');
      await flushPromises();
      const msg = vi.mocked(send).mock.calls[0]![0] as { location?: unknown };
      expect(msg).not.toHaveProperty('location');
    });
  });

  describe('popup App', () => {
    it('passes orderLocationId to import/start', async () => {
      vi.mocked(send).mockImplementation((msg) => {
        if (msg.type === 'config/get') return Promise.resolve(config({ locked: false })) as never;
        if (msg.type === 'session/open') return Promise.resolve(config({ locked: false })) as never;
        if (msg.type === 'import/pending') return Promise.resolve([]) as never;
        if (msg.type === 'import/start') return Promise.resolve(ok([])) as never;
        return Promise.resolve(fail('NOT_AN_ORDER_PAGE')) as never;
      });
      vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue([
        { id: 1, url: 'https://www.amazon.fr/x' },
      ] as never);
      const wrapper = mount(PopupApp);
      await flushPromises();
      // ADAPTED (016, T075): the summary emits its target instance with the payload (shape only).
      wrapper.findComponent(SummaryView).vm.$emit('submit', {
        instanceId: 'inst-a',
        drafts: [draft()],
        manualFiles: [],
        orderLocationId: 'g',
      });
      await flushPromises();
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'import/start', orderLocationId: 'g' }),
      );
    });
  });
});

// ---------------------------------------------------------------------------------------------
// Step B (T062): same rendering in English. The setup-i18n.ts mock serves en.yml after
// `setTestLanguage('en')` (reset to `fr` before each test).
// ---------------------------------------------------------------------------------------------
describe('English rendering: everything comes from en.yml, nothing French (T062)', () => {
  const en = loadCatalog('en');
  const toPattern = (v: string) =>
    new RegExp(`^${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\$\d/g, '.*')}$`, 's');
  // Sizes ("15 MB") are stripped from the text rendered by visibleTexts: those of the catalog are stripped too.
  const enPatterns = Object.values(en)
    .flatMap((v) => [v, clean(v.replace(SIZE, ''))])
    .filter((v) => v.replace(/\$\d/g, '').trim().length >= 1)
    .map(toPattern);
  // French texts that must never appear in `en` (apart from deliberately identical values).
  const frOnlyPatterns = Object.entries(catalog)
    .filter(([key, v]) => !IDENTICAL_OK.includes(key) && v.replace(/\$\d/g, '').trim().length >= 3)
    .map(([, v]) => toPattern(v));
  const ACCENTED = /[À-ÖØ-öø-ÿ]/;

  beforeEach(() => setTestLanguage('en'));

  function expectEnglish(wrapper: VueWrapper, data: string[] = []) {
    const texts = visibleTexts(wrapper, data);
    const unknown = texts.filter(
      (s) =>
        !TECHNICAL_EXAMPLES.has(s) &&
        LETTER.test(s.split(DATA).join('')) &&
        !enPatterns.some((p) => p.test(s)),
    );
    expect(unknown, 'textes visibles absents de en.yml').toEqual([]);
    expect(
      texts.filter((s) => ACCENTED.test(s.split(DATA).join(''))),
      'caractères accentués',
    ).toEqual([]);
    expect(
      texts.filter((s) => frOnlyPatterns.some((p) => p.test(s))),
      'texte français',
    ).toEqual([]);
  }

  it('ErrorBanner: each error code', () => {
    for (const code of ERROR_CODES) expectEnglish(mount(ErrorBanner, { props: { code } }));
  });

  it('InstanceBadge: HTTP warning in English, exactly the catalog value', () => {
    expectEnglish(mount(InstanceBadge, { props: { instance: instanceOf() } }), [DATA]); // ADAPTED (016)
    const wrapper = mount(InstanceBadge, {
      props: { instance: instanceOf({ baseUrl: 'http://192.0.2.10:7745' }) },
    }); // ADAPTED (016)
    const warning = wrapper.find('.http');
    expect(warning.text()).toBe(en['common.httpWarning']);
    expect(warning.attributes('title')).toBe(en['common.httpWarningHint']);
    expect(warning.text()).toBe('Unencrypted HTTP');
    expectEnglish(wrapper, [DATA, 'http://192.0.2.10:7745']);
  });

  it('AppHeader', () => {
    expectEnglish(mount(AppHeader, { props: { subtitle: DATA } }));
  });

  it('FieldEditor: undetected fields, foreign currency and validation errors', () => {
    const wrapper = mount(FieldEditor, {
      props: {
        modelValue: draft({
          name: '',
          currency: 'USD',
          quantity: 0,
          purchaseDate: '2999-01-01',
          purchasePrice: -1,
        }),
        missing: ['name', 'purchasePrice', 'purchaseDate', 'orderNumber', 'purchaseFrom'],
      },
    });
    expectEnglish(wrapper, ['USD']);
    expect(wrapper.text()).toContain(
      'Detected currency: USD. HomeBox will store the amount as is, without conversion.',
    );
  });

  it('DocumentPicker and UnlockView', () => {
    expectEnglish(mount(DocumentPicker, { props: { allowReplace: true } }));
    expectEnglish(mount(UnlockView, { props: { config: config() } }), [DATA]);
  });

  it('ResultView and RecoveryView', () => {
    const running = pending({
      status: 'running',
      error: null,
      steps: { create: 'done', update: 'pending', attachments: {}, photo: 'pending' },
    });
    const done = pending({ id: 'p2', status: 'success', error: null });
    expectEnglish(
      mount(ResultView, {
        props: { pendings: [running, done, pending({ id: 'p3' })], instances: ONE, running: false },
      }), // ADAPTED (016)
      [DATA],
    );
    expect(
      mount(ResultView, { props: { pendings: [], instances: [], running: true } }).text(),
    ).toBe('Import in progress…'); // ADAPTED (016)
    const many = mount(ResultView, {
      props: { pendings: [done, { ...done, id: 'p4' }], instances: ONE, running: false }, // ADAPTED (016)
    });
    expect(many.text()).toContain('2 items added to HomeBox.');
    expectEnglish(many, [DATA]);
    expectEnglish(mount(RecoveryView, { props: { pending: pending(), instance: ONE[0]! } }), [
      DATA,
    ]); // ADAPTED (016)
    expectEnglish(
      mount(RecoveryView, {
        props: { pending: pending({ entityId: null, error: 'CREATE_FAILED' }), instance: null },
      }), // ADAPTED (016)
      [DATA],
    );
  });

  it('SummaryView: purchase detected, "aucune facture" box, then detection impossible', async () => {
    vi.mocked(send).mockResolvedValue(
      ok({
        purchase: { ...purchase([product('a'), product('b')]), documents: [] },
        warnings: ['INVOICE_MISSING'],
      }) as never,
    );
    const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
    await flushPromises();
    expectEnglish(wrapper, [DATA]);
    await wrapper.find('button.primary').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('No invoice will be attached. Create the item anyway?');
    expectEnglish(wrapper, [DATA]);

    vi.mocked(send).mockResolvedValue(fail('NOT_AN_ORDER_PAGE') as never);
    const manual = mount(SummaryView, { props: { tabId: 1, config: config() } });
    await flushPromises();
    const list = MERCHANT_CATALOG.map((e) =>
      e.status === 'testing' ? `${e.displayName} (testing)` : e.displayName,
    ).join(', ');
    expect(list.startsWith('Amazon.fr, Amazon.de (testing), ')).toBe(true);
    expect(manual.text()).toContain(en['summary.supportedStores']!.replace('$1', list));
    expect(manual.text()).toContain(en['summary.reportHint']);
    expectEnglish(manual, [DATA, list]);
  });

  it('popup App and options App', async () => {
    vi.mocked(send).mockResolvedValue({ configured: false } as never);
    const popup = mount(PopupApp);
    await flushPromises();
    expect(popup.text()).toContain('Set up your HomeBox instance to get started.');
    expectEnglish(popup, [DATA]);
    expect(popup.find('footer').text()).toContain('Support');

    // ADAPTED (016, T100): the masked key is the one of the instance (no top-level compatibility field).
    vi.mocked(send).mockResolvedValue(
      config({ instances: [{ ...config().instances![0]!, maskedKey: 'hb_…abcd' }] }) as never,
    );
    const options = mount(OptionsApp);
    await flushPromises();
    expectEnglish(options, [DATA, 'hb_…abcd']);
    expect(options.text()).toContain('Help and project');
  });

  it('options App with two instances and the add form (016, US2, T060)', async () => {
    const two = config({
      instances: [
        {
          id: 'inst-a',
          name: DATA,
          baseUrl: DATA,
          maskedKey: 'hb_••••a1b2',
          lastCheck: null,
          keyState: 'ready',
        },
        {
          id: 'inst-b',
          name: DATA,
          baseUrl: 'https://inventaire.example.org',
          maskedKey: 'hb_••••b2c3',
          lastCheck: null,
          keyState: 'ready',
        },
      ],
    });
    vi.mocked(send).mockResolvedValue(two as never);
    const options = mount(OptionsApp);
    await flushPromises();
    await options
      .findAll('button')
      .find((b) => b.text() === 'Add an instance')!
      .trigger('click');
    await flushPromises();
    expectEnglish(options, [DATA, 'hb_••••a1b2', 'hb_••••b2c3', 'https://inventaire.example.org']);
    expect(options.text()).toContain('HomeBox instances');
    expect(options.text()).toContain('Display name (optional)');
    expect(options.text()).toContain('Up to 50 characters. Empty: the address host.');
  });
});

// ---------------------------------------------------------------------------------------------
// 012: import history, rendered in fr then en; every text comes from the catalog (Q-U24).
// ---------------------------------------------------------------------------------------------
describe('import history: texts from the catalog, in fr and en (012)', () => {
  const ISO = '2026-11-12T10:00:00.000Z';
  const entry = (over: Partial<HistoryEntryView> = {}): HistoryEntryView => ({
    v: 1,
    instanceId: null, // ADAPTED (016): entry not attached to an instance
    id: 'h1',
    importedAt: ISO,
    name: DATA,
    merchantId: 'amazon.fr',
    orderNumber: DATA,
    purchaseDate: '2026-10-22',
    instance: 'https://homebox.example.com',
    entityId: 'e1',
    status: 'complete',
    missing: [],
    reason: null,
    resumable: false,
    ...over,
  });
  const views: Array<[string, HistoryListView]> = [
    [
      'ready',
      {
        state: 'ready',
        enabled: true,
        entries: [
          entry(),
          entry({ id: 'h2' }),
          entry({ id: 'h3', orderNumber: null, merchantId: null, status: 'running' }),
        ],
      },
    ],
    [
      'other instance',
      {
        state: 'ready',
        enabled: true,
        entries: [
          entry({
            instance: 'https://autre.example.com',
            status: 'partial',
            missing: [],
            reason: null,
            interrupted: true,
          }),
        ],
      },
    ],
    ['empty', { state: 'ready', enabled: true, entries: [] }],
    ['disabled', { state: 'ready', enabled: false, entries: [] }],
    ['locked', { state: 'locked', enabled: true, entries: [] }],
    ['unavailable', { state: 'unavailable', enabled: true, entries: [] }],
  ];
  const data = () => [
    DATA,
    'Amazon.fr',
    formatDateTime(ISO),
    formatDate('2026-10-22'),
    'https://autre.example.com',
  ];

  async function render(view: HistoryListView, variant: 'popup' | 'options') {
    vi.mocked(send).mockResolvedValue(ok(view) as never);
    const wrapper = mount(HistoryList, {
      props: { instances: [instanceOf({ baseUrl: 'https://homebox.example.com' })], variant },
    }); // ADAPTED (016)
    await flushPromises();
    return wrapper;
  }

  const en = loadCatalog('en');
  const toPattern = (v: string) =>
    new RegExp(`^${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\$\d/g, '.*')}$`, 's');
  const enPatterns = Object.values(en)
    .filter((v) => v.replace(/\$\d/g, '').trim().length >= 1)
    .map(toPattern);

  it.each(
    views.flatMap(
      ([n, v]) =>
        [
          [n, 'popup', v],
          [n, 'options', v],
        ] as const,
    ),
  )('%s (%s): fr', async (_n, variant, view) => {
    const wrapper = await render(view, variant);
    expect(wrapper.text().length).toBeGreaterThan(0);
    expectCatalogTexts(wrapper, data());
  });

  it.each(
    views.flatMap(
      ([n, v]) =>
        [
          [n, 'popup', v],
          [n, 'options', v],
        ] as const,
    ),
  )('%s (%s): en', async (_n, variant, view) => {
    setTestLanguage('en');
    const wrapper = await render(view, variant);
    const unknown = visibleTexts(wrapper, data()).filter(
      (s) =>
        !TECHNICAL_EXAMPLES.has(s) &&
        LETTER.test(s.split(DATA).join('')) &&
        !enPatterns.some((p) => p.test(s)),
    );
    expect(unknown, 'texts missing from en.yml').toEqual([]);
    expect(wrapper.text()).not.toMatch(/[À-ÖØ-öø-ÿ]/);
  });
});

describe('import history, incomplete imports: texts from the catalog, in fr and en (012, US2)', () => {
  const ISO = '2026-11-12T10:00:00.000Z';
  const entry = (over: Partial<HistoryEntryView>): HistoryEntryView => ({
    v: 1,
    instanceId: null, // ADAPTED (016): entry not attached to an instance
    id: 'h1',
    importedAt: ISO,
    name: DATA,
    merchantId: null,
    orderNumber: null,
    purchaseDate: null,
    instance: 'https://homebox.example.com',
    entityId: 'e1',
    status: 'partial',
    missing: ['details', 'invoice', 'documents', 'photo'],
    reason: 'ATTACHMENT_FAILED',
    resumable: true,
    ...over,
  });
  const view: HistoryListView = {
    state: 'ready',
    enabled: true,
    entries: [
      entry({}),
      entry({ id: 'h2', status: 'failed', entityId: null, missing: [], reason: 'CREATE_FAILED' }),
      entry({ id: 'h3', interrupted: true, reason: null }),
    ],
  };
  const en = loadCatalog('en');
  const toPattern = (v: string) =>
    new RegExp(`^${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\$\d/g, '.*')}$`, 's');
  const enPatterns = Object.values(en)
    .filter((v) => v.replace(/\$\d/g, '').trim().length >= 1)
    .map(toPattern);

  async function render() {
    vi.mocked(send).mockResolvedValue(ok(view) as never);
    const wrapper = mount(HistoryList, {
      props: { instances: [instanceOf({ baseUrl: 'https://homebox.example.com' })] },
    }); // ADAPTED (016)
    await flushPromises();
    return wrapper;
  }

  it('fr', async () => {
    const wrapper = await render();
    expect(wrapper.text()).toContain('Manquant : ');
    expectCatalogTexts(wrapper, [DATA, formatDateTime(ISO)]);
  });

  it('en', async () => {
    setTestLanguage('en');
    const wrapper = await render();
    expect(wrapper.text()).toContain(
      'Missing: purchase details not saved, invoice not sent, documents not sent, photo not sent',
    );
    const unknown = visibleTexts(wrapper, [DATA, formatDateTime(ISO)]).filter(
      (s) =>
        !TECHNICAL_EXAMPLES.has(s) &&
        LETTER.test(s.split(DATA).join('')) &&
        !enPatterns.some((p) => p.test(s)),
    );
    expect(unknown).toEqual([]);
    expect(wrapper.text()).not.toMatch(/[À-ÖØ-öø-ÿ]/);
  });
});

describe('import history, delete / clear / options: texts from the catalog, in fr and en (012, US3)', () => {
  const ISO = '2026-11-12T10:00:00.000Z';
  const view: HistoryListView = {
    state: 'ready',
    enabled: true,
    entries: [
      {
        v: 1,
        instanceId: null, // ADAPTED (016): entry not attached to an instance
        id: 'h1',
        importedAt: ISO,
        name: DATA,
        merchantId: null,
        orderNumber: null,
        purchaseDate: null,
        instance: 'https://homebox.example.com',
        entityId: 'e1',
        status: 'complete',
        missing: [],
        reason: null,
        resumable: false,
      },
    ],
  };
  const en = loadCatalog('en');
  const toPattern = (v: string) =>
    new RegExp(`^${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\$\d/g, '.*')}$`, 's');
  const enPatterns = Object.values(en)
    .filter((v) => v.replace(/\$\d/g, '').trim().length >= 1)
    .map(toPattern);
  const english = (wrapper: VueWrapper) => {
    const unknown = visibleTexts(wrapper, [DATA, formatDateTime(ISO)]).filter(
      (s) =>
        !TECHNICAL_EXAMPLES.has(s) &&
        LETTER.test(s.split(DATA).join('')) &&
        !enPatterns.some((p) => p.test(s)),
    );
    expect(unknown).toEqual([]);
    expect(wrapper.text()).not.toMatch(/[À-ÖØ-öø-ÿ]/);
  };

  async function card() {
    vi.mocked(send).mockResolvedValue(ok(view) as never);
    const wrapper = mount(HistoryCard, {
      props: { instances: [instanceOf({ baseUrl: 'https://homebox.example.com' })] },
      attachTo: document.body,
    }); // ADAPTED (016)
    await flushPromises();
    // Every confirmation block revealed: clear all, then turning off.
    await wrapper.find('button.clear-all').trigger('click');
    await wrapper.find('input[type="checkbox"]').setValue(false);
    await flushPromises();
    return wrapper;
  }

  it('fr', async () => {
    const wrapper = await card();
    expect(wrapper.findAll('[role="group"]').length).toBeGreaterThanOrEqual(1);
    expectCatalogTexts(wrapper, [DATA, formatDateTime(ISO)]);
    wrapper.unmount();
  });

  it('en', async () => {
    setTestLanguage('en');
    const wrapper = await card();
    expect(wrapper.text()).toContain('Keep a local history of my imports');
    english(wrapper);
    wrapper.unmount();
  });

  it('options App, locked with a new key typed: reset warning in both languages', async () => {
    vi.mocked(send).mockImplementation(
      (msg) =>
        (msg.type === 'history/list'
          ? Promise.resolve(ok({ state: 'locked', enabled: true, entries: [] }))
          : Promise.resolve(config({ locked: true, needsPassphrase: false }))) as never,
    );
    const fr = mount(OptionsApp);
    await flushPromises();
    await fr.find('#apiKey').setValue('hb_xxxxxxxx');
    expect(fr.text()).toContain('L’extension est verrouillée');
    // ADAPTED (016, T100): the key placeholder is the masked key of the instance (data), no longer « hb_… ».
    expectCatalogTexts(fr, [DATA, 'hb_••••a1b2']);
    setTestLanguage('en');
    const enApp = mount(OptionsApp);
    await flushPromises();
    await enApp.find('#apiKey').setValue('hb_xxxxxxxx');
    expect(enApp.text()).toContain('The extension is locked: setting a new passphrase now erases');
  });
});

describe('document kinds: texts from the catalog, in fr and en (007, Q-U16, FR-009, FR-012)', () => {
  const en = loadCatalog('en');
  const KINDS = [
    [
      'invoice',
      'Facture',
      'Invoice',
      'avec sa facture',
      'with its invoice',
      'documents.sendFailed.invoice',
    ],
    [
      'manual',
      'Manuel',
      'Manual',
      'avec son manuel',
      'with its manual',
      'documents.sendFailed.manual',
    ],
    [
      'warranty',
      'Garantie',
      'Warranty',
      'avec sa garantie',
      'with its warranty',
      'documents.sendFailed.warranty',
    ],
    [
      'delivery_note',
      'Bon de livraison',
      'Delivery note',
      'avec son bon de livraison',
      'with its delivery note',
      'documents.sendFailed.deliveryNote',
    ],
    [
      'order_document',
      'Bon de commande',
      'Order document',
      'avec son bon de commande',
      'with its order document',
      'documents.sendFailed.orderDocument',
    ],
  ] as const;
  const docOf = (kind: DocumentRef['kind'], id = 'x1', label = 'fichier.pdf'): DocumentRef => ({
    id,
    origin: 'detected',
    kind,
    label,
  });
  const cat = (lang: 'fr' | 'en') => (lang === 'fr' ? catalog : en);

  it.each(KINDS)(
    'ResultView success, one %s: "avec …" in both languages',
    (kind, _f, _e, withFr, withEn) => {
      const p = pending({
        status: 'success',
        error: null,
        draft: draft({ documents: [docOf(kind)] }),
        steps: {
          create: 'done',
          update: 'done',
          attachments: { x1: 'done' },
          photo: 'unavailable',
        },
      });
      const fr = mount(ResultView, { props: { pendings: [p], instances: ONE, running: false } }); // ADAPTED (016)
      expect(fr.text()).toContain(withFr);
      expectCatalogTexts(fr, [DATA]);
      setTestLanguage('en');
      const enW = mount(ResultView, { props: { pendings: [p], instances: ONE, running: false } }); // ADAPTED (016)
      expect(enW.text()).toContain(withEn);
    },
  );

  it('several documents: result.withDocuments', () => {
    const p = pending({
      status: 'success',
      error: null,
      draft: draft({ documents: [docOf('manual', 'a'), docOf('warranty', 'b')] }),
      steps: {
        create: 'done',
        update: 'done',
        attachments: { a: 'done', b: 'done' },
        photo: 'unavailable',
      },
    });
    expect(
      mount(ResultView, { props: { pendings: [p], instances: ONE, running: false } }).text(),
    ).toContain('avec ses documents'); // ADAPTED (016)
  });

  describe.each(['fr', 'en'] as const)('partial import (%s)', (lang) => {
    const partial = pending({
      status: 'partial',
      error: 'ATTACHMENT_FAILED',
      draft: draft({
        documents: [docOf('invoice', 'i1', 'facture.pdf'), docOf('manual', 'm1', 'guide.pdf')],
      }),
      steps: {
        create: 'done',
        update: 'done',
        attachments: { i1: 'done', m1: 'failed' },
        photo: 'unavailable',
      },
    });

    it('lists every document with its kind and state, one failure line per failed document, nothing for the sent invoice', () => {
      setTestLanguage(lang);
      const c = cat(lang);
      const wrapper = mount(ResultView, {
        props: { pendings: [partial], instances: ONE, running: false },
      }); // ADAPTED (016)
      const text = wrapper.text();
      const sub = (key: string, args: string[]) =>
        args.reduce((acc, a, i) => acc.replace(`$${i + 1}`, a), c[key]!);
      expect(text).toContain(
        sub('result.stepDocument', ['facture.pdf', c['documents.invoice']!, c['result.stepDone']!]),
      );
      expect(text).toContain(
        sub('result.stepDocument', ['guide.pdf', c['documents.manual']!, c['result.stepFailed']!]),
      );
      expect(text).toContain(c['documents.sendFailed.manual']);
      expect(text).not.toContain(c['documents.sendFailed.invoice']);
      // The failure is text, in the page order, not only a colour.
      expect(wrapper.find('.doc-failed').text()).toBe(c['documents.sendFailed.manual']);
      if (lang === 'fr') expectCatalogTexts(wrapper, [DATA, 'facture.pdf', 'guide.pdf']);
    });

    it('retry button: "Réessayer l\'envoi des documents" / "Retry the document upload"', () => {
      setTestLanguage(lang);
      const wrapper = mount(RecoveryView, { props: { pending: partial, instance: ONE[0]! } }); // ADAPTED (016)
      expect(wrapper.find('button.primary').text()).toBe(
        lang === 'fr' ? "Réessayer l'envoi des documents" : 'Retry the document upload',
      );
    });
  });

  it.each(KINDS)('failure line for a %s', (kind, _f, _e, _wf, _we, key) => {
    const p = pending({
      draft: draft({ documents: [docOf(kind, 'z1')] }),
      steps: {
        create: 'done',
        update: 'done',
        attachments: { z1: 'failed' },
        photo: 'unavailable',
      },
      error: 'ATTACHMENT_FAILED',
    });
    expect(mount(RecoveryView, { props: { pending: p, instance: ONE[0]! } }).text()).toContain(
      catalog[key]!,
    ); // ADAPTED (016)
  });

  it.each(['fr', 'en'] as const)(
    'fallback line for each id of attachmentFallbacks, in the result and resume screens (%s)',
    (lang) => {
      setTestLanguage(lang);
      const c = cat(lang);
      const docs = [docOf('manual', 'm1', 'guide.pdf'), docOf('warranty', 'w1', 'garantie.pdf')];
      const attachments = { m1: 'done', w1: 'done' } as const;
      const ok1 = pending({
        status: 'success',
        error: null,
        draft: draft({ documents: docs }),
        steps: {
          create: 'done',
          update: 'done',
          attachments: { ...attachments },
          photo: 'unavailable',
        },
        attachmentFallbacks: ['m1', 'w1'],
      });
      const line = (name: string, type: string) =>
        c['documents.storedAsAttachment']!.replace('$1', name).replace('$2', type);
      const result = mount(ResultView, {
        props: { pendings: [ok1], instances: ONE, running: false },
      }); // ADAPTED (016)
      expect(result.text()).toContain(line('guide.pdf', c['documents.manual']!));
      expect(result.text()).toContain(line('garantie.pdf', c['documents.warranty']!));
      const resume = mount(RecoveryView, {
        props: {
          pending: { ...ok1, status: 'partial', error: 'UPDATE_FAILED' },
          instance: ONE[0]!,
        },
      }); // ADAPTED (016)
      expect(resume.text()).toContain(line('guide.pdf', c['documents.manual']!));
      // No fallback: no such line.
      const plain = mount(ResultView, {
        props: {
          pendings: [{ ...ok1, attachmentFallbacks: undefined }],
          instances: ONE,
          running: false,
        },
      }); // ADAPTED (016)
      expect(plain.text()).not.toContain(line('guide.pdf', c['documents.manual']!));
    },
  );

  it('every select of a document kind has an accessible name', async () => {
    vi.mocked(send).mockImplementation(
      (msg) =>
        Promise.resolve(
          msg.type === 'detect/run'
            ? ok({ purchase: purchase([product('a')]), warnings: [] })
            : ok({ locations: [], lastUsedId: null }),
        ) as never,
    );
    const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
    await flushPromises();
    const selects = wrapper.findAll('select');
    expect(selects.length).toBeGreaterThanOrEqual(2);
    for (const s of selects) {
      const labelled =
        s.attributes('aria-label') ||
        (s.attributes('id') && wrapper.find(`label[for="${s.attributes('id')}"]`).exists());
      expect(labelled, 'accessible name').toBeTruthy();
    }
    expectCatalogTexts(wrapper, [DATA]);
  });
});

describe('warranty section texts (011, Q-U19, FR-009)', () => {
  const warranty = {
    origin: 'legal' as const,
    expires: '2028-11-03',
    lifetime: false,
    details: DATA,
    durationMonths: 24,
    edited: false,
  };
  const mountField = (props: Record<string, unknown>) =>
    mount(WarrantyField, {
      props: {
        purchaseDate: '2026-10-22',
        multi: false,
        productName: DATA,
        manualMonths: 24,
        reason: null,
        ...props,
      },
    });

  it('french: a proposed warranty, an edited one and the three empty sections only show catalog texts', () => {
    expectCatalogTexts(mountField({ modelValue: warranty }), [DATA]);
    expectCatalogTexts(
      mountField({ modelValue: { ...warranty, edited: true, expires: '2020-01-01' } }),
      [DATA],
    );
    expectCatalogTexts(
      mountField({ modelValue: { ...warranty, expires: null }, purchaseDate: null }),
      [DATA],
    );
    expectCatalogTexts(
      mountField({ modelValue: { ...warranty, expires: '2026-02-30', details: 'x'.repeat(1001) } }),
      [DATA],
    );
    for (const reason of ['seller', 'country', 'disabled'] as const) {
      expectCatalogTexts(mountField({ modelValue: null, reason }), [DATA]);
    }
    expectCatalogTexts(mountField({ modelValue: warranty, multi: true }), [DATA]);
  });

  it.each(['fr', 'en'] as const)(
    '%s: the default details follow the interface language',
    async (lang) => {
      setTestLanguage(lang);
      const c = loadCatalog(lang);
      vi.mocked(send).mockImplementation(
        (msg) =>
          Promise.resolve(
            msg.type === 'detect/run'
              ? ok({
                  purchase: purchase([{ ...product('a'), seller: found('Amazon') }]),
                  warnings: [],
                })
              : ok({ locations: [], lastUsedId: null }),
          ) as never,
      );
      const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
      await flushPromises();
      const years = c['warranty.duration.other']!.replace('$1', '2');
      const expected = c['warranty.detail.legal']!.replace('$1', years);
      const textarea = wrapper
        .findAll('textarea')
        .find((t) => (t.element as HTMLTextAreaElement).value === expected);
      expect(textarea, expected).toBeTruthy();
      expect(wrapper.text()).toContain(c['warranty.title']!);
      expect(wrapper.text()).toContain(c['warranty.origin.legal']!);
    },
  );
});

describe('warranty options card (011, Q-U19, FR-009)', () => {
  it('french: only catalog texts', async () => {
    const { default: WarrantyCard } = await import('@/ui/options/WarrantyCard.vue');
    const wrapper = mount(WarrantyCard);
    await flushPromises();
    expectCatalogTexts(wrapper, []);
  });

  it('the card sits between the history and the appearance cards of the options page', async () => {
    vi.mocked(send).mockResolvedValue(ok({ configured: false }) as never);
    const wrapper = mount(OptionsApp);
    await flushPromises();
    const titles = wrapper.findAll('section.card').map((c) => c.find('h1, h2').text());
    const index = titles.indexOf(catalog['warranty.settings.title']!);
    expect(index).toBeGreaterThan(0);
    // ADAPTED (014, contracts/ui.md): the « Automatic tags » card is inserted right after the warranty card,
    // then comes « Appearance » as before.
    expect(titles[index + 1]).toBe(catalog['tags.settings.title']);
    // ADAPTED: the « Number on the icon » card is between them.
    expect(titles[index + 2]).toBe(catalog['badge.title']);
    expect(titles[index + 3]).toBe(catalog['options.appearance']);
    expect(wrapper.findAll('section.card')[index - 1]!.text()).toContain(
      catalog['options.historyTitle'] ?? '',
    );
  });
});

describe('automatic lock card: texts from the catalog, in fr and en (013, T022)', () => {
  it.each(['fr', 'en'] as const)(
    '%s: five choices and the "never" explanation in the right language',
    async (lang) => {
      setTestLanguage(lang);
      const c = loadCatalog(lang);
      vi.mocked(send).mockResolvedValue({ v: 1, policy: 'browser-close' } as never);
      const { default: LockCard } = await import('@/ui/options/LockCard.vue');
      const wrapper = mount(LockCard);
      await flushPromises();
      for (const key of ['browserClose', 'idle15m', 'idle1h', 'idle4h', 'everyOpen']) {
        expect(wrapper.text()).toContain(c[`lock.policy.${key}`]!);
      }
      expect(wrapper.text()).toContain(c['lock.settings.whyNoNever']!);
      if (lang === 'fr') expectCatalogTexts(wrapper, []);
      else expect(wrapper.text()).not.toMatch(/[À-ÖØ-öø-ÿ]/);
    },
  );

  it.each(['fr', 'en'] as const)(
    '%s: options.unlockedHint rendered on the options page',
    async (lang) => {
      setTestLanguage(lang);
      const c = loadCatalog(lang);
      vi.mocked(send).mockResolvedValue(config({ locked: false, needsPassphrase: false }) as never);
      const wrapper = mount(OptionsApp);
      await flushPromises();
      expect(wrapper.text()).toContain(c['options.unlockedHint']!);
    },
  );
});

describe('update banner: texts from the catalog, in fr and en (013, T040)', () => {
  it.each(['fr', 'en'] as const)('%s: notice, link and "Update now"', async (lang) => {
    setTestLanguage(lang);
    const c = loadCatalog(lang);
    vi.mocked(send).mockResolvedValue({
      installed: '0.4.0',
      notice: '0.4.0',
      ready: '0.5.0',
      blocked: true,
    } as never);
    const { default: UpdateBanner } = await import('@/ui/components/UpdateBanner.vue');
    const wrapper = mount(UpdateBanner);
    await flushPromises();
    expect(wrapper.text()).toContain(c['update.notice']!.replace('$1', '0.4.0'));
    expect(wrapper.text()).toContain(c['update.notesLink']!);
    expect(wrapper.text()).toContain(c['update.ready']!.replace('$1', '0.5.0'));
    expect(wrapper.text()).toContain(c['update.applyButton']!);
    expect(wrapper.text()).toContain(c['update.blocked']!);
    expect(wrapper.find('a').attributes('aria-label')).toBe(
      c['update.notesAria']!.replace('$1', '0.4.0'),
    );
    if (lang === 'fr') expectCatalogTexts(wrapper, ['0.4.0', '0.5.0']);
    else expect(wrapper.text()).not.toMatch(/[À-ÖØ-öø-ÿ]/);
  });
});

describe('version number: rendered in fr and en (013, T055)', () => {
  it.each(['fr', 'en'] as const)('%s: "Version x" in the popup footer', async (lang) => {
    setTestLanguage(lang);
    const c = loadCatalog(lang);
    vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({ version: '0.4.0' } as never);
    vi.mocked(send).mockResolvedValue({ configured: false } as never);
    const popup = mount(PopupApp);
    await flushPromises();
    expect(popup.get('footer .project-version').text()).toBe(
      c['links.version']!.replace('$1', '0.4.0'),
    );
  });
});

describe('014 automatic tags: texts from the catalog, in fr and en (T029 b)', () => {
  const tagLine = (over: Record<string, unknown> = {}) => ({
    key: 'data',
    name: DATA,
    id: null,
    origin: 'merchant' as const,
    checked: true,
    ...over,
  });

  it.each(['fr', 'en'] as const)(
    '%s: TagPicker (new, not verified, empty, add, errors)',
    async (lang) => {
      setTestLanguage(lang);
      const c = loadCatalog(lang);
      const { default: TagPicker } = await import('@/ui/components/TagPicker.vue');
      const states = ['loading', 'ready', 'unavailable'] as const;
      for (const state of states) {
        const wrapper = mount(TagPicker, {
          props: { lines: [tagLine()], options: [], state, productName: DATA },
        });
        const box = wrapper.get('input[role="combobox"]');
        await box.setValue(DATA);
        expect(wrapper.text()).toContain(c['tags.title']!);
        if (lang === 'fr') expectCatalogTexts(wrapper, [DATA]);
        else expect(wrapper.text().split(DATA).join('')).not.toMatch(/[À-ÖØ-öø-ÿ]/);
      }
      const empty = mount(TagPicker, {
        props: { lines: [], options: [], state: 'ready', productName: DATA },
      });
      expect(empty.text()).toContain(c['tags.none']!);
      await empty.get('input[role="combobox"]').trigger('keydown', { key: 'Enter' });
      expect(empty.get('[role="alert"]').text()).toBe(c['tags.errors.empty']!);
      if (lang === 'fr') expectCatalogTexts(empty, [DATA]);
    },
  );

  it.each(['fr', 'en'] as const)('%s: ResultView, « tags not added » line', (lang) => {
    setTestLanguage(lang);
    const c = loadCatalog(lang);
    const p = pending({
      error: 'TAG_FAILED',
      failedTags: [DATA],
      steps: {
        create: 'done',
        update: 'done',
        attachments: { d1: 'done', m1: 'done' },
        photo: 'unavailable',
        tags: 'failed',
      },
    });
    const wrapper = mount(ResultView, { props: { pendings: [p], instances: ONE, running: false } }); // ADAPTED (016)
    expect(wrapper.text()).toContain(c['result.tagsFailed']!.replace('$1', DATA));
    expect(wrapper.text()).toContain(c['error.TAG_FAILED']!);
    if (lang === 'fr') expectCatalogTexts(wrapper, [DATA]);
  });
});

describe('014 automatic tags card: texts from the catalog, in fr and en (T046)', () => {
  it.each(['fr', 'en'] as const)(
    '%s: TagsCard with rules, errors and confirmation',
    async (lang) => {
      setTestLanguage(lang);
      const c = loadCatalog(lang);
      await fakeBrowser.storage.local.set({
        tagSettings: { v: 1, merchantTag: true, rules: [{ id: 'r1', contains: DATA, tag: DATA }] },
      });
      const { default: TagsCard } = await import('@/ui/options/TagsCard.vue');
      const wrapper = mount(TagsCard);
      await flushPromises();
      expect(wrapper.text()).toContain(c['tags.settings.title']!);
      expect(wrapper.text()).toContain(c['tags.settings.rulesHelp']!);
      await wrapper.get('form.add').trigger('submit');
      await flushPromises();
      expect(wrapper.get('[role="alert"]').text()).toBe(c['tags.settings.errors.containsEmpty']!);
      if (lang === 'fr') expectCatalogTexts(wrapper, [DATA]);
      else expect(wrapper.text().split(DATA).join('')).not.toMatch(/[À-ÖØ-öø-ÿ]/);
      await fakeBrowser.storage.local.clear();
    },
  );
});

describe('015 duplicate check: failure banner on the result screen (FR-013, Q-U4)', () => {
  const FAILED = "La vérification des doublons n'a pas pu être effectuée.";

  function wireApp(opts: { start?: Promise<unknown>; unfinished?: PendingImport[] } = {}) {
    vi.mocked(send).mockImplementation((msg) => {
      if (msg.type === 'config/get' || msg.type === 'session/open')
        return Promise.resolve(config({ locked: false })) as never;
      if (msg.type === 'import/pending') return Promise.resolve(opts.unfinished ?? []) as never;
      if (msg.type === 'import/start') return (opts.start ?? Promise.resolve(ok([]))) as never;
      return Promise.resolve(fail('NOT_AN_ORDER_PAGE')) as never;
    });
    vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue([
      { id: 1, url: 'https://www.amazon.fr/x' },
    ] as never);
  }
  const submitFrom = async (wrapper: VueWrapper, duplicateCheckFailed: boolean) => {
    wrapper.findComponent(SummaryView).vm.$emit('submit', {
      drafts: [draft()],
      manualFiles: [],
      orderLocationId: null,
      duplicateCheckFailed,
    });
    await flushPromises();
  };

  it('shown during the import and with its result when duplicateCheckFailed is true', async () => {
    let release!: (v: unknown) => void;
    wireApp({ start: new Promise((r) => (release = r)) });
    const wrapper = mount(PopupApp);
    await flushPromises();
    await submitFrom(wrapper, true);
    expect(wrapper.text()).toContain(FAILED);
    release(ok([pending({ status: 'success', error: null })]));
    await flushPromises();
    expect(wrapper.text()).toContain(FAILED);
    expectCatalogTexts(wrapper, [DATA]);
  });

  it('absent when duplicateCheckFailed is false', async () => {
    wireApp();
    const wrapper = mount(PopupApp);
    await flushPromises();
    await submitFrom(wrapper, false);
    expect(wrapper.findComponent(ResultView).exists()).toBe(true);
    expect(wrapper.text()).not.toContain(FAILED);
  });

  it('absent on a result screen opened by a resume (no submit)', async () => {
    wireApp({ unfinished: [pending()] });
    const wrapper = mount(PopupApp);
    await flushPromises();
    expect(wrapper.findComponent(ResultView).exists()).toBe(true);
    expect(wrapper.text()).not.toContain(FAILED);
  });

  it('back to the summary then a new import without failure → no banner', async () => {
    wireApp({ start: Promise.resolve(ok([pending()])) });
    const wrapper = mount(PopupApp);
    await flushPromises();
    await submitFrom(wrapper, true);
    expect(wrapper.text()).toContain(FAILED);
    wrapper.findComponent(ResultView).vm.$emit('abandoned', 'p1');
    await flushPromises();
    expect(wrapper.findComponent(SummaryView).exists()).toBe(true);
    expect(wrapper.text()).not.toContain(FAILED);
    await submitFrom(wrapper, false);
    expect(wrapper.text()).not.toContain(FAILED);
  });
});

describe('015 duplicate dialog: texts from the catalog, in fr and en (US1-8, FR-019)', () => {
  const en = loadCatalog('en');
  const mountDialog = async () => {
    vi.mocked(send).mockImplementation((msg) => {
      if (msg.type === 'detect/run')
        return Promise.resolve(
          ok({ purchase: purchase([product('a'), product('b')]), warnings: [] }),
        ) as never;
      if (msg.type === 'tag/list') return Promise.resolve(ok({ tags: [] })) as never;
      if (msg.type === 'location/list')
        return Promise.resolve(ok({ locations: [], lastUsedId: null })) as never;
      if (msg.type === 'duplicate/check') {
        // First product: one similar item and more; second product: not checked.
        const first =
          vi.mocked(send).mock.calls.filter(([m]) => m.type === 'duplicate/check').length === 1;
        return Promise.resolve(
          first
            ? ok({
                matches: [],
                similar: [{ id: 's1', name: DATA, url: DATA }],
                moreSimilar: true,
                incomplete: false,
              })
            : fail('DUPLICATE_CHECK_FAILED'),
        ) as never;
      }
      return Promise.resolve(ok(undefined)) as never;
    });
    const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
    await flushPromises();
    await wrapper.find('.footer button.primary').trigger('click');
    await flushPromises();
    return wrapper;
  };
  const KEYS = ['help', 'similarTitle', 'similarHelp', 'moreSimilar', 'unchecked'].map(
    (k) => `duplicates.${k}`,
  );

  it('fr: every visible text comes from fr.yml', async () => {
    const wrapper = await mountDialog();
    const d = wrapper.find('[role="alertdialog"]');
    expect(d.exists()).toBe(true);
    for (const key of KEYS) expect(d.text()).toContain(catalog[key]);
    expect(d.text()).not.toContain('duplicates.');
    expectCatalogTexts(wrapper, [DATA]);
  });

  it('en: the five labels come from en.yml', async () => {
    setTestLanguage('en');
    const wrapper = await mountDialog();
    const d = wrapper.find('[role="alertdialog"]');
    for (const key of KEYS) expect(d.text()).toContain(en[key]);
    expect(d.text()).not.toContain('duplicates.');
    expect(d.text()).toContain('Similar items');
  });
});

describe('015 duplicate dialog: certain duplicate and similar items, in fr and en (US3, FR-006, FR-019)', () => {
  const en = loadCatalog('en');
  const mountBoth = async () => {
    vi.mocked(send).mockImplementation((msg) => {
      if (msg.type === 'detect/run')
        return Promise.resolve(ok({ purchase: purchase([product('a')]), warnings: [] })) as never;
      if (msg.type === 'tag/list') return Promise.resolve(ok({ tags: [] })) as never;
      if (msg.type === 'location/list')
        return Promise.resolve(ok({ locations: [], lastUsedId: null })) as never;
      if (msg.type === 'duplicate/check') {
        return Promise.resolve(
          ok({
            matches: [{ id: 'x', name: DATA, url: DATA }],
            similar: [{ id: 's1', name: DATA, url: DATA }],
            moreSimilar: false,
            incomplete: false,
          }),
        ) as never;
      }
      return Promise.resolve(ok(undefined)) as never;
    });
    const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
    await flushPromises();
    await wrapper.find('.footer button.primary').trigger('click');
    await flushPromises();
    return wrapper;
  };
  const headings = (w: VueWrapper) =>
    w
      .find('[role="alertdialog"]')
      .findAll('h4')
      .map((h) => h.text());

  it('fr: "Doublon sûr" then "Ressemblances", translated explanations, no raw key', async () => {
    const wrapper = await mountBoth();
    expect(headings(wrapper)).toEqual(['Doublon sûr', 'Ressemblances']);
    const text = wrapper.find('[role="alertdialog"]').text();
    expect(text).toContain(catalog['duplicates.safeHelp']);
    expect(text).toContain(catalog['duplicates.similarHelp']);
    expect(text).not.toContain('duplicates.');
    expectCatalogTexts(wrapper, [DATA]);
  });

  it('en: "Certain duplicate" then "Similar items", translated explanations, no raw key', async () => {
    setTestLanguage('en');
    const wrapper = await mountBoth();
    expect(headings(wrapper)).toEqual(['Certain duplicate', 'Similar items']);
    const text = wrapper.find('[role="alertdialog"]').text();
    expect(text).toContain(en['duplicates.safeHelp']);
    expect(text).toContain(en['duplicates.similarHelp']);
    expect(text).not.toContain('duplicates.');
  });
});

describe('instances in the options: texts from fr.yml (016, US2, T060)', () => {
  it('two instances, add form open, limit reached: every text comes from the catalog', async () => {
    const ten = Array.from({ length: 10 }, (_, i) => ({
      id: `i${i}`,
      name: DATA,
      baseUrl: `https://h${i}.example.com`,
      maskedKey: 'hb_••••a1b2',
      lastCheck: null,
      keyState: 'ready' as const,
    }));
    vi.mocked(send).mockResolvedValue(config({ instances: ten, maxInstances: 10 }) as never);
    const wrapper = mount(OptionsApp);
    await flushPromises();
    expectCatalogTexts(wrapper, [DATA, 'hb_••••a1b2', ...ten.map((i) => i.baseUrl)]);
    expect(wrapper.text()).toContain('Instances HomeBox');
    expect(wrapper.text()).toContain('Vous pouvez configurer jusqu’à 10 instances.');

    vi.mocked(send).mockResolvedValue(config() as never);
    const one = mount(OptionsApp);
    await flushPromises();
    await one
      .findAll('button')
      .find((b) => b.text() === 'Ajouter une instance')!
      .trigger('click');
    await flushPromises();
    expectCatalogTexts(one, [DATA, 'hb_••••a1b2']);
    expect(one.text()).toContain('Nom d’affichage (facultatif)');
  });
});

describe('instance picker of the summary: texts from the catalog, in fr and en (016, US3, T072)', () => {
  const two = () =>
    config({
      instances: [
        instanceOf({ id: 'inst-a', name: DATA }),
        instanceOf({
          id: 'inst-b',
          name: DATA,
          baseUrl: 'https://inventaire.example.org',
          lastCheck: null,
        }),
      ],
      defaultInstanceId: 'inst-a',
    });
  const serveSummary = () =>
    vi.mocked(send).mockImplementation(((msg: { type: string }) => {
      if (msg.type === 'detect/run') return Promise.resolve(fail('NOT_AN_ORDER_PAGE'));
      if (msg.type === 'tag/list') return Promise.resolve(ok({ tags: [] }));
      return Promise.resolve(ok({ locations: [], lastUsedId: null }));
    }) as never);

  it.each(['fr', 'en'] as const)(
    '%s: label, options and announcement in the language of the interface',
    async (lang) => {
      setTestLanguage(lang);
      const c = loadCatalog(lang);
      serveSummary();
      const wrapper = mount(SummaryView, {
        props: { tabId: 1, config: two() },
        attachTo: document.body,
      });
      await flushPromises();
      expect(wrapper.get('label[for="instance-target"]').text()).toBe(c['summary.instanceTarget']);
      await wrapper.get('select#instance-target').setValue('inst-b');
      await flushPromises();
      expect(wrapper.get('[aria-live="polite"]').text()).toBe(
        c['summary.instanceLoaded']!.replace('$1', DATA),
      );
      if (lang === 'fr')
        expectCatalogTexts(wrapper, [
          DATA,
          'https://inventaire.example.org',
          'inventaire.example.org',
        ]);
      wrapper.unmount();
    },
  );
});

describe('018: templates in the summary, in French then in English (T042, FR-035)', () => {
  const two = {
    templates: [
      { id: 'tpl-2', name: 'Jeu', description: '' },
      { id: 'tpl-1', name: 'Livre', description: '' },
    ],
    defaultTemplate: null,
    defaultState: 'none',
  };
  const detail = {
    id: 'tpl-1',
    name: 'Livre',
    fingerprint: 'a'.repeat(64),
    description: '',
    quantity: null,
    insured: false,
    manufacturer: '',
    modelNumber: '',
    lifetimeWarranty: false,
    warrantyDetails: '',
    locationId: null,
    tags: [],
    fields: [],
  };
  const mountWithTemplates = async () => {
    vi.mocked(send).mockImplementation((msg) => {
      if (msg.type === 'detect/run')
        return Promise.resolve(ok({ purchase: purchase([product('a')]), warnings: [] })) as never;
      if (msg.type === 'template/list') return Promise.resolve(ok(two)) as never;
      if (msg.type === 'template/get') return Promise.resolve(ok({ template: detail })) as never;
      if (msg.type === 'tag/list') return Promise.resolve(ok({ tags: [] })) as never;
      return Promise.resolve(ok({ locations: [], lastUsedId: null })) as never;
    });
    const wrapper = mount(SummaryView, { props: { tabId: 1, config: config() } });
    await flushPromises();
    wrapper.findComponent({ name: 'TemplatePicker' }).vm.$emit('update:modelValue', 'tpl-1');
    await flushPromises();
    return wrapper;
  };

  it.each([
    [
      'fr',
      'Modèle',
      'Aucun',
      "Un emplacement est nécessaire pour créer un objet à partir d'un modèle.",
    ],
    ['en', 'Template', 'None', 'A location is required to create an item from a template.'],
  ] as const)(
    '%s: label, « None » option and the location-required alert',
    async (lang, label, none, required) => {
      setTestLanguage(lang);
      const wrapper = await mountWithTemplates();
      const picker = wrapper.find('.template-picker');
      expect(picker.find('label').text()).toBe(label);
      expect(picker.find('option').text()).toBe(none);
      expect(wrapper.findAll('[role="alert"]').some((a) => a.text() === required)).toBe(true);
    },
  );
});
