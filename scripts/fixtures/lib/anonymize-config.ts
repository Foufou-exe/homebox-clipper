/** Schema and validation of `anonymize.config.json` (contracts/anonymize-config.md). Unknown keys are refused. */

export const KINDS = [
  'product',
  'price',
  'date',
  'quantity',
  'seller',
  'orderNumber',
  'filler',
] as const;
export type Kind = (typeof KINDS)[number];

export interface KindRule {
  selector: string;
  kind: Kind;
  sample?: string;
}
export interface Rewrite {
  pattern: RegExp;
  fictional: string;
}
export interface AnonymizeConfig {
  merchant: string;
  lang: string;
  root: string | null;
  removeSelectors: string[];
  keepLabels: string[];
  orderNumber: Rewrite | null;
  kinds: KindRule[];
  links: Rewrite[];
  imageHosts: string[];
  dataAttributes: string[];
  expectLabels: string[];
}

/** An invalid configuration: the message names the key, never a value of a page. */
export class ConfigError extends Error {}

type Obj = Record<string, unknown>;
const MAX_PATTERN = 200;
const TEMPLATE_TOKEN = /\{n:(\d{1,2})\}/g;

const fail = (path: string, why: string): never => {
  throw new ConfigError(`invalid configuration: ${path} ${why}`);
};

function asObject(value: unknown, path: string, allowed: readonly string[]): Obj {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return fail(path, 'must be an object');
  const obj = value as Obj;
  for (const key of Object.keys(obj))
    if (!allowed.includes(key)) fail(`${path}.${key}`, 'is not a known key');
  return obj;
}

function asString(value: unknown, path: string, pattern?: RegExp): string {
  if (typeof value !== 'string' || value === '' || value.length > 500)
    return fail(path, 'must be a non-empty string');
  if (pattern && !pattern.test(value)) return fail(path, 'has an invalid format');
  return value;
}

function asStrings(value: unknown, path: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return fail(path, 'must be an array of strings');
  return value.map((v, i) => asString(v, `${path}[${i}]`));
}

/** Compiles a pattern with a complexity guard: no nested quantifier, no back-reference, bounded length. */
export function compilePattern(source: string, path: string): RegExp {
  if (source.length > MAX_PATTERN) fail(path, 'is too long');
  if (/\([^)]{0,200}[+*}][^)]{0,200}\)[+*{]/.test(source) || /\\[1-9]/.test(source)) {
    fail(path, 'is too complex (nested quantifier or back-reference)');
  }
  try {
    return new RegExp(source);
  } catch {
    return fail(path, 'is not a valid regular expression');
  }
}

function checkTemplate(template: string, path: string): string {
  const stripped = template.replace(TEMPLATE_TOKEN, '');
  if (/[{}]/.test(stripped)) fail(path, 'may only contain {n:K} placeholders');
  return template;
}

/** Fills `{n:K}` with the counter `n` on K digits. */
export function renderTemplate(template: string, n: number): string {
  return template.replace(TEMPLATE_TOKEN, (_m, k: string) => String(n).padStart(Number(k), '0'));
}

function asRewrite(value: unknown, path: string): Rewrite {
  const o = asObject(value, path, ['pattern', 'fictional']);
  return {
    pattern: compilePattern(asString(o.pattern, `${path}.pattern`), `${path}.pattern`),
    fictional: checkTemplate(asString(o.fictional, `${path}.fictional`), `${path}.fictional`),
  };
}

function asKind(value: unknown, path: string): KindRule {
  const o = asObject(value, path, ['selector', 'kind', 'sample']);
  const kind = asString(o.kind, `${path}.kind`) as Kind;
  if (!KINDS.includes(kind)) fail(`${path}.kind`, `must be one of ${KINDS.join(', ')}`);
  const rule: KindRule = { selector: asString(o.selector, `${path}.selector`), kind };
  if (kind === 'date') rule.sample = asString(o.sample, `${path}.sample`);
  else if (o.sample !== undefined) fail(`${path}.sample`, 'is only allowed for the date kind');
  return rule;
}

function asList<T>(value: unknown, path: string, one: (v: unknown, p: string) => T): T[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return fail(path, 'must be an array');
  return value.map((v, i) => one(v, `${path}[${i}]`));
}

const KEYS = [
  'merchant',
  'lang',
  'root',
  'removeSelectors',
  'keepLabels',
  'orderNumber',
  'kinds',
  'links',
  'imageHosts',
  'dataAttributes',
  'expectLabels',
] as const;

export function parseConfig(raw: unknown): AnonymizeConfig {
  const o = asObject(raw, 'config', KEYS);
  return {
    merchant: asString(o.merchant, 'merchant', /^[a-z][a-z0-9-]{0,40}$/),
    lang: asString(o.lang, 'lang', /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/),
    root: o.root === undefined ? null : asString(o.root, 'root'),
    removeSelectors: asStrings(o.removeSelectors, 'removeSelectors'),
    keepLabels: asStrings(o.keepLabels, 'keepLabels'),
    orderNumber: o.orderNumber === undefined ? null : asRewrite(o.orderNumber, 'orderNumber'),
    kinds: asList(o.kinds, 'kinds', asKind),
    links: asList(o.links, 'links', asRewrite),
    imageHosts: asStrings(o.imageHosts, 'imageHosts'),
    dataAttributes: asStrings(o.dataAttributes, 'dataAttributes'),
    expectLabels: asStrings(o.expectLabels, 'expectLabels'),
  };
}

export function parseConfigText(text: string): AnonymizeConfig {
  try {
    return parseConfig(JSON.parse(text));
  } catch (e) {
    if (e instanceof ConfigError) throw e;
    throw new ConfigError('invalid configuration: not valid JSON');
  }
}
