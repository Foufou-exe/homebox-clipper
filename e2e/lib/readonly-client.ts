/**
 * Read-only HomeBox client of the end-to-end tools (spec 029, FR-017, R9).
 * The base is frozen to the disposable instance; only GET exists; the key never appears in the output.
 * Pure logic (the fetch is injected), tested by tests/unit/e2e-readonly-client.test.ts.
 */

export const E2E_BASE_URL = 'http://localhost:3101';
export const E2E_API_BASE = `${E2E_BASE_URL}/api/v1`;

export class ReadOnlyClientError extends Error {}

/** Builds the URL of a read: path relative to `/api/v1`, never another host. */
export function readUrl(path: string): string {
  if (!path.startsWith('/'))
    throw new ReadOnlyClientError('the path must start with "/" (relative to /api/v1)');
  if (path.includes('://'))
    throw new ReadOnlyClientError('absolute URLs are refused: only the test instance is read');
  if (path.startsWith('//') || /[\s\\]/.test(path) || path.includes('@')) {
    throw new ReadOnlyClientError('invalid path');
  }
  if (path.split(/[/?#]/).includes('..'))
    throw new ReadOnlyClientError('".." is refused in the path');
  const url = new URL(`${E2E_API_BASE}${path}`);
  if (url.origin !== E2E_BASE_URL || !url.pathname.startsWith('/api/v1/')) {
    throw new ReadOnlyClientError('only http://localhost:3101/api/v1 can be read');
  }
  return url.toString();
}

/** Request headers: bearer key, optional collection (`X-Tenant`, spec 024). */
export function readHeaders(apiKey: string, tenant?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (tenant) headers['X-Tenant'] = tenant;
  return headers;
}

export interface ReadResult {
  status: number;
  body: unknown;
}

export type FetchLike = (
  url: string,
  init: { method: 'GET'; headers: Record<string, string> },
) => Promise<{
  status: number;
  text(): Promise<string>;
}>;

/** The only network call of the tools: a GET on the test instance. */
export async function readOnlyGet(
  fetchImpl: FetchLike,
  path: string,
  apiKey: string,
  tenant?: string,
): Promise<ReadResult> {
  const url = readUrl(path);
  const response = await fetchImpl(url, { method: 'GET', headers: readHeaders(apiKey, tenant) });
  const text = await response.text();
  let body: unknown = text;
  try {
    body = text === '' ? null : JSON.parse(text);
  } catch {
    // non-JSON answer: kept as text
  }
  return { status: response.status, body };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The list carried by an answer: an array, or the `items` of a paginated answer. */
export function listOf(body: unknown): unknown[] | undefined {
  if (Array.isArray(body)) return body;
  if (isRecord(body) && Array.isArray(body.items)) return body.items;
  return undefined;
}

/** Number of elements of a list answer (`--count`). */
export function countOf(body: unknown): number {
  const list = listOf(body);
  if (!list) throw new ReadOnlyClientError('the answer is not a list');
  return list.length;
}

/** Elements whose `name` is exactly `name` (`--find-name`). */
export function findByName(body: unknown, name: string): unknown[] {
  return (listOf(body) ?? (isRecord(body) ? [body] : [])).filter(
    (e) => isRecord(e) && e.name === name,
  );
}

function pick(value: unknown, path: string[]): unknown {
  if (path.length === 0) return value;
  if (Array.isArray(value)) return value.map((v) => pick(v, path));
  if (!isRecord(value)) return undefined;
  const [head, ...rest] = path as [string, ...string[]];
  return pick(value[head], rest);
}

function setPath(target: Record<string, unknown>, path: string[], value: unknown): void {
  const [head, ...rest] = path as [string, ...string[]];
  if (rest.length === 0) {
    target[head] = value;
    return;
  }
  const next = isRecord(target[head]) ? (target[head] as Record<string, unknown>) : {};
  target[head] = next;
  setPath(next, rest, value);
}

function pickFields(entry: unknown, fields: string[]): unknown {
  if (!isRecord(entry)) return entry;
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    const path = field.split('.').filter(Boolean);
    if (path.length === 0) continue;
    const value = pick(entry, path);
    if (value !== undefined) setPath(out, path, value);
  }
  return out;
}

/**
 * Keeps only the listed fields (`--fields name,purchasePrice,attachments.type`), applied to each element of a list
 * answer (an array or `items`), or to the object itself.
 */
export function filterFields(body: unknown, fields: string[]): unknown {
  if (fields.length === 0) return body;
  if (Array.isArray(body)) return body.map((e) => pickFields(e, fields));
  if (isRecord(body) && Array.isArray(body.items))
    return body.items.map((e) => pickFields(e, fields));
  return pickFields(body, fields);
}

/** Compact JSON output; any occurrence of a secret is replaced (defence in depth: HomeBox never echoes the key). */
export function formatOutput(value: unknown, secrets: string[]): string {
  let text = JSON.stringify(value) ?? 'null';
  for (const secret of secrets) {
    if (secret.length >= 8) text = text.split(secret).join('[secret masqué]');
  }
  return text;
}
