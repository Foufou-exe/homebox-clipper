/**
 * LOCAL tool: masked view of a captured page, for the AI assistant (contracts/anonymize-config.md).
 * Keeps tags, classes, ids, safe data-* values, roles and types; every text becomes its SHAPE
 * (`Aaaa`, `99,99 €`, `99 aaa 9999`), every link a path template with parameter names only. No text, no
 * value/alt/title attribute, no full URL ever reaches the output.
 *
 *   bun scripts/fixtures/page-skeleton.ts <capture.html> [--root <css>] [--max-depth <n>] > skeleton.txt
 */
import { readFileSync } from 'node:fs';
import { Window } from 'happy-dom';
import { flattenShadowTemplates } from './lib/dom';

const SKIPPED = new Set(['script', 'style', 'noscript', 'template', 'head', 'title', 'meta', 'link']);
const SAFE_TOKEN = /^[A-Za-z][A-Za-z0-9_-]{0,60}$/;
const SAFE_DATA = /^[a-z][A-Za-z0-9_-]{0,40}$/;
const MAX_SHAPE = 40;

/** Shape of a text: letters become `A`/`a`, digits `9`, spaces collapse, punctuation and symbols stay. */
export function shapeOf(text: string): string {
  const shaped = text
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(/\p{Lu}/gu, 'A')
    .replace(/\p{Ll}|\p{Lo}|\p{Lt}|\p{Lm}/gu, 'a')
    .replace(/\p{N}/gu, '9');
  if (shaped === '') return '—';
  return shaped.length > MAX_SHAPE ? `${shaped.slice(0, MAX_SHAPE)}…` : shaped;
}

const safeToken = (token: string) => SAFE_TOKEN.test(token) && !/\d{4,}/.test(token);

/** Path segment kept only if it is one short lowercase word (optionally with an extension). */
const keptSegment = (segment: string) => /^[a-z]{1,16}(?:\.[a-z]{2,4})?$/.test(segment);

