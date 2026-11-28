/**
 * Applies the « Routes » of a scenario to the test browser (spec 029, FR-009, R5, contracts/tools-cli.md).
 * Usage: bun e2e/tools/routes.ts <scenario-id> [--session <s>]
 *        bun e2e/tools/routes.ts --clear [--session <s>]
 * Each route: `agent-browser network route "<pattern>" --body "<fixture body>"`. Patterns outside the Amazon stores and
 * files outside tests/fixtures/ and e2e/fixtures/ are refused.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readFixture } from '../lib/fixture-file';
import { run } from '../lib/proc';
import { parseRoutes } from '../lib/routes';
import { E2E_DIR } from '../lib/state-files';

const ENV = { ...process.env, AGENT_BROWSER_NO_VERSION_CHECK: '1' };

function usage(): never {
  console.error('Usage: bun e2e/tools/routes.ts <scenario-id>|--clear [--session <s>]');
  process.exit(2);
}

const args = process.argv.slice(2);
const target = args[0];
let session = 'hbc-e2e';
if (args.length === 3 && args[1] === '--session' && args[2]) session = args[2];
else if (args.length !== 1) usage();
if (!target) usage();

function agentBrowser(argv: string[]): void {
  const res = run('agent-browser', ['--session', session, ...argv], { env: ENV });
  if (res.code !== 0) {
    console.error(res.stderr.trim() || res.stdout.trim());
    process.exit(1);
  }
}

if (target === '--clear') {
  agentBrowser(['network', 'unroute']);
  console.log('all routes removed');
} else {
  if (!/^S\d{2}$/.test(target)) usage();
  const dir = join(E2E_DIR, 'scenarios');
  const file = readdirSync(dir).find((f) => f.startsWith(`${target}-`) && f.endsWith('.md'));
  if (!file) {
    console.error(`no scenario ${target} in e2e/scenarios/`);
    process.exit(1);
  }
  try {
    const routes = parseRoutes(readFileSync(join(dir, file), 'utf8'));
    for (const route of routes) {
      agentBrowser(['network', 'route', route.pattern, '--body', readFixture(route.file)]);
      console.log(`route ${route.pattern} → ${route.file}`);
    }
    if (routes.length === 0) console.log(`${target}: no route`);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}
