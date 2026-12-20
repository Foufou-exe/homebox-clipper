import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkPrBody } from '../../scripts/check-pr-body';

const ROOT = join(__dirname, '..', '..');
const SCRIPT = join(ROOT, 'scripts', 'check-pr-body.ts');
const template = readFileSync(join(ROOT, '.github', 'PULL_REQUEST_TEMPLATE.md'), 'utf8');

const BUG = '- [ ] Bug fix';
const NO_AI = '- [ ] No AI tool was used';
const AI_USED = '- [ ] AI tools helped write this change (code, tests or text)';
const tick = (body: string, line: string): string => body.replace(line, line.replace('[ ]', '[x]'));

/** The template with a type and "no AI" ticked: the smallest valid description. */
const valid = tick(tick(template, BUG), NO_AI);

describe('checkPrBody', () => {
  it('accepts a correctly filled template', () => {
    expect(checkPrBody(valid, template)).toEqual([]);
  });

  it('accepts Windows line endings and an uppercase X', () => {
    expect(
      checkPrBody(valid.replace('[x] Bug', '[X] Bug').replaceAll('\n', '\r\n'), template),
    ).toEqual([]);
  });

  it('reports a missing section', () => {
    const problems = checkPrBody(valid.replace('## Checks', '## Something else'), template);
    expect(problems).toEqual([expect.stringContaining('"## Checks"')]);
  });

  it('requires a ticked "Type of change" box', () => {
    const problems = checkPrBody(tick(template, NO_AI), template);
    expect(problems).toEqual([expect.stringContaining('Type of change')]);
  });

  it('rejects both AI boxes ticked', () => {
    const problems = checkPrBody(tick(valid, AI_USED), template);
    expect(problems).toEqual([expect.stringContaining('exactly one box')]);
  });

  it('rejects no AI box ticked', () => {
    const problems = checkPrBody(tick(template, BUG), template);
    expect(problems).toEqual([expect.stringContaining('exactly one box')]);
  });

  it('requires the tools when AI was used', () => {
    const body = tick(tick(template, BUG), AI_USED);
    expect(checkPrBody(body, template)).toEqual([expect.stringContaining('Tools and models')]);
    const named = body.replace(/^Tools and models:.*$/m, 'Tools and models: some tool');
    expect(checkPrBody(named, template)).toEqual([]);
  });

  it('ignores a box ticked inside an HTML comment', () => {
    const body = tick(template, NO_AI).replace(
      '## Related issue',
      '<!--\n- [x] Bug fix\n-->\n## Related issue',
    );
    expect(checkPrBody(body, template)).toEqual([expect.stringContaining('Type of change')]);
  });

  it('strips comments rebuilt by a previous pass (fails closed)', () => {
    const body = tick(template, NO_AI).replace(
      '## Related issue',
      '<!<!-- -->--\n- [x] Bug fix\n-->\n## Related issue',
    );
    expect(checkPrBody(body, template)).toEqual([expect.stringContaining('Type of change')]);
  });

  it('rejects an empty description', () => {
    for (const body of ['', '  \n', '<!-- only a comment -->']) {
      expect(checkPrBody(body, template)).toEqual([expect.stringContaining('empty')]);
    }
  });
});

describe('scripts/check-pr-body.ts', () => {
  const run = (body: string): { code: number; output: string } => {
    try {
      const output = execFileSync('bun', [SCRIPT], {
        encoding: 'utf8',
        env: { ...process.env, PR_BODY: body },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      return { code: 0, output };
    } catch (e) {
      const err = e as { status: number; stdout: string };
      return { code: err.status, output: err.stdout };
    }
  };

  it('exits 0 for a valid description', () => {
    expect(run(valid).code).toBe(0);
  });

  it('exits 1 with a GitHub annotation for an invalid description', () => {
    const { code, output } = run(template);
    expect(code).toBe(1);
    expect(output).toContain('::error::');
  });
});
