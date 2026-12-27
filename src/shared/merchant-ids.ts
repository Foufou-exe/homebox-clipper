/**
 * Identifiers of the merchants (one per Amazon store, one per other shop), shared by the contracts (`DetectedPurchase.source`,
 * `DraftPhoto.merchantId`) and the merchant modules. Never renamed: persisted in `DraftPhoto.merchantId`.
 */
export type AmazonStoreId =
  | 'amazon.fr'
  | 'amazon.de'
  | 'amazon.es'
  | 'amazon.it'
  | 'amazon.com.be'
  | 'amazon.nl'
  | 'amazon.co.uk'
  | 'amazon.com';

/** `generic`: a page without a merchant module, read by the generic extractor (issue #184). Never in the catalogue. */
export type MerchantId = AmazonStoreId | 'boulanger.com' | 'cdiscount.com' | 'fnac.com' | 'generic';