/** Template of a link: `/dp/{id}?ref&tag`; external links are marked `abs`, anchors `#`. Names only. */
export function linkTemplate(href: string): string {
  const value = href.trim();
  if (value === '' || value.startsWith('#')) return '#';
  const scheme = /^([a-z][a-z0-9+.-]{0,15}):/i.exec(value)?.[1]?.toLowerCase();
  if (scheme === 'mailto' || scheme === 'tel' || scheme === 'javascript' || scheme === 'data') return `${scheme}:`;
  const absolute = /^(?:[a-z][a-z0-9+.-]{0,15}:)?\/\//i.test(value);
  const rest = absolute ? value.replace(/^(?:[a-z][a-z0-9+.-]{0,15}:)?\/\/[^/?#]*/i, '') : value;
  const [pathAndQuery = ''] = rest.split('#');
  const [path = '', query = ''] = pathAndQuery.split('?');
  const segments = path.split('/').filter((s, i) => i === 0 || s !== '').map((s) => (s === '' || keptSegment(s) ? s : '{id}'));
  const names = query
    .split('&')
    .map((p) => p.split('=')[0] ?? '')
    .filter((n) => n !== '')
    .map((n) => (/^[A-Za-z_][\w-]{0,30}$/.test(n) ? n : '?'));
  const prefix = absolute ? 'abs ' : '';
  const queryPart = names.length > 0 ? `?${names.join('&')}` : '';
  return `${prefix}${segments.join('/') || '/'}${queryPart}`;
}

/** The ` [name=value]` / ` [name~shape]` parts of the data-*, role and type attributes. */
function attributesPart(el: Element): string {
  let out = '';
  for (const name of el.getAttributeNames().sort((a, b) => a.localeCompare(b, 'en'))) {
    const value = el.getAttribute(name) ?? '';
    if (name.startsWith('data-') && /^data-[a-z][a-z0-9-]{0,40}$/.test(name)) {
      out += SAFE_DATA.test(value) ? ` [${name}=${value}]` : ` [${name}~${shapeOf(value)}]`;
    } else if ((name === 'role' || name === 'type') && SAFE_DATA.test(value)) {
      out += ` [${name}=${value}]`;
    }
  }
  return out;
}

function describe(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const classes = (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean).map((c) => (safeToken(c) ? c : '?'));
  const id = el.getAttribute('id');
  const idToken = id && !safeToken(id) ? '?' : id;
  let out = tag + classes.map((c) => `.${c}`).join('') + (id ? `#${idToken}` : '');
  out += attributesPart(el);
  const href = el.getAttribute('href');
  if (tag === 'a' && href !== null) out += ` → ${linkTemplate(href)}`;
  const src = el.getAttribute('src');
  if (tag === 'img' && src !== null) out += ` → ${imageTemplate(src)}`;
  return out;
}

/** Image source: public host (only if of a plain shape) and path template. */
function imageTemplate(src: string): string {
  const host = /^(?:https?:)?\/\/([a-z][a-z0-9.-]{0,60})[/?#]/i.exec(`${src}/`)?.[1];
  const plain = host !== undefined && /^(?:[a-z][a-z0-9-]{0,30}\.){1,4}[a-z]{2,10}$/i.test(host);
  const hostPart = plain ? `host=${host} ` : '';
  return `${hostPart}${linkTemplate(src)}`;
}

export interface SkeletonOptions {
  root?: string;
  maxDepth?: number;
}

export interface SkeletonResult {
  text: string;
  elements: number;
  texts: number;
}

export function skeletonOf(html: string, options: SkeletonOptions = {}): SkeletonResult {
  const window = new Window();
  window.document.write(html);
  const doc = window.document as unknown as Document;
  flattenShadowTemplates(doc);
  const root = (options.root ? doc.querySelector(options.root) : doc.body) ?? doc.body;
  const maxDepth = options.maxDepth ?? 60;
  const lines: string[] = [];
  const counts = { elements: 0, texts: 0 };

  const walk = (el: Element, depth: number) => {
    const pad = '  '.repeat(depth);
    const children = Array.from(el.children).filter((c) => !SKIPPED.has(c.tagName.toLowerCase()));
    counts.elements += 1;
    const direct = Array.from(el.childNodes)
      .filter((n) => n.nodeType === 3)
      .map((n) => (n as Text).data)
      .join(' ');
    if (children.length === 0) {
      counts.texts += direct.trim() === '' ? 0 : 1;
      const shown = direct.trim() === '' ? '—' : `"${shapeOf(direct)}"`;
      lines.push(`${pad}${describe(el)} ${shown}`);
      return;
    }
    lines.push(`${pad}${describe(el)}`);
    if (depth >= maxDepth) {
      lines.push(`${pad}  …`);
      return;
    }
    for (const node of Array.from(el.childNodes)) {
      if (node.nodeType === 3 && (node as Text).data.trim() !== '') {
        counts.texts += 1;
        lines.push(`${pad}  "${shapeOf((node as Text).data)}"`);
      } else if (node.nodeType === 1 && !SKIPPED.has((node as Element).tagName.toLowerCase())) {
        walk(node as Element, depth + 1);
      }
    }
  };
  walk(root, 0);
  return { text: `${lines.join('\n')}\n`, ...counts };
}

function main(argv: string[]): number {
  const input = argv.find((a, i) => !a.startsWith('--') && !['--root', '--max-depth'].includes(argv[i - 1] ?? ''));
  const opt = (name: string) => {
    const i = argv.indexOf(name);
    return i === -1 ? undefined : argv[i + 1];
  };
  const depth = opt('--max-depth');
  if (!input || (depth !== undefined && !/^\d{1,3}$/.test(depth))) {
    console.error('Usage: bun scripts/fixtures/page-skeleton.ts <capture.html> [--root <css>] [--max-depth <n>]');
    return 2;
  }
  let html: string;
  try {
    html = readFileSync(input, 'utf8');
  } catch {
    console.error('cannot read the capture');
    return 2;
  }
  const result = skeletonOf(html, { root: opt('--root'), maxDepth: depth === undefined ? undefined : Number(depth) });
  process.stdout.write(result.text);
  console.error(`elements=${result.elements} texts=${result.texts}`);
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
