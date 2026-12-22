/**
 * Generic extractor (issue #184): fallback for a page whose URL no merchant module matches. Reads only what is
 * readable without knowing the site: same-origin invoice links, order number and order date next to a known
 * label. Everything else is left to the user. Pure: no network, no side effect; the popup shows the result as a
 * suggestion.
 */
import type { DetectedPurchase, DocumentRef, Field } from '@/shared/types';
import { shopHost } from '@/shared/shop-host';
import { cleanText, parseOrderDate, parsePrice } from './amazon/parse';
import type { PageLanguage } from './amazon/stores';
import { NOT_AN_INVOICE, documentId, documentLabel, isInvoiceText } from './document-labels';
import type { MerchantExtractor } from './types';

const NOT_FOUND = { value: null, reason: 'not_found' } as const;

/** Labels written before the order number (fr, en, de, es, it, nl). */
const ORDER_NUMBER_LABELS = [
  'n[°º]\\s*(?:de\\s+)?commande',
  'num[ée]ro\\s+de\\s+commande',
  'commande\\s+n[°º]',
  'order\\s*(?:number|no\\.?|id|#)',
  'bestell(?:nummer|-?nr\\.?)',
  'n(?:[°º]|\\.º|úmero)\\s+de\\s+pedido',
  'pedido\\s+n\\.?º',
  "numero\\s+(?:dell'|d'|di\\s+)?ordine",
  'ordine\\s+n\\.?[°º]?',
  'bestelnummer',
  'ordernummer',
];
/** `\b` first: « in ordine » must not read as « n ordine ». The value must hold a digit (checked below). */
const ORDER_NUMBER = new RegExp(
  `\\b(?:${ORDER_NUMBER_LABELS.join('|')})\\s*[:#.]?\\s*([a-z0-9][a-z0-9_-]{2,39})(?![a-z0-9/_-])`,
  'gi',
);

/**
 * Short label « N° F0000001 » (issue #227), read only when no full label is found. Too vague alone: see `shortOrderOf`.
 * Company, customer, parcel, article and contract numbers are never orders.
 */
const SHORT_NUMBER =
  /(?<!(?:siret|siren|rcs|tva|client|suivi|colis|t[ée]l|t[ée]l[ée]phone|fax|article|r[ée]f|r[ée]f[ée]rence|s[ée]rie|livraison|devis|contrat)\.?\s*)(?<![\p{L}\d])n[°º]\s*:?\s*([a-z0-9][a-z0-9_-]{5,39})(?![\p{L}\d/_-])/giu;

/** Labels written before the order date, per language: the date is read with the month names of that language. */
const ORDER_DATE_LABELS: Readonly<Record<PageLanguage, string>> = {
  fr: 'date\\s+de\\s+(?:la\\s+)?commande|command[ée]e?\\s+le|commande\\s+(?:pass[ée]e|effectu[ée]e)\\s+le',
  en: 'order\\s+date|ordered\\s+on|order\\s+placed(?:\\s+on)?|date\\s+ordered',
  de: 'bestelldatum|bestellt\\s+am|bestellung\\s+vom',
  es: 'fecha\\s+(?:del?\\s+)?pedido|pedido\\s+realizado\\s+el',
  it: "data\\s+(?:dell'|del\\s+)?ordine|ordine\\s+effettuato\\s+il",
  nl: 'besteldatum|besteld\\s+op|orderdatum',
};

/**
 * Labels written before the total of the order, per language. Never « Sous-total »: the label must not follow a
 * letter or a hyphen. A qualifier such as « (TVA incluse) » or « TTC » may sit between the label and the amount.
 */
const TOTAL_LABELS: Readonly<Record<PageLanguage, string>> = {
  fr: 'montant\\s+total|total\\s+ttc|total',
  en: 'order\\s+total|grand\\s+total|total',
  de: 'gesamtbetrag|gesamtsumme',
  es: 'importe\\s+total|total',
  it: 'importo\\s+totale|totale',
  nl: 'totaalbedrag|totaal',
};
/** Read only on a page with one order number and no amount at a full label (issue #227). */
const SHORT_TOTAL_LABELS = { fr: 'montant(?=\\s*:)' } as const;
const CUR = '(?:€|\\$|£|EUR|USD|GBP)';
const TOTAL_TAIL = new RegExp(`^(?:\\s*\\([^)]{0,30}\\)|\\s+ttc\\b)?\\s*:?\\s*((?:${CUR}\\s*)?\\d(?:[\\d.,\\s]*\\d)?\\s*(?:${CUR})?)`, 'i');

