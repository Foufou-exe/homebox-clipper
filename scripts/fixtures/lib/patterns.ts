/**
 * Rules of the fixture checker (contracts/fixture-check.md). Each rule is `{id, test(line, options)}` and
 * returns the places (column, length) of what it found, NEVER the values. Every pattern is bounded
 * (no nested quantifier) so that no input makes the scan super-linear.
 */
import { FICTIONAL_POSTAL_CODES, isFictionalShape, isReservedHost } from './fictional';

export interface Hit {
  /** 1-based column. */
  column: number;
  length: number;
}

export interface RuleOptions {
  /** Extra hosts allowed by `--allow-host` (exact or subdomain). */
  allowedHosts: readonly string[];
}

export interface LineRule {
  id: string;
  test(line: string, options: RuleOptions): Hit[];
}

const NO_OPTIONS: RuleOptions = { allowedHosts: [] };

/** All matches of a global regex as hits, filtered by `keep`. */
function scan(line: string, re: RegExp, keep: (m: RegExpExecArray) => boolean = () => true): Hit[] {
  const hits: Hit[] = [];
  re.lastIndex = 0;
  for (let m = re.exec(line); m !== null; m = re.exec(line)) {
    if (m[0] === '') {
      re.lastIndex += 1;
      continue;
    }
    if (keep(m)) hits.push({ column: m.index + 1, length: m[0].length });
  }
  return hits;
}

const digitsOf = (s: string) => s.replace(/\D/g, '');

/** `class="..."` values are structural tokens, not data: they are blanked (same length) before token scans. */
export function maskClassValues(line: string): string {
  return line.replace(
    /(\sclass\s{0,3}=\s{0,3}")([^"]{0,2000})"/gi,
    (_m, head: string, value: string) => `${head}${' '.repeat(value.length)}"`,
  );
}

function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = (digits.codePointAt(digits.length - 1 - i) ?? 48) - 48;
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

function mod97(iban: string): number {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const ch of rearranged) {
    const code = ch.codePointAt(0) ?? 0;
    const n = code >= 65 ? code - 55 : code - 48;
    rest = Number(`${rest}${n}`) % 97;
  }
  return rest;
}

/** Removes the trailing dots of a host (a loop, not a regex: no backtracking on long runs of dots). */
function stripTrailingDots(host: string): string {
  let end = host.length;
  while (end > 0 && host.codePointAt(end - 1) === 46) end -= 1;
  return host.slice(0, end);
}

const EMAIL = /[A-Za-z0-9._%+-]{1,64}@([A-Za-z0-9.-]{1,255})/g;
const emailRule: LineRule = {
  id: 'CHK-EMAIL',
  test: (line, options) =>
    scan(line, EMAIL, (m) => {
      const domain = stripTrailingDots(m[1] ?? '');
      return domain.includes('.') && !isReservedHost(domain, options.allowedHosts);
    }),
};

const PHONE_PATTERNS: RegExp[] = [
  /(?<![\w+])\+\d{1,3}[ .-]?\(?\d{1,4}\)?(?:[ .-]?\d{2,4}){2,4}(?!\d)/g,
  /(?<![\w.-])0\d(?:[ .-]\d{2}){4}(?!\d)/g,
  /(?<![\w.-])\(\d{3}\)[ .-]?\d{3}[ .-]\d{4}(?!\d)/g,
  /(?<![\w.-])\d{2,4}(?:[ .-]\d{2,4}){2,5}(?![\w.-])/g,
];
const isDateLike = (s: string) =>
  /^\d{4}[ .-]\d{2}[ .-]\d{2}(?!\d)/.test(s) || /^\d{1,2}[ .-]\d{1,2}[ .-]\d{4}(?!\d)/.test(s);
const phoneRule: LineRule = {
  id: 'CHK-PHONE',
  test: (line) =>
    PHONE_PATTERNS.flatMap((re) =>
      scan(line, re, (m) => {
        const n = digitsOf(m[0]).length;
        return n >= 9 && n <= 15 && !isFictionalShape(m[0]) && !isDateLike(m[0]);
      }),
    ),
};

const IBAN = /(?<!\w)[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}(?!\w)/g;
const ibanRule: LineRule = {
  id: 'CHK-IBAN',
  test: (line) =>
    scan(line, IBAN, (m) => {
      const compact = m[0].replaceAll(' ', '');
      return compact.length >= 15 && compact.length <= 34 && mod97(compact) === 1;
    }),
};

