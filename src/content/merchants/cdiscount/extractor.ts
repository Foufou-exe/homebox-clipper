/**
 * Cdiscount (issue #55): the shop is described like a JSON one; this module adds what a description cannot say, a
 * quantity, an order number cut out of the reference, an invoice behind a button and a large photo on another host.
 */
import { CDISCOUNT_IMAGE_HOST, isAllowedImageUrl } from '@/shared/image';
import { shopHost } from '@/shared/shop-host';
import type { DetectedProduct, DetectedPurchase, DocumentRef, Field } from '@/shared/types';
import { firstField } from '../amazon/extractor';
import { cleanText } from '../amazon/parse';
import { CDISCOUNT } from '../catalog';
import type { DeclaredMerchant } from '../declared';
import { createDeclaredExtractor } from '../declarative';
import { documentId, documentLabel } from '../document-labels';
import type { MerchantExtractor } from '../types';
import { PAGE_LOCALE } from './page-locales';
import { SELECTORS } from './selectors';

const SHOP: DeclaredMerchant = {
  ...CDISCOUNT,
  seenIn: 'tests/fixtures/cdiscount/real-order-details.html',
  seenAt: 'https://clients.cdiscount.com/DisplayOrderTrackingByScopusId/999-0000000-0000001.html',
  // The second path, « Mes commandes », shows the order chosen in its menu, with the same block
  // (tests/fixtures/cdiscount/real-order-tracking.html).
  orderPaths: ['/DisplayOrderTrackingByScopusId', '/Order/OrderTracking.html'],
  language: 'fr',
  // Sends no CORS header: the popup asks for this host before a photo is uploaded.
  imageHosts: [CDISCOUNT_IMAGE_HOST],
  selectors: SELECTORS,
};

/** The only address the print button may give. */
const BILL_PATH = '/Order/OrderTracking/PrintBill.aspx';

/** After the label, two groups: the second one is the order number. */
const REFERENCE = new RegExp(
  String.raw`^${PAGE_LOCALE.referenceLabel}\s*:\s*(?:\d+\s+-\s+)?([A-Z0-9-]{5,40})$`,
);
const QUANTITY = /:\s*(\d{1,4})$/;
const OPENED = /window\.open\('([^']+)'/;
/** « /pdt2/1/2/3/4/115x115/<file>.jpg »: the same path serves larger sizes. */
const THUMBNAIL = /^(\/pdt2\/(?:[^/]+\/)+)\d+x\d+(\/[^/]+\.jpg)$/i;
/** Hosts the page may show a thumbnail from. */
const THUMBNAIL_HOSTS = ['www.cdiscount.com', CDISCOUNT_IMAGE_HOST];

const text = (el: Element) => cleanText(el.textContent);

function withQuantity(product: DetectedProduct, row: Element): DetectedProduct {
  const read = firstField(row, [SELECTORS.quantity], (el) => {
    const n = Number(QUANTITY.exec(text(el))?.[1]);
    return n > 0 ? n : null;
  });
  return read.value === null ? product : { ...product, quantity: read };
}

function photoOf(row: Element): Field<string> {
  return firstField(row, [SELECTORS.photo], (el) => {
    const src = el.getAttribute('src') ?? '';
    if (!isAllowedImageUrl(src, THUMBNAIL_HOSTS)) return null;
    const path = THUMBNAIL.exec(new URL(src).pathname);
    return path && `https://${CDISCOUNT_IMAGE_HOST}${path[1]}700x700${path[2]}`;
  });
}

/** The print button has no link: its address is in `onclick`. Both copies of the button give the same one. */
function invoiceOf(order: Element, pageUrl: URL, orderNumber: string | null): DocumentRef[] {
  for (const button of order.querySelectorAll(SELECTORS.billButton)) {
    const address = OPENED.exec(String(button.getAttribute('onclick')))?.[1];
    if (!address || !URL.canParse(address, pageUrl)) continue;
    const url = new URL(address, pageUrl);
    if (url.origin !== SHOP.origin || url.pathname !== BILL_PATH) continue;
    return [
      {
        id: documentId('invoice', 0),
        origin: 'detected',
        kind: 'invoice',
        label: documentLabel('invoice', shopHost(pageUrl.hostname), orderNumber, 0),
        url: url.href,
      },
    ];
  }
  return [];
}

export function createCdiscountExtractor(): MerchantExtractor {
  const base = createDeclaredExtractor(SHOP);

  function extract(doc: Document, pageUrl: URL): DetectedPurchase {
    const read = base.extract(doc, pageUrl);
    const order = doc.querySelector(SELECTORS.order);
    if (!order) return read;
    const orderNumber = firstField(
      order,
      [SELECTORS.reference],
      (el) => REFERENCE.exec(text(el))?.[1] ?? null,
    );
    const rows = order.querySelectorAll(SELECTORS.product);
    return {
      ...read,
      orderNumber,
      products: read.products.map((product, i) => ({
        ...withQuantity(product, rows.item(i)),
        imageUrl: photoOf(rows.item(i)),
      })),
      documents: invoiceOf(order, pageUrl, orderNumber.value),
    };
  }

  // No `extractOrders`: the page shows one order.
  const { id, displayName, domains, imageHosts, matchesUrl, isOrderPage } = base;
  return {
    id,
    displayName,
    domains,
    imageHosts,
    matchesUrl,
    isOrderPage,
    extract,
    resolveDocuments: async (doc, pageUrl) => extract(doc, pageUrl).documents,
  };
}
