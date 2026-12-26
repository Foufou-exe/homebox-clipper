/**
 * Cdiscount (issue #55): the shop is described like a JSON one; this module adds what a description cannot say, a
 * quantity, an order number cut out of the reference and an invoice behind a button. Selectors seen:
 * tests/fixtures/cdiscount/real-order-details.html.
 */
import { shopHost } from '@/shared/shop-host';
import type { DetectedProduct, DetectedPurchase, DocumentRef } from '@/shared/types';
import { firstField } from '../amazon/extractor';
import { cleanText } from '../amazon/parse';
import { CDISCOUNT } from '../catalog';
import type { DeclaredMerchant } from '../declared';
import { createDeclaredExtractor } from '../declarative';
import { documentId, documentLabel } from '../document-labels';
import type { MerchantExtractor } from '../types';

const SHOP: DeclaredMerchant = {
  ...CDISCOUNT,
  seenIn: 'tests/fixtures/cdiscount/real-order-details.html',
  seenAt: 'https://clients.cdiscount.com/DisplayOrderTrackingByScopusId/999-0000000-0000001.html',
  orderPaths: ['/DisplayOrderTrackingByScopusId'],
  language: 'fr',
  // The image servers refuse an anonymous cross-origin read, and no host permission is added: no photo.
  imageHosts: [],
  selectors: {
    order: '#order-summary',
    // Cut out of the reference below.
    orderNumber: [],
    orderDate: ['.czOrderHeaderBlocLeft .date span'],
    // The total is a bare text among the date and the reference: not read.
    total: [],
    product: '.czCmdDetailItem',
    productName: ['.czPrdDesc strong'],
    productPrice: ['#orderPrice span'],
  },
};
/** What a description cannot hold. */
const REFERENCE_BLOCK = '.czOrderCustomerReference';
const QUANTITY_BLOCK = '#orderQuantity';
const BILL_BUTTON = '.czBillRecap base-button[onclick]';
/** The only address the print button may give. */
const BILL_PATH = '/Order/OrderTracking/PrintBill.aspx';

/** « Référence : 111111111 - 99900000000A0A0 »: the second group is the order number. */
const REFERENCE = /^Référence\s*:\s*(?:\d+\s+-\s+)?([A-Z0-9-]{5,40})$/;
const QUANTITY = /:\s*(\d{1,4})$/;
const OPENED = /window\.open\('([^']+)'/;

const text = (el: Element) => cleanText(el.textContent);

function withQuantity(product: DetectedProduct, row: Element): DetectedProduct {
  const read = firstField(row, [QUANTITY_BLOCK], (el) => {
    const n = Number(QUANTITY.exec(text(el))?.[1]);
    return n > 0 ? n : null;
  });
  return read.value === null ? product : { ...product, quantity: read };
}

/** The print button has no link: its address is in `onclick`. Both copies of the button give the same one. */
function invoiceOf(order: Element, pageUrl: URL, orderNumber: string | null): DocumentRef[] {
  for (const button of order.querySelectorAll(BILL_BUTTON)) {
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
    const order = doc.querySelector(SHOP.selectors.order);
    if (!order) return read;
    const orderNumber = firstField(
      order,
      [REFERENCE_BLOCK],
      (el) => REFERENCE.exec(text(el))?.[1] ?? null,
    );
    const rows = order.querySelectorAll(SHOP.selectors.product);
    return {
      ...read,
      orderNumber,
      products: read.products.map((product, i) => withQuantity(product, rows.item(i))),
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
