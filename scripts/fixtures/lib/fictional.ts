/** Fictional values of the project (FR-003): the only ones a fixture may contain. */
export const FICTIONAL = {
  orderNumber: '999-0000000-0000001',
  name: 'Jean Exemple',
  ip: '192.0.2.10',
  host: 'example.com',
} as const;

/** Hosts reserved for documentation (RFC 2606): accepted in fixtures. */
export const RESERVED_DOMAINS = ['example.com', 'example.net', 'example.org'] as const;

const SEPARATORS = /[\s\-._/()+]/g;

/**
 * True when the value is of a fictional shape: once the separators are removed it is only digits, made of
 * zeros with at most a `999` prefix and a final counter of 1 to 3 digits.
 */
export function isFictionalShape(value: string): boolean {
  const digits = value.replace(SEPARATORS, '');
  if (!/^\d+$/.test(digits)) return false;
  const rest = digits.startsWith('999') && digits.length > 3 ? digits.slice(3) : digits;
  return /^0+$/.test(rest) || /^0{3,}\d{1,3}$/.test(rest);
}

/** True when `host` is `domain` or one of its subdomains (case-insensitive). */
export function isHostOrSubdomain(host: string, domain: string): boolean {
  const h = host.toLowerCase();
  const d = domain.toLowerCase();
  return h === d || h.endsWith(`.${d}`);
}

export function isReservedHost(host: string, extra: readonly string[] = []): boolean {
  return [...RESERVED_DOMAINS, ...extra].some((d) => isHostOrSubdomain(host, d));
}

/** Postal codes that are fictional: all zeros, and `75000` (not a delivery code of Paris, used by the Amazon.fr fixtures). */
export const FICTIONAL_POSTAL_CODES: readonly string[] = ['00000', '75000'];
