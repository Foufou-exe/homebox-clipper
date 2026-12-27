import { createAmazonExtractor } from './amazon/extractor';
import { AMAZON_STORES } from './amazon/stores';
import { createCdiscountExtractor } from './cdiscount/extractor';
import { createDeclaredExtractor } from './declarative';
import { DECLARED_MERCHANTS } from './declared';
import { createFnacExtractor } from './fnac/extractor';
import { GENERIC_EXTRACTOR } from './generic';
import type { MerchantExtractor } from './types';

/** Registry of merchant extractors: one per Amazon store, then the other shops. Any addition must also appear in MERCHANTS.md. */
export const MERCHANTS: readonly MerchantExtractor[] = [
  ...AMAZON_STORES.map(createAmazonExtractor),
  ...DECLARED_MERCHANTS.map(createDeclaredExtractor),
  createCdiscountExtractor(),
  createFnacExtractor(),
];

/** Module of the URL; without one, the generic extractor on an https page (issue #184); otherwise none. */
export function merchantFor(url: URL): MerchantExtractor | undefined {
  return (
    MERCHANTS.find((m) => m.matchesUrl(url)) ??
    (GENERIC_EXTRACTOR.matchesUrl(url) ? GENERIC_EXTRACTOR : undefined)
  );
}
