import type { MerchantExtractor } from '@/content/merchants/types';
import type { DetectedPurchase, Field } from '@/shared/types';

/** Fictional merchant of the tests (issue #227): a page that lists several orders. NOT part of the registry. */
const field = <T>(value: T | null | undefined): Field<T> =>
  value === null || value === undefined
    ? { value: null, reason: 'not_found' }
    : { value, selector: 'x' };

function orderOf(el: Element, pageUrl: URL): DetectedPurchase {
  const total = el.querySelector('.total')?.getAttribute('data-value');
  return {
    source: 'amazon.fr',
    pageUrl: pageUrl.origin + pageUrl.pathname,
    orderNumber: field(el.querySelector('.number')?.textContent),
    orderDate: field(el.querySelector('time')?.getAttribute('datetime')),
    seller: field<string>(null),
    total: field(total ? { amount: Number(total), currency: 'EUR' } : null),
    products: [...el.querySelectorAll('.product')].map((p, i) => ({
      key: `item-${i}`,
      name: field(p.textContent),
      unitPrice: field(Number(p.getAttribute('data-price'))),
      currency: field('EUR'),
      quantity: field(1),
      imageUrl: field<string>(null),
    })),
    documents: [...el.querySelectorAll('.invoice')].map((a, i) => ({
      id: `detected-${i}`,
      origin: 'detected' as const,
      kind: 'invoice' as const,
      label: `facture-${el.querySelector('.number')?.textContent}.pdf`,
      url: new URL(a.getAttribute('href') ?? '', pageUrl).href,
    })),
  };
}

const all = (doc: Document, url: URL) =>
  [...doc.querySelectorAll('.order')].map((el) => orderOf(el, url));

export const SEVERAL_ORDERS_MERCHANT: MerchantExtractor = {
  id: 'amazon.fr',
  displayName: 'Boutique exemple',
  domains: [],
  imageHosts: [],
  matchesUrl: () => true,
  isOrderPage: (doc) => doc.querySelector('.order') !== null,
  extract: (doc, url) => orderOf(doc.querySelector('.order') ?? doc.body, url),
  extractOrders: all,
  resolveDocuments: async (doc, url) => SEVERAL_ORDERS_MERCHANT.extract(doc, url).documents,
};
