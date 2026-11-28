import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { LINE_RULES } from '../../scripts/fixtures/lib/patterns';

const ROOT = resolve(__dirname, '../..');
const SKILL_DIR = join(ROOT, '.claude/skills/add-merchant');
const read = (rel: string) => readFileSync(join(SKILL_DIR, rel), 'utf8');

function filesOf(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesOf(path) : [path];
  });
}

interface Section {
  heading: string;
  body: string;
}

/** Splits a Markdown file in sections by heading (the part before the first heading has an empty heading). */
function sections(text: string): Section[] {
  const out: Section[] = [{ heading: '', body: '' }];
  for (const line of text.split('\n')) {
    if (/^#{1,6} /.test(line)) out.push({ heading: line, body: '' });
    else out[out.length - 1]!.body += `${line}\n`;
  }
  return out;
}

const FORBIDDEN_COMMANDS = ['--no-verify', 'state save', 'auth save', 'cookies set'];
const allowedForbiddenHeading = /^#{1,6} (?:Never|Forbidden)/;

describe('add-merchant skill: structure (part 1)', () => {
  const skill = read('SKILL.md');

  it('has a front matter with name and description', () => {
    const match = /^---\nname: add-merchant\ndescription: (.+)\n---\n/.exec(skill);
    expect(match).not.toBeNull();
    expect(match![1]!.length).toBeGreaterThan(40);
  });

  it.each([
    ['consent', /Consent/],
    ['the Never section', /^## Never/m],
    ['human review', /Human review/i],
    ['deletion with agreement', /Delete the capture \(gate 4\)/],
    ['real selectors', /Selectors come from a real page/],
    ['bun run ci', /bun run ci/],
    ['the generalization warning for track B', /Track B/],
    ['the manual mode', /manual mode/i],
    ['the fallback for assistants without skills', /does not load skills/],
  ])('contains %s', (_name, pattern) => {
    expect(skill).toMatch(pattern);
  });

  it('puts the forbidden commands only under a Never or Forbidden heading', () => {
    for (const file of filesOf(SKILL_DIR).filter((f) => f.endsWith('.md') || f.endsWith('.tmpl'))) {
      for (const section of sections(readFileSync(file, 'utf8'))) {
        for (const command of FORBIDDEN_COMMANDS) {
          if (section.body.includes(command)) {
            expect(section.heading, `${file}: ${command}`).toMatch(allowedForbiddenHeading);
          }
        }
      }
    }
    expect(skill).toContain('--no-verify');
    expect(read('references/capture-with-agent-browser.md')).toContain('auth save');
  });

  it('references only files that exist or are announced for a later increment', () => {
    const cited = [...skill.matchAll(/`((?:references|templates)\/[\w.-]+)`/g)].map((m) => m[1]!);
    expect(cited.length).toBeGreaterThan(3);
    const later = new Set(['references/merchant-integration-points.md']);
    for (const rel of cited.filter((c) => !later.has(c))) {
      expect(existsSync(join(SKILL_DIR, rel)), rel).toBe(true);
    }
  });

  it('is written in English (accents allowed only inside quotes or code spans)', () => {
    for (const file of filesOf(SKILL_DIR).filter((f) => f.endsWith('.md'))) {
      const stripped = readFileSync(file, 'utf8')
        .replace(/```[\s\S]*?```/g, '')
        .replace(/`[^`\n]*`/g, '')
        .replace(/"[^"\n]*"/g, '');
      expect(stripped, file).not.toMatch(/[àâçéèêëîïôùûüÿœ]/i);
    }
  });

  it('contains no personal value, real host or key', () => {
    for (const file of filesOf(SKILL_DIR)) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/thibaut|foufou|\/home\/|\.pepper\b.*=|api[_-]?key\s*[:=]/i);
      for (const rule of LINE_RULES.filter((r) => ['CHK-EMAIL', 'CHK-IP', 'CHK-CARD', 'CHK-IBAN', 'CHK-SIGURL'].includes(r.id))) {
        for (const line of text.split('\n')) {
          expect(rule.test(line, { allowedHosts: [] }), `${file} ${rule.id}`).toEqual([]);
        }
      }
    }
  });

  it('ships the templates and references of the capture and anonymization phases', () => {
    for (const rel of [
      'references/capture-with-agent-browser.md',
      'references/anonymization.md',
      'references/troubleshooting.md',
      'templates/anonymize.config.json.tmpl',
      'templates/fixture-readme.md.tmpl',
    ]) {
      expect(existsSync(join(SKILL_DIR, rel)), rel).toBe(true);
    }
  });

  it('keeps a configuration template that follows the contract keys', () => {
    const keys = Object.keys(JSON.parse(read('templates/anonymize.config.json.tmpl')));
    expect(keys).toEqual([
      'merchant', 'lang', 'root', 'removeSelectors', 'keepLabels', 'orderNumber', 'kinds', 'links',
      'imageHosts', 'dataAttributes', 'expectLabels',
    ]);
  });
});
