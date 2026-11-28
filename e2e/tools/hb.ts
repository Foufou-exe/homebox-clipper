/**
 * Read-only HomeBox client of the scenarios (spec 029, FR-017, contracts/tools-cli.md).
 * Usage: bun e2e/tools/hb.ts <path> [--q <text>] [--tenant A|B|<uuid>] [--fields a,b.c] [--count] [--find-name <name>]
 *   <path> is relative to http://localhost:3101/api/v1 (e.g. /entities, /tags, /groups/all, /entities/<id>).
 * GET only, test instance only, key read from e2e/.state/ and never printed. Compact JSON output.
 * Exit code: 0 success, 1 HTTP error or no match for --find-name, 2 usage error.
 */
import { existsSync, readFileSync } from 'node:fs';
import {
  countOf,
  filterFields,
  findByName,
  formatOutput,
  readOnlyGet,
  ReadOnlyClientError,
} from '../lib/readonly-client';
import type { ReferenceState } from '../lib/reference-data';
import { REFERENCE_FILE, readCredentials, stateSecrets } from '../lib/state-files';

const USAGE =
  'Usage: bun e2e/tools/hb.ts <path> [--q <text>] [--tenant A|B|<uuid>] [--fields a,b.c] [--count] [--find-name <name>]';

function usage(message?: string): never {
  if (message) console.error(message);
  console.error(USAGE);
  process.exit(2);
}

function resolveTenant(tenant: string | undefined): string | undefined {
  if (!tenant) return undefined;
  if (tenant !== 'A' && tenant !== 'B') return tenant;
  if (!existsSync(REFERENCE_FILE))
    usage('--tenant A|B needs a seeded instance (e2e/.state/reference.json)');
  const reference = JSON.parse(readFileSync(REFERENCE_FILE, 'utf8')) as ReferenceState;
  return reference.collections[tenant];
}

const args = process.argv.slice(2);
let path: string | undefined;
let q: string | undefined;
let tenant: string | undefined;
let fields: string[] = [];
let count = false;
let findName: string | undefined;
for (let i = 0; i < args.length; i++) {
  const arg = args[i] ?? '';
  const value = (): string => {
    const v = args[++i];
    if (v === undefined) usage(`${arg} needs a value`);
    return v;
  };
  if (arg === '--q') q = value();
  else if (arg === '--tenant') tenant = value();
  else if (arg === '--fields')
    fields = value()
      .split(',')
      .map((f) => f.trim())
      .filter(Boolean);
  else if (arg === '--count') count = true;
  else if (arg === '--find-name') findName = value();
  else if (arg.startsWith('--')) usage(`unknown option ${arg}`);
  else if (path === undefined) path = arg;
  else usage('only one path');
}
if (!path) usage();
if (q !== undefined) path += `${path.includes('?') ? '&' : '?'}q=${encodeURIComponent(q)}`;

const { apiKey } = readCredentials();
if (!apiKey) {
  console.error('No API key in e2e/.state/: run `bun run e2e:seed`.');
  process.exit(1);
}
const secrets = stateSecrets().map((s) => s.value);

try {
  const result = await readOnlyGet(
    (url, init) => fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(15_000) }),
    path,
    apiKey,
    resolveTenant(tenant),
  );
  if (result.status < 200 || result.status >= 300) {
    console.log(formatOutput({ status: result.status }, secrets));
    process.exit(1);
  }
  let body = result.body;
  if (findName !== undefined) {
    body = findByName(body, findName);
    if ((body as unknown[]).length === 0) {
      console.log('[]');
      process.exit(1);
    }
  }
  console.log(formatOutput(count ? countOf(body) : filterFields(body, fields), secrets));
} catch (e) {
  if (e instanceof ReadOnlyClientError) usage(e.message);
  console.error('HomeBox test instance unreachable on http://localhost:3101');
  process.exit(1);
}