const CARD_RUN = /(?<![\w-])\d(?:[ -]?\d){12,18}(?![\w-])/g;
/** Same as `scan` for a pattern cut in two: `head` is searched, then `tail` must follow it (no value is kept). */
function scanSplit(
  line: string,
  head: RegExp,
  tail: (line: string, from: number) => { length: number; keep: boolean } | null,
): Hit[] {
  const hits: Hit[] = [];
  head.lastIndex = 0;
  for (let m = head.exec(line); m !== null; m = head.exec(line)) {
    const end = m.index + m[0].length;
    const t = tail(line, end);
    if (t === null) {
      head.lastIndex = m.index + 1;
      continue;
    }
    if (t.keep) hits.push({ column: m.index + 1, length: m[0].length + t.length });
    head.lastIndex = end + t.length;
  }
  return hits;
}

const CARD_KEYWORD =
  /(?:se terminant par|terminant par|finissant par|ending in|ends in|endet auf|terminada en|eindigend op|termina in)/gi;
const CARD_GAP = /[ \t]{0,3}:?[ \t]{0,3}/y;
const CARD_MASK = /(?:\*{1,12}|•{1,12}|x{1,12}|\.{3})?/iy;
const CARD_DIGITS = /[ \t]{0,3}(\d{4})(?!\d)/y;
/** What follows a "card ending in" keyword: separators, an optional mask, then the last four digits. */
function cardEndingTail(line: string, from: number): { length: number; keep: boolean } | null {
  CARD_GAP.lastIndex = from;
  const gap = CARD_GAP.exec(line);
  if (gap === null) return null;
  CARD_MASK.lastIndex = from + gap[0].length;
  const mask = CARD_MASK.exec(line)?.[0] ?? '';
  CARD_DIGITS.lastIndex = from + gap[0].length + mask.length;
  const digits = CARD_DIGITS.exec(line);
  if (digits === null) return null;
  return { length: gap[0].length + mask.length + digits[0].length, keep: digits[1] !== '0000' };
}
const cardRule: LineRule = {
  id: 'CHK-CARD',
  test: (line) => [
    ...scan(line, CARD_RUN, (m) => {
      const d = digitsOf(m[0]);
      return d.length >= 13 && d.length <= 19 && luhn(d) && !isFictionalShape(d);
    }),
    ...scanSplit(line, CARD_KEYWORD, cardEndingTail),
  ],
};

const orderNoRule: LineRule = {
  id: 'CHK-ORDERNO',
  test: (line) => [
    ...scan(line, /(?<![\w-])\d{3}-\d{7}-\d{7}(?![\w-])/g, (m) => !isFictionalShape(m[0])),
    ...scan(line, /(?<![\w-])\d{8,}(?![\w-])/g, (m) => !isFictionalShape(m[0])),
  ],
};

