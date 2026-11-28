/**
 * Starts the disposable HomeBox instance of the end-to-end tests (spec 029, US1, FR-002).
 * Usage: bun e2e/up.ts   (bun run e2e:up)
 * Generates the pepper, the account password and the extension passphrase into e2e/.state/ (mode 600, never printed),
 * starts `e2e/compose.yaml` and waits for GET /api/v1/status. Never touches another container.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, rmSync } from 'node:fs';
import { createConnection } from 'node:net';
import { compose, fail, run } from './lib/proc';
import { E2E_API_BASE, E2E_BASE_URL } from './lib/readonly-client';
import { ACCOUNT } from './lib/reference-data';
import {
  COMPOSE_PROJECT,
  CREDENTIALS_FILE,
  PEPPER_FILE,
  profilePassphrase,
  REFERENCE_FILE,
  writeCredentials,
  writePrivate,
} from './lib/state-files';

const STATUS_TIMEOUT_MS = 60_000;

/** Random URL-safe text (no shell-special character). */
function randomText(bytes: number): string {
  return randomBytes(bytes).toString('base64url');
}

function portInUse(port: number): Promise<boolean> {
  return new Promise((resolvePort) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    socket.setTimeout(1000);
    socket.once('connect', () => {
      socket.destroy();
      resolvePort(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolvePort(false);
    });
    socket.once('error', () => resolvePort(false));
  });
}

/** State of the e2e container: absent, or its Docker state (running, exited…). */
function containerState(): string | undefined {
  const res = run('docker', [
    'ps',
    '-a',
    '--filter',
    `label=com.docker.compose.project=${COMPOSE_PROJECT}`,
    '--format',
    '{{.State}}',
  ]);
  const state = res.stdout.trim().split('\n')[0];
  return state ? state : undefined;
}

async function waitForStatus(): Promise<string> {
  const deadline = Date.now() + STATUS_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${E2E_API_BASE}/status`, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const body = (await res.json()) as { build?: { version?: string } };
        return body.build?.version ?? '';
      }
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  fail(
    `HomeBox did not answer ${E2E_API_BASE}/status within ${STATUS_TIMEOUT_MS / 1000} s (see: docker compose -p ${COMPOSE_PROJECT} logs)`,
  );
}

async function main(): Promise<void> {
  if (run('docker', ['version', '--format', '{{.Server.Version}}']).code !== 0) {
    fail('Docker is not available (is the Docker daemon running?). Nothing was started.');
  }
  if (run('docker', ['compose', 'version']).code !== 0)
    fail('Docker Compose v2 is not available. Nothing was started.');

  const state = containerState();
  if (state === undefined) {
    if (await portInUse(3101))
      fail('Port 3101 is already used by another program: free it first. Nothing was started.');
    // Fresh instance: new secrets, old reference ids are meaningless.
    writePrivate(PEPPER_FILE, `HBOX_AUTH_API_KEY_PEPPER=${randomText(48)}\n`);
    writeCredentials({
      baseUrl: E2E_BASE_URL,
      email: ACCOUNT.email,
      password: randomText(18),
      passphrase: profilePassphrase(() => randomText(18)),
      createdAt: new Date().toISOString(),
    });
    rmSync(REFERENCE_FILE, { force: true });
  } else if (!existsSync(PEPPER_FILE) || !existsSync(CREDENTIALS_FILE)) {
    fail(
      `The e2e container exists (${state}) but e2e/.state/ lost its secrets: run \`bun run e2e:down\` first.`,
    );
  }

  console.log(
    state === undefined
      ? 'Starting HomeBox 0.27.1 (disposable instance)…'
      : `Restarting the e2e instance (${state})…`,
  );
  const up = compose(['up', '-d', '--wait', '--wait-timeout', '90']);
  if (up.code !== 0) {
    console.error(up.stderr.trim());
    fail('docker compose up failed. Run `bun run e2e:down` to clean up.');
  }
  const version = await waitForStatus();
  if (!/^v?0\.27\./.test(version))
    fail(`Unexpected HomeBox version "${version}" (0.27.x expected).`);
  console.log(
    `HomeBox ${version} ready on ${E2E_BASE_URL} (disposable instance, data in a Docker volume).`,
  );
  console.log(
    'Generated secrets are in e2e/.state/ (git-ignored, mode 600). Next: bun run e2e:seed',
  );
}

await main();
