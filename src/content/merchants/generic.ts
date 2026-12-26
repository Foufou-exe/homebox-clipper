/**
 * Generic extractor (issue #184): fallback for a page whose URL no merchant module matches. Reads only what is
 * readable without knowing the site: same-origin invoice links, order number and order date next to a known
 * label. Everything else is left to the user. Pure: no network, no side effect; the popup shows the result as a
 * suggestion.
 */
import type { DetectedPurchase, DocumentRef, Field } from '@/shared/types';
import { UNKNOWN_DOLLAR, isDollarCurrency } from '@/shared/currency';
import { shopHost } from '@/shared/shop-host';
import {
  CURRENCY_MARKER,
  DOLLAR_CODES,
  cleanText,
  parseOrderDate,
  parsePrice,
} from './amazon/parse';
import { SHORT_ORDER_LABELS } from './amazon/page-locales';
import type { PageLanguage } from './amazon/stores';
import { NOT_AN_INVOICE, documentId, documentLabel, isInvoiceText } from './document-labels';
import type { MerchantExtractor } from './types';

const NOT_FOUND = { value: null, reason: 'not_found' } as const;

/** Labels written before the order number (fr, en, de, es, it, nl). */
const ORDER_NUMBER_LABELS = [
  String.raw`n[°º]\s*(?:de\s+)?commande`,
  String.raw`num[ée]ro\s+de\s+commande`,
  String.raw`commande\s+n[°º]`,
  String.raw`order\s*(?:number|no\.?|id|#)`,
  String.raw`bestell(?:nummer|-?nr\.?)`,
  String.raw`n(?:[°º]|\.º|úmero)\s+de\s+pedido`,
  String.raw`pedido\s+n\.?º`,
  String.raw`numero\s+(?:dell'|d'|di\s+)?ordine`,
  String.raw`ordine\s+n\.?[°º]?`,
  'bestelnummer',
  'ordernummer',
];
/** `\b` first: « in ordine » must not read as « n ordine ». The value must hold a digit (checked below). */
const ORDER_NUMBER = new RegExp(
  String.raw`\b(?:${ORDER_NUMBER_LABELS.join('|')})\s*[:#.]?\s*([a-z0-9][a-z0-9_-]{2,39})(?![a-z0-9/_-])`,
  'gi',
);

/** Short label « N° F0000001 » (issue #227). Too vague alone: see `shortOrderOf`. */
const SHORT_NUMBER = new RegExp(
  String.raw`(?<![\p{L}\d])${SHORT_ORDER_LABELS.number}\s?:?\s?([a-z0-9][a-z0-9_-]{5,39})(?![\p{L}\d/_-])`,
  'giu',
);
/**
 * What makes the « N° » that follows something else than an order. On the same line only (see `pageText`): a link
 * « Suivre mon colis » says nothing of the order number below it.
 */
const NOT_AN_ORDER = new RegExp(
  String.raw`(?<!\p{L})(?:${SHORT_ORDER_LABELS.notAnOrder.join('|')})[.:]? ?$`,
  'iu',
);
const SHORT_DATE = new RegExp(String.raw`^\s?[-–|,·]?\s?${SHORT_ORDER_LABELS.date}\s(?=\d)`, 'i');

/** Labels written before the order date, per language: the date is read with the month names of that language. */
const ORDER_DATE_LABELS: Readonly<Record<PageLanguage, string>> = {
  fr: String.raw`date\s+de\s+(?:la\s+)?commande|command[ée]e?\s+le|commande\s+(?:pass[ée]e|effectu[ée]e)\s+le`,
  en: String.raw`order\s+date|ordered\s+on|order\s+placed(?:\s+on)?|date\s+ordered`,
  de: String.raw`bestelldatum|bestellt\s+am|bestellung\s+vom`,
  es: String.raw`fecha\s+(?:del?\s+)?pedido|pedido\s+realizado\s+el`,
  it: String.raw`data\s+(?:dell'|del\s+)?ordine|ordine\s+effettuato\s+il`,
  nl: String.raw`besteldatum|besteld\s+op|orderdatum`,
};

/**
 * Labels written before the total of the order, per language. Never « Sous-total »: the label must not follow a
 * letter or a hyphen. A qualifier such as « (TVA incluse) » or « TTC » may sit between the label and the amount.
 */
