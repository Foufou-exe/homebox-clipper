import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { AMAZON_STORES } from '@/content/merchants/amazon/stores';
import { createDeclaredExtractor } from '@/content/merchants/declarative';
import { DECLARED_MERCHANTS, type DeclaredMerchant } from '@/content/merchants/declared';
import { extractPage } from '@/content/merchants/extract-all';
import { merchantFor } from '@/content/merchants/registry';
import type { DetectedPurchase } from '@/shared/types';
import { loadFixture } from './fixtures';

const ROOT = resolve(__dirname, '../..');

const text = (v: unknown) => typeof v === 'string' && v.trim() !== '';
const matching = (pattern: RegExp) => (v: unknown) => typeof v === 'string' && pattern.test(v);
const texts = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every(text);
const oneOf =
  (...allowed: string[]) =>
  (v: unknown) =>
    allowed.includes(v as string);
const optional = (check: (v: unknown) => boolean) => (v: unknown) => v === undefined || check(v);
const selector = (v: unknown) => {
  try {
    document.querySelector(v as string);
    return text(v);
  } catch {
    return false;
  }
};
const selectors = (v: unknown) => texts(v) && (v as string[]).every(selector);

const FIELDS: Record<string, (v: unknown) => boolean> = {
  id: matching(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/),
  displayName: text,
  origin: matching(/^https:\/\/[a-z0-9.-]+$/),
  status: oneOf('supported', 'testing'),
  defaultCurrency: oneOf('EUR', 'GBP', 'USD'),
  country: matching(/^[A-Z]{2}$/),
  ownSellers: (v) => v === 'any' || texts(v),
  tagName: text,
  seenIn: (v) =>
    matching(/^tests\/fixtures\/[a-z0-9-]+\/real-[a-z0-9-]+\.html$/)(v) &&
    existsSync(resolve(ROOT, v as string)),
  seenAt: matching(/^https:\/\/[^?#]+$/),
  orderPaths: (v) => texts(v) && (v as string[]).every(matching(/^\/.*[^/]$/)),
  language: oneOf('fr', 'en', 'de', 'es', 'it', 'nl'),
  orderNumberLabel: optional(text),
  imageHosts: (v) => Array.isArray(v) && v.every(matching(/^[a-z0-9.-]+$/)),
  imageQuery: optional(matching(/^[^?\s]\S*$/)),
  selectors: (v) => typeof v === 'object' && v !== null,
};
const SELECTORS: Record<string, (v: unknown) => boolean> = {
  order: selector,
  orderNumber: selectors,
  orderDate: selectors,
  total: selectors,
  product: selector,
  productName: selectors,
  productPrice: selectors,
  productImage: optional(selectors),
  invoiceLink: optional(selectors),
};

/** Names of the wrong, missing or unknown fields. */
function problems(value: object, checks: typeof FIELDS): string[] {
  const read = value as Record<string, unknown>;
  return [
    ...Object.keys(read).filter((key) => !(key in checks)),
    ...Object.keys(checks).filter((key) => !checks[key]!(read[key])),
  ];
}
const problemsOf = (shop: DeclaredMerchant) => [
  ...problems(shop, FIELDS),
  ...problems(shop.selectors, SELECTORS),
];

describe('files of src/content/merchants/declared', () => {
  it('are all in the list of index.ts, with an identifier of their own', () => {
    const files = readdirSync(resolve(ROOT, 'src/content/merchants/declared')).filter((f) =>
      f.endsWith('.json'),
    );
    expect(DECLARED_MERCHANTS).toHaveLength(files.length);
    const ids = [...AMAZON_STORES, ...DECLARED_MERCHANTS].map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(['', 'fr/'])('the example of the %sguide is the file of Boulanger', (lang) => {
    const read = (file: string) => readFileSync(resolve(ROOT, file), 'utf8');
    expect(read(`docs/site/src/content/docs/${lang}contributing/adding-a-merchant.md`)).toContain(
      read('src/content/merchants/declared/boulanger.json'),
    );
  });

  describe.each(DECLARED_MERCHANTS.map((shop) => [shop.id, shop] as const))('%s', (_id, shop) => {
    it('has every field, valid, and no unknown one', () => {
      expect(problemsOf(shop)).toEqual([]);
    });

    it('reads the number, date, total, product name and price of the page it names', () => {
      const { doc, url } = loadFixture(
        basename(shop.seenIn),
        shop.seenAt,
        basename(dirname(shop.seenIn)),
      );
      const extractor = merchantFor(url)!;
      expect([extractor.id, extractor.isOrderPage(doc, url)]).toEqual([shop.id, true]);
      const { orderNumber, orderDate, total, products } = extractor.extract(doc, url);
      expect(
        [orderNumber, orderDate, total, products[0]?.name, products[0]?.unitPrice].map(
          (f) => f?.value ?? null,
        ),
      ).not.toContain(null);
    });
  });

  it('a typing mistake is reported by the name of the field', () => {
    const [shop] = DECLARED_MERCHANTS;
    const { orderDate, ...rest } = shop!.selectors;
    const wrong = {
      ...shop!,
      langage: 'fr',
      status: 'ok',
      country: ['US'],
      imageQuery: ' ',
      selectors: { ...rest, orderdate: orderDate, product: 'div[' },
    };
    expect(problemsOf(wrong as unknown as DeclaredMerchant)).toEqual([
      'langage',
      'status',
      'country',
      'imageQuery',
      'orderdate',
      'orderDate',
      'product',
    ]);
  });
});

/** What Boulanger does not use, on a fictional shop: no real page proves these fields yet. */
describe('fields without a real page', () => {
  const SHOP = {
    ...DECLARED_MERCHANTS[0]!,
    origin: 'https://www.shop.example',
    orderPaths: ['/orders'],
    language: 'en',
    country: 'US',
    orderNumberLabel: 'Order (no.)',
    imageHosts: ['img.shop.example'],
    imageQuery: undefined,
    selectors: {
      order: '.order',
      orderNumber: ['.number'],
      orderDate: ['.date'],
      total: ['.total'],
      product: '.product',
      productName: ['.name'],
      productPrice: ['.price'],
      productImage: ['img'],
      invoiceLink: ['a.invoice', 'a[href$=".pdf"]'],
    },
  } as DeclaredMerchant;
  const shop = createDeclaredExtractor(SHOP);
  const url = new URL('https://www.shop.example/orders/list?page=1');

  const order = (n: number, links: string) => `<div class="order">
    <p class="number">Order (no.) AB-0000${n}</p><p class="date">03/15/2024</p><p class="total">$1,299.99</p>
    <div class="product"><p class="name">Fictional ${n}</p><p class="price">$9.50</p><img src="https://img.shop.example/${n}.jpg?w=80"></div>
    ${links}</div>`;
  const page = (html: string) => new DOMParser().parseFromString(html, 'text/html');
  const urls = (p: DetectedPurchase) => p.documents.map((d) => d.url);

  it('gives each order its own invoices, same origin only, without duplicates', async () => {
    const doc = page(
      order(
        1,
        '<a class="invoice" href="/invoice/1.pdf">Invoice</a><a class="invoice" href="#">Menu</a>',
      ) +
        order(
          2,
          '<a class="invoice" href="/invoice/2">Invoice</a><a href="https://evil.example/2.pdf">PDF</a><a class="invoice" href="http://[">x</a>',
        ),
    );
    const found = (await extractPage(shop, doc, url, fetch)) as DetectedPurchase[];
    expect(found.map(urls)).toEqual([
      ['https://www.shop.example/invoice/1.pdf'],
      ['https://www.shop.example/invoice/2'],
    ]);
    expect(found[1]!.documents[0]).toMatchObject({
      kind: 'invoice',
      label: 'facture-shop.example-AB-00002.pdf',
    });
  });

  it('keeps the invoice of a page with a single order', async () => {
    const found = (await extractPage(
      shop,
      page(order(1, '<a class="invoice" href="/invoice/1">Invoice</a>')),
      url,
      fetch,
    )) as DetectedPurchase;
    expect(urls(found)).toEqual(['https://www.shop.example/invoice/1']);
  });

  it('reads the date and amounts in the format of the shop, and keeps the photo address without imageQuery', () => {
    const found = shop.extract(page(order(1, '')), url);
    expect([found.orderNumber.value, found.orderDate.value, found.total?.value?.amount]).toEqual([
      'AB-00001',
      '2024-03-15',
      1299.99,
    ]);
    expect(found.products[0]?.imageUrl.value).toBe('https://img.shop.example/1.jpg?w=80');
  });

  it.each([
    ['USD', 'USD'],
    ['EUR', '$'],
  ] as const)('a bare « $ » on a shop in %s is read as %s, price and total (#249)', (own, read) => {
    const inOwn = createDeclaredExtractor({ ...SHOP, defaultCurrency: own });
    const found = inOwn.extract(page(order(1, '')), url);
    expect([found.products[0]?.currency.value, found.total?.value?.currency]).toEqual([read, read]);
  });

  it('a shop without number label nor photo selector: bare number, no photo', () => {
    const plain = createDeclaredExtractor({
      ...SHOP,
      orderNumberLabel: undefined,
      selectors: { ...SHOP.selectors, productImage: undefined },
    });
    const found = plain.extract(
      page(order(1, '').replace('Order (no.) AB-00001', 'AB-00001')),
      url,
    );
    expect(found.orderNumber.value).toBe('AB-00001');
    expect(found.products[0]?.imageUrl).toEqual({ value: null, reason: 'not_found' });
  });

  it('an empty name or an unexpected order number is flagged, never kept', () => {
    const found = shop.extract(
      page(order(1, '').replace('Fictional 1', ' ').replace('AB-00001', 'ab')),
      url,
    );
    expect(found.orderNumber).toEqual({ value: null, reason: 'unparsable' });
    expect(found.products[0]?.name).toEqual({ value: null, reason: 'unparsable' });
  });
});
