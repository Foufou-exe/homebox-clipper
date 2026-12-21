import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

/**
 * Spec 017 (Firefox support), user instructions on GitHub Actions: Chrome and Firefox are built and checked in the
 * SAME CI job, without matrix and without `schedule`; the release attaches the Firefox and source archives while
 * the Chrome Web Store job only ever sends the Chrome archive (FR-006). Fixed values only, read from the working
 * tree as text (comments removed before the checks, so a comment saying "no schedule" does not count).
 */
const read = (name: string) =>
  readFileSync(resolve(__dirname, '../../.github/workflows', name), 'utf8');
const code = (text: string) =>
  text
    .split('\n')
    .map((line) => line.replace(/(^|\s)#.*$/, ''))
    .join('\n');
/** Names of the jobs (2-space keys under `jobs:`). */
const jobs = (text: string) =>
  [...code(text.slice(text.indexOf('\njobs:'))).matchAll(/^ {2}([\w-]+):\s*$/gm)].map((m) => m[1]);
/** Raw text of one job, from its key to the next job (or the end of the file). */
function job(text: string, name: string) {
  const start = text.indexOf(`\n  ${name}:`);
  expect(start, name).toBeGreaterThan(-1);
  const rest = text.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[\w-]+:\s*\n/);
  return next === -1 ? rest : rest.slice(0, next + 1);
}

describe('[workflows] ci.yml: both browsers in a single job', () => {
  const ci = read('ci.yml');

  it('no schedule, no matrix, no pull_request_target', () => {
    expect(code(ci)).not.toMatch(/\bschedule\s*:/);
    expect(code(ci)).not.toMatch(/\bmatrix\s*:/);
    expect(code(ci)).not.toMatch(/pull_request_target/);
  });

  it('a single job `check`, 10-minute timeout, runs bun run ci', () => {
    expect(jobs(ci)).toEqual(['check']);
    expect(code(ci)).toMatch(/^ {4}timeout-minutes: 10$/m);
    expect(code(ci)).toMatch(/^ {6}- run: bun run ci$/m);
  });

  it('triggers: pull_request, push, workflow_dispatch; superseded pull request runs are cancelled', () => {
    expect(code(ci)).toMatch(/^ {2}pull_request:$/m);
    expect(code(ci)).toMatch(/^ {2}push:$/m);
    expect(code(ci)).toMatch(/^ {2}workflow_dispatch:$/m);
    expect(code(ci)).toContain("cancel-in-progress: ${{ github.event_name == 'pull_request' }}");
  });
});

describe('[workflows] ci.yml: the required check also reports on a documentation-only pull request', () => {
  const ci = read('ci.yml');
  const steps = job(ci, 'check').split(/\n(?= {6}- )/).slice(1);
  const at = steps.findIndex((s) => s.includes('id: changes'));

  /** Runs the real script of the `changes` step on a merge commit that touches `files`. */
  function docsOnly(files: string[]): boolean {
    const script = steps[at]!.split('run: |\n')[1]!;
    const dir = mkdtempSync(join(tmpdir(), 'ci-changes-'));
    const output = join(dir, '.git', 'step-output');
    // The variables git sets inside a hook (pre-push) would point these commands at the project itself.
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
    const git = (...args: string[]) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: dir, env, stdio: 'pipe' });
    try {
      git('init', '-q', '-b', 'main');
      writeFileSync(join(dir, 'moved.ts'), 'export const a = 1;\n');
      git('add', '-A');
      git('commit', '-q', '-m', 'base');
      git('switch', '-q', '-c', 'pr');
      for (const file of files) {
        mkdirSync(dirname(join(dir, file)), { recursive: true });
        if (file === 'docs/moved.ts') git('mv', 'moved.ts', file);
        else writeFileSync(join(dir, file), 'x\n');
      }
      git('add', '-A');
      git('commit', '-q', '-m', 'change');
      git('switch', '-q', 'main');
      git('merge', '-q', '--no-ff', '--no-edit', 'pr');
      writeFileSync(output, '');
      execFileSync('bash', ['-e', '-c', script], { cwd: dir, env: { ...env, GITHUB_OUTPUT: output }, stdio: 'pipe' });
      return readFileSync(output, 'utf8').trim() === 'docs_only=true';
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it('paths-ignore stays on push only, never on pull_request', () => {
    const on = code(ci.slice(ci.indexOf('\non:'), ci.indexOf('\npermissions:')));
    expect(on.slice(0, on.indexOf('  push:'))).not.toContain('paths');
    expect(on.slice(on.indexOf('  push:'))).toContain('paths-ignore:');
  });

  it('the checkout has the parents of the merge commit, and every step after `changes` is skipped', () => {
    expect(steps.slice(0, at).join('\n')).toContain('fetch-depth: 2');
    const after = steps.slice(at + 1);
    expect(after.length).toBeGreaterThan(0);
    for (const step of after) expect(step).toContain("if: steps.changes.outputs.docs_only != 'true'");
  });

  it.each([
    [['README.md', '.claude/skills/x/SKILL.md', 'docs/site/a.mdx', '.github/ISSUE_TEMPLATE/bug.yml']],
    [['.github/labels.yml', '.env.example', 'compose.yaml']],
  ])('documentation only: %j', (files) => {
    expect(docsOnly(files)).toBe(true);
  });

  it.each([
    [['src/a.ts']],
    [['README.md', 'package.json']],
    [['.github/workflows/ci.yml']],
    [['tests/docs/a.ts']],
    [['docs/moved.ts']],
  ])('full check: %j', (files) => {
    expect(docsOnly(files)).toBe(false);
  });
});

describe('[workflows] release.yml: three archives, Chrome Web Store job untouched, addons.mozilla.org job', () => {
  const release = read('release.yml');

  it('no schedule, no matrix', () => {
    expect(code(release)).not.toMatch(/\bschedule\s*:/);
    expect(code(release)).not.toMatch(/\bmatrix\s*:/);
  });

  it('the chrome-web-store job only downloads the Chrome archive and its checksum (FR-006)', () => {
    const cws = job(release, 'chrome-web-store');
    expect(cws).toContain("--pattern 'homebox-clipper-*-chrome.zip'");
    expect(cws).toContain("--pattern 'homebox-clipper-*-chrome.zip.sha256'");
    expect(cws).not.toMatch(/firefox/i);
    expect(cws).not.toMatch(/sources/i);
  });

  it('the firefox-amo job: own environment, pinned web-ext, secrets only through the environment, no wait for review', () => {
    const amo = job(release, 'firefox-amo');
    expect(amo).toContain('needs: [release-please, publish]');
    expect(amo).toContain('environment: amo');
    expect(amo).toMatch(/^ {4}timeout-minutes: \d+$/m);
    expect(amo).toMatch(/AMO_WEBEXT_VERSION: \d+\.\d+\.\d+$/m);
    expect(amo).toContain('web-ext@${AMO_WEBEXT_VERSION}');
    expect(amo).toContain('--channel listed');
    expect(amo).toContain('--approval-timeout 0');
    expect(amo).toContain('--upload-source-code "$SOURCES_ZIP"');
    expect(amo).toContain('WEB_EXT_API_KEY: ${{ secrets.AMO_JWT_ISSUER }}');
    expect(amo).toContain('WEB_EXT_API_SECRET: ${{ secrets.AMO_JWT_SECRET }}');
    expect(amo).toContain('sha256sum -c');
    expect(code(amo)).not.toMatch(/--api-(key|secret)/);
    expect(code(amo)).not.toMatch(/set -x/);
    // Independent store jobs: neither one waits for the other.
    expect(amo).not.toContain('chrome-web-store');
    expect(job(release, 'chrome-web-store')).not.toContain('firefox-amo');
  });

  it('the publish job builds and checks the Firefox and source archives', () => {
    const publish = job(release, 'publish');
    expect(publish).toContain('for b in chrome firefox; do');
    expect(publish).toContain('-sources.zip');
    expect(publish).toContain('homebox-clipper@foufou-exe.github.io');
    expect(publish).toContain('::error::Unexpected file in the source archive: $entry');
    expect(publish).toContain('## Checksums');
  });

  it('the source check rejects key files, `..` segments and absolute paths, and fails on an unreadable or empty archive', () => {
    const publish = job(release, 'publish');
    expect(publish).toContain(
      "grep -Eq '^(homebox|tests|specs|coverage|node_modules|\\.output)/|(^|/)raw/|\\.pepper$|(^|/)\\.env|\\.(pem|key|p12|pfx)$|(^|/)\\.\\.(/|$)|^/'",
    );
    expect(publish).toContain('names="$(unzip -Z1 "$sources")"');
    expect(publish).toContain('if [ -z "$names" ]; then');
    expect(publish).toContain('done <<< "$names"');
    expect(publish).not.toContain('< <(unzip -Z1');
  });
});

describe('[workflows] codeql.yml: no schedule, pinned actions', () => {
  const codeql = read('codeql.yml');

  it('no schedule, no matrix, no pull_request_target', () => {
    expect(code(codeql)).not.toMatch(/\bschedule\s*:/);
    expect(code(codeql)).not.toMatch(/\bmatrix\s*:/);
    expect(code(codeql)).not.toMatch(/pull_request_target/);
  });

  it('triggers: pull_request, push, workflow_dispatch; one short job; superseded pull request runs are cancelled', () => {
    expect(code(codeql)).toMatch(/^ {2}pull_request:$/m);
    expect(code(codeql)).toMatch(/^ {2}push:$/m);
    expect(code(codeql)).toMatch(/^ {2}workflow_dispatch:$/m);
    expect(jobs(codeql)).toEqual(['analyze']);
    expect(code(codeql)).toMatch(/^ {4}timeout-minutes: 15$/m);
    expect(code(codeql)).toContain("cancel-in-progress: ${{ github.event_name == 'pull_request' }}");
  });

  it('every action is pinned to a full commit SHA', () => {
    const uses = [...code(codeql).matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
    expect(uses.length).toBeGreaterThan(0);
    for (const ref of uses) expect(ref, ref).toMatch(/@[0-9a-f]{40}$/);
  });
});