/** Visible text of the page, one space between text nodes so that « Order # » and « 123 » never stick together. */
function pageText(doc: Document): string {
  const parts: string[] = [];
  const walker = doc.createTreeWalker(
    doc.body ?? doc.documentElement,
    4 /* NodeFilter.SHOW_TEXT */,
  );
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest('script,style,noscript,template'))
      parts.push(node.nodeValue ?? '');
  }
  return cleanText(parts.join(' '));
}

/** Distinct order numbers next to a full label. */
function orderNumbersOf(text: string): string[] {
  const seen = new Map<string, string>();
  for (const [, id = ''] of text.matchAll(ORDER_NUMBER))
    if (/\d/.test(id) && !seen.has(id.toUpperCase())) seen.set(id.toUpperCase(), id);
  return [...seen.values()];
}

/** Distinct numbers next to the short label. */
const shortNumbersOf = (text: string) => [
  ...new Set([...text.matchAll(SHORT_NUMBER)].flatMap(([, id = '']) => (/\d/.test(id) ? [id.toUpperCase()] : []))),
];

/** Date written right after a short number: « Le 12/03/2026 ». */
function shortDateAfter(text: string, m: RegExpExecArray): string | null {
  const after = /^\s*[-–|,·]?\s*le\s+(\d.{0,39})/i.exec(text.slice(m.index + m[0].length));
  return after?.[1] ? parseOrderDate(after[1], 'fr', 'DMY') : null;
}

/**
 * Order written « N° F0000001 Le 12/03/2026 ». Any other « N° … » on the page means doubt (several orders): nothing
 * is read. An invoice number is counted for that doubt, but is never taken as the order number.
 */
function shortOrderOf(text: string): { number: string; date: string } | null {
  if (shortNumbersOf(text).length !== 1) return null;
  for (const m of text.matchAll(SHORT_NUMBER)) {
    if (!/\d/.test(m[1] ?? '') || /facture\s*$/i.test(text.slice(0, m.index))) continue;
    const date = shortDateAfter(text, m);
    if (m[1] && date) return { number: m[1], date };
  }
  return null;
}

function orderDateOf(text: string, doc: Document): string | null {
  // shortcut: a numeric English date is read day first unless the page says en-US; a page in another language with
  // an ambiguous date is left to the user.
  const numericOrder = doc.documentElement.lang.toLowerCase() === 'en-us' ? 'MDY' : 'DMY';
  for (const [lang, labels] of Object.entries(ORDER_DATE_LABELS) as [PageLanguage, string][]) {
    for (const m of text.matchAll(new RegExp(`\\b(?:${labels})\\s*:?`, 'gi'))) {
      const date = parseOrderDate(
        text.slice(m.index + m[0].length, m.index + m[0].length + 40),
        lang,
        numericOrder,
      );
      if (date) return date;
    }
  }
  return null;
}

/**
 * Total of the order, read next to a known label with the price parser of the Amazon stores. Several different
 * amounts (one per parcel, a cart total next to the order total) mean doubt: nothing is proposed.
 */
function totalOf(text: string, short: boolean): { amount: number; currency: string } | null {
  const seen = amountsOf(text, TOTAL_LABELS);
  const amounts = seen.length === 0 && short ? amountsOf(text, SHORT_TOTAL_LABELS) : seen;
  return amounts.length === 1 ? amounts[0] ?? null : null;
}

function amountsOf(text: string, byLanguage: Partial<Record<PageLanguage, string>>): { amount: number; currency: string }[] {
  const seen = new Map<string, { amount: number; currency: string }>();
  for (const [lang, labels] of Object.entries(byLanguage) as [PageLanguage, string][]) {
    for (const m of text.matchAll(new RegExp(`(?<![\\p{L}-])(?:${labels})(?!\\p{L})`, 'giu'))) {
      const tail = TOTAL_TAIL.exec(text.slice(m.index + m[0].length, m.index + m[0].length + 60));
      const price = tail?.[1] ? parsePrice(tail[1], lang) : null;
      if (price) seen.set(`${price.amount} ${price.currency}`, price);
    }
  }
  return [...seen.values()];
}

