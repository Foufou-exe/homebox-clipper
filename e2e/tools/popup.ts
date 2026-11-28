/**
 * Drives the real extension popup over CDP (spec 029, FR-010, FR-011, R3, R4, contracts/tools-cli.md).
 * agent-browser cannot attach to a popup target: this tool does exactly what a user does, nothing more.
 *
 * Usage: bun e2e/tools/popup.ts [--session <s>] <command>
 *   open --tab-url <text>          opens the popup as a click on the toolbar icon would (Extensions.triggerAction on the
 *                                  tab whose URL contains <text>): real activeTab on that tab
 *   snapshot                       accessibility tree: `@pN [role] "name" [states]` (password values masked)
 *   click @pN                      mouse click at the centre of the element
 *   fill @pN <text>                replaces the field content (keyboard input)
 *   fill @pN --from-state <key>    same, value read from e2e/.state/ (apiKey, password, passphrase…), never printed
 *   press <key>                    Enter, Tab, Shift+Tab, Escape, Space, Backspace, ArrowUp/Down/Left/Right, Home, End
 *   focused                        `role "name"` of the focused element
 *   wait-text <text> [--timeout ms]  waits until a visible text contains <text> (default 10 s)
 *   screenshot <path>              PNG of the popup, path under e2e/.reports/
 *   close                          closes the popup (CDP Target.closeTarget); success when already closed
 *
 * Forbidden by design (FR-011): free JavaScript evaluation, reading the extension storage, calling chrome.* APIs.
 * Exit code: 0 success, 1 expected failure (popup absent, text not found…), 2 usage error.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { describeNode, isFocused, snapshotLines, visibleTexts, type AXNode } from '../lib/ax';
import {
  CdpConnection,
  CdpError,
  replaceFieldText,
  sessionCdpUrl,
  type TargetInfo,
} from '../lib/cdp';
import { unpackedExtensionId } from '../lib/chrome';
import { alreadyOpen, findPopup, type PopupOpening } from '../lib/popup-target';
import {
  CREDENTIAL_KEYS,
  EXTENSION_DIR,
  REPORTS_DIR,
  POPUP_OPEN_FILE,
  POPUP_REFS_FILE,
  readCredentials,
  stateSecrets,
  writePrivate,
  type CredentialKey,
} from '../lib/state-files';

const REFS_FILE = POPUP_REFS_FILE;

class UsageError extends Error {}
class ExpectedFailure extends Error {}

interface Refs {
  targetId: string;
  refs: Record<string, number>;
}

const KEYS: Record<string, { key: string; code: string; keyCode: number; text?: string }> = {
  Enter: { key: 'Enter', code: 'Enter', keyCode: 13, text: '\r' },
  Tab: { key: 'Tab', code: 'Tab', keyCode: 9 },
  Escape: { key: 'Escape', code: 'Escape', keyCode: 27 },
  Space: { key: ' ', code: 'Space', keyCode: 32, text: ' ' },
  Backspace: { key: 'Backspace', code: 'Backspace', keyCode: 8 },
  Delete: { key: 'Delete', code: 'Delete', keyCode: 46 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  Home: { key: 'Home', code: 'Home', keyCode: 36 },
  End: { key: 'End', code: 'End', keyCode: 35 },
};

async function withBrowser<T>(
  session: string,
  fn: (cdp: CdpConnection, extensionId: string) => Promise<T>,
): Promise<T> {
  const cdp = await CdpConnection.connect(sessionCdpUrl(session));
  try {
    // The id computed from the build path (R2): the MV3 service worker may be asleep, so its target can be absent.
    return await fn(cdp, unpackedExtensionId(EXTENSION_DIR));
  } finally {
    cdp.close();
  }
}

/** Popup page target and a flat session attached to it; « popup target absent » when the popup is closed. */
async function popupSession(
  cdp: CdpConnection,
  extensionId: string,
): Promise<{ target: TargetInfo; sessionId: string }> {
  const target = findPopup(await cdp.targets(), extensionId);
  if (!target)
    throw new ExpectedFailure('popup target absent (popup closed): reopen it with `popup.ts open`');
  const sessionId = await cdp.attach(target.targetId);
  return { target, sessionId };
}

