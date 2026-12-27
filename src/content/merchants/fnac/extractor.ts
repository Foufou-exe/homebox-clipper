/**
 * Fnac (issue #56): described like a JSON shop, but a module, because a file must find a price per product and this
 * page shows none.
 */
import { FNAC_IMAGE_HOST } from '@/shared/image';
import { FNAC } from '../catalog';
import type { DeclaredMerchant } from '../declared';
import { createDeclaredExtractor } from '../declarative';
import type { MerchantExtractor } from '../types';
import { PAGE_LOCALE } from './page-locales';
import { SELECTORS } from './selectors';

const SHOP: DeclaredMerchant = {
  ...FNAC,
  seenIn: 'tests/fixtures/fnac/real-order-details.html',
  seenAt: 'https://secure.fnac.com/account/order/id/999-0000000-0000001/0',
  orderPaths: ['/account/order/id'],
  language: 'fr',
  orderNumberLabel: PAGE_LOCALE.orderNumberLabel,
  // Sends no CORS header: the popup asks for this host before a photo is uploaded.
  // shortcut: the 150 px thumbnail of the order page; a larger address has to be seen on a real page first.
  imageHosts: [FNAC_IMAGE_HOST],
  selectors: SELECTORS,
};

export const createFnacExtractor = (): MerchantExtractor => createDeclaredExtractor(SHOP);
