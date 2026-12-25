/** Technical sub-domains that say nothing about the shop (issue #184): « secure.fnac.com » is the shop « fnac.com ». */
const TECHNICAL_PREFIXES = new Set([
  'www',
  'secure',
  'account',
  'accounts',
  'my',
  'order',
  'orders',
  'client',
  'clients',
  'espace-client',
  'checkout',
  'shop',
  'm',
]);
/** What is left must never be a bare public suffix such as « co.uk » (« shop.co.uk » stays as it is). */
const BARE_SUFFIX = /^(?:co|com|org|net|gov|ac|ne|or)\.[a-z]{2}$/;

/**
 * Name of a shop taken from the host of its page, for display and file names only (never for a security check:
 * downloads keep the exact origin). Technical prefixes are removed from the left while at least two labels remain.
 */
export function shopHost(hostname: string): string {
  const labels = hostname.toLowerCase().split('.');
  while (
    labels.length > 2 &&
    TECHNICAL_PREFIXES.has(labels[0] as string) && // more than two labels
    !BARE_SUFFIX.test(labels.slice(1).join('.'))
  )
    labels.shift();
  // shortcut: with exactly two labels (« www.com ») nothing is removed; a prefix like « m » is only stripped from 3+ labels.
  return labels.join('.');
}
