/**
 * Test browser of the end-to-end scenarios (spec 029, FR-007, FR-008, R1, R2, R12).
 * Usage: bun e2e/tools/browser.ts launch [--session <s>]
 *        bun e2e/tools/browser.ts ext-id [--session <s>]
 *        bun e2e/tools/browser.ts close  [--session <s>]
 *        bun e2e/tools/browser.ts fill --tab-url <text> --label <field name> --from-state <key> [--session <s>]
 *          types a secret of e2e/.state/ (apiKey, password, passphrase) into the field named <field name> of the tab
 *          whose URL contains <text> (e.g. the options page), through CDP input events: the value never appears in a
 *          command line, in agent-browser (its logs, flows) or on the output. Refused unless the field is a password
 *          input.
 * Chrome for Testing, dedicated persistent profile e2e/.state/chrome-profile, production build .output/chrome-mv3
 * unchanged, DNS cut off everywhere except localhost (no request can reach Amazon or the Internet).
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { findField } from '../lib/ax';
import type { AXNode } from '../lib/ax';
import { CdpConnection, extensionIdOf, replaceFieldText, sessionCdpUrl } from '../lib/cdp';
import { findChrome, unpackedExtensionId } from '../lib/chrome';
import { run } from '../lib/proc';
import {
  CHROME_PROFILE_DIR,
  CREDENTIAL_KEYS,
  ensureStateDir,
  EXTENSION_DIR,
  readCredentials,
  type CredentialKey,
} from '../lib/state-files';

export const DEFAULT_SESSION = 'hbc-e2e';
/** Every host name resolves to nothing, except localhost (the test instance). */
const HOST_RULES = '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost';
/** Needed by CDP `Extensions.triggerAction` (real popup, real activeTab, R3). */
const EXTENSION_DEBUGGING = '--enable-unsafe-extension-debugging';

function usage(): never {
  console.error(
    'Usage: bun e2e/tools/browser.ts launch|ext-id|close [--session <s>]\n' +
      '       bun e2e/tools/browser.ts fill --tab-url <text> --label <field name> --from-state <key> [--session <s>]',
  );
  process.exit(2);
}

const ENV = { ...process.env, AGENT_BROWSER_NO_VERSION_CHECK: '1' };

async function extId(session: string): Promise<string | undefined> {
  const cdp = await CdpConnection.connect(sessionCdpUrl(session));
  try {
    for (let i = 0; i < 20; i++) {
      const id = extensionIdOf(await cdp.targets(), unpackedExtensionId(EXTENSION_DIR));
      if (id) return id;
      await new Promise((r) => setTimeout(r, 250));
    }
    return undefined;
  } finally {
    cdp.close();
  }
}

async function launch(session: string): Promise<void> {
  const chrome = findChrome();
  if (!chrome) {
    console.error(
      'BLOCKED: Chrome for Testing not found (branded Chrome ignores --load-extension). Run: agent-browser install',
    );
    process.exit(1);
  }
  if (!existsSync(join(EXTENSION_DIR, 'manifest.json'))) {
    console.error('BLOCKED: no production build in .output/chrome-mv3. Run: bun run build');
    process.exit(1);
  }
  ensureStateDir();
  const args = [
    '--session',
    session,
    '--executable-path',
    chrome,
    '--profile',
    CHROME_PROFILE_DIR,
    '--extension',
    EXTENSION_DIR,
    // Newline separated: the host rules value contains a comma.
    '--args',
    `${EXTENSION_DEBUGGING}\n${HOST_RULES}`,
    'open',
  ];
  console.log(
    `agent-browser ${args.map((a) => (/[\s*,]/.test(a) ? JSON.stringify(a) : a)).join(' ')}`,
  );
  const res = run('agent-browser', args, { env: ENV });
  if (res.code !== 0) {
    console.error(res.stderr.trim() || res.stdout.trim());
    process.exit(1);
  }
  const id = await extId(session);
  if (!id) {
    console.error('BLOCKED: the extension service worker is not running in the test browser.');
    process.exit(1);
  }
  console.log(`session: ${session}`);
  console.log(
    `extension id: ${id} (read from the CDP targets, equal to the id computed from the build path)`,
  );
  console.log(`options page: chrome-extension://${id}/options.html`);
}

