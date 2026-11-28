/**
 * Search of the generated secrets in a report folder (spec 029, R11, SC-004).
 * Never prints a secret: a finding names the file and the kind of secret only.
 * Tested by tests/unit/e2e-secrets-scan.test.ts.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export interface Secret {
  /** Kind of secret (`apiKey`, `password`, `passphrase`, `pepper`): the only thing ever reported. */
  kind: string;
  value: string;
}

export interface SecretFinding {
  file: string;
  kind: string;
}

/** Below this length a value would produce false positives (and is not one of the generated secrets). */
const MIN_SECRET_LENGTH = 8;

/** A file whose first 8 KiB contain a NUL byte is binary (PNG screenshots): it cannot be searched as text. */
export function isBinary(content: Buffer): boolean {
  return content.subarray(0, 8192).includes(0);
}

function walk(dir: string): string[] {
  const files: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) files.push(...walk(path));
    else if (stat.isFile()) files.push(path);
  }
  return files;
}

/** Text files of `dir` (recursive) that contain one of the secrets. */
export function scanForSecrets(dir: string, secrets: Secret[]): SecretFinding[] {
  const usable = secrets.filter((s) => s.value.length >= MIN_SECRET_LENGTH);
  const findings: SecretFinding[] = [];
  for (const path of walk(dir)) {
    const content = readFileSync(path);
    if (isBinary(content)) continue;
    const text = content.toString('utf8');
    for (const secret of usable) {
      if (text.includes(secret.value))
        findings.push({ file: relative(dir, path), kind: secret.kind });
    }
  }
  return findings;
}
