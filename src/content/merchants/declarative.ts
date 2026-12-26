/** Interpreter of the shops described by a JSON file (issue #185): the format is `DeclaredMerchant`. */
import { resolveDollar } from '@/shared/currency';
import { isAllowedImageUrl } from '@/shared/image';
import { shopHost } from '@/shared/shop-host';
import type { DetectedProduct, DetectedPurchase, DocumentRef, Field } from '@/shared/types';
import { firstField } from './amazon/extractor';
import { cleanText, escapeRegExp, parseOrderDate, parsePrice } from './amazon/parse';
import type { DeclaredMerchant } from './declared';
import { documentId, documentLabel } from './document-labels';
import type { MerchantExtractor } from './types';

const NAME_MAX = 255;
const NOT_FOUND = { value: null, reason: 'not_found' } as const;

const text = (el: Element) => cleanText(el.textContent);

export function createDeclaredExtractor(shop: DeclaredMerchant): MerchantExtractor {
  const { selectors, language, imageHosts, imageQuery } = shop;
  const host = new URL(shop.origin).hostname;
  const label = shop.orderNumberLabel ? `(?:${escapeRegExp(shop.orderNumberLabel)} ?)?` : '';
  const orderNumberPattern = new RegExp(`^${label}([A-Z0-9-]{5,40})$`);
  const numericOrder = shop.country === 'US' ? 'MDY' : 'DMY';
  const price = (el: Element) => {
    const read = parsePrice(text(el), language);
    return read && { ...read, currency: resolveDollar(read.currency, shop.defaultCurrency) };
  };

  function photoUrl(el: Element): string | null {
    const src = el.getAttribute('src') ?? '';
    if (!isAllowedImageUrl(src, imageHosts)) return null;
    const url = new URL(src);
    return imageQuery ? `${url.origin}${url.pathname}?${imageQuery}` : url.href;
  }

  function productOf(row: Element, index: number): DetectedProduct {
    const paid = firstField(row, selectors.productPrice, price);
    const photo = firstField(row, selectors.productImage ?? [], photoUrl);
    const part = <T>(read: (p: { amount: number; currency: string }) => T): Field<T> =>
      paid.value
        ? { value: read(paid.value), selector: paid.selector }
        : { value: null, reason: paid.reason };
    return {
      key: `item-${index}`,
      name: firstField(row, selectors.productName, (el) => text(el).slice(0, NAME_MAX) || null),
      unitPrice: part((p) => p.amount),
      currency: part((p) => p.currency),
      // The format has no quantity: a shop that shows one needs a module.
      quantity: { value: 1, selector: 'default' },
      imageUrl: photo.value ? photo : NOT_FOUND,
    };
  }

  function invoicesOf(order: ParentNode, pageUrl: URL, orderNumber: string | null): DocumentRef[] {
    const urls = new Set<string>();
    for (const selector of selectors.invoiceLink ?? []) {
      for (const link of order.querySelectorAll(selector)) {
        const href = link.getAttribute('href');
        if (!href || !URL.canParse(href, pageUrl)) continue;
        const url = new URL(href, pageUrl);
        url.hash = '';
        // « # » alone opens a menu: it is the page itself, not a document.
        if (
          url.origin === shop.origin &&
          url.pathname + url.search !== pageUrl.pathname + pageUrl.search
        )
          urls.add(url.href);
      }
    }
    return [...urls].map((url, i) => ({
      id: documentId('invoice', i),
      origin: 'detected',
      kind: 'invoice',
      label: documentLabel('invoice', shopHost(host), orderNumber, i),
      url,
    }));
  }

  function purchaseOf(order: ParentNode, pageUrl: URL): DetectedPurchase {
    const orderNumber = firstField(
      order,
      selectors.orderNumber,
      (el) => orderNumberPattern.exec(text(el))?.[1] ?? null,
    );
    return {
      source: shop.id,
      pageUrl: pageUrl.origin + pageUrl.pathname,
      orderNumber,
      orderDate: firstField(order, selectors.orderDate, (el) =>
        parseOrderDate(text(el), language, numericOrder),
      ),
      // The format has no seller: never assumed.
      seller: NOT_FOUND,
      total: firstField(order, selectors.total, price),
      products: Array.from(order.querySelectorAll(selectors.product), productOf),
      documents: invoicesOf(order, pageUrl, orderNumber.value),
    };
  }

  const ordersOf = (doc: Document) => Array.from(doc.querySelectorAll(selectors.order));
  const extract = (doc: Document, pageUrl: URL) =>
    purchaseOf(ordersOf(doc)[0] ?? doc.createDocumentFragment(), pageUrl);

  return {
    id: shop.id,
    displayName: shop.displayName,
    domains: [host],
    imageHosts,
    // The other pages of the shop stay with the generic extractor.
    matchesUrl: (url) =>
      url.origin === shop.origin &&
      shop.orderPaths.some((path) => url.pathname === path || url.pathname.startsWith(`${path}/`)),
    isOrderPage: (doc) => doc.querySelector(selectors.order) !== null,
    extract,
    extractOrders: (doc, pageUrl) => ordersOf(doc).map((order) => purchaseOf(order, pageUrl)),
    resolveDocuments: async (doc, pageUrl) => extract(doc, pageUrl).documents,
  };
}
