import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseRoutes } from '../../e2e/lib/routes';
import { parseMeta, scenarioProblems } from '../../e2e/lib/scenario';

const DIR = join(__dirname, '..', '..', 'e2e', 'scenarios');
const ROOT = join(__dirname, '..', '..');
const files = readdirSync(DIR)
  .filter((f) => /^S\d{2}-.+\.md$/.test(f))
  .sort();

describe('e2e/scenarios (contracts/scenario-format.md)', () => {
  it('contient au moins les scénarios du MVP et le modèle', () => {
    expect(files.slice(0, 2).map((f) => f.slice(0, 3))).toEqual(['S01', 'S02']);
    expect(readdirSync(DIR)).toContain('_template.md');
  });

  const ids = new Set(files.map((f) => f.slice(0, 3)));

  it.each(files)('%s respecte le contrat', (file) => {
    const text = readFileSync(join(DIR, file), 'utf8');
    expect(scenarioProblems(file, text)).toEqual([]);
    const meta = parseMeta(text);
    for (const dep of meta.depends_on)
      expect(ids.has(dep), `${file}: depends_on ${dep}`).toBe(true);
    for (const route of parseRoutes(text)) {
      expect(() => readFileSync(join(ROOT, route.file)), `${file}: ${route.file}`).not.toThrow();
    }
    expect(text).not.toMatch(/hb_[A-Za-z0-9]{12,}/);
  });

  it('les identifiants sont uniques', () => {
    expect(ids.size).toBe(files.length);
  });
});
