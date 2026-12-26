/**
 * Currency of a detected price (#249). It is only a label: HomeBox receives the number alone. A `$` whose dollar
 * the page does not name is kept as `$` until a shop or a collection says which one it is.
 */

export const UNKNOWN_DOLLAR = '$';

/** True for an ISO 4217 code written with a `$` (USD, CAD, AUD, MXN...). */
export function isDollarCurrency(code: string): boolean {
  try {
    const format = new Intl.NumberFormat('en', {
      style: 'currency',
      currency: code,
      currencyDisplay: 'narrowSymbol',
    });
    return format.formatToParts(0).some((p) => p.type === 'currency' && p.value === UNKNOWN_DOLLAR);
  } catch {
    return false; // not a currency code
  }
}

/** A bare `$` becomes `candidate` when that currency is a dollar; anything else is left as detected. */
export function resolveDollar(detected: string, candidate: string | null | undefined): string {
  return detected === UNKNOWN_DOLLAR && candidate && isDollarCurrency(candidate)
    ? candidate
    : detected;
}

/**
 * Currency shown in the popup: `own` is the currency of the HomeBox collection (null while unread). `''` means no
 * price was read and the shop is unknown.
 */
export function shownCurrency(detected: string, own: string | null): string {
  // shortcut: a bare `$` on an unknown foreign shop takes the user's dollar; read the shop's country if it matters.
  return detected === '' ? (own ?? 'EUR') : resolveDollar(detected, own);
}
