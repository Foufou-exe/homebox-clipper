import { Window } from 'happy-dom';
import { GENERIC_EXTRACTOR } from '@/content/merchants/generic';

/** Generic extractor (issue #184, #227) on small fictional pages: doubtful markup and several short numbers. */
const URL_OF_PAGE = new URL('https://www.boutique.example.com/commandes/1');

function page(body: string): Document {
  const window = new Window({ url: URL_OF_PAGE.href });
  window.document.write(`<html lang="fr"><body>${body}</body></html>`);
  return window.document as unknown as Document;
}
const read = (body: string) => GENERIC_EXTRACTOR.extract(page(body), URL_OF_PAGE);
const invoice = (n: number) => `<a href="/facture-${n}.pdf">Facture</a>`;

describe('generic extractor: doubtful markup', () => {
  it('reads a document that has no body', () => {
    const doc = page('');
    doc.body.remove();
    doc.documentElement.textContent = 'Order number: AB-12345';
    expect(GENERIC_EXTRACTOR.extract(doc, URL_OF_PAGE).orderNumber.value).toBe('AB-12345');
  });

  it('a link whose address cannot be read is left out', () => {
    const found = read(`<a href="https://[">Facture</a>${invoice(1)}`);
    expect(found.documents.map((d) => d.url)).toEqual([
      'https://www.boutique.example.com/facture-1.pdf',
    ]);
  });

  it('a date label followed by no date gives no date', () => {
    const found = read('<p>Order number: AB-12345</p><p>Order date: soon</p>');
    expect(found.orderDate).toEqual({ value: null, reason: 'not_found' });
  });
});

describe('generic extractor: several « N° » without a full label', () => {
  const two = '<p>N° F0000001</p><p>N° F0000002</p>';

  it.each([
    ['one of them is dated', '<p>N° F0000001 Le 12/03/2026</p><p>N° F0000002</p>'],
    ['the page links several invoices', `${two}${invoice(1)}${invoice(2)}`],
  ])('several orders when %s: nothing is read', (_why, body) => {
    const found = read(`${body}<p>Total : 10,00 €</p>`);
    expect(found.orderNumber.value).toBeNull();
    expect(found.total?.value).toBeNull();
    expect(found.documents).toEqual([]);
  });

  it('a single invoice and no other clue: they are not orders, the rest of the page is read', () => {
    const found = read(`${two}${invoice(1)}<p>Total : 10,00 €</p>`);
    expect(found.orderNumber.value).toBeNull();
    expect(found.total?.value).toEqual({ amount: 10, currency: 'EUR' });
    expect(found.documents).toHaveLength(1);
  });

  it('a dated short number is confirmed by an invoice when no total is shown', () => {
    const found = read(`<p>N° F0000001 Le 12/03/2026</p>${invoice(1)}`);
    expect(found.orderNumber).toEqual({ value: 'F0000001', selector: 'text:short-order-label' });
    expect(found.orderDate.value).toBe('2026-03-12');
  });
});

describe('generic extractor: the currency of the total (#249)', () => {
  const total = (body: string) => read(body).total?.value;

  it.each([
    ['Total : $99.00', '$'],
    ['Total : $99.00 CAD', 'CAD'],
    ['Total : CAD $99.00', 'CAD'],
    ['Total : CA$99.00', 'CAD'],
    ['Total : CDN$ 99.00', 'CAD'],
    ['Total : US$99.00', 'USD'],
    ['Total : US $99.00', 'USD'],
    ['Total : 99,00 $ CA', 'CAD'],
    ['Total : 99,00 $ CAD', 'CAD'],
    ['Total : 99,00 $ (CAD)', 'CAD'],
    ['Total : $99.00 (CAD)', 'CAD'],
    ['Total : $99.00 (USD 72.00)', '$'],
    ['Total : 99,00 $ US CAD $120.00', 'USD'],
    ['Total : 99,00 $ US CAD CA$120.00', 'USD'],
    ['Total : $99.00 (€90.00)', '$'],
    ['Total : R$ 99,00', 'BRL'],
    ['Total : 99,00 CAD', 'CAD'],
  ])('%s → %s', (line, currency) => {
    expect(total(`<p>${line}</p>`)).toEqual({ amount: 99, currency });
  });

  // What follows the code on the next line: a second dollar amount takes it, anything else leaves it to the total.
  it.each([
    ['<p>99,00 $ CAD</p><p>€90,00</p>', 'CAD'],
    ['<p>99,00 $ CAD</p><p>2 articles</p>', 'CAD'],
    ['<p>99,00 $ US</p><p>CAD</p><p>$120.00</p>', 'USD'],
    ['<p>99,00 $ US</p><p>CAD</p><p>135,00 $</p>', 'USD'],
    ['<p>99,00 $ US CAD US $120.00</p>', 'USD'],
  ])('total then %s → %s', (body, currency) => {
    expect(total(body.replace('<p>', '<p>Total : '))).toEqual({ amount: 99, currency });
  });

  it('a bare « $ » and the same amount with its code are one total: the code wins', () => {
    const found = total('<p>Total : $99.00</p><p>Total : $99.00 CAD</p>');
    expect(found).toEqual({ amount: 99, currency: 'CAD' });
  });

  it.each([
    ['two amounts', '<p>Total : $99.00</p><p>Total : $12.00 CAD</p>'],
    ['the same figure in euros', '<p>Total : $99.00</p><p>Total : 99,00 €</p>'],
    ['two dollars', '<p>Total : 99 USD</p><p>Total : 99 CAD</p>'],
  ])('doubt stays when there are %s', (_why, body) => {
    expect(total(body)).toBeNull();
  });
});