const TOTAL_LABELS: Readonly<Record<PageLanguage, string>> = {
  fr: String.raw`montant\s+total|total\s+ttc|total`,
  en: String.raw`order\s+total|grand\s+total|total`,
  de: 'gesamtbetrag|gesamtsumme',
  es: String.raw`importe\s+total|total`,
  it: String.raw`importo\s+totale|totale`,
  nl: 'totaalbedrag|totaal',
};
/** Read only on a page with one order number and no amount at a full label (issue #227). */
const SHORT_TOTAL_LABELS = { fr: SHORT_ORDER_LABELS.total } as const;
// A code after the amount: « 99,00 $ CAD », « $99.00 (CAD) ». It is left to a second amount when a number follows
// on the same line, or a dollar amount even on the next one; « €90 » below names its own currency.
const TRAILING_CODE = String.raw`(?:\s*(?:\((?:${DOLLAR_CODES})\)|(?:${DOLLAR_CODES})(?![a-z]|[^\S\n]*\d|\s*(?:(?:[A-Z]{1,3}\s?)?\$\s*\d|\d[\d.,]*[^\S\n]*\$))))?`;
// Up to two markers before the amount: « CAD $99.00 ».
const TOTAL_TAIL = new RegExp(
  String.raw`^(?:\s*\([^)]{0,30}\)|\s+ttc\b)?\s*:?\s*((?:${CURRENCY_MARKER}\s*){0,2}\d(?:[\d.,\s]*\d)?\s*(?:${CURRENCY_MARKER})?${TRAILING_CODE})`,
  'i',
);

/** Next sibling a reader sees: comments and blanks are skipped, a `<br>` is not. */
function nextVisible(node: Node): Node | null {
  let next = node.nextSibling;
  while (next && (next.nodeType === 8 || (next.nodeType === 3 && !cleanText((next as Text).data))))
    next = next.nextSibling;
  return next;
}

/**
 * True when two consecutive texts read as one label: at most one of them is in bold, and nothing separates them.
 * Never a `<span>`: pages often show it as a block, and joining two lines could mix two orders.
 */
function sameLabel(previous: Node, node: Node): boolean {
  const inline = (n: Node) => (n.parentElement?.matches('b,strong,em,i') ? n.parentElement : null);
  const next = nextVisible(previous);
  if (next) return next === node || next === inline(node);
  const bold = inline(previous);
  return bold !== null && nextVisible(bold) === node;
}

/**
 * Visible text of the page, one line per text node so that « Order # » and « 123 » never stick together. A word in
 * bold stays on the line of the text it belongs to: « Facture <b>N° 123</b> » names an invoice.
 */
function pageText(doc: Document): string {
  let text = '';
  let previous: Node | null = null;
  const walker = doc.createTreeWalker(
    doc.body ?? doc.documentElement,
    4 /* NodeFilter.SHOW_TEXT */,
  );
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    const part = cleanText((node as Text).data);
    if (!part || parent?.closest('script,style,noscript,template')) continue;
    text += `${previous && sameLabel(previous, node) ? ' ' : '\n'}${part}`;
    previous = node;
  }
  return text.trimStart();
}

/** Distinct order numbers next to a full label. */
function orderNumbersOf(text: string): string[] {
  const seen = new Map<string, string>();
  for (const [, id = ''] of text.matchAll(ORDER_NUMBER))
    if (/\d/.test(id) && !seen.has(id.toUpperCase())) seen.set(id.toUpperCase(), id);
  return [...seen.values()];
}

interface ShortNumber {
  id: string;
  date: string | null;
  /** The page treats it as an order: its date or an amount follows, or it is a title of its own. */
  isOrder: boolean;
}

/** Date written right after a short number: « Le 12/03/2026 ». */
function shortDateOf(after: string): string | null {
  const label = SHORT_DATE.exec(after)?.[0];
  return label === undefined
    ? null
    : parseOrderDate(after.slice(label.length, label.length + 40), 'fr', 'DMY');
}

/** Numbers next to the short label, in page order, without those that name something else than an order. */
function shortNumbersOf(text: string, doc: Document): ShortNumber[] {
  const titles = new Set(
    Array.from(doc.querySelectorAll('h1,h2,h3,h4,h5,h6,[role="heading"]'), (el) =>
      cleanText(el.textContent),
    ),
  );
  const all = [...text.matchAll(SHORT_NUMBER)];
  return all.flatMap((m, i) => {
    const [, id = ''] = m;
    if (!/\d/.test(id) || NOT_AN_ORDER.test(text.slice(Math.max(0, m.index - 20), m.index)))
      return [];
    const end = m.index + m[0].length;
    const after = text.slice(end, Math.min(all[i + 1]?.index ?? Infinity, end + 120));
    const date = shortDateOf(after);
    const isOrder =
      date !== null ||
      titles.has(cleanText(m[0])) ||
      amountsOf(after, SHORT_TOTAL_LABELS).length > 0;
    return [{ id, date, isOrder }];
  });
}

