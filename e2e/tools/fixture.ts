/**
 * Prints the body of a fixture, ready to be served by a route (spec 029, R5, contracts/tools-cli.md).
 * Usage: bun e2e/tools/fixture.ts <file>   (relative to the repository root, under tests/fixtures/ or e2e/fixtures/)
 */
import { readFixture } from '../lib/fixture-file';

const [file, ...rest] = process.argv.slice(2);
if (!file || rest.length > 0) {
  console.error('Usage: bun e2e/tools/fixture.ts <file>');
  process.exit(2);
}
try {
  process.stdout.write(readFixture(file));
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
