/** Reads a fixture file of the repository and returns its body ready to be served (spec 029, R5). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fixtureBody } from './fixture-body';
import { checkFixturePath } from './routes';
import { REPO_ROOT } from './state-files';

/** Body of a fixture file: path checked (tests/fixtures/ or e2e/fixtures/), charset added, size limited. */
export function readFixture(file: string): string {
  checkFixturePath(file);
  return fixtureBody(file, readFileSync(join(REPO_ROOT, file), 'utf8'));
}
