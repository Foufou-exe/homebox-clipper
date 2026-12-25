/**
 * LOCAL tool: checks that HTML fixtures contain no personal data, secret or active element, WITHOUT ever
 * printing a value found (contracts/fixture-check.md). Independent of the anonymizer: it also checks
 * hand-written fixtures and runs in `bun run test`.
 *
 *   bun scripts/fixtures/check-fixture.ts [--denylist <file>] [--allow-host <host>]... <path>...
 *
 * Exit codes: 0 no finding, 1 at least one finding, 2 usage error or unreadable input.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EXIT_USAGE,
  exitCodeFor,
  formatFinding,
  formatSummary,
  sortFindings,
  type Finding,
} from './lib/findings';
import { elementHits, LINE_RULES, testWithEntities, type RuleOptions } from './lib/patterns';

const MAX_BYTES = 1024 * 1024;
const SKIPPED_DIRS = new Set(['raw', 'node_modules']);
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export interface CheckOptions extends RuleOptions {
  /** Normalized forbidden values (see `loadDenylist`). */
  denylist: readonly string[];
}

/** Lower case, no accents, letters and digits only; `index[i]` is the original position of char i. */
function normalizeWithIndex(text: string): { norm: string; index: number[] } {
  let norm = '';
  const index: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const base = (text[i] ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    for (const ch of base) {
      if (/[\p{L}\p{N}]/u.test(ch)) {
        norm += ch;
        index.push(i);
      }
    }
  }
  return { norm, index };
}

const normalizeValue = (v: string) => normalizeWithIndex(v).norm;

/** Forbidden needles: each value, and each word of 3 characters or more of a value. */
export function denylistNeedles(values: readonly string[]): {
  whole: string[];
  words: Set<string>;
} {
  const whole = values.map(normalizeValue).filter((v) => v.length > 0);
  const words = new Set<string>();
  for (const value of values) {
    for (const w of value.split(/[^\p{L}\p{N}]+/u)) {
      const n = normalizeValue(w);
      if (n.length >= 3) words.add(n);
    }
  }
  return { whole, words };
}

function denyHits(line: string, denylist: readonly string[]): { column: number; length: number }[] {
  if (denylist.length === 0) return [];
  const { whole, words } = denylistNeedles(denylist);
  const { norm, index } = normalizeWithIndex(line);
  const hits: { column: number; length: number }[] = [];
  for (const needle of whole) {
    for (let at = norm.indexOf(needle); at !== -1; at = norm.indexOf(needle, at + 1)) {
      hits.push({ column: (index[at] ?? 0) + 1, length: needle.length });
    }
  }
  for (const m of line.matchAll(/[\p{L}\p{N}]+/gu)) {
    if (words.has(normalizeValue(m[0])))
      hits.push({ column: (m.index ?? 0) + 1, length: m[0].length });
  }
  return hits;
}

function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.codePointAt(i) === 10) starts.push(i + 1);
  return starts;
}

function positionOf(starts: number[], offset: number): { line: number; column: number } {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if ((starts[mid] ?? 0) <= offset) lo = mid;
    else hi = mid - 1;
  }
  return { line: lo + 1, column: offset - (starts[lo] ?? 0) + 1 };
}

/** Findings of one document (`file` is only a label). Never contains a value. */
export function checkText(file: string, text: string, options: CheckOptions): Finding[] {
  const findings: Finding[] = [];
  if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) {
    findings.push({
      file,
      line: 1,
      column: 1,
      rule: 'CHK-SIZE',
      length: Buffer.byteLength(text, 'utf8'),
    });
  }
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/\r$/, '');
    for (const rule of LINE_RULES) {
      for (const hit of testWithEntities(rule, line, options)) {
        findings.push({ file, line: i + 1, column: hit.column, rule: rule.id, length: hit.length });
      }
    }
    for (const hit of denyHits(line, options.denylist)) {
      findings.push({
        file,
        line: i + 1,
        column: hit.column,
        rule: 'CHK-DENY',
        length: hit.length,
      });
    }
  });
  const starts = lineStarts(text);
  for (const hit of elementHits(text)) {
    findings.push({
      file,
      ...positionOf(starts, hit.offset),
      rule: 'CHK-ELEMENT',
      length: hit.length,
    });
  }
  return sortFindings(findings);
}

