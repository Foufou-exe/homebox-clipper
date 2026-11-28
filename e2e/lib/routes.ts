/**
 * « Routes » section of a scenario: (URL pattern, fixture file) pairs served by `agent-browser network route`
 * (spec 029, contracts/scenario-format.md, data-model.md « Route »). Pure logic, tested by tests/unit/e2e-routes.test.ts.
 */
import { sectionsOf } from './scenario';

export interface Route {
  pattern: string;
  file: string;
}

export class RouteError extends Error {}

/** Amazon stores of the extension (src/content/merchants/amazon/stores.ts): the only hosts a route may serve. */
const AMAZON_PATTERN = /^https:\/\/www\.amazon\.(fr|de|com|co\.uk|es|it|nl|com\.be)\/\S*$/;
const FIXTURE_ROOTS = ['tests/fixtures/', 'e2e/fixtures/'];

/** Refuses a pattern outside the Amazon stores (a route never serves another site). */
export function checkPattern(pattern: string): void {
  if (!AMAZON_PATTERN.test(pattern)) {
    throw new RouteError(`route pattern outside the Amazon stores: ${pattern}`);
  }
}

/** Refuses a file outside tests/fixtures/ and e2e/fixtures/ (relative to the repository root, no `..`). */
export function checkFixturePath(file: string): void {
  const parts = file.split(/[/\\]/);
  if (
    file.startsWith('/') ||
    file.includes('\\') ||
    parts.includes('..') ||
    parts.includes('.') ||
    parts.includes('raw') ||
    !FIXTURE_ROOTS.some((root) => file.startsWith(root)) ||
    !/\.(html?|pdf)$/i.test(file)
  ) {
    throw new RouteError(
      `fixture outside tests/fixtures/ and e2e/fixtures/ (or not .html/.pdf): ${file}`,
    );
  }
}

/** Removes the Markdown code quotes around a cell value. */
function cell(text: string): string {
  return text
    .trim()
    .replace(/^`(.*)`$/, '$1')
    .trim();
}

/**
 * Reads the Markdown table `| Motif d'URL | Fichier |` of the « Routes » section. « Aucune. » (or an empty section)
 * gives no route. Every pattern and file is checked.
 */
export function parseRoutes(markdown: string): Route[] {
  const section = sectionsOf(markdown).get('Routes');
  if (section === undefined) throw new RouteError('no « ## Routes » section');
  const rows = section
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|'));
  if (rows.length === 0) return [];
  const routes: Route[] = [];
  for (const row of rows.slice(1)) {
    if (/^\|[\s:|-]+\|$/.test(row)) continue; // separator line
    const cells = row.slice(1, row.endsWith('|') ? -1 : undefined).split('|');
    if (cells.length !== 2) throw new RouteError(`route row must have 2 cells: ${row}`);
    const route = { pattern: cell(cells[0] ?? ''), file: cell(cells[1] ?? '') };
    checkPattern(route.pattern);
    checkFixturePath(route.file);
    routes.push(route);
  }
  return routes;
}
