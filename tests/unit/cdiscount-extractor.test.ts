import { storeForPageUrl } from '@/content/merchants/catalog';
import { merchantFor } from '@/content/merchants/registry';
import type { DetectedPurchase } from '@/shared/types';
import { draftFrom } from '@/ui/popup/drafts';
import { loadFixture } from './fixtures';

/** Cdiscount (issue #55): the details page of one order. Fictitious values only. */
const ORDER_URL =
  'https://clients.cdiscount.com/DisplayOrderTrackingByScopusId/999-0000000-0000001.html';
const PAGE = 'real-order-details.html';
const BILL = '/Order/OrderTracking/PrintBill.aspx?OrderId=00000000000000000000000000';

const load = () => loadFixture(PAGE, ORDER_URL, 'cdiscount');
const { doc, url } = load();
const cdiscount = merchantFor(url)!;

/** The page, edited by `edit`. */
function edited(edit: (page: Document) => void): Document {
  const page = load().doc;
  edit(page);
  return page;
}
const setText = (selector: string, text: string) =>
  edited((page) => {
    page.querySelector(selector)!.textContent = text;
  });
/** The anonymizer removes `on*` attributes: this puts back the handler seen on the real page. */
const withBillButtons = (address: string) =>
  edited((page) => {
    for (const button of page.querySelectorAll('.czBillRecap base-button'))
      button.setAttribute(
        'onclick',
        `javascript:window.open('${address}','bill','width=800'); return false;`,
      );
  });

const summary = (p: DetectedPurchase) => ({
  number: p.orderNumber.value,
  date: p.orderDate.value,
  seller: p.seller.value,
  products: p.products.map((x) => [
    x.name.value,
    x.unitPrice.value,
    x.currency.value,
    x.quantity.value,
    x.imageUrl.value,
  ]),
});

describe('Cdiscount: page selection', () => {
  it('takes the details page of an order only, the rest of the shop stays generic', () => {
    expect(cdiscount.id).toBe('cdiscount.com');
    for (const other of [
      'https://clients.cdiscount.com/order/history.html',
      'https://www.cdiscount.com/DisplayOrderTrackingByScopusId/1.html',
      'https://clients.cdiscount.com.evil.example/DisplayOrderTrackingByScopusId/1.html',
    ])
      expect(merchantFor(new URL(other))?.id).toBe('generic');
  });

  it('takes the « Mes commandes » page too, which shows the order chosen in its menu', () => {
    const tracking = 'https://clients.cdiscount.com/Order/OrderTracking.html';
    const page = loadFixture('real-order-tracking.html', tracking, 'cdiscount');
    // The order seen had no invoice: its print buttons give a proof of purchase, not taken for one.
    for (const button of page.doc.querySelectorAll('.czBillRecap base-button'))
      button.setAttribute(
        'onclick',
        "javascript:window.open('/Order/OrderTracking/PrintOrderSummary.aspx?OrderId=0','proof'); return false;",
      );
    expect(merchantFor(page.url)?.id).toBe('cdiscount.com');
    expect(cdiscount.isOrderPage(page.doc, page.url)).toBe(true);
    const read = cdiscount.extract(page.doc, page.url);
    expect(summary(read)).toEqual({
      number: '999-0000000-0000001',
      date: '2024-09-15',
      seller: null,
      products: [['Produit fictif 1', 22.22, 'EUR', 1, null]],
    });
    expect(read.documents).toEqual([]);
  });

  it('needs the order block', () => {
    expect(cdiscount.isOrderPage(doc, url)).toBe(true);
    const empty = edited((page) => page.querySelector('#order-summary')!.remove());
    expect(cdiscount.isOrderPage(empty, url)).toBe(false);
    expect(cdiscount.extract(empty, url).products).toEqual([]);
  });

  it('is in the catalogue: EUR, French, still testing', () => {
    expect(storeForPageUrl(ORDER_URL)).toMatchObject({
      id: 'cdiscount.com',
      status: 'testing',
      defaultCurrency: 'EUR',
      country: 'FR',
    });
  });

  it('leaves the seller of the draft blank: the shop also sells for others', () => {
    const purchase = cdiscount.extract(doc, url);
    expect(draftFrom(purchase, purchase.products[0]!).purchaseFrom).toBe('');
  });

  it('shows one order per page: no order list', () => {
    expect(cdiscount.extractOrders).toBeUndefined();
  });
});