/** `.html` files of the paths (recursive; `raw` and `node_modules` folders skipped), sorted. */
export function collectFiles(paths: readonly string[]): string[] {
  const files: string[] = [];
  const walk = (path: string) => {
    if (statSync(path).isFile()) {
      files.push(path);
      return;
    }
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name, 'en'),
    )) {
      if (entry.isDirectory() && !SKIPPED_DIRS.has(entry.name)) walk(resolve(path, entry.name));
      else if (entry.isFile() && entry.name.endsWith('.html'))
        files.push(resolve(path, entry.name));
    }
  };
  paths.forEach(walk);
  return files;
}

const isUnder = (child: string, parent: string) => {
  const rel = relative(parent, child);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
};

/** Fixed absolute locations of git (never resolved through PATH or an environment variable). */
const KNOWN_GIT_PATHS: readonly string[] = [
  '/usr/bin/git',
  '/usr/local/bin/git',
  '/opt/homebrew/bin/git',
  String.raw`C:\Program Files\Git\cmd\git.exe`,
];

/** A denylist inside the repository is only accepted in an ignored place (it holds personal values). */
function denylistRefusal(file: string): string | null {
  if (!isUnder(file, REPO_ROOT)) return null;
  try {
    const git = KNOWN_GIT_PATHS.find((candidate) => existsSync(candidate));
    // No known git executable: the file cannot be proven ignored, so it is refused (like a failing check).
    if (git === undefined) throw new Error('git not found');
    execFileSync(git, ['check-ignore', '-q', '--', file], { cwd: REPO_ROOT, stdio: 'ignore' });
    return null;
  } catch {
    return 'denylist refused: a file inside the repository must be in an ignored folder';
  }
}

export interface RunResult {
  code: number;
  stdout: string[];
  stderr: string[];
}

interface ParsedArgs {
  denylist: string | null;
  allowHosts: string[];
  quiet: boolean;
  paths: string[];
}

function parseArgs(argv: readonly string[]): ParsedArgs | null {
  const parsed: ParsedArgs = { denylist: null, allowHosts: [], quiet: false, paths: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '--quiet') parsed.quiet = true;
    else if (arg === '--denylist' || arg === '--allow-host') {
      const value = argv[++i];
      if (value === undefined || value.startsWith('--')) return null;
      if (arg === '--denylist') parsed.denylist = value;
      else parsed.allowHosts.push(value);
    } else if (arg.startsWith('--')) return null;
    else parsed.paths.push(arg);
  }
  return parsed.paths.length > 0 ? parsed : null;
}

const USAGE =
  'Usage: bun scripts/fixtures/check-fixture.ts [--denylist <file>] [--allow-host <host>]... [--quiet] <path>...';

/** Runs the checker; paths are resolved against `cwd` and printed relative to it. */
export function runCheck(argv: readonly string[], cwd: string = process.cwd()): RunResult {
  const args = parseArgs(argv);
  if (!args) return { code: EXIT_USAGE, stdout: [], stderr: [USAGE] };
  let denylist: string[] = [];
  try {
    if (args.denylist !== null) {
      const file = resolve(cwd, args.denylist);
      const refusal = denylistRefusal(file);
      if (refusal) return { code: EXIT_USAGE, stdout: [], stderr: [refusal] };
      denylist = readFileSync(file, 'utf8')
        .split(/\r?\n/)
        .filter((l) => l.trim() !== '');
    }
    const missing = args.paths.find((p) => !existsSync(resolve(cwd, p)));
    if (missing !== undefined)
      return { code: EXIT_USAGE, stderr: [`not found: ${missing}`], stdout: [] };
    const files = collectFiles(args.paths.map((p) => resolve(cwd, p)));
    const options: CheckOptions = { allowedHosts: args.allowHosts, denylist };
    const findings = sortFindings(
      files.flatMap((f) => checkText(relative(cwd, f), readFileSync(f, 'utf8'), options)),
    );
    const stdout = args.quiet ? [] : findings.map(formatFinding);
    stdout.push(formatSummary(files.length, findings));
    return { code: exitCodeFor(findings), stdout, stderr: [] };
  } catch (e) {
    return {
      code: EXIT_USAGE,
      stdout: [],
      stderr: [`cannot read input: ${(e as NodeJS.ErrnoException).code ?? 'error'}`],
    };
  }
}

if (import.meta.main) {
  const result = runCheck(process.argv.slice(2));
  result.stdout.forEach((l) => console.log(l));
  result.stderr.forEach((l) => console.error(l));
  process.exit(result.code);
}
