/**
 * Minimal Chrome DevTools Protocol client over the native WebSocket (spec 029, R3, R4): no dependency.
 * Only used by e2e/tools/popup.ts and e2e/tools/browser.ts on the test browser of an agent-browser session.
 */
import { run } from './proc';

export interface TargetInfo {
  targetId: string;
  type: string;
  title: string;
  url: string;
}

interface Pending {
  resolve: (value: Record<string, unknown>) => void;
  reject: (error: Error) => void;
}

export class CdpError extends Error {}

export class CdpConnection {
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private readonly listeners: ((
    method: string,
    params: Record<string, unknown>,
    sessionId?: string,
  ) => void)[] = [];

  private constructor(private readonly socket: WebSocket) {
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as {
        id?: number;
        result?: Record<string, unknown>;
        error?: { message: string };
        method?: string;
        params?: Record<string, unknown>;
        sessionId?: string;
      };
      if (message.id !== undefined) {
        const waiting = this.pending.get(message.id);
        if (!waiting) return;
        this.pending.delete(message.id);
        if (message.error) waiting.reject(new CdpError(message.error.message));
        else waiting.resolve(message.result ?? {});
      } else if (message.method) {
        for (const listener of this.listeners)
          listener(message.method, message.params ?? {}, message.sessionId);
      }
    });
    socket.addEventListener('close', () => {
      for (const waiting of this.pending.values())
        waiting.reject(new CdpError('CDP connection closed'));
      this.pending.clear();
    });
  }

  static connect(url: string, timeoutMs = 5000): Promise<CdpConnection> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      const timer = setTimeout(() => reject(new CdpError('CDP connection timeout')), timeoutMs);
      socket.addEventListener('open', () => {
        clearTimeout(timer);
        resolve(new CdpConnection(socket));
      });
      socket.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new CdpError('cannot connect to the CDP endpoint of the session'));
      });
    });
  }

  send<T = Record<string, unknown>>(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
    timeoutMs = 10_000,
  ): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new CdpError(`${method}: no answer within ${timeoutMs} ms`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value as T);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      this.socket.send(
        JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }),
      );
    });
  }

  onEvent(
    listener: (method: string, params: Record<string, unknown>, sessionId?: string) => void,
  ): void {
    this.listeners.push(listener);
  }

  async targets(): Promise<TargetInfo[]> {
    const { targetInfos } = await this.send<{ targetInfos: TargetInfo[] }>('Target.getTargets', {
      filter: [{}],
    });
    return targetInfos;
  }

  /** Flat session attached to a target (commands then carry its `sessionId`). */
  async attach(targetId: string): Promise<string> {
    const { sessionId } = await this.send<{ sessionId: string }>('Target.attachToTarget', {
      targetId,
      flatten: true,
    });
    return sessionId;
  }

  close(): void {
    this.socket.close();
  }
}

/** Browser-level CDP WebSocket URL of an agent-browser session (`agent-browser get cdp-url`). */
export function sessionCdpUrl(session: string): string {
  const res = run('agent-browser', ['--session', session, 'get', 'cdp-url'], {
    env: { ...process.env, AGENT_BROWSER_NO_VERSION_CHECK: '1' },
  });
  const url = /ws:\/\/[^\s]+/.exec(res.stdout)?.[0];
  if (res.code !== 0 || !url) {
    throw new CdpError(
      `no browser for session "${session}" (launch it with: bun e2e/tools/browser.ts launch)`,
    );
  }
  return url;
}

/**
 * Id of the HomeBox Clipper extension among the targets (R2). Chrome for Testing also runs component extensions with a
 * `background.js` worker, so the id computed from the build path is checked against any `chrome-extension://` target
 * (the MV3 worker may be asleep while a page of the extension is open). Without an expected id: the single
 * `background.js` worker, if there is exactly one.
 */
export function extensionIdOf(targets: TargetInfo[], expectedId?: string): string | undefined {
  if (expectedId) {
    return targets.some((t) => t.url.startsWith(`chrome-extension://${expectedId}/`))
      ? expectedId
      : undefined;
  }
  const ids = new Set<string>();
  for (const t of targets) {
    const match = /^chrome-extension:\/\/([a-p]{32})\/background\.js$/.exec(t.url);
    if (t.type === 'service_worker' && match?.[1]) ids.add(match[1]);
  }
  return ids.size === 1 ? [...ids][0] : undefined;
}

/**
 * Replaces the content of a field as a user would (focus, Ctrl+A, typed text) through CDP `Input.*` events: the value
 * never goes through a command line, agent-browser or its logs.
 */
export async function replaceFieldText(
  cdp: CdpConnection,
  sessionId: string,
  backendNodeId: number,
  value: string,
): Promise<void> {
  await cdp.send('DOM.focus', { backendNodeId }, sessionId);
  const selectAll = { key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: 2 };
  await cdp.send(
    'Input.dispatchKeyEvent',
    { type: 'rawKeyDown', ...selectAll, commands: ['selectAll'] },
    sessionId,
  );
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...selectAll }, sessionId);
  if (value === '') {
    const backspace = { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 };
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...backspace }, sessionId);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...backspace }, sessionId);
  } else {
    await cdp.send('Input.insertText', { text: value }, sessionId);
  }
}