/** Secrets that `fill` may type: the others (email, baseUrl) are not secret and go through agent-browser. */
const SECRET_KEYS: CredentialKey[] = ['apiKey', 'password', 'passphrase'];

async function fillSecret(
  session: string,
  tabUrl: string,
  label: string,
  key: string,
): Promise<void> {
  if (
    !(CREDENTIAL_KEYS as readonly string[]).includes(key) ||
    !SECRET_KEYS.includes(key as CredentialKey)
  ) {
    console.error(`--from-state: one of ${SECRET_KEYS.join(', ')}`);
    process.exit(2);
  }
  const value = readCredentials()[key as CredentialKey];
  if (!value) {
    console.error(`${key} is not generated yet (bun run e2e:up, then bun run e2e:seed)`);
    process.exit(1);
  }
  const cdp = await CdpConnection.connect(sessionCdpUrl(session));
  try {
    const page = (await cdp.targets()).find((t) => t.type === 'page' && t.url.includes(tabUrl));
    if (!page) {
      console.error(`no page whose URL contains "${tabUrl}"`);
      process.exit(1);
    }
    const sessionId = await cdp.attach(page.targetId);
    await cdp.send('Accessibility.enable', {}, sessionId);
    const { nodes } = await cdp.send<{ nodes: AXNode[] }>(
      'Accessibility.getFullAXTree',
      {},
      sessionId,
    );
    const field = findField(nodes, label);
    if (field?.backendDOMNodeId === undefined) {
      console.error(`no single text field named "${label}" on the page`);
      process.exit(1);
    }
    // A secret is only typed into a masked field (the page then never shows it, in screenshots either).
    const { node } = await cdp.send<{ node: { attributes?: string[] } }>(
      'DOM.describeNode',
      { backendNodeId: field.backendDOMNodeId },
      sessionId,
    );
    const attrs = node.attributes ?? [];
    const isPassword = attrs.some(
      (a, i) => i % 2 === 0 && a === 'type' && attrs[i + 1] === 'password',
    );
    if (!isPassword) {
      console.error(`refused: "${label}" is not a password field, the secret would be visible`);
      process.exit(1);
    }
    await replaceFieldText(cdp, sessionId, field.backendDOMNodeId, value);
    console.log(`filled "${label}" with the ${key} from e2e/.state (not shown)`);
  } finally {
    cdp.close();
  }
}

const [command, ...rest] = process.argv.slice(2);
const options = new Map<string, string>();
for (let i = 0; i < rest.length; i += 2) {
  const name = rest[i];
  const value = rest[i + 1];
  if (!name?.startsWith('--') || value === undefined) usage();
  options.set(name, value);
}
const session = options.get('--session') ?? DEFAULT_SESSION;
const allowed =
  command === 'fill' ? ['--session', '--tab-url', '--label', '--from-state'] : ['--session'];
if ([...options.keys()].some((k) => !allowed.includes(k))) usage();

if (command === 'launch') await launch(session);
else if (command === 'ext-id') {
  const id = await extId(session);
  if (!id) {
    console.error('extension not found in the session');
    process.exit(1);
  }
  console.log(id);
} else if (command === 'close') {
  const res = run('agent-browser', ['--session', session, 'close'], { env: ENV });
  console.log(res.code === 0 ? `session ${session} closed` : res.stderr.trim());
} else if (command === 'fill') {
  const tabUrl = options.get('--tab-url');
  const label = options.get('--label');
  const key = options.get('--from-state');
  if (!tabUrl || !label || !key) usage();
  await fillSecret(session, tabUrl, label, key);
} else usage();
