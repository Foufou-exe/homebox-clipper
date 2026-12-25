/**
 * LOCAL tool: turns a captured order page into an anonymized fixture, by ALLOW LIST, driven by a
 * per-merchant configuration (contracts/anonymize-config.md). It prints counters only, never a value.
 *
 *   bun scripts/fixtures/anonymize-page.ts --config <anonymize.config.json> --in <capture.html> --out <fixture.html> [--order-index <n>]
 *
 * The fixture is written only if the leak check and the fixture checker find nothing. Exit codes:
 * 0 written, 1 leak or finding (nothing written), 2 usage, invalid configuration, refused path, expected
 * content missing.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkText } from './check-fixture';
import {
  type AnonymizeConfig,
  ConfigError,
  parseConfigText,
  renderTemplate,
} from './lib/anonymize-config';
import { EXIT_FINDINGS, EXIT_OK, EXIT_USAGE } from './lib/findings';
import { parseCapture, visibleText } from './lib/dom';
import { isFictionalShape } from './lib/fictional';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const REMOVED_TAGS =
  'script, style, link, iframe, noscript, template, svg, form, input, textarea, select, option, meta, object, embed, source, canvas, video, audio';
const SAFE_TOKEN = /^[A-Za-z][A-Za-z0-9_-]{0,60}$/;
const SAFE_DATA = /^[a-z][A-Za-z0-9_-]{0,40}$/;
const SAFE_CODE = /^[a-z][a-z0-9_-]{0,40}$/;
const PRICE = /[€£$]|\b(?:EUR|GBP|USD)\b/;
const FILLERS = new Set(['Texte fictif', 'Vendeur Fictif']);
const clean = (s: string) => s.replace(/[\s\u00a0\u202f\u2009]+/g, ' ').trim();

export interface Counts {
  textsReplaced: number;
  attributesDropped: number;
  elementsRemoved: number;
}

export interface PageResult {
  html: string;
  counts: Counts;
  leaks: number;
  checkFindings: number;
}

/** The expected labels missing from the capture (shadow DOM, page not rendered). */
export class MissingContentError extends Error {}

interface Ctx {
  config: AnonymizeConfig;
  firstOrder: number;
  orders: Map<string, string>;
  counts: Counts;
  products: Map<string, number>;
  links: Map<string, number>;
  images: Map<string, number>;
  fillers: number;
  prices: number;
}

const digitsTo = (value: string, digit: string) => value.replace(/\d/g, digit);

function isStructural(token: string): boolean {
  return SAFE_TOKEN.test(token) && !/\d{4,}/.test(token);
}

function keptAttributes(el: Element, ctx: Ctx): [string, string][] {
  const keep: [string, string][] = [];
  const classes = (el.getAttribute('class') ?? '').split(/\s+/).filter(isStructural);
  if (classes.length > 0) keep.push(['class', classes.join(' ')]);
  const id = el.getAttribute('id') ?? '';
  if (/^[A-Za-z][A-Za-z_-]{0,60}$/.test(id)) keep.push(['id', id]);
  for (const name of ctx.config.dataAttributes) {
    const value = el.getAttribute(name) ?? '';
    if (name.startsWith('data-') && SAFE_DATA.test(value)) keep.push([name, value]);
  }
  for (const name of ['role', 'type']) {
    const value = el.getAttribute(name) ?? '';
    if (SAFE_CODE.test(value)) keep.push([name, value]);
  }
  const href = el.getAttribute('href');
  if (href !== null) keep.push(['href', fictionalHref(href, ctx)]);
  const src = el.tagName === 'IMG' ? fictionalSrc(el.getAttribute('src') ?? '', ctx) : null;
  if (src !== null) keep.push(['src', src]);
  return keep;
}

