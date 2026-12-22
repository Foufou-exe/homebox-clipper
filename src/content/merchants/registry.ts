import { createAmazonExtractor } from './amazon/extractor';
import { AMAZON_STORES } from './amazon/stores';
import { BOULANGER_EXTRACTOR } from './boulanger/extractor';
import { GENERIC_EXTRACTOR } from './generic';
import type { MerchantExtractor } from './types';

/** Registry of merchant extractors: one per Amazon store, then the other shops. Any addition must also appear in MERCHANTS.md. */
export const MERCHANTS: readonly MerchantExtractor[] = [...AMAZON_STORES.map(createAmazonExtractor), BOULANGER_EXTRACTOR];

/** Module of the URL; without one, the generic extractor on an https page (issue #184); otherwise none. */
export function merchantFor(url: URL): MerchantExtractor | undefined {
  return MERCHANTS.find((m) => m.matchesUrl(url)) ?? (GENERIC_EXTRACTOR.matchesUrl(url) ? GENERIC_EXTRACTOR : undefined);
}