/** Same-origin links whose text names an invoice, or that point to a PDF; in page order, without duplicates. */
function documentsOf(doc: Document, pageUrl: URL, orderNumber: string | null): DocumentRef[] {
  const slug = shopHost(pageUrl.hostname);
  const seen = new Set<string>();
  const docs: DocumentRef[] = [];
  let invoices = 0;
  let others = 0;
  for (const a of doc.querySelectorAll('a[href]')) {
    let url: URL;
    try {
      url = new URL(a.getAttribute('href') ?? '', pageUrl);
    } catch {
      continue;
    }
    if (url.origin !== pageUrl.origin || seen.has(url.href)) continue;
    const text = cleanText(
      [a.textContent, a.getAttribute('aria-label'), a.getAttribute('title')].join(' '),
    );
    if (isInvoiceText(text)) {
      docs.push({
        id: documentId('invoice', invoices),
        origin: 'detected',
        kind: 'invoice',
        label: documentLabel('invoice', slug, orderNumber, invoices),
        url: url.href,
      });
      invoices++;
    } else if (url.pathname.toLowerCase().endsWith('.pdf') && !NOT_AN_INVOICE.test(text)) {
      // A PDF of unknown nature (terms, catalogue): offered as an order document, never as an invoice; the same
      // exclusions apply (credit note, return label, summary). Fixed label, never the file name of the link: it
      // becomes the upload file name.
      docs.push({
        id: `detected-other-${others}`,
        origin: 'detected',
        kind: 'order_document',
        label: documentLabel('order_document', slug, orderNumber, others),
        url: url.href,
      });
      others++;
    } else continue;
    seen.add(url.href);
  }
  return docs;
}

const found = (value: string | null, selector: string): Field<string> =>
  value === null ? NOT_FOUND : { value, selector };

type Read = Pick<DetectedPurchase, 'orderNumber' | 'orderDate' | 'documents'> & { total: NonNullable<DetectedPurchase['total']> };

/** Several short numbers are orders only with a second clue: one has its date, or the page links several invoices. */
function severalShortOrders(text: string, doc: Document, pageUrl: URL): boolean {
  if (shortNumbersOf(text).length < 2) return false;
  return (
    [...text.matchAll(SHORT_NUMBER)].some((m) => shortDateAfter(text, m) !== null) ||
    documentsOf(doc, pageUrl, null).filter((d) => d.kind === 'invoice').length > 1
  );
}

/** Several orders on the page (issue #227): nothing is read, an invoice could belong to any of them. */
function read(doc: Document, pageUrl: URL): Read {
  const text = pageText(doc);
  const numbers = orderNumbersOf(text);
  const nothing: Read = { orderNumber: NOT_FOUND, orderDate: NOT_FOUND, total: NOT_FOUND, documents: [] };
  if (numbers.length > 1 || (numbers.length === 0 && severalShortOrders(text, doc, pageUrl))) return nothing;
  const short = numbers.length === 0 ? shortOrderOf(text) : null;
  const total = totalOf(text, numbers.length === 1 || short !== null);
  // A short label needs a second clue of an order: an amount or an invoice.
  const confirmed = short && (total || documentsOf(doc, pageUrl, null).some((d) => d.kind === 'invoice')) ? short : null;
  const orderNumber = numbers[0] ?? confirmed?.number ?? null;
  return {
    orderNumber: found(orderNumber, confirmed ? 'text:short-order-label' : 'text:order-number-label'),
    orderDate: found(orderDateOf(text, doc) ?? confirmed?.date ?? null, 'text:order-date-label'),
    total: total ? { value: total, selector: 'text:total-label' } : NOT_FOUND,
    documents: documentsOf(doc, pageUrl, orderNumber),
  };
}

export const GENERIC_EXTRACTOR: MerchantExtractor = {
  id: 'generic',
  displayName: 'Generic',
  domains: [],
  imageHosts: [],
  matchesUrl: (url) => url.protocol === 'https:',
  extract(doc, pageUrl) {
    return {
      source: 'generic',
      pageUrl: pageUrl.origin + pageUrl.pathname,
      seller: NOT_FOUND,
      products: [],
      ...read(doc, pageUrl),
    };
  },
  // An order number, or an invoice that is a PDF, makes an order page; a bare PDF (terms, catalogue) or an account menu
  // link (« Mes factures », shown on every page of a shop) does not.
  isOrderPage(doc, pageUrl) {
    const p = GENERIC_EXTRACTOR.extract(doc, pageUrl);
    return (
      p.orderNumber.value !== null ||
      p.documents.some((d) => d.kind === 'invoice' && /\.pdf$/i.test(new URL(d.url ?? '').pathname))
    );
  },
  resolveDocuments: async (doc, pageUrl) => read(doc, pageUrl).documents,
};
