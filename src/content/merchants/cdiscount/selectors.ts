/**
 * ONLY file containing Cdiscount selectors (issue #55). No page-language text here: it lives in page-locales.ts.
 * Seen: tests/fixtures/cdiscount/real-order-details.html.
 */
export const SELECTORS = {
  order: '#order-summary',
  // Cut out of `reference`.
  orderNumber: [],
  orderDate: ['.czOrderHeaderBlocLeft .date span'],
  // The total is a bare text among the date and the reference: not read.
  total: [],
  product: '.czCmdDetailItem',
  productName: ['.czPrdDesc strong'],
  productPrice: ['#orderPrice span'],
  // Read by the module: the address is rewritten to a larger picture.
  photo: 'img.czPrdImg',
  // What a description of a shop cannot hold.
  reference: '.czOrderCustomerReference',
  quantity: '#orderQuantity',
  billButton: '.czBillRecap base-button[onclick]',
} as const;