async function axTree(cdp: CdpConnection, sessionId: string): Promise<AXNode[]> {
  await cdp.send('Accessibility.enable', {}, sessionId);
  const { nodes } = await cdp.send<{ nodes: AXNode[] }>(
    'Accessibility.getFullAXTree',
    {},
    sessionId,
  );
  return nodes;
}

function saveRefs(refs: Refs): void {
  writePrivate(REFS_FILE, JSON.stringify(refs));
}

function refNode(ref: string, targetId: string): number {
  if (!/^@p\d+$/.test(ref))
    throw new UsageError(`invalid reference ${ref} (expected @pN from \`popup.ts snapshot\`)`);
  if (!existsSync(REFS_FILE))
    throw new ExpectedFailure('no snapshot yet: run `popup.ts snapshot` first');
  const saved = JSON.parse(readFileSync(REFS_FILE, 'utf8')) as Refs;
  if (saved.targetId !== targetId)
    throw new ExpectedFailure('the popup was reopened: run `popup.ts snapshot` again');
  const id = saved.refs[ref];
  if (id === undefined)
    throw new ExpectedFailure(`unknown reference ${ref}: run \`popup.ts snapshot\` again`);
  return id;
}

async function isPasswordField(
  cdp: CdpConnection,
  sessionId: string,
  backendNodeId: number | undefined,
): Promise<boolean> {
  if (backendNodeId === undefined) return false;
  const { node } = await cdp.send<{ node: { attributes?: string[] } }>(
    'DOM.describeNode',
    { backendNodeId },
    sessionId,
  );
  const attrs = node.attributes ?? [];
  for (let i = 0; i < attrs.length; i += 2)
    if (attrs[i] === 'type' && attrs[i + 1] === 'password') return true;
  return false;
}

function maskSecrets(text: string): string {
  let out = text;
  for (const s of stateSecrets()) if (s.value.length >= 8) out = out.split(s.value).join('•••');
  return out;
}

function readOpening(): PopupOpening | undefined {
  try {
    return JSON.parse(readFileSync(POPUP_OPEN_FILE, 'utf8')) as PopupOpening;
  } catch {
    return undefined;
  }
}