/** Path and query of an href (origin removed), the part the link patterns are tested against. */
const pathOf = (href: string) =>
  href.trim().replace(/^(?:[a-z][a-z0-9+.-]{0,15}:)?\/\/[^/?#]*/i, '');

function fictionalHref(href: string, ctx: Ctx): string {
  const path = pathOf(href);
  for (const [i, link] of ctx.config.links.entries()) {
    const found = link.pattern.exec(path)?.[0];
    if (found === undefined) continue;
    const key = `${i}:${found}`;
    if (!ctx.links.has(key)) ctx.links.set(key, ctx.links.size + 1);
    return renderTemplate(link.fictional, ctx.links.get(key) ?? 0);
  }
  return '#';
}

function fictionalSrc(src: string, ctx: Ctx): string | null {
  const host = /^(?:https?:)?\/\/([^/?#:]+)/i.exec(src)?.[1]?.toLowerCase();
  if (host === undefined || !ctx.config.imageHosts.map((h) => h.toLowerCase()).includes(host))
    return null;
  if (!ctx.images.has(src)) ctx.images.set(src, ctx.images.size + 1);
  return `https://${host}/images/fictional-${ctx.images.get(src)}.jpg`;
}

function rewriteAttributes(el: Element, ctx: Ctx): void {
  const keep = keptAttributes(el, ctx);
  const names = el.getAttributeNames();
  ctx.counts.attributesDropped += names.length - keep.filter(([n]) => names.includes(n)).length;
  for (const name of names) el.removeAttribute(name);
  for (const [name, value] of keep) el.setAttribute(name, value);
}

function stripSensitive(root: Element, ctx: Ctx): void {
  const selectors = [REMOVED_TAGS, ...ctx.config.removeSelectors];
  for (const selector of selectors) {
    for (const el of Array.from(root.querySelectorAll(selector))) {
      if (el.isConnected) {
        el.remove();
        ctx.counts.elementsRemoved += 1;
      }
    }
  }
  const walker = root.ownerDocument.createTreeWalker(root, 128 /* NodeFilter.SHOW_COMMENT */);
  const comments: ChildNode[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) comments.push(n as ChildNode);
  for (const comment of comments) comment.remove();
}

function priceLike(value: string, ctx: Ctx): string {
  ctx.prices += 1;
  return digitsTo(value, String((ctx.prices % 9) + 1));
}

/** Same order number, same fictional number; the first one of the page is `--order-index`. */
function fictionalOrder(number: string, ctx: Ctx): string {
  const known =
    ctx.orders.get(number) ?? renderTemplate('999-0000000-{n:7}', ctx.firstOrder + ctx.orders.size);
  ctx.orders.set(number, known);
  return known;
}

function textForKind(rule: AnonymizeConfig['kinds'][number], value: string, ctx: Ctx): string {
  switch (rule.kind) {
    case 'product':
      if (!ctx.products.has(value)) ctx.products.set(value, ctx.products.size + 1);
      return `Produit fictif ${ctx.products.get(value)}`;
    case 'price':
      return priceLike(value, ctx);
    case 'date':
      return rule.sample ?? 'Texte fictif';
    case 'quantity':
      return digitsTo(value, '1');
    case 'seller':
      return 'Vendeur Fictif';
    case 'orderNumber':
      return fictionalOrder(value, ctx);
    default:
      return 'Texte fictif';
  }
}

function generatedText(node: Text, ctx: Ctx): string | null {
  const value = clean(node.data);
  if (value === '' || !/[\p{L}\p{N}]/u.test(value)) return null;
  if (ctx.config.keepLabels.includes(value)) return null;
  const number = ctx.config.orderNumber?.pattern.exec(value)?.[0];
  if (number !== undefined) {
    const fictional = fictionalOrder(number, ctx);
    const label = clean(value.replace(number, ''));
    return ctx.config.keepLabels.includes(label) ? value.replace(number, fictional) : fictional;
  }
  const parent = node.parentElement;
  const rule = ctx.config.kinds.find((k) => parent?.closest(k.selector));
  if (rule) return textForKind(rule, value, ctx);
  if (PRICE.test(value) && /\d/.test(value)) return priceLike(value, ctx);
  ctx.fillers += 1;
  return `Texte fictif ${ctx.fillers}`;
}

function rewriteTexts(root: Element, ctx: Ctx): void {
  const walker = root.ownerDocument.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  const nodes: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
  for (const node of nodes) {
    const generated = generatedText(node, ctx);
    if (generated === null) continue;
    // `trim*` strip exactly the characters of `\s`; no regex, so no backtracking on long runs of spaces.
    const lead = node.data.slice(0, node.data.length - node.data.trimStart().length);
    const trail = node.data.slice(node.data.trimEnd().length);
    node.data = `${lead}${generated}${trail}`;
    ctx.counts.textsReplaced += 1;
  }
}

/** Attributes kept for their structure (allow list): they are not values of the page. */
const STRUCTURAL_ATTRIBUTES = /^(?:class|id|lang|role|type|data-.*)$/;

const PATTERNS: RegExp[] = [
  /\d{4,}/g,
  /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,255}/g,
  /\+\d{1,3}[\d ().-]{6,}\d/g,
  /(?<![\w-])\d{5}(?![\w-])/g,
  /(?<![\w-])\d{4} ?[A-Z]{2}(?![\w-])/g,
];

/** Exact values of a document that identify something: text parts, link targets, pattern hits. */
function valuesOf(doc: Document, scope: Element): Set<string> {
  const values = new Set<string>();
  const add = (v: string) => {
    const c = clean(v);
    if (c.length >= 4) values.add(c);
  };
  const walker = doc.createTreeWalker(scope, 4 | 128);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const data = (n as CharacterData).data;
    add(data);
    data.split(/[:|,;()\n]/).forEach(add);
  }
  for (const el of [scope, ...Array.from(scope.querySelectorAll('*'))]) {
    for (const name of el.getAttributeNames()) {
      if (!STRUCTURAL_ATTRIBUTES.test(name)) add(el.getAttribute(name) ?? '');
    }
  }
  const text = `${scope.outerHTML}`;
  for (const re of PATTERNS) for (const [m] of text.matchAll(re)) add(m);
  return values;
}

/** Leaks: values of the capture still present in the fixture (labels, fictional values and `#` excluded). */
function leakCount(captureValues: Set<string>, fixture: Element, ctx: Ctx): number {
  const samples = ctx.config.kinds.flatMap((k) =>
    k.sample ? [k.sample, ...(k.sample.match(/\d{4,}/g) ?? [])] : [],
  );
  const allowed = new Set([...ctx.config.keepLabels, ...ctx.config.expectLabels, ...samples, '#']);
  let leaks = 0;
  for (const v of valuesOf(fixture.ownerDocument, fixture)) {
    const fictional =
      FILLERS.has(v) || /^(?:Texte|Produit) fictif \d+$/.test(v) || isFictionalShape(v);
    if (
      captureValues.has(v) &&
      !allowed.has(v) &&
      !fictional &&
      !/^https:\/\/[^/]+\/images\/fictional-\d+\.jpg$/.test(v)
    ) {
      leaks += 1;
    }
  }
  return leaks;
}

function missingLabels(doc: Document, labels: string[]): number {
  const text = clean(visibleText(doc));
  return labels.filter((l) => !text.includes(clean(l))).length;
}

const page = (lang: string, body: string) =>
  `<!doctype html>\n<html lang="${lang}">\n<head><meta charset="utf-8"></head>\n<body>\n${body}\n</body>\n</html>\n`;

/** Anonymizes a captured page. Throws `MissingContentError` when an expected label is absent. */
export function anonymizePage(
  rawHtml: string,
  config: AnonymizeConfig,
  orderIndex = 1,
): PageResult {
  const doc = parseCapture(rawHtml);
  if (missingLabels(doc, config.expectLabels) > 0)
    throw new MissingContentError('expected content missing from the capture');
  const root = (config.root ? doc.querySelector(config.root) : doc.body) as Element | null;
  if (!root) throw new MissingContentError('root selector matches nothing in the capture');
  const captureValues = valuesOf(doc, root);
  const ctx: Ctx = {
    config,
    firstOrder: orderIndex,
    orders: new Map(),
    counts: { textsReplaced: 0, attributesDropped: 0, elementsRemoved: 0 },
    products: new Map(),
    links: new Map(),
    images: new Map(),
    fillers: 0,
    prices: 0,
  };
  stripSensitive(root, ctx);
  [root, ...Array.from(root.querySelectorAll('*'))].forEach((el) => rewriteAttributes(el, ctx));
  rewriteTexts(root, ctx);
  const html = page(config.lang, root.outerHTML);
  const leaks = leakCount(captureValues, root, ctx);
  const checkFindings = checkText('fixture.html', html, {
    allowedHosts: config.imageHosts,
    denylist: [],
  }).length;
  return { html, counts: ctx.counts, leaks, checkFindings };
}

export interface RunResult {
  code: number;
  stdout: string[];
  stderr: string[];
}

const hasSegment = (path: string, test: (s: string) => boolean) => path.split(/[\\/]/).some(test);
const isUnder = (child: string, parent: string) => {
  const rel = relative(parent, child);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
};

/** Reason why a path pair is refused, or `null`. */
export function pathRefusal(inPath: string, outPath: string): string | null {
  if (hasSegment(outPath, (s) => s === 'raw' || s.startsWith('.hbc-capture'))) {
    return 'refused: the fixture must not be written under raw/ or .hbc-capture*';
  }
  const fixtures = resolve(REPO_ROOT, 'tests/fixtures');
  if (isUnder(inPath, fixtures) && !relative(fixtures, inPath).split(sep).includes('raw')) {
    return 'refused: the input must be a capture, not a versioned fixture';
  }
  return null;
}

function parseArgs(
  argv: readonly string[],
): { config: string; in: string; out: string; index: number } | null {
  const value = (name: string) => {
    const i = argv.indexOf(name);
    return i === -1 ? undefined : argv[i + 1];
  };
  const [config, input, out, index] = [
    value('--config'),
    value('--in'),
    value('--out'),
    value('--order-index') ?? '1',
  ];
  if (!config || !input || !out || !/^\d{1,7}$/.test(index)) return null;
  return { config, in: input, out, index: Number(index) };
}

const USAGE =
  'Usage: bun scripts/fixtures/anonymize-page.ts --config <anonymize.config.json> --in <capture.html> --out <fixture.html> [--order-index <n>]';

export function runAnonymize(argv: readonly string[], cwd: string = process.cwd()): RunResult {
  const args = parseArgs(argv);
  if (!args) return { code: EXIT_USAGE, stdout: [], stderr: [USAGE] };
  const [configPath, inPath, outPath] = [args.config, args.in, args.out].map((p) =>
    resolve(cwd, p),
  ) as [string, string, string];
  const refusal = pathRefusal(inPath, outPath);
  if (refusal) return { code: EXIT_USAGE, stdout: [], stderr: [refusal] };
  let result: PageResult;
  try {
    const config = parseConfigText(readFileSync(configPath, 'utf8'));
    result = anonymizePage(readFileSync(inPath, 'utf8'), config, args.index);
  } catch (e) {
    const known = e instanceof ConfigError || e instanceof MissingContentError;
    return {
      code: EXIT_USAGE,
      stdout: [],
      stderr: [
        known
          ? (e as Error).message
          : 'cannot process the input (unreadable file or invalid selector)',
      ],
    };
  }
  const { counts, leaks, checkFindings } = result;
  const line = `textsReplaced=${counts.textsReplaced} attributesDropped=${counts.attributesDropped} elementsRemoved=${counts.elementsRemoved} leaks=${leaks} checkFindings=${checkFindings}`;
  if (leaks > 0 || checkFindings > 0) {
    return {
      code: EXIT_FINDINGS,
      stdout: [line],
      stderr: ['fixture NOT written: leak or checker finding'],
    };
  }
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, result.html);
  return { code: EXIT_OK, stdout: [line, 'fixture written'], stderr: [] };
}

if (import.meta.main) {
  const r = runAnonymize(process.argv.slice(2));
  r.stdout.forEach((l) => console.log(l));
  r.stderr.forEach((l) => console.error(l));
  process.exit(r.code);
}
