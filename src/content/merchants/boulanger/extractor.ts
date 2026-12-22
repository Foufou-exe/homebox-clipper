import { isAllowedImageUrl } from '@/shared/image';
import type { DetectedProduct, DetectedPurchase, Field } from '@/shared/types';
import { firstField } from '../amazon/extractor';
import { cleanText, parseOrderDate, parsePrice } from '../amazon/parse';
import type { MerchantExtractor } from '../types';
import { PAGE_LABELS } from './page-locales';
import { SELECTORS } from './selectors';

const ORIGIN = 'https://www.boulanger.com';
/** Image server of the shop, seen on a real product photo (the saved page of the fixture has lost it). */
const IMAGE_HOSTS = ['boulanger.scene7.com'] as const;
const NAME_MAX = 255;
const NOT_FOUND = { value: null, reason: 'not_found' } as const;

const text = (el: Element) => cleanText(el.textContent ?? '');
const price = (el: Element) => parsePrice(text(el), 'fr');

/** "N° A111BC22222" → "A111BC22222". */
const ORDER_NUMBER = new RegExp(`^(?:${PAGE_LABELS.orderNumber} ?)?([A-Z0-9-]{5,40})$`);
const orderNumber = (el: Element) => ORDER_NUMBER.exec(text(el))?.[1] ?? null;

/** The photo at 1000 px at most: without a size, the server answers a thumbnail. */
function photoUrl(el: Element): string | null {
  const src = el.getAttribute('src') ?? '';
  if (!isAllowedImageUrl(src, IMAGE_HOSTS)) return null;
  const url = new URL(src);
  return `${url.origin}${url.pathname}?wid=1000&hei=1000&fit=constrain,0&fmt=jpeg`;
}

function productOf(row: Element, index: number): DetectedProduct {
  const paid = firstField(row, SELECTORS.productPrice, price);
  const photo = firstField(row, SELECTORS.productImage, photoUrl);
  const part = <T>(read: (p: { amount: number; currency: string }) => T): Field<T> =>
    paid.value ? { value: read(paid.value), selector: paid.selector } : { value: null, reason: paid.reason };
  return {
    key: `item-${index}`,
    name: firstField(row, SELECTORS.productName, (el) => text(el).slice(0, NAME_MAX) || null),
    unitPrice: part((p) => p.amount),
    currency: part((p) => p.currency),
    // The page shows no quantity.
    quantity: { value: 1, selector: 'default' },
    imageUrl: photo.value ? photo : NOT_FOUND,
  };
}

function purchaseOf(order: ParentNode, pageUrl: URL): DetectedPurchase {
  return {
    source: 'boulanger.com',
    pageUrl: pageUrl.origin + pageUrl.pathname,
    orderNumber: firstField(order, SELECTORS.orderNumber, orderNumber),
    orderDate: firstField(order, SELECTORS.orderDate, (el) => parseOrderDate(text(el), 'fr', 'DMY')),
    // The page does not name the seller, and Boulanger may sell for others: never assumed.
    seller: NOT_FOUND,
    total: firstField(order, SELECTORS.total, price),
    products: Array.from(order.querySelectorAll(SELECTORS.product), productOf),
    // The invoice is behind a button without an address: the user adds the PDF by hand.
    documents: [],
  };
}

const ordersOf = (doc: Document) => Array.from(doc.querySelectorAll(SELECTORS.order));

/** Boulanger: the "Mes achats" page, which lists the orders in full (issue #57). */
export const BOULANGER_EXTRACTOR: MerchantExtractor = {
  id: 'boulanger.com',
  displayName: 'Boulanger',
  domains: ['www.boulanger.com'],
  imageHosts: IMAGE_HOSTS,
  // The other pages of the shop stay with the generic extractor.
  matchesUrl: (url) => url.origin === ORIGIN && /^\/account\/my-orders(?:\/|$)/.test(url.pathname),
  isOrderPage: (doc) => doc.querySelector(SELECTORS.order) !== null,
  extract: (doc, pageUrl) => purchaseOf(ordersOf(doc)[0] ?? doc.createDocumentFragment(), pageUrl),
  extractOrders: (doc, pageUrl) => ordersOf(doc).map((order) => purchaseOf(order, pageUrl)),
  resolveDocuments: async () => [],
};
