/**
 * Child processes of the end-to-end tools: argument arrays only (no shell), so no value is ever interpreted.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { COMPOSE_FILE, COMPOSE_PROJECT, PEPPER_FILE, REPO_ROOT } from './state-files';

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

export function run(
  command: string,
  args: string[],
  options: { env?: NodeJS.ProcessEnv; input?: string } = {},
): RunResult {
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    env: options.env ?? process.env,
    input: options.input,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) return { code: 127, stdout: '', stderr: String(result.error.message) };
  return { code: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

/** `docker compose` on the e2e project only (never the development instance). */
export function compose(args: string[]): RunResult {
  const base = ['compose', '-f', COMPOSE_FILE, '-p', COMPOSE_PROJECT];
  if (existsSync(PEPPER_FILE)) return run('docker', [...base, '--env-file', PEPPER_FILE, ...args]);
  // Without a pepper (already erased), only commands that start nothing make sense (down, ps): a placeholder lets
  // Compose read the file.
  return run('docker', [...base, ...args], {
    env: { ...process.env, HBOX_AUTH_API_KEY_PEPPER: 'unused-placeholder-for-compose-down-only' },
  });
}

export function fail(message: string, code = 1): never {
  console.error(message);
  process.exit(code);
}