/** Closes the popup as losing focus would (no script run in it); already closed is a success. */
async function cmdClose(cdp: CdpConnection, extensionId: string): Promise<void> {
  const popup = findPopup(await cdp.targets(), extensionId);
  if (!popup) {
    console.log('popup already closed');
    return;
  }
  await cdp.send('Target.closeTarget', { targetId: popup.targetId });
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (!findPopup(await cdp.targets(), extensionId)) {
      rmSync(POPUP_OPEN_FILE, { force: true });
      console.log('popup closed');
      return;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new ExpectedFailure('the popup did not close');
}

async function cmdOpen(cdp: CdpConnection, extensionId: string, tabUrl: string): Promise<void> {
  const targets = await cdp.targets();
  const open = findPopup(targets, extensionId);
  if (open) {
    const state = alreadyOpen(open, readOpening(), tabUrl);
    if (!state.sameTab) throw new ExpectedFailure(state.message);
    console.log(state.message);
    return;
  }
  const tab = targets.find((t) => t.type === 'tab' && t.url.includes(tabUrl));
  if (!tab) throw new ExpectedFailure(`no tab whose URL contains "${tabUrl}"`);
  try {
    await cdp.send('Extensions.triggerAction', { id: extensionId, targetId: tab.targetId });
  } catch (e) {
    throw new ExpectedFailure(
      `BLOCKED: Extensions.triggerAction unavailable (${(e as Error).message})`,
    );
  }
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const popup = findPopup(await cdp.targets(), extensionId);
    if (popup) {
      const opening: PopupOpening = { popupTargetId: popup.targetId, tabUrl: tab.url };
      writePrivate(POPUP_OPEN_FILE, JSON.stringify(opening));
      console.log(`popup open on the tab ${tab.url}`);
      return;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new ExpectedFailure('popup not opened');
}

async function cmdSnapshot(cdp: CdpConnection, extensionId: string): Promise<void> {
  const { target, sessionId } = await popupSession(cdp, extensionId);
  const nodes = await axTree(cdp, sessionId);
  const secretNodes = new Set<string>();
  for (const n of nodes) {
    if (
      n.role?.value === 'textbox' &&
      n.value?.value &&
      (await isPasswordField(cdp, sessionId, n.backendDOMNodeId))
    ) {
      secretNodes.add(n.nodeId);
    }
  }
  const lines = snapshotLines(nodes, (n) => secretNodes.has(n.nodeId));
  const refs: Refs = { targetId: target.targetId, refs: {} };
  for (const line of lines)
    if (line.ref && line.backendNodeId !== undefined) refs.refs[line.ref] = line.backendNodeId;
  saveRefs(refs);
  console.log(maskSecrets(lines.map((l) => l.text).join('\n')));
}

async function centre(
  cdp: CdpConnection,
  sessionId: string,
  backendNodeId: number,
): Promise<{ x: number; y: number }> {
  await cdp.send('DOM.scrollIntoViewIfNeeded', { backendNodeId }, sessionId).catch(() => undefined);
  const { model } = await cdp.send<{ model: { content: number[] } }>(
    'DOM.getBoxModel',
    { backendNodeId },
    sessionId,
  );
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0, x3 = 0, y3 = 0, x4 = 0, y4 = 0] = model.content;
  return { x: (x1 + x2 + x3 + x4) / 4, y: (y1 + y2 + y3 + y4) / 4 };
}

async function cmdClick(cdp: CdpConnection, extensionId: string, ref: string): Promise<void> {
  const { target, sessionId } = await popupSession(cdp, extensionId);
  const { x, y } = await centre(cdp, sessionId, refNode(ref, target.targetId));
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await cdp.send(
      'Input.dispatchMouseEvent',
      { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 },
      sessionId,
    );
  }
  console.log(`clicked ${ref}`);
}

async function key(
  cdp: CdpConnection,
  sessionId: string,
  name: string,
  modifiers = 0,
): Promise<void> {
  const k = KEYS[name];
  if (!k)
    throw new UsageError(`unknown key ${name} (known: ${Object.keys(KEYS).join(', ')}, Shift+Tab)`);
  const base = { key: k.key, code: k.code, windowsVirtualKeyCode: k.keyCode, modifiers };
  await cdp.send(
    'Input.dispatchKeyEvent',
    { type: k.text ? 'keyDown' : 'rawKeyDown', ...base, text: k.text },
    sessionId,
  );
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base }, sessionId);
}

async function cmdFill(
  cdp: CdpConnection,
  extensionId: string,
  ref: string,
  value: string,
  label: string,
  secret = false,
): Promise<void> {
  const { target, sessionId } = await popupSession(cdp, extensionId);
  const backendNodeId = refNode(ref, target.targetId);
  // A secret is only typed into a masked field: it never shows in a snapshot or a screenshot.
  if (secret && !(await isPasswordField(cdp, sessionId, backendNodeId))) {
    throw new ExpectedFailure(
      `refused: ${ref} is not a password field, the secret would be visible`,
    );
  }
  await replaceFieldText(cdp, sessionId, backendNodeId, value);
  console.log(`filled ${ref} with ${label}`);
}

async function cmdPress(cdp: CdpConnection, extensionId: string, name: string): Promise<void> {
  const { sessionId } = await popupSession(cdp, extensionId);
  if (name === 'Shift+Tab') await key(cdp, sessionId, 'Tab', 8);
  else await key(cdp, sessionId, name);
  console.log(`pressed ${name}`);
}

async function cmdFocused(cdp: CdpConnection, extensionId: string): Promise<void> {
  const { sessionId } = await popupSession(cdp, extensionId);
  const focused = (await axTree(cdp, sessionId)).filter((n) => !n.ignored && isFocused(n));
  // The deepest focused node is the element itself (the root web area also reports `focused`).
  const node = focused.at(-1);
  if (!node) throw new ExpectedFailure('no focused element');
  console.log(maskSecrets(describeNode(node)));
}

