import { fail, ok } from '@/shared/errors';
import { sendToTab } from '@/shared/messages';
import type { DetectedPurchase } from '@/shared/types';
import { AMAZON_SCRIPT, detect, registerDetectHandlers } from '@/background/detect';
import { dispatch } from '@/background/router';
import { browser } from '@/platform';
import { MERCHANTS } from '@/content/merchants/registry';

const tab = { url: '' };
const executeScript = vi.fn(async (opts: unknown) => {
  void opts;
  return [];
});

vi.mock('@/platform', () => ({
  browser: {
    tabs: { get: vi.fn(async () => tab) },
    scripting: { executeScript: (opts: unknown) => executeScript(opts) },
    runtime: {
      id: 'ext',
      getURL: () => 'chrome-extension://ext/',
      onMessage: { addListener: vi.fn() },
    },
  },
}));
vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  sendToTab: vi.fn(),
}));

const found = <T>(value: T) => ({ value, selector: 'x' });
const purchase = (documents: DetectedPurchase['documents']): DetectedPurchase => ({
  source: 'amazon.com',
  pageUrl: 'https://www.amazon.com/your-orders/order-details',
  orderNumber: found('999-0000000-0000021'),
  orderDate: found('2026-11-09'),
  seller: found('Vendeur Fictif'),
  products: [
    {
      key: 'B00FAKE001',
      name: found('Produit fictif 1'),
      unitPrice: found(1111.11),
      currency: found('USD'),
      quantity: found(1),
      imageUrl: { value: null, reason: 'not_found' },
    },
  ],
  documents,
});

beforeEach(() => {
  executeScript.mockClear();
  vi.mocked(sendToTab).mockReset();
});

describe('detect: one script for the 8 stores (006, FR-001, FR-010)', () => {
  it('the injected script is /content-scripts/amazon.js', () => {
    expect(AMAZON_SCRIPT).toBe('/content-scripts/amazon.js');
  });

  it.each([
    'https://www.amazon.fr/your-orders/order-details',
    'https://www.amazon.de/your-orders/order-details',
    'https://www.amazon.com.be/your-orders/order-details',
    'https://www.amazon.com/your-orders/order-details',
  ])('%s: script injected, then amazon/extract', async (url) => {
    tab.url = url;
    vi.mocked(sendToTab).mockResolvedValue(ok(purchase([])) as never);
    expect((await detect(1)).ok).toBe(true);
    expect(executeScript).toHaveBeenCalledWith({
      target: { tabId: 1 },
      files: ['/content-scripts/amazon.js'],
    });
  });

  it.each(['http://www.amazon.de/x', 'chrome://extensions/'])(
    '%s: NOT_AN_ORDER_PAGE without injection',
    async (url) => {
      tab.url = url;
      expect(await detect(1)).toEqual(fail('NOT_AN_ORDER_PAGE'));
      expect(executeScript).not.toHaveBeenCalled();
    },
  );

  // ADAPTED (184): an https host without a merchant module is now read by the generic extractor (same script); it is
  // never an Amazon store, and a page that gives nothing stays NOT_AN_ORDER_PAGE.
  it.each([
    'https://www.amazon.ca/your-orders/order-details',
    'https://www.amazon.com.evil.example/x',
  ])('%s: no Amazon store, NOT_AN_ORDER_PAGE when the page gives nothing', async (url) => {
    tab.url = url;
    expect(MERCHANTS.some((m) => m.matchesUrl(new URL(url)))).toBe(false);
    vi.mocked(sendToTab).mockResolvedValue(fail('NOT_AN_ORDER_PAGE') as never);
    expect(await detect(1)).toEqual(fail('NOT_AN_ORDER_PAGE'));
  });

  it('Amazon.com without PDF: INVOICE_MISSING warning, the import stays possible (US2)', async () => {
    tab.url = 'https://www.amazon.com/your-orders/order-details';
    vi.mocked(sendToTab).mockResolvedValue(ok(purchase([])) as never);
    const r = await detect(1);
    expect(r.ok && r.value.warnings).toEqual(['INVOICE_MISSING']);
  });
});

describe('detect: INVOICE_MISSING with delivery notes (007, Q-U12, R2.5)', () => {
  const doc = (kind: 'invoice' | 'delivery_note', i: number) => ({
    id: `detected-${i}`,
    origin: 'detected' as const,
    kind,
    label: `${kind}-${i}.pdf`,
    url: 'https://www.amazon.com/doc.pdf',
  });
  const warningsFor = async (documents: DetectedPurchase['documents']) => {
    tab.url = 'https://www.amazon.com/your-orders/order-details';
    vi.mocked(sendToTab).mockResolvedValue(ok(purchase(documents)) as never);
    const r = await detect(1);
    return r.ok ? r.value.warnings : [];
  };

  it('only a delivery note → INVOICE_MISSING', async () => {
    expect(await warningsFor([doc('delivery_note', 0)])).toContain('INVOICE_MISSING');
  });
  it('an invoice alone, or with a delivery note → no INVOICE_MISSING', async () => {
    expect(await warningsFor([doc('invoice', 0)])).not.toContain('INVOICE_MISSING');
    expect(await warningsFor([doc('invoice', 0), doc('delivery_note', 1)])).not.toContain(
      'INVOICE_MISSING',
    );
  });
  it('no document → INVOICE_MISSING, as today', async () => {
    expect(await warningsFor([])).toContain('INVOICE_MISSING');
  });
});

