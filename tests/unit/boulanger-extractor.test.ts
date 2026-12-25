import { storeForPageUrl } from '@/content/merchants/catalog';
import { extractPage } from '@/content/merchants/extract-all';
import { merchantFor } from '@/content/merchants/registry';
import type { EntityOut } from '@/background/homebox/types';
import type { DetectedPurchase } from '@/shared/types';
import { purchaseBase } from '@/background/import/steps/update';
import { draftFrom, missingFields } from '@/ui/popup/drafts';
import { loadFixture } from './fixtures';

const LIST_URL = 'https://www.boulanger.com/account/my-orders/finished/';
const { doc, url } = loadFixture('real-orders-list.html', LIST_URL, 'boulanger');
const boulanger = merchantFor(url)!;

/** The page with only its first order, edited by `edit`. */
function oneOrder(edit: (order: Element) => void = () => {}): Document {
  const page = loadFixture('real-orders-list.html', LIST_URL, 'boulanger').doc;
  const [first, second] = Array.from(page.querySelectorAll('article.order'));
  second!.remove();
  edit(first!);
  return page;
}

const summary = (p: DetectedPurchase) => ({
  number: p.orderNumber.value,
  date: p.orderDate.value,
  total: p.total?.value,
  products: p.products.map((x) => [
    x.name.value,
    x.unitPrice.value,
    x.currency.value,
    x.quantity.value,
  ]),
});

describe('Boulanger: page selection', () => {
  it('takes the orders pages only, and leaves the rest of the shop to the generic extractor', () => {
    expect(boulanger.id).toBe('boulanger.com');
    expect(merchantFor(new URL('https://www.boulanger.com/account/my-orders'))?.id).toBe(
      'boulanger.com',
    );
    for (const other of ['/ref/0000001', '/account/my-orders-help', '/']) {
      expect(merchantFor(new URL(other, LIST_URL))?.id).toBe('generic');
    }
    expect(
      merchantFor(new URL('https://www.boulanger.com.evil.example/account/my-orders/'))?.id,
    ).toBe('generic');
  });

  it('needs at least one order on the page', () => {
    expect(boulanger.isOrderPage(doc, url)).toBe(true);
    const empty = oneOrder((order) => order.remove());
    expect(boulanger.isOrderPage(empty, url)).toBe(false);
    expect(boulanger.extract(empty, url).products).toEqual([]);
  });

  it('is in the catalogue: EUR, French warranty, no seller assumed', () => {
    expect(storeForPageUrl(LIST_URL)).toMatchObject({
      id: 'boulanger.com',
      status: 'testing',
      defaultCurrency: 'EUR',
      country: 'FR',
    });
    expect(boulanger.extract(doc, url).seller.value).toBeNull();
  });
});

describe('Boulanger: orders of the page', () => {
  it('returns every order with its own number, amount and product', async () => {
    const found = await extractPage(boulanger, doc, url, fetch);
    expect((found as DetectedPurchase[]).map(summary)).toEqual([
      {
        number: '999-0000000-0000001',
        date: '2024-03-15',
        total: { amount: 2.22, currency: 'EUR' },
        products: [['Produit fictif 1', 3.33, 'EUR', 1]],
      },
      {
        number: '999-0000000-0000002',
        date: '2024-03-15',
        total: { amount: 444.44, currency: 'EUR' },
        products: [['Produit fictif 2', 555.55, 'EUR', 1]],
      },
    ]);
  });

  it('returns one purchase, without documents, when the page lists a single order', async () => {
    const found = (await extractPage(boulanger, oneOrder(), url, fetch)) as DetectedPurchase;
    expect(summary(found).number).toBe('999-0000000-0000001');
    expect(found.documents).toEqual([]);
  });

  it('leaves the seller blank up to HomeBox, and says it was not detected', () => {
    const found = boulanger.extract(doc, url);
    const product = found.products[0]!;
    const draft = draftFrom(found, product);
    expect(draft.purchaseFrom).toBe('');
    expect(missingFields(found, product)).toContain('purchaseFrom');
    expect(purchaseBase(draft, { id: 'x', name: 'x' } as EntityOut).purchaseFrom).toBeUndefined();
  });

  it.each([
    ['.productPrice', 'productPrice'],
    ['.orderMetaRow', 'orderMetaRow'],
  ])('still reads the amount when %s loses its class', (selector, name) => {
    const page = oneOrder((order) => order.querySelector(selector)!.classList.remove(name));
    const found = boulanger.extract(page, url);
    expect([found.products[0]?.unitPrice.value, found.total?.value?.amount]).toEqual([3.33, 2.22]);
  });

  // The fixture carries the fictional number of the project; the shop writes letters and digits.
  it.each(['N° A111BC22222', 'N°\u00a0A111BC22222', 'A111BC22222'])(
    'reads the order number of "%s"',
    (label) => {
      const page = oneOrder((order) => (order.querySelector('.orderId')!.textContent = label));
      expect(boulanger.extract(page, url).orderNumber.value).toBe('A111BC22222');
    },
  );

  it('reads a price above 1000 € and several products in one order', () => {
    const page = oneOrder((order) => {
      const card = order.querySelector('.itemCard')!;
      card.after(card.cloneNode(true));
      order.querySelectorAll('.productPrice')[1]!.textContent = '1\u202f299,99\u00a0€';
    });
    const { products } = boulanger.extract(page, url);
    expect(products.map((p) => p.unitPrice.value)).toEqual([3.33, 1299.99]);
    expect(new Set(products.map((p) => p.key)).size).toBe(2);
  });

  // The browser rewrites the image addresses of a saved page: the fixture has none.
  it.each([
    ['https://boulanger.scene7.com/is/image/Boulanger/0000000000001_h_f_l_0', true],
    ['https://boulanger.scene7.com/is/image/Boulanger/0000000000001_h_f_l_0?wid=80&hei=80', true],
    ['https://boulanger.scene7.com.evil.example/is/image/Boulanger/0000000000001_h_f_l_0', false],
    ['http://boulanger.scene7.com/is/image/Boulanger/0000000000001_h_f_l_0', false],
    ['./Boulanger_files/0000000000001_h_f_l_0', false],
  ])('photo %s: read = %s', (src, read) => {
    const page = oneOrder((order) => order.querySelector('img')!.setAttribute('src', src));
    expect(boulanger.extract(page, url).products[0]?.imageUrl.value).toBe(
      read
        ? 'https://boulanger.scene7.com/is/image/Boulanger/0000000000001_h_f_l_0?wid=1000&hei=1000&fit=constrain,0&fmt=jpeg'
        : null,
    );
  });

  it('keeps an unreadable order, with absent fields', () => {
    const page = oneOrder((order) =>
      order.querySelectorAll('.orderHeader, .productInfo').forEach((el) => el.remove()),
    );
    const found = boulanger.extract(page, url);
    expect(summary(found)).toEqual({
      number: null,
      date: null,
      total: null,
      products: [[null, null, null, 1]],
    });
  });
});
