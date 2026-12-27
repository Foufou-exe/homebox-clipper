import { merchantFor } from '@/content/merchants/registry';
import { draftFrom } from '@/ui/popup/drafts';
import { loadFixture } from './fixtures';

/** Fnac (issue #56): the details page of one order. Fictitious values only. */
const ORDER_URL = 'https://secure.fnac.com/account/order/id/00000000-0000-0000-0000-000000000000/0';
const INVOICE = 'https://secure.fnac.com/customercareapi/0/accounts/0/orders/0/invoices/001';
/** The same order in the wide layout and in the narrow one: the page is not built the same way. */
const PAGES = ['real-order-details.html', 'real-order-details-narrow.html'];

const load = (page: string) => loadFixture(page, ORDER_URL, 'fnac');
const fnac = merchantFor(new URL(ORDER_URL))!;

describe('Fnac: page selection', () => {
  it('takes the details page of an order only, the rest of the shop stays generic', () => {
    expect(fnac.id).toBe('fnac.com');
    for (const other of [
      'https://secure.fnac.com/account/order',
      'https://www.fnac.com/account/order/id/1/0',
      'https://secure.fnac.com.evil.example/account/order/id/1/0',
    ])
      expect(merchantFor(new URL(other))?.id).toBe('generic');
  });

  it('takes the photo of a product from the image server of Fnac only', () => {
    const { doc } = load('real-order-details.html');
    const images = doc.querySelectorAll('[data-testid="image-article"]');
    // The anonymizer removes the image addresses: fictitious ones are written back.
    images[0]!.setAttribute('src', 'https://static.fnac-static.com/multimedia/fictif/1.jpg');
    images[1]!.setAttribute('src', 'https://static.fnac-static.com.evil.example/2.jpg');
    expect(fnac.imageHosts).toEqual(['static.fnac-static.com']);
    expect(fnac.extract(doc, new URL(ORDER_URL)).products.map((p) => p.imageUrl.value)).toEqual([
      'https://static.fnac-static.com/multimedia/fictif/1.jpg',
      null,
      null,
    ]);
  });

  it('sees no order before the products are shown', () => {
    const { doc, url } = load('real-order-details.html');
    for (const product of doc.querySelectorAll('[data-testid="article-href"]')) product.remove();
    expect(fnac.isOrderPage(doc, url)).toBe(false);
  });
});

describe.each(PAGES)('Fnac: %s', (page) => {
  const { doc, url } = load(page);

  it('reads the order and every product, without inventing a price per product', () => {
    expect(fnac.isOrderPage(doc, url)).toBe(true);
    const read = fnac.extract(doc, url);
    expect(read.orderNumber.value).toBe('999-0000000-0000001');
    expect(read.orderDate.value).toBe('2024-09-15');
    expect(read.total?.value).toEqual({ amount: 22.22, currency: 'EUR' });
    expect(read.products.map((p) => [p.name.value, p.unitPrice.value, p.quantity.value])).toEqual([
      ['Produit fictif 1', null, 1],
      ['Produit fictif 2', null, 1],
      ['Produit fictif 3', null, 1],
    ]);
  });

  it('leaves the seller of the draft blank: the shop also sells for others', () => {
    const read = fnac.extract(doc, url);
    expect(read.products.map((product) => draftFrom(read, product).purchaseFrom)).toEqual([
      '',
      '',
      '',
    ]);
  });

  it('offers the invoice of the order', async () => {
    const documents = await fnac.resolveDocuments(doc, url, fetch);
    expect(documents.map((d) => [d.kind, d.url])).toEqual([['invoice', INVOICE]]);
  });
});
