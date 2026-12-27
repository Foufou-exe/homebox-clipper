/**
 * The only file containing Fnac selectors. Seen on tests/fixtures/fnac (wide and narrow layouts). The class names end
 * with a build hash, hence the prefixes; the date and the number share a class, their icons tell them apart.
 */
export const SELECTORS = {
  // The page is empty until its script has drawn the products.
  order: '#root:has([data-testid="article-href"])',
  orderNumber: ['.icon-i_298_parcel_dark + div [class*="number-order_"]'],
  orderDate: ['.icon-i_299_calendar_dark + div [class*="number-order_"]'],
  total: ['[class*="total-price_"]'],
  product: '[data-testid="article-href"]',
  productName: ['p[class*="description_"]', 'p'],
  productImage: ['img[data-testid="image-article"]'],
  // The page shows no price per product: nothing is invented from the total.
  productPrice: [],
  invoiceLink: ['a[data-testid="invoice-url-id"]'],
};
