/**
 * Erases the disposable HomeBox instance (spec 029, US1, FR-005).
 * Usage: bun e2e/down.ts [--all]   (bun run e2e:down)
 * `docker compose down -v` on the e2e project only (container and data volume), then deletes the generated
 * credentials, pepper and reference ids. `--all` also deletes the Chrome test profile (the « Allow » click is then
 * needed again). The reports in e2e/.reports/ are kept.
 */
import { rmSync } from 'node:fs';
import { compose, fail } from './lib/proc';
import {
  CHROME_PROFILE_DIR,
  CREDENTIALS_FILE,
  PEPPER_FILE,
  POPUP_OPEN_FILE,
  POPUP_REFS_FILE,
  PROFILE_PASSPHRASE_FILE,
  REFERENCE_FILE,
} from './lib/state-files';

const args = process.argv.slice(2);
if (args.some((a) => a !== '--all')) fail('Usage: bun e2e/down.ts [--all]', 2);
const all = args.includes('--all');

const down = compose(['down', '-v', '--remove-orphans']);
if (down.code !== 0) {
  console.error(down.stderr.trim());
  fail('docker compose down failed: the generated credentials were kept.');
}
for (const file of [
  CREDENTIALS_FILE,
  PEPPER_FILE,
  REFERENCE_FILE,
  POPUP_REFS_FILE,
  POPUP_OPEN_FILE,
])
  rmSync(file, { force: true });
if (all) {
  rmSync(CHROME_PROFILE_DIR, { recursive: true, force: true });
  rmSync(PROFILE_PASSPHRASE_FILE, { force: true });
}
console.log('e2e instance removed (container and data volume); generated credentials deleted.');
console.log(
  all
    ? 'Chrome test profile deleted.'
    : 'Chrome test profile kept (e2e/.state/chrome-profile; --all deletes it).',
);
