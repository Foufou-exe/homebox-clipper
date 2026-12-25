import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushPromises, mount } from '@vue/test-utils';
import { isInvoiceText } from '@/content/merchants/document-labels';
import { GENERIC_EXTRACTOR } from '@/content/merchants/generic';
import { shopHost } from '@/shared/shop-host';
import { merchantFor } from '@/content/merchants/registry';
import { Window } from 'happy-dom';
import { ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import type { ConfigView } from '@/shared/types';
import { t } from '@/ui/i18n';
import SummaryView from '@/ui/popup/SummaryView.vue';
import { loadFixture } from './fixtures';

vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

const page = (name: string, url: string) => loadFixture(name, url, 'generic');
const read = (name: string, url: string) => {
  const { doc, url: u } = page(name, url);
  return {
    isOrder: GENERIC_EXTRACTOR.isOrderPage(doc, u),
    purchase: GENERIC_EXTRACTOR.extract(doc, u),
  };
};

describe('isInvoiceText (issue #184)', () => {
  it.each([
    'Télécharger la facture',
    'Invoice',
    'Rechnung herunterladen',
    'Ver factura',
    'Scarica fattura',
    'Factuur downloaden',
  ])('%s is an invoice link', (text) => expect(isInvoiceText(text)).toBe(true));

  it.each([
    'Adresse de facturation',
    'Rechnungsadresse',
    'Facturación',
    'Facture d’avoir',
    'Gutschrift (Rechnung)',
    'Factura rectificativa',
    'Étiquette de retour (facture)',
    'Printable invoice summary',
    'Invoice address',
    'Bon de livraison',
  ])('%s is not an invoice link', (text) => expect(isInvoiceText(text)).toBe(false));
});

describe('generic extractor on reconstructed pages (issue #184)', () => {
  it('French shop: order number, date, invoice link once; credit note, return label and other origin ignored', () => {
    const { isOrder, purchase } = read(
      'order-fr.html',
      'https://www.boutique.example.com/commandes/CMD-000123?x=1',
    );
    expect(isOrder).toBe(true);
    expect(purchase).toMatchObject({
      source: 'generic',
      pageUrl: 'https://www.boutique.example.com/commandes/CMD-000123',
      orderNumber: { value: 'CMD-000123' },
      orderDate: { value: '2026-11-09' },
      seller: { value: null },
      products: [],
    });
    expect(purchase.documents).toEqual([
      {
        id: 'detected-0',
        origin: 'detected',
        kind: 'invoice',
        label: 'facture-boutique.example.com-CMD-000123.pdf',
        url: 'https://www.boutique.example.com/commandes/CMD-000123/facture',
      },
      {
        id: 'detected-other-0',
        origin: 'detected',
        kind: 'order_document',
        label: 'document-boutique.example.com-CMD-000123.pdf',
        url: 'https://www.boutique.example.com/docs/cgv.pdf',
      },
    ]);
  });

  it('German shop: Bestellnummer, Bestelldatum, Rechnung; Gutschrift and Rechnungsadresse ignored', () => {
    const { isOrder, purchase } = read(
      'order-de.html',
      'https://shop.example.de/konto/bestellungen/4711-0042',
    );
    expect(isOrder).toBe(true);
    expect(purchase.orderNumber.value).toBe('4711-0042');
    expect(purchase.orderDate.value).toBe('2026-03-03');
    expect(purchase.documents.map((d) => [d.kind, d.url])).toEqual([
      ['invoice', 'https://shop.example.de/konto/bestellungen/4711-0042/rechnung.pdf'],
    ]);
  });

  it('English shop: "Order #", "Order placed", invoice named by aria-label, bare PDF as order document', () => {
    const { isOrder, purchase } = read(
      'order-en.html',
      'https://store.example.org/account/orders/A1B2C3D4',
    );
    expect(isOrder).toBe(true);
    expect(purchase.orderNumber.value).toBe('A1B2C3D4');
    expect(purchase.orderDate.value).toBe('2026-03-12');
    expect(purchase.documents.map((d) => [d.kind, d.url])).toEqual([
      ['order_document', 'https://store.example.org/account/orders/A1B2C3D4/receipt.pdf'],
      ['invoice', 'https://store.example.org/account/orders/A1B2C3D4/invoice'],
    ]);
  });

  it('Italian order without invoice: number and date read, no document; "in ordine" is not a label', () => {
    const { isOrder, purchase } = read(
      'order-it-no-invoice.html',
      'https://negozio.example.it/ordini/7',
    );
    expect(isOrder).toBe(true);
    expect(purchase.orderNumber.value).toBe('IT-2026-0007');
    expect(purchase.orderDate.value).toBe('2026-04-21');
    expect(purchase.documents).toEqual([]);
  });

  it.each([
    ['order-fr.html', 'https://www.boutique.example.com/c/1', 127.99, 'EUR'],
    ['order-de.html', 'https://shop.example.de/b/1', 1249, 'EUR'],
    ['order-en.html', 'https://store.example.org/o/1', 64.5, 'USD'],
  ])(
    '%s: total read at its label, sub-total and shipping ignored',
    (name, url, amount, currency) => {
      expect(read(name, url).purchase.total).toMatchObject({ value: { amount, currency } });
    },
  );

  it('no total on a page without one, nor when the totals differ or are before tax', () => {
    expect(
      read('order-it-no-invoice.html', 'https://negozio.example.it/o/7').purchase.total?.value,
    ).toBeNull();
    expect(
      read('not-an-order-nl.html', 'https://blog.example.nl/tips').purchase.total?.value,
    ).toBeNull();
    const totalOf = (html: string) => {
      const window = new Window({ url: 'https://shop.example.com/orders/1' });
      window.document.write(html);
      return GENERIC_EXTRACTOR.extract(
        window.document as unknown as Document,
        new URL('https://shop.example.com/orders/1'),
      ).total?.value;
    };
    expect(
      totalOf('<p>Total HT 100,00 €</p><p>Subtotal 5,00 €</p><p>Total 12 articles</p>'),
    ).toBeNull();
    expect(totalOf('<p>Total 10,00 €</p><p>Total 12,00 €</p>')).toBeNull();
    expect(totalOf('<p>Total 1 299,99 €</p><p>Total TTC : 1 299,99 €</p>')).toEqual({
      amount: 1299.99,
      currency: 'EUR',
    });
  });

  describe('short labels and several orders (issue #227)', () => {
    const url = new URL('https://boutique.example.com/achats');
    const parse = (html: string) => {
      const window = new Window({ url: url.href });
      window.document.write(html);
      return window.document as unknown as Document;
    };
    const order = (n: string, day: string, amount: string) =>
      `<h2>N° ${n}</h2><p>Le ${day}/03/2026</p><p>Montant : ${amount} €</p><a href="/f/${n}.pdf">Télécharger la facture</a>`;
    const summary = async (html: string) => {
      const doc = parse(html);
      const p = GENERIC_EXTRACTOR.extract(doc, url);
      const documents = await GENERIC_EXTRACTOR.resolveDocuments(doc, url, fetch);
      expect(documents).toEqual(p.documents);
      return [
        GENERIC_EXTRACTOR.isOrderPage(doc, url),
        p.orderNumber.value,
        p.orderDate.value,
        p.total?.value?.amount ?? null,
        documents.length,
      ];
    };
    const NOTHING = [false, null, null, null, 0];

    it('one order: "N° …", "Le …" and "Montant :" are read', async () => {
      expect(await summary(order('EX0000001', '12', '49,90'))).toEqual([
        true,
        'EX0000001',
        '2026-03-12',
        49.9,
        1,
      ]);
    });

    it.each([
      ['short labels', order('EX0000001', '12', '49,90') + order('EX0000002', '14', '10,00')],
      [
        'short labels, second one undated',
        `${order('EX0000001', '12', '49,90')}<h2>N° EX0000002</h2><a href="/f/2.pdf">Facture</a>`,
      ],
      [
        'full labels',
        '<p>Commande n° 100001</p><a href="/1.pdf">Facture</a><p>Commande n° 100002</p><a href="/2.pdf">Facture</a><p>Total 10,00 €</p>',
      ],
      [
        'both label formats, only the second one has an invoice',
        `<h2>Commande n° EX0000001</h2>${order('EX0000002', '12', '20,00')}`,
      ],
      [
        'both label formats, second one undated',
        '<p>Commande n° EX0000001</p><p>N° EX0000002</p><p>Montant : 20,00 €</p><a href="/2.pdf">Facture</a>',
      ],
      [
        'two undated titles, one invoice',
        '<h2>N° EX0000001</h2><h2>N° EX0000002</h2><a href="/2.pdf">Facture</a>',
      ],
      [
        'a line break between "Facture" and the next number',
        `<h2>N° EX0000001</h2><p>Le 12/03/2026</p><a href="/1.pdf">Facture</a><p>Facture<br><strong>N° EX0000002</strong></p><p>Le 14/03/2026</p><a href="/2.pdf">Facture</a>`,
      ],
      [
        'a line break after a bold "Facture"',
        `${order('EX0000001', '12', '20,00')}<p><strong>Facture</strong><br>N° EX0000002</p><p>Le 14/03/2026</p>`,
      ],
      [
        'a "Facture" span shown as a block',
        `${order('EX0000001', '12', '20,00')}<div><span style="display: block">Facture</span>N° EX0000002<p>Le 14/03/2026</p><a href="/2.pdf">PDF</a></div>`,
      ],
      [
        'a parcel link right before the next number',
        `${order('EX0000001', '12', '20,00')}<a href="/suivi">Suivre mon colis</a>${order('EX0000002', '14', '30,00')}`,
      ],
      [
        'an invoice link right before the next number',
        '<a href="/1.pdf">Facture</a><b>N° EX0000001</b> Le 12/03/2026 <a href="/2.pdf">Facture</a><b>N° EX0000002</b> Le 14/03/2026',
      ],
    ])('several orders, %s: nothing is proposed, documents included', async (_name, html) => {
      expect(await summary(html)).toEqual(NOTHING);
    });

    it.each([
      ['no amount nor invoice', '<p>N° 12345678 Le 12/03/2026</p>'],
      ['no date', '<p>N° 12345678</p><p>Montant : 10,00 €</p>'],
      ['company number', '<p>SIRET N° 12345678900011 Le 12/03/2026</p>'],
      ['invoice number', '<p>Facture N° 12345678 Le 12/03/2026</p>'],
      [
        'invoice number in bold',
        '<h2>Facture <strong>N° FA000001</strong></h2><p>Le 12/03/2026</p>',
      ],
    ])('a lone "N° …" is not an order: %s', async (_name, html) => {
      expect((await summary(html)).slice(0, 2)).toEqual([false, null]);
    });

    it.each(['Article', 'Dossier'])(
      'two "%s N° …" and one invoice: still an order page, with its invoice',
      async (label) => {
        const html = `<p>${label} N° 123456</p><p>${label} N° 234567</p><a href="/f.pdf">Télécharger la facture</a>`;
        expect(await summary(html)).toEqual([true, null, null, null, 1]);
      },
    );

    it('an article number does not hide the order', async () => {
      expect(
        (
          await summary(
            `${order('EX0000001', '12', '49,90')}<p>Article N° 123456</p><p>Réf. N° 234567</p>`,
          )
        )[1],
      ).toBe('EX0000001');
    });

    it('two undated orders with an invoice each: nothing is proposed', async () => {
      const undated = (n: number) =>
        `<h2>N° EX000000${n}</h2><a href="/f/${n}.pdf">Télécharger la facture</a>`;
      expect(await summary(undated(1) + undated(2))).toEqual(NOTHING);
    });

    it('the same number written twice is one order; "Montant :" never replaces a full total label', async () => {
      const html =
        '<p>Commande n° 100001</p><p>Numéro de commande : 100001</p><p>Total 12,00 €</p><p>Montant : 10,00 €</p>';
      expect(await summary(html)).toEqual([true, '100001', null, 12, 0]);
    });

    it('an invoice number does not hide the order, nor its invoice', async () => {
      const html =
        '<h2>N° EX0000001</h2><p>Le 12/03/2026</p><p>Montant : 20,00 €</p><a href="/1.pdf">Facture N° FA000001</a>';
      expect(await summary(html)).toEqual([true, 'EX0000001', '2026-03-12', 20, 1]);
    });

    it('another "N° …" without a clue does not hide an order with a full label', async () => {
      const html =
        '<p>Commande n° EX0000001</p><p>Dossier N° 123456</p><a href="/1.pdf">Facture</a>';
      expect(await summary(html)).toEqual([true, 'EX0000001', null, null, 1]);
    });

    it('an invoice number in bold is not the order number, and its PDF stays available', async () => {
      const html =
        '<h2>Facture <strong>N° FA000001</strong></h2><p>Le 12/03/2026</p><a href="/1.pdf">Télécharger la facture</a>';
      expect(await summary(html)).toEqual([true, null, null, null, 1]);
    });

    it.each(['Suivre mon dossier', 'Service client'])(
      'a "%s" link before the order does not hide it',
      async (label) => {
        expect(
          await summary(`<a href="/aide">${label}</a>${order('EX0000001', '12', '20,00')}`),
        ).toEqual([true, 'EX0000001', '2026-03-12', 20, 1]);
      },
    );

    it.each([
      '<strong>SIRET</strong> N° 12345678900011',
      '<strong>Dossier</strong><!-- x --> N° 123456',
      'SIRET <!-- x --> <b>N° 12345678900011</b>',
    ])('another number does not hide the order: %s', async (label) => {
      expect(
        await summary(
          `${order('EX0000001', '12', '20,00')}<p>${label}</p><p>Montant : 20,00 €</p>`,
        ),
      ).toEqual([true, 'EX0000001', '2026-03-12', 20, 1]);
    });

    it('a comment inside an invoice label changes nothing', async () => {
      const html =
        '<h2>Facture <!-- x --> <strong>N° FA000001</strong></h2><p>Le 12/03/2026</p><a href="/1.pdf">Facture</a>';
      expect(await summary(html)).toEqual([true, null, null, null, 1]);
    });

    it('a case number next to the amount does not hide the order', async () => {
      const html =
        '<p>Commande n° EX0000001</p><p>Dossier N° 123456</p><p>Montant : 20,00 €</p><a href="/1.pdf">Facture</a>';
      expect(await summary(html)).toEqual([true, 'EX0000001', null, 20, 1]);
    });

    it('a company number in the footer does not hide the order', async () => {
      expect(
        (
          await summary(
            `${order('EX0000001', '12', '49,90')}<footer>SIRET N° 12345678900011</footer>`,
          )
        )[1],
      ).toBe('EX0000001');
    });
  });

  it('a page that is not an order (blog with a PDF) is not an order page', () => {
    const { isOrder, purchase } = read('not-an-order-nl.html', 'https://blog.example.nl/tips');
    expect(isOrder).toBe(false);
    expect(purchase.orderNumber.value).toBeNull();
  });

  it('a product page with a "Mes factures" account link is not an order page', () => {
    expect(read('product-page-fr.html', 'https://www.boutique.example.com/lampe').isOrder).toBe(
      false,
    );
  });

  it('a malformed or path-like PDF file name never breaks detection nor reaches the label', () => {
    const window = new Window({ url: 'https://shop.example.com/orders/1' });
    window.document.write(
      '<p>Order number: 12345</p><a href="/a%zz.pdf">A</a><a href="/docs/100%.pdf">B</a><a href="/x/..%2F..%2Fetc%00.pdf">C</a>',
    );
    const doc = window.document as unknown as Document;
    const url = new URL('https://shop.example.com/orders/1');
    expect(GENERIC_EXTRACTOR.isOrderPage(doc, url)).toBe(true);
    expect(GENERIC_EXTRACTOR.extract(doc, url).documents.map((d) => d.label)).toEqual([
      'document-example.com-12345.pdf',
      'document-example.com-12345-2.pdf',
      'document-example.com-12345-3.pdf',
    ]);
  });

  it('a supported Amazon store keeps its module; another https site gets the generic extractor', () => {
    expect(merchantFor(new URL('https://www.amazon.fr/your-orders/order-details'))?.id).toBe(
      'amazon.fr',
    );
    expect(merchantFor(new URL('https://www.amazon.com/your-orders/order-details'))?.id).toBe(
      'amazon.com',
    );
    expect(merchantFor(new URL('https://shop.example.com/orders/1'))).toBe(GENERIC_EXTRACTOR);
    expect(merchantFor(new URL('http://shop.example.com/orders/1'))).toBeUndefined();
    // The injected script makes the same choice, in the same order: the store module first, the generic one after.
    const script = readFileSync(
      resolve(__dirname, '../../src/entrypoints/amazon.content.ts'),
      'utf8',
    );
    expect(script).toMatch(
      /MERCHANTS\.find\(\(m\) => m\.matchesUrl\(pageUrl\)\)\s*\?\?\s*\(GENERIC_EXTRACTOR\.matchesUrl\(pageUrl\) \? GENERIC_EXTRACTOR : undefined\)/,
    );
  });

  it('only https pages are read', () => {
    expect(GENERIC_EXTRACTOR.matchesUrl(new URL('https://shop.example.com/'))).toBe(true);
    expect(GENERIC_EXTRACTOR.matchesUrl(new URL('http://shop.example.com/'))).toBe(false);
    expect(GENERIC_EXTRACTOR.matchesUrl(new URL('chrome://extensions/'))).toBe(false);
  });
});

describe('shopHost (issue #184)', () => {
  it.each([
    ['secure.fnac.com', 'fnac.com'],
    ['www.example.co.uk', 'example.co.uk'],
    ['www.secure.fnac.com', 'fnac.com'],
    ['boutique.example.com', 'boutique.example.com'],
    ['example.com', 'example.com'],
    ['www.com', 'www.com'],
    ['shop.co.uk', 'shop.co.uk'],
    ['shop.example.com', 'example.com'],
  ])('%s -> %s', (host, name) => expect(shopHost(host)).toBe(name));
});

describe('generic detection in the summary: a suggestion, never silent (issue #184)', () => {
  const config: ConfigView = {
    configured: true,
    instances: [
      {
        id: 'inst-a',
        name: 'homebox.example.com',
        baseUrl: 'https://homebox.example.com',
        maskedKey: 'hb_••••a1b2',
        lastCheck: null,
        keyState: 'ready',
      },
    ],
    defaultInstanceId: 'inst-a',
  };

  it('shows the notice, pre-fills number and date, checks the invoice and leaves the bare PDF unchecked', async () => {
    const { purchase } = read(
      'order-fr.html',
      'https://www.boutique.example.com/commandes/CMD-000123',
    );
    vi.mocked(send).mockImplementation(((msg: { type: string }) => {
      if (msg.type === 'detect/run') return Promise.resolve(ok({ purchase, warnings: [] }));
      if (msg.type === 'duplicate/check')
        return Promise.resolve(
          ok({ matches: [], similar: [], moreSimilar: false, incomplete: false }),
        );
      if (msg.type === 'template/list')
        return Promise.resolve(ok({ templates: [], defaultTemplate: null, defaultState: 'none' }));
      return Promise.resolve(ok({ locations: [], lastUsedId: null }));
    }) as never);
    const w = mount(SummaryView, { props: { tabId: 1, config } });
    await flushPromises();

    expect(w.find('.generic-hint').exists()).toBe(true);
    const values = w.findAll('input').map((i) => (i.element as HTMLInputElement).value);
    expect(values).toContain('CMD-000123');
    expect(values).toContain('2026-11-09');
    const checked = (label: string) =>
      (
        w
          .findAll('ul.docs > li')
          .find((li) => li.text().includes(label))!
          .find('input[type="checkbox"]').element as HTMLInputElement
      ).checked;
    expect(checked('facture-boutique.example.com-CMD-000123.pdf')).toBe(true);
    expect(checked('document-boutique.example.com-CMD-000123.pdf')).toBe(false);
  });

  it('suggests the order total and the shop name taken from the host, both flagged "suggested"', async () => {
    const { purchase } = read(
      'order-fr.html',
      'https://secure.boutique.example.com/commandes/CMD-000123',
    );
    vi.mocked(send).mockImplementation(((msg: { type: string }) => {
      if (msg.type === 'detect/run') return Promise.resolve(ok({ purchase, warnings: [] }));
      if (msg.type === 'duplicate/check')
        return Promise.resolve(
          ok({ matches: [], similar: [], moreSimilar: false, incomplete: false }),
        );
      if (msg.type === 'template/list')
        return Promise.resolve(ok({ templates: [], defaultTemplate: null, defaultState: 'none' }));
      return Promise.resolve(ok({ locations: [], lastUsedId: null }));
    }) as never);
    const w = mount(SummaryView, { props: { tabId: 1, config } });
    await flushPromises();

    const values = w.findAll('input').map((i) => (i.element as HTMLInputElement).value);
    expect(values).toContain('127.99');
    expect(values).toContain('boutique.example.com');
    expect(w.text()).not.toContain('secure.boutique');
    expect(w.findAll('.missing').filter((b) => b.text() === t('fields.suggested'))).toHaveLength(2);
  });
});
