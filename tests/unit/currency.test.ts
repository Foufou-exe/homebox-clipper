import { isDollarCurrency, resolveDollar, shownCurrency } from '@/shared/currency';

describe('currency of a detected price (#249)', () => {
  it.each(['USD', 'CAD', 'AUD', 'NZD', 'HKD', 'SGD', 'MXN', 'ARS'])(
    '%s is written with a $',
    (c) => {
      expect(isDollarCurrency(c)).toBe(true);
    },
  );

  it.each(['EUR', 'GBP', 'BRL', 'CHF', 'JPY', '', '$', 'NT$'])('%j is not', (c) => {
    expect(isDollarCurrency(c)).toBe(false);
  });

  it.each([
    ['$', 'CAD', 'CAD'],
    ['$', 'USD', 'USD'],
    ['$', 'EUR', '$'],
    ['$', null, '$'],
    ['$', undefined, '$'],
    ['USD', 'CAD', 'USD'],
    ['EUR', 'CAD', 'EUR'],
  ])('resolveDollar(%s, %s) → %s', (detected, candidate, expected) => {
    expect(resolveDollar(detected, candidate)).toBe(expected);
  });

  it.each([
    // Nothing read: the collection's currency, the euro while it is unknown.
    ['', 'CAD', 'CAD'],
    ['', null, 'EUR'],
    ['$', 'AUD', 'AUD'],
    ['GBP', 'CAD', 'GBP'],
  ])('shownCurrency(%j, %s) → %s', (detected, own, expected) => {
    expect(shownCurrency(detected, own)).toBe(expected);
  });
});