const distinct = (ids: string[]) => new Set(ids.map((id) => id.toUpperCase())).size;

/** Order written « N° F0000001 Le 12/03/2026 », when it is the only « N° … » of the page. */
function shortOrderOf(shorts: ShortNumber[]): { number: string; date: string } | null {
  if (distinct(shorts.map((s) => s.id)) !== 1) return null;
  for (const { id, date } of shorts) if (date) return { number: id, date };
  return null;
}

function orderDateOf(text: string, doc: Document): string | null {
  // shortcut: a numeric English date is read day first unless the page says en-US; a page in another language with
  // an ambiguous date is left to the user.
  const numericOrder = doc.documentElement.lang.toLowerCase() === 'en-us' ? 'MDY' : 'DMY';
  for (const [lang, labels] of Object.entries(ORDER_DATE_LABELS) as [PageLanguage, string][]) {
    for (const m of text.matchAll(new RegExp(String.raw`\b(?:${labels})\s*:?`, 'gi'))) {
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
  const [only = null, ...others] = amounts;
  return others.length === 0 ? only : null;
}

function amountsOf(
  text: string,
  byLanguage: Partial<Record<PageLanguage, string>>,
): { amount: number; currency: string }[] {
  const seen = new Map<string, { amount: number; currency: string }>();
  for (const [lang, labels] of Object.entries(byLanguage) as [PageLanguage, string][]) {
    for (const m of text.matchAll(
      new RegExp(String.raw`(?<![\p{L}-])(?:${labels})(?!\p{L})`, 'giu'),
    )) {
      const tail = TOTAL_TAIL.exec(text.slice(m.index + m[0].length, m.index + m[0].length + 60));
      const price = tail?.[1] ? parsePrice(tail[1], lang) : null;
      if (price) seen.set(`${price.amount} ${price.currency}`, price);
    }
  }
  const all = [...seen.values()];
  // « $99.00 » and « $99.00 CAD » are one amount: the named dollar wins.
  return all.filter(
    (a) =>
      a.currency !== UNKNOWN_DOLLAR ||
      !all.some((b) => b.amount === a.amount && isDollarCurrency(b.currency)),
  );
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
      url = new URL(a.getAttribute('href') as string, pageUrl); // the selector requires `href`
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

type Read = Pick<DetectedPurchase, 'orderNumber' | 'orderDate' | 'documents'> & {
  total: NonNullable<DetectedPurchase['total']>;
};

/**
 * Both label formats count together. Without a full label, several short numbers are also orders when a single one
 * is known to be, or when the page links several invoices.
 */
function hasSeveralOrders(
  full: string[],
  shorts: ShortNumber[],
  doc: Document,
  pageUrl: URL,
): boolean {
  const orders = shorts.filter((s) => s.isOrder).map((s) => s.id);
  if (distinct([...full, ...orders]) > 1) return true;
  if (full.length > 0 || distinct(shorts.map((s) => s.id)) < 2) return false;
  return (
    orders.length > 0 ||
    documentsOf(doc, pageUrl, null).filter((d) => d.kind === 'invoice').length > 1
  );
}

/** Several orders on the page (issue #227): nothing is read, an invoice could belong to any of them. */
function read(doc: Document, pageUrl: URL): Read {
  const text = pageText(doc);
  const numbers = orderNumbersOf(text);
  const nothing: Read = {
    orderNumber: NOT_FOUND,
    orderDate: NOT_FOUND,
    total: NOT_FOUND,
    documents: [],
  };
  const shorts = shortNumbersOf(text, doc);
  if (hasSeveralOrders(numbers, shorts, doc, pageUrl)) return nothing;
  const short = numbers.length === 0 ? shortOrderOf(shorts) : null;
  const total = totalOf(text, numbers.length === 1 || short !== null);
  // A short label needs a second clue of an order: an amount or an invoice.
  const confirmed =
    short && (total || documentsOf(doc, pageUrl, null).some((d) => d.kind === 'invoice'))
      ? short
      : null;
  const orderNumber = numbers[0] ?? confirmed?.number ?? null;
  return {
    orderNumber: found(
      orderNumber,
      confirmed ? 'text:short-order-label' : 'text:order-number-label',
    ),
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
      // A detected document always has its `url`.
      p.documents.some(
        (d) => d.kind === 'invoice' && /\.pdf$/i.test(new URL(d.url as string).pathname),
      )
    );
  },
  resolveDocuments: async (doc, pageUrl) => read(doc, pageUrl).documents,
};