const POSTAL_PATTERNS: RegExp[] = [
  /(?<![\w-])\d{5}[ \t]{1,3}(?:[A-ZÀ-Ý][a-zà-ÿ'’-]{2,}|[A-ZÀ-Ý]{3,})/g,
  /(?<![\w-])[A-Z]{2}[ \t]\d{5}(?:-\d{4})?(?![\w-])/g,
  /(?<![\w-])\d{4}[ \t]?[A-Z]{2}(?![\w-])/g,
  /(?<![\w-])[A-Z]{1,2}\d[A-Z\d]?[ \t]?\d[A-Z]{2}(?![\w-])/g,
];
const postalRule: LineRule = {
  id: 'CHK-POSTAL',
  test: (line) =>
    POSTAL_PATTERNS.flatMap((re) =>
      scan(
        line,
        re,
        (m) => !/^0+$/.test(digitsOf(m[0])) && !FICTIONAL_POSTAL_CODES.includes(digitsOf(m[0])),
      ),
    ),
};

const UUID =
  /(?<![\w-])[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(?![\w-])/g;
/** Fictional UUID: zeros with a counter, or every group made of one repeated character or of a fictional counter. */
const isFictionalUuid = (uuid: string) =>
  isFictionalShape(uuid.replaceAll('-', '')) ||
  uuid.split('-').every((g) => /^(.)\1*$/.test(g) || isFictionalShape(g));
const isMixedCase = (s: string) => /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s);
const tokenRule: LineRule = {
  id: 'CHK-TOKEN',
  test: (rawLine) => {
    const line = maskClassValues(rawLine);
    return [
      ...scan(line, /(?<![\w-])[0-9a-fA-F]{32,}(?![\w-])/g, (m) => !/^0+$/.test(m[0])),
      ...scan(line, /eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g),
      ...scan(line, UUID, (m) => !isFictionalUuid(m[0])),
      ...scan(line, /(?<![A-Za-z0-9])[A-Za-z0-9]{24,}(?![A-Za-z0-9])/g, (m) => isMixedCase(m[0])),
    ];
  },
};

const COOKIE_NAME =
  /(?<![\w-])(?:set-cookie|cookie|session-?id|sessionid|jsessionid|[cx]srf[-_a-z]{0,20}|authenticity_token|nonce|x-api-key)/gi;
const COOKIE_VALUE = /[ \t]{0,3}[:=][ \t]{0,3}["']?[^\s"'<>]+/y;
const cookieTail = (line: string, from: number) => {
  COOKIE_VALUE.lastIndex = from;
  const v = COOKIE_VALUE.exec(line);
  return v === null ? null : { length: v[0].length, keep: true };
};
const BEARER = /(?<![\w-])bearer[ \t]{1,3}[\w.~+/=-]{8,}/gi;
const cookieRule: LineRule = {
  id: 'CHK-COOKIE',
  test: (line) => [...scanSplit(line, COOKIE_NAME, cookieTail), ...scan(line, BEARER)],
};

const SIGURL_NAME =
  /[?&;](?:signature|sig|sid|session|[a-z0-9_-]{0,30}token|expires|x-amz-[a-z0-9-]{1,40}|key|auth)=/gi;
const SIGURL_VALUE = /[^&\s"'#<>]+/y;
const sigUrlTail = (line: string, from: number) => {
  SIGURL_VALUE.lastIndex = from;
  const v = SIGURL_VALUE.exec(line);
  return v === null ? null : { length: v[0].length, keep: true };
};
const sigUrlRule: LineRule = {
  id: 'CHK-SIGURL',
  test: (line) => scanSplit(line, SIGURL_NAME, sigUrlTail),
};

const DOC_V4 = [/^192\.0\.2\./, /^198\.51\.100\./, /^203\.0\.113\./];
const IPV4 = /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?!\d|\.\d)/g;
const IPV6 = /(?<![\w:])(?:[0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}(?![\w:])/g;
const ipRule: LineRule = {
  id: 'CHK-IP',
  test: (line) => [
    ...scan(
      line,
      IPV4,
      (m) => m[0].split('.').every((o) => Number(o) <= 255) && !DOC_V4.some((re) => re.test(m[0])),
    ),
    ...scan(line, IPV6, (m) => {
      const groups = m[0].split(':');
      const plausible = m[0].includes('::') || groups.length === 8;
      return plausible && /[0-9a-fA-F]/.test(m[0]) && !/^2001:0?db8:/i.test(m[0]);
    }),
  ],
};

const ABS_URL = /https?:\/\/([^\s"'<>/?#\\)]{1,255})/gi;
const REL_URL = /(?<=["'(=])\/\/([A-Za-z0-9.-]{1,255})/g;
const hostOf = (authority: string) => (authority.split('@').pop() ?? '').split(':')[0] ?? '';
const hostRule: LineRule = {
  id: 'CHK-HOST',
  test: (line, options) => {
    const notAllowed = (m: RegExpExecArray) =>
      !isReservedHost(hostOf(m[1] ?? ''), options.allowedHosts);
    return [...scan(line, ABS_URL, notAllowed), ...scan(line, REL_URL, notAllowed)];
  },
};

/** Rules applied to each line, in a stable order. `CHK-DENY` and the document rules live in check-fixture.ts. */
export const LINE_RULES: readonly LineRule[] = [
  emailRule,
  phoneRule,
  ibanRule,
  cardRule,
  orderNoRule,
  postalRule,
  tokenRule,
  cookieRule,
  sigUrlRule,
  ipRule,
  hostRule,
];

export interface TagInfo {
  name: string;
  attrs: { name: string; value: string }[];
  offset: number;
  length: number;
}

const TAG = /<([a-zA-Z][a-zA-Z0-9-]{0,40})((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
const ATTR_NAME = /[^\s"'<>/=]{1,100}/g;
const ATTR_VALUE = /\s{0,5}=\s{0,5}(?:"([^"]*)"|'([^']*)'|([^\s"'>]{1,2000}))/y;
const FORBIDDEN_TAGS = new Set(['script', 'iframe', 'style', 'link', 'object', 'embed', 'meta']);

/** Opening tags of a document (a tolerant tokenizer: it also works on malformed HTML). */
export function scanTags(text: string): TagInfo[] {
  const tags: TagInfo[] = [];
  TAG.lastIndex = 0;
  for (let m = TAG.exec(text); m !== null; m = TAG.exec(text)) {
    const attrs: TagInfo['attrs'] = [];
    const body = m[2] ?? '';
    ATTR_NAME.lastIndex = 0;
    for (let a = ATTR_NAME.exec(body); a !== null; a = ATTR_NAME.exec(body)) {
      ATTR_VALUE.lastIndex = a.index + a[0].length;
      const v = ATTR_VALUE.exec(body);
      if (v !== null) ATTR_NAME.lastIndex = ATTR_VALUE.lastIndex;
      attrs.push({
        name: a[0].toLowerCase(),
        value: v === null ? '' : (v[1] ?? v[2] ?? v[3] ?? ''),
      });
    }
    tags.push({ name: (m[1] ?? '').toLowerCase(), attrs, offset: m.index, length: m[0].length });
  }
  return tags;
}

/** A short button label (`<input type="submit" value="...">`, no digit, no `@`) is interface text, not data. */
const isButtonInput = (tag: TagInfo) => {
  const label = tag.attrs.find((a) => a.name === 'value')?.value ?? '';
  const short = label.length <= 40 && !/\d|@/.test(label);
  return (
    short &&
    tag.name === 'input' &&
    /^(?:submit|button|reset)$/i.test(tag.attrs.find((a) => a.name === 'type')?.value ?? '')
  );
};

/** CHK-ELEMENT on a whole document: offsets and lengths of the forbidden elements and attributes. */
export function elementHits(text: string): { offset: number; length: number }[] {
  const hits: { offset: number; length: number }[] = [];
  for (const tag of scanTags(text)) {
    const names = tag.attrs.map((a) => a.name);
    const metaOk = tag.name === 'meta' && names.length === 1 && names[0] === 'charset';
    const action = tag.attrs.find((a) => a.name === 'action')?.value ?? '';
    const forbiddenForm = tag.name === 'form' && /(?:^(?:[a-z]+:)?\/\/|[?=])/i.test(action);
    const badAttr = tag.attrs.some(
      (a) =>
        (/^on[a-z]{2,30}$/.test(a.name) && a.name !== 'on') ||
        (a.name === 'value' && a.value.trim() !== '' && !isButtonInput(tag)) ||
        (a.name === 'style' && /url\(/i.test(a.value)),
    );
    if ((FORBIDDEN_TAGS.has(tag.name) && !metaOk) || forbiddenForm || badAttr) {
      hits.push({ offset: tag.offset, length: tag.length });
    }
  }
  return hits;
}

/** Test helper: run one rule on a line without options. */
export function runRule(rule: LineRule, line: string): Hit[] {
  return rule.test(line, NO_OPTIONS);
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  commat: '@',
  colon: ':',
  period: '.',
  sol: '/',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  num: '#',
  equals: '=',
  quest: '?',
  lowbar: '_',
  hyphen: '-',
  plus: '+',
  lpar: '(',
  rpar: ')',
  comma: ',',
  semi: ';',
};
const ENTITY = /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z]{2,8}));/g;

function decodeEntity(decimal?: string, hex?: string, name?: string): string | undefined {
  if (name !== undefined) return NAMED_ENTITIES[name];
  const code = decimal !== undefined ? Number(decimal) : Number.parseInt(hex ?? '', 16);
  return code <= 0x10ffff ? String.fromCodePoint(code) : undefined;
}

/** Line with its HTML entities decoded; `map[i]` is the original index of decoded char `i` (one extra end entry). */
export function decodeEntities(line: string): { text: string; map: number[] } {
  let text = '';
  const map: number[] = [];
  let last = 0;
  const push = (chunk: string, from: number) => {
    for (let i = 0; i < chunk.length; i++) map.push(from + i);
    text += chunk;
  };
  for (const m of line.matchAll(ENTITY)) {
    const index = m.index ?? 0;
    const decoded = decodeEntity(m[1], m[2], m[3]);
    if (decoded === undefined) continue;
    push(line.slice(last, index), last);
    for (const ch of decoded) {
      map.push(index);
      text += ch;
    }
    last = index + m[0].length;
  }
  push(line.slice(last), last);
  map.push(line.length);
  return { text, map };
}

/** Hits of a rule on a line and on its entity-decoded form (columns of the original line), without duplicates. */
export function testWithEntities(rule: LineRule, line: string, options: RuleOptions): Hit[] {
  const hits = rule.test(line, options);
  if (!line.includes('&')) return hits;
  const { text, map } = decodeEntities(line);
  if (text === line) return hits;
  const seen = new Set(hits.map((h) => h.column));
  for (const h of rule.test(text, options)) {
    const start = map[h.column - 1] ?? 0;
    const end = map[h.column - 1 + h.length] ?? line.length;
    if (!seen.has(start + 1)) {
      seen.add(start + 1);
      hits.push({ column: start + 1, length: end - start });
    }
  }
  return hits;
}
