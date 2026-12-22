/**
 * The only selectors of the Boulanger module, all relative to one order (except `order`).
 * seen: tests/fixtures/boulanger/real-orders-list.html
 */
export const SELECTORS = {
  order: '.ordersList article.order',
  orderNumber: ['.orderHeader .orderId', '.orderId'],
  orderDate: ['.orderMetaRow time', '.orderHeader time'],
  /** Date and amount share this markup: only the amount has a currency. */
  total: ['.orderMetaRow strong', '.orderHeader strong'],
  product: '.productSection',
  productName: ['.productSheetLink', '.productLabel'],
  productPrice: ['.productPrice', '.productInfo p'],
  productImage: ['.thumbnailWrapper img', 'img.thumbnail'],
} as const;