describe('detect: PRODUCT_NOT_FOUND banner (issue #184)', () => {
  const noProduct = (source: DetectedPurchase['source'], url: string): DetectedPurchase => ({
    ...purchase([]),
    source,
    pageUrl: url,
    products: [],
  });
  it('Amazon without a product keeps the banner; the generic source does not repeat the notice of the popup', async () => {
    tab.url = 'https://www.amazon.com/your-orders/order-details';
    vi.mocked(sendToTab).mockResolvedValue(ok(noProduct('amazon.com', tab.url)) as never);
    const amazon = await detect(1);
    expect(amazon.ok && amazon.value.warnings).toContain('PRODUCT_NOT_FOUND');

    tab.url = 'https://secure.shop.example.com/orders/1';
    vi.mocked(sendToTab).mockResolvedValue(ok(noProduct('generic', tab.url)) as never);
    const generic = await detect(1);
    expect(generic.ok && generic.value.warnings).not.toContain('PRODUCT_NOT_FOUND');
  });
});

describe('detect: failures are all NOT_AN_ORDER_PAGE', () => {
  const ORDER_PAGE = 'https://www.amazon.fr/your-orders/order-details';

  it.each([
    ['the tab is gone', () => vi.mocked(browser.tabs.get).mockRejectedValueOnce(new Error('gone'))],
    [
      'the tab has no address',
      () => vi.mocked(browser.tabs.get).mockResolvedValueOnce({} as never),
    ],
  ])('%s: nothing is injected', async (_label, arrange) => {
    arrange();
    expect(await detect(1)).toEqual(fail('NOT_AN_ORDER_PAGE'));
    expect(executeScript).not.toHaveBeenCalled();
  });

  it('the script cannot be injected: nothing is asked to the tab', async () => {
    tab.url = ORDER_PAGE;
    executeScript.mockRejectedValueOnce(new Error('no access'));
    expect(await detect(1)).toEqual(fail('NOT_AN_ORDER_PAGE'));
    expect(sendToTab).not.toHaveBeenCalled();
  });

  it.each([
    ['the tab does not answer', () => vi.mocked(sendToTab).mockRejectedValue(new Error('closed'))],
    ['the answer is empty', () => vi.mocked(sendToTab).mockResolvedValue(undefined as never)],
  ])('%s', async (_label, arrange) => {
    tab.url = ORDER_PAGE;
    arrange();
    expect(await detect(1)).toEqual(fail('NOT_AN_ORDER_PAGE'));
  });

  it('detect/run answers the detection of the tab of the message', async () => {
    tab.url = ORDER_PAGE;
    vi.mocked(sendToTab).mockResolvedValue(ok(purchase([])) as never);
    registerDetectHandlers();
    const res = await dispatch(
      { type: 'detect/run', tabId: 7 },
      { id: 'ext', url: 'chrome-extension://ext/popup.html' },
    );
    expect(res).toMatchObject({ ok: true, value: { warnings: ['INVOICE_MISSING'] } });
    expect(sendToTab).toHaveBeenCalledWith(7, { type: 'amazon/extract' });
  });

  const askNumbers = () => {
    registerDetectHandlers();
    return dispatch(
      { type: 'detect/numbers', tabId: 7 },
      { id: 'ext', url: 'chrome-extension://ext/popup.html' },
    );
  };

  it('detect/numbers answers the order numbers of the tab, after the same injection (#260)', async () => {
    tab.url = ORDER_PAGE;
    vi.mocked(sendToTab).mockResolvedValue(ok(['999-0000000-0000021']) as never);
    expect(await askNumbers()).toEqual(ok(['999-0000000-0000021']));
    expect(executeScript).toHaveBeenCalledTimes(1);
    expect(sendToTab).toHaveBeenCalledWith(7, { type: 'amazon/numbers' });
  });

  it.each([
    [
      'the script cannot be injected',
      () => executeScript.mockRejectedValueOnce(new Error('no access')),
    ],
    ['the tab does not answer', () => vi.mocked(sendToTab).mockRejectedValue(new Error('closed'))],
    ['the answer is empty', () => vi.mocked(sendToTab).mockResolvedValue(undefined as never)],
  ])('detect/numbers, %s: refused', async (_label, arrange) => {
    tab.url = ORDER_PAGE;
    arrange();
    expect(await askNumbers()).toEqual(fail('NOT_AN_ORDER_PAGE'));
  });
});
