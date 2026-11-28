/**
 * Chrome for Testing lookup and unpacked-extension id (spec 029, R1, R2).
 * Branded Chrome >= 137 ignores --load-extension: only Chrome for Testing (or Chromium) is accepted.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { run } from './proc';

/** Candidate executables, most specific first. */
function candidates(): string[] {
  const list: string[] = [];
  const fromEnv = process.env.E2E_CHROME_PATH;
  if (fromEnv) list.push(fromEnv);
  const home = homedir();
  const roots: [string, string[]][] = [
    // `agent-browser install`
    [join(home, '.agent-browser', 'browsers'), ['chrome-linux64/chrome', 'chrome']],
    // Playwright and Puppeteer caches
    [join(home, '.cache', 'ms-playwright'), ['chrome-linux64/chrome', 'chrome-linux/chrome']],
    [join(home, '.cache', 'puppeteer', 'chrome'), ['chrome-linux64/chrome']],
  ];
  for (const [root, suffixes] of roots) {
    if (!existsSync(root)) continue;
    for (const dir of readdirSync(root).sort().reverse()) {
      for (const suffix of suffixes) list.push(join(root, dir, suffix));
    }
  }
  return list;
}

export function chromeVersion(path: string): string {
  return run(path, ['--version']).stdout.trim();
}

/** First Chrome for Testing / Chromium executable found, or undefined. `E2E_CHROME_PATH` overrides the lookup. */
export function findChrome(): string | undefined {
  for (const path of candidates()) {
    if (!existsSync(path)) continue;
    const version = chromeVersion(path);
    if (/Chrome for Testing|Chromium/i.test(version)) return path;
  }
  return undefined;
}

/** Id of an unpacked extension: SHA-256 of its absolute path, first 32 hex digits mapped to a–p (R2). */
export function unpackedExtensionId(absolutePath: string): string {
  const hex = createHash('sha256').update(absolutePath).digest('hex').slice(0, 32);
  return [...hex].map((c) => String.fromCharCode('a'.charCodeAt(0) + parseInt(c, 16))).join('');
}
