/**
 * Shops described by a JSON file instead of a module (issue #185). Pure data: the catalogue of the interface reads
 * this list too, the extraction code is in `../declarative.ts`.
 */
import type { CatalogEntry } from '../catalog';
import type { PageLanguage } from '../amazon/stores';
import boulanger from './boulanger.json';

export interface DeclaredMerchant extends CatalogEntry {
  /** Anonymized real page where the selectors were seen, from the root of the repository. */
  readonly seenIn: string;
  /** Address of that page, without any personal value: proves that `orderPaths` covers it. */
  readonly seenAt: string;
  /** Paths of the order pages; the pages below them are included. */
  readonly orderPaths: readonly string[];
  /** Language of the page: month names and decimal separator. */
  readonly language: PageLanguage;
  /** Text written before the order number in the same element. */
  readonly orderNumberLabel?: string;
  /** Exact hosts of the product photos; empty: no photo. */
  readonly imageHosts: readonly string[];
  /** Replaces the query of the photo address, to ask for a larger size. */
  readonly imageQuery?: string;
  /** `product` and the fields are searched inside one order, the `product…` fields inside one product. */
  readonly selectors: {
    readonly order: string;
    readonly orderNumber: readonly string[];
    readonly orderDate: readonly string[];
    readonly total: readonly string[];
    readonly product: string;
    readonly productName: readonly string[];
    readonly productPrice: readonly string[];
    readonly productImage?: readonly string[];
    /** Links to the invoice PDFs, on the origin of the shop. */
    readonly invoiceLink?: readonly string[];
  };
}

/** TypeScript reads the texts of a JSON file as `string`: tests/unit/declared-merchants.test.ts checks every file. */
export const DECLARED_MERCHANTS = [boulanger] as unknown as readonly DeclaredMerchant[];
