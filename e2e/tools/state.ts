/**
 * Local state of the end-to-end tests (spec 029, contracts/tools-cli.md).
 * Usage: bun e2e/tools/state.ts get <apiKey|password|passphrase|email|baseUrl>   for a shell substitution "$(…)" only
 *        bun e2e/tools/state.ts ref <collections.A|items.o2|…>                     identifiers of reference.json
 *        bun e2e/tools/state.ts status                                             pre-flight (bun run e2e:status)
 *        bun e2e/tools/state.ts scan <folder>                                      exit 1 if a secret appears in it
 * `get` is the only command that prints a secret: never call it outside "$(…)".
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { findChrome, chromeVersion } from '../lib/chrome';
import { compose, run } from '../lib/proc';
import { E2E_API_BASE } from '../lib/readonly-client';
import { scanForSecrets } from '../lib/secrets-scan';
import {
  COMPOSE_PROJECT,
  CREDENTIAL_KEYS,
  EXTENSION_DIR,
  REFERENCE_FILE,
  readCredentials,
  stateSecrets,
  type CredentialKey,
} from '../lib/state-files';

function usage(): never {
  console.error('Usage: bun e2e/tools/state.ts get <key> | ref <path> | status | scan <folder>');
  process.exit(2);
}

function get(key: string | undefined): void {
  if (!key || !(CREDENTIAL_KEYS as readonly string[]).includes(key)) usage();
  const value = readCredentials()[key as CredentialKey];
  if (!value) {
    console.error(`${key} is not generated yet (bun run e2e:up, then bun run e2e:seed)`);
    process.exit(1);
  }
  process.stdout.write(value);
}

function ref(path: string | undefined): void {
  if (!path) usage();
  if (!existsSync(REFERENCE_FILE)) {
    console.error('Not seeded: bun run e2e:seed');
    process.exit(1);
  }
  let value: unknown = JSON.parse(readFileSync(REFERENCE_FILE, 'utf8'));
  for (const part of path.split('.')) {
    value =
      typeof value === 'object' && value !== null
        ? (value as Record<string, unknown>)[part]
        : undefined;
  }
  if (value === undefined) {
    console.error(`No "${path}" in reference.json`);
    process.exit(1);
  }
  console.log(typeof value === 'string' ? value : JSON.stringify(value));
}

function scan(folder: string | undefined): void {
  if (!folder) usage();
  const dir = resolve(folder);
  if (!existsSync(dir)) {
    console.error(`No folder ${folder}`);
    process.exit(2);
  }
  const findings = scanForSecrets(dir, stateSecrets());
  if (findings.length === 0) {
    console.log('Secret scan: OK (0 occurrence)');
    return;
  }
  for (const f of findings) console.log(`Secret scan: FAILED — ${f.kind} found in ${f.file}`);
  process.exit(1);
}

/** Pre-flight: everything a run needs, without any secret. */
async function status(): Promise<void> {
  let ok = true;
  const line = (good: boolean, label: string, detail: string, fix?: string): void => {
    if (!good) ok = false;
    console.log(
      `${good ? 'OK     ' : 'MISSING'} ${label}: ${detail}${!good && fix ? ` → ${fix}` : ''}`,
    );
  };

  const docker = run('docker', ['version', '--format', '{{.Server.Version}}']);
  line(
    docker.code === 0,
    'Docker',
    docker.code === 0 ? docker.stdout.trim() : 'unavailable',
    'start the Docker daemon',
  );
  const ps = compose(['ps', '--format', '{{.State}} {{.Health}}']);
  const container = ps.stdout.trim();
  line(container.startsWith('running'), 'Container', container || 'absent', 'bun run e2e:up');

  let version = '';
  try {
    const res = await fetch(`${E2E_API_BASE}/status`, { signal: AbortSignal.timeout(3000) });
    version = ((await res.json()) as { build?: { version?: string } }).build?.version ?? '';
  } catch {
    // unreachable
  }
  line(
    /^v?0\.27\./.test(version),
    'HomeBox',
    version ? `${version} on http://localhost:3101` : 'unreachable',
    'bun run e2e:up',
  );

  let seeded = false;
  try {
    seeded = existsSync(REFERENCE_FILE) && Boolean(readCredentials().apiKey);
  } catch {
    // no credentials
  }
  line(
    seeded,
    'Seed',
    seeded ? 'reference data and test key present' : 'not seeded',
    'bun run e2e:seed',
  );

  const ab = run('agent-browser', ['--version']);
  const abVersion = /(\d+)\.(\d+)\.(\d+)/.exec(ab.stdout);
  const abOk =
    ab.code === 0 && abVersion !== null && (Number(abVersion[1]) > 0 || Number(abVersion[2]) >= 45);
  line(
    abOk,
    'agent-browser',
    ab.code === 0 ? ab.stdout.trim() : 'not installed',
    'install agent-browser >= 0.45',
  );

  const chrome = findChrome();
  line(
    Boolean(chrome),
    'Chrome for Testing',
    chrome ? `${chromeVersion(chrome)} (${chrome})` : 'not found',
    'agent-browser install',
  );

  const built = existsSync(resolve(EXTENSION_DIR, 'manifest.json'));
  line(built, 'Extension build', built ? '.output/chrome-mv3' : 'absent', 'bun run build');

  console.log(ok ? `Ready (${COMPOSE_PROJECT}).` : 'Not ready: fix the MISSING lines above.');
  if (!ok) process.exit(1);
}

const [command, arg] = process.argv.slice(2);
if (command === 'get') get(arg);
else if (command === 'ref') ref(arg);
else if (command === 'scan') scan(arg);
else if (command === 'status') await status();
else usage();