describe('Cdiscount: extraction', () => {
  it('reads the number, the date and each product of the order', () => {
    expect(summary(cdiscount.extract(doc, url))).toEqual({
      number: '999-0000000-0000001',
      date: '2024-09-15',
      seller: null,
      products: [
        ['Produit fictif 1', 33.33, 'EUR', 1, null],
        ['Produit fictif 2', 44.44, 'EUR', 1, null],
      ],
    });
  });

  it('takes the second group of the reference: the number of the order', () => {
    const page = setText('.czOrderCustomerReference', 'Référence : 111111111 - 99900000000A0A0');
    expect(cdiscount.extract(page, url).orderNumber.value).toBe('99900000000A0A0');
  });

  it('a reference without a number is reported, never guessed', () => {
    const page = setText('.czOrderCustomerReference', 'Référence : -');
    expect(cdiscount.extract(page, url).orderNumber).toMatchObject({ value: null });
  });

  it('reads the quantity of the product, 1 when it cannot be read', () => {
    const quantity = (text: string) =>
      cdiscount.extract(setText('#orderQuantity', text), url).products[0]!.quantity.value;
    expect(quantity('Quantité : 3')).toBe(3);
    expect(quantity('Quantité :')).toBe(1);
  });
});

describe('Cdiscount: invoice', () => {
  it('takes the address of the print button, once for its two copies', async () => {
    const page = withBillButtons(BILL);
    const [invoice, ...others] = cdiscount.extract(page, url).documents;
    expect(others).toEqual([]);
    expect(invoice).toMatchObject({
      kind: 'invoice',
      origin: 'detected',
      url: `https://clients.cdiscount.com${BILL}`,
    });
    expect(await cdiscount.resolveDocuments(page, url, fetch)).toEqual([invoice]);
  });

  it('a handler that opens nothing: no document', () => {
    const page = edited((p) => {
      for (const button of p.querySelectorAll('.czBillRecap base-button'))
        button.setAttribute('onclick', 'return false;');
    });
    expect(cdiscount.extract(page, url).documents).toEqual([]);
  });

  it.each([
    ['no button handler', null],
    ['another origin', 'https://evil.example/Order/OrderTracking/PrintBill.aspx?OrderId=1'],
    ['another page of the shop', '/Account/Delete.aspx?OrderId=1'],
    ['an address that cannot be read', 'https://['],
  ])('%s: no document', (_why, address) => {
    const page = address === null ? doc : withBillButtons(address);
    expect(cdiscount.extract(page, url).documents).toEqual([]);
  });
});

describe('Cdiscount: photo', () => {
  const photoOf = (src: string) => {
    const page = edited((p) => {
      for (const img of p.querySelectorAll('img.czPrdImg')) img.setAttribute('src', src);
    });
    return cdiscount.extract(page, url).products[0]!.imageUrl.value;
  };

  it('takes the large picture of the thumbnail on the image server of the shop', () => {
    expect(photoOf('https://www.cdiscount.com/pdt2/0/0/0/1/115x115/fictif000001.jpg')).toBe(
      'https://i2.cdscdn.com/pdt2/0/0/0/1/700x700/fictif000001.jpg',
    );
    expect(cdiscount.imageHosts).toEqual(['i2.cdscdn.com']);
    // The folders of the address are not ours to judge: only the size segment changes.
    expect(photoOf('https://www.cdiscount.com/pdt2/ab/cd/115x115/fictif000002.jpg')).toBe(
      'https://i2.cdscdn.com/pdt2/ab/cd/700x700/fictif000002.jpg',
    );
  });

  it.each([
    ['another server', 'https://evil.example/pdt2/0/0/0/1/115x115/fictif000001.jpg'],
    ['another kind of picture', 'https://www.cdiscount.com/images/fictif.jpg'],
  ])('%s: no photo', (_why, src) => {
    expect(photoOf(src)).toBeNull();
  });
});