async function cmdWaitText(
  cdp: CdpConnection,
  extensionId: string,
  text: string,
  timeoutMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { sessionId } = await popupSession(cdp, extensionId);
    if (visibleTexts(await axTree(cdp, sessionId)).some((t) => t.includes(text))) {
      console.log(`text found: "${text}"`);
      return;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new ExpectedFailure(`text not found within ${timeoutMs} ms: "${text}"`);
}

async function cmdScreenshot(cdp: CdpConnection, extensionId: string, path: string): Promise<void> {
  const file = resolve(path);
  if (relative(REPORTS_DIR, file).startsWith('..') || !file.endsWith('.png')) {
    throw new UsageError('the screenshot must be a .png under e2e/.reports/');
  }
  const { sessionId } = await popupSession(cdp, extensionId);
  const { data } = await cdp.send<{ data: string }>(
    'Page.captureScreenshot',
    { format: 'png' },
    sessionId,
  );
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(`screenshot ${relative(process.cwd(), file)}`);
}

async function main(argv: string[]): Promise<void> {
  let session = 'hbc-e2e';
  if (argv[0] === '--session') {
    if (!argv[1]) throw new UsageError('--session needs a name');
    session = argv[1];
    argv = argv.slice(2);
  }
  const [command, ...rest] = argv;
  const args = rest;
  const a0 = args[0] ?? '';
  const a1 = args[1] ?? '';
  await withBrowser(session, async (cdp, extensionId) => {
    switch (command) {
      case 'open':
        if (args[0] !== '--tab-url' || !args[1] || args.length !== 2)
          throw new UsageError('open --tab-url <text>');
        return cmdOpen(cdp, extensionId, args[1]);
      case 'close':
        if (args.length !== 0) throw new UsageError('close');
        return cmdClose(cdp, extensionId);
      case 'snapshot':
        return cmdSnapshot(cdp, extensionId);
      case 'click':
        if (args.length !== 1) throw new UsageError('click @pN');
        return cmdClick(cdp, extensionId, a0);
      case 'fill': {
        if (args.length === 3 && args[1] === '--from-state') {
          const stateKey = args[2] ?? '';
          if (!(CREDENTIAL_KEYS as readonly string[]).includes(stateKey))
            throw new UsageError(`unknown state key ${stateKey}`);
          const value = readCredentials()[stateKey as CredentialKey];
          if (!value) throw new ExpectedFailure(`${stateKey} is not generated yet`);
          return cmdFill(
            cdp,
            extensionId,
            a0,
            value,
            `the ${stateKey} from e2e/.state (not shown)`,
            ['apiKey', 'password', 'passphrase'].includes(stateKey),
          );
        }
        if (args.length !== 2)
          throw new UsageError('fill @pN <text> | fill @pN --from-state <key>');
        return cmdFill(cdp, extensionId, a0, a1, `"${maskSecrets(a1)}"`);
      }
      case 'press':
        if (args.length !== 1) throw new UsageError('press <key>');
        return cmdPress(cdp, extensionId, a0);
      case 'focused':
        return cmdFocused(cdp, extensionId);
      case 'wait-text': {
        if (!args[0]) throw new UsageError('wait-text <text> [--timeout ms]');
        const timeout = args[1] === '--timeout' ? Number(args[2]) : 10_000;
        if (!Number.isFinite(timeout) || timeout <= 0)
          throw new UsageError('--timeout needs a number of ms');
        return cmdWaitText(cdp, extensionId, args[0], timeout);
      }
      case 'screenshot':
        if (args.length !== 1) throw new UsageError('screenshot <path.png>');
        return cmdScreenshot(cdp, extensionId, a0);
      default:
        throw new UsageError(
          'commands: open, close, snapshot, click, fill, press, focused, wait-text, screenshot',
        );
    }
  });
}

try {
  await main(process.argv.slice(2));
} catch (e) {
  if (e instanceof UsageError) {
    console.error(`Usage: bun e2e/tools/popup.ts [--session <s>] ${e.message}`);
    process.exit(2);
  }
  if (e instanceof ExpectedFailure || e instanceof CdpError) {
    console.error(e.message);
    process.exit(1);
  }
  throw e;
}
