import type { DetectedProduct, DetectedPurchase, DocumentRef } from '@/shared/types';
import type { MerchantId } from '@/shared/merchant-ids';

/** Contract of a merchant extractor (contracts/merchant-extractor.md). */
export interface MerchantExtractor {
  id: MerchantId;
  /** Name shown in the interface and in the texts sent to HomeBox ("Amazon.de"). */
  displayName: string;
  /** Supported host names (used to keep MERCHANTS.md consistent with the code). */
  domains: readonly string[];
  /**
   * Exact hosts allowed for the product photo. Required: every merchant must declare one.
   * An empty list means "this merchant provides no photo".
   */
  imageHosts: readonly string[];
  /** True if the URL belongs to this merchant (tested before any injection). */
  matchesUrl(url: URL): boolean;
  /** Optional: the order pages alone, for a merchant whose `matchesUrl` takes its whole site. */
  matchesOrderUrl?(url: URL): boolean;
  /** True if the document is an order detail page (DOM marker, or known path and readable order number). */
  isOrderPage(doc: Document, pageUrl: URL): boolean;
  /** Pure extraction, with no network access or side effect. Never throws. */
  extract(doc: Document, pageUrl: URL): DetectedPurchase;
  /**
   * Issue #227, optional: every order of a page that lists several, in page order, each with its own products and
   * documents. Pure like `extract`, never throws; an order that cannot be read is returned with `not_found` fields,
   * never dropped. `isOrderPage` must accept that page. With fewer than two orders, `extract` is used instead; with
   * two or more, neither `resolveDocuments` nor `resolveProductIdentifiers` runs: `documents` must be complete.
   */
  extractOrders?(doc: Document, pageUrl: URL): DetectedPurchase[];
  /** Resolves the real PDF URLs (e.g. the "Facture" menu). Same origin only. */
  resolveDocuments(
    doc: Document,
    pageUrl: URL,
    fetchSameOrigin: typeof fetch,
  ): Promise<DocumentRef[]>;
  /**
   * Spec 027, optional: reads the product page of each product (same origin only, no cookie) and returns the products
   * with `manufacturer` and `modelNumber`. Never throws; absent for a merchant that reads no product page.
   */
  resolveProductIdentifiers?(
    products: readonly DetectedProduct[],
    fetchSameOrigin: typeof fetch,
  ): Promise<DetectedProduct[]>;
}
