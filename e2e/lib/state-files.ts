/**
 * Local state of the end-to-end tools (spec 029, data-model.md): `e2e/.state/`, ignored by git.
 * Secrets are written with mode 600 and never printed.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Secret } from './secrets-scan';

export const E2E_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const REPO_ROOT = resolve(E2E_DIR, '..');
export const STATE_DIR = join(E2E_DIR, '.state');
export const REPORTS_DIR = join(E2E_DIR, '.reports');
export const CREDENTIALS_FILE = join(STATE_DIR, 'credentials.json');
export const PEPPER_FILE = join(STATE_DIR, 'pepper.env');
/** `@pN` references of the last popup snapshot (DOM node ids only, no secret). */
export const POPUP_REFS_FILE = join(STATE_DIR, 'popup-refs.json');
/** Tab the popup was opened on by `popup.ts open` (target id and URL, no secret). */
export const POPUP_OPEN_FILE = join(STATE_DIR, 'popup-open.json');
/**
 * Passphrase of the extension in the persistent Chrome test profile: it must survive `e2e:down` / `e2e:reset` (the
 * profile keeps the API key encrypted with it), so it is deleted only with the profile (`e2e:down --all`).
 */
export const PROFILE_PASSPHRASE_FILE = join(STATE_DIR, 'profile-passphrase');
export const REFERENCE_FILE = join(STATE_DIR, 'reference.json');
export const CHROME_PROFILE_DIR = join(STATE_DIR, 'chrome-profile');
export const COMPOSE_FILE = join(E2E_DIR, 'compose.yaml');
export const COMPOSE_PROJECT = 'homebox-clipper-e2e';
export const EXTENSION_DIR = join(REPO_ROOT, '.output', 'chrome-mv3');

export interface Credentials {
  baseUrl: string;
  email: string;
  password: string;
  passphrase: string;
  apiKey?: string;
  apiKeyExpiresAt?: string;
  createdAt: string;
}

/** Keys that `state.ts get` may print (for a shell substitution `"$(…)"` only). */
export const CREDENTIAL_KEYS = ['apiKey', 'password', 'passphrase', 'email', 'baseUrl'] as const;
export type CredentialKey = (typeof CREDENTIAL_KEYS)[number];

export function ensureStateDir(): void {
  mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
  chmodSync(STATE_DIR, 0o700);
}

/** Writes a file readable by its owner only. */
export function writePrivate(path: string, content: string): void {
  ensureStateDir();
  writeFileSync(path, content, { mode: 0o600 });
  chmodSync(path, 0o600);
}

export function readCredentials(): Credentials {
  if (!existsSync(CREDENTIALS_FILE)) {
    throw new Error(
      'e2e/.state/credentials.json is missing: run `bun run e2e:up` then `bun run e2e:seed`',
    );
  }
  return JSON.parse(readFileSync(CREDENTIALS_FILE, 'utf8')) as Credentials;
}

export function writeCredentials(credentials: Credentials): void {
  writePrivate(CREDENTIALS_FILE, `${JSON.stringify(credentials, null, 2)}\n`);
}

/** The pepper from `pepper.env` (`HBOX_AUTH_API_KEY_PEPPER=…`), or undefined. */
export function readPepper(): string | undefined {
  if (!existsSync(PEPPER_FILE)) return undefined;
  const match = /^HBOX_AUTH_API_KEY_PEPPER=(.+)$/m.exec(readFileSync(PEPPER_FILE, 'utf8'));
  return match?.[1]?.trim();
}

/** The four generated secrets, for `state.ts scan` and output masking. */
export function stateSecrets(): Secret[] {
  const secrets: Secret[] = [];
  if (existsSync(CREDENTIALS_FILE)) {
    const c = readCredentials();
    if (c.apiKey) secrets.push({ kind: 'apiKey', value: c.apiKey });
    secrets.push(
      { kind: 'password', value: c.password },
      { kind: 'passphrase', value: c.passphrase },
    );
  }
  const pepper = readPepper();
  if (pepper) secrets.push({ kind: 'pepper', value: pepper });
  return secrets;
}

/** The passphrase bound to the Chrome test profile: reused when present, otherwise generated (mode 600). */
export function profilePassphrase(generate: () => string): string {
  if (existsSync(PROFILE_PASSPHRASE_FILE)) {
    const saved = readFileSync(PROFILE_PASSPHRASE_FILE, 'utf8').trim();
    if (saved !== '') return saved;
  }
  const passphrase = generate();
  writePrivate(PROFILE_PASSPHRASE_FILE, `${passphrase}\n`);
  return passphrase;
}
