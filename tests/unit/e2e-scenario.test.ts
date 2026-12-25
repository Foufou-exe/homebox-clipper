import { describe, expect, it } from 'vitest';
import { parseRoutes, RouteError } from '../../e2e/lib/routes';
import {
  frontMatter,
  parseMeta,
  scenarioProblems,
  sectionsOf,
  SECTIONS,
} from '../../e2e/lib/scenario';

function scenario(front: string, routes = 'Aucune.', restore = 'Aucune.'): string {
  const bodies: Record<string, string> = { Routes: routes, 'Remise en état': restore };
  return `---\n${front}\n---\n\n# Titre\n\n${SECTIONS.map((s) => `## ${s}\n\n${bodies[s] ?? 'Texte.'}\n`).join('\n')}`;
}

const FRONT = [
  'id: S02                       # unique',
  'title: Import simple',
  'priority: P1',
  'story: US2',
  'specs: ["001", "012"]',
  'depends_on: [S01]',
  'restores_environment: false',
].join('\n');

describe('e2e/lib/scenario', () => {
  it('lit l’en-tête (listes, booléens, commentaires)', () => {
    expect(parseMeta(scenario(FRONT))).toEqual({
      id: 'S02',
      title: 'Import simple',
      priority: 'P1',
      story: 'US2',
      specs: ['001', '012'],
      depends_on: ['S01'],
      restores_environment: false,
    });
    expect(frontMatter('---\ndepends_on: []\n---\n').depends_on).toEqual([]);
  });

  it('refuse un en-tête absent ou invalide', () => {
    expect(() => parseMeta('# pas d’en-tête')).toThrow(/front matter/);
    expect(() => parseMeta(scenario(FRONT.replace('P1', 'P9')))).toThrow(/priority/);
    expect(() => parseMeta(scenario(FRONT.replace('id: S02', 'id: X2')))).toThrow(/id/);
  });

  it('découpe les sections de niveau 2 en ignorant les blocs de code', () => {
    const md =
      '---\nid: S01\n---\n## Objectif\n\nA\n\n```bash\n## pas une section\n```\n## Routes\n\nAucune.\n';
    const sections = sectionsOf(md);
    expect([...sections.keys()]).toEqual(['Objectif', 'Routes']);
    expect(sections.get('Objectif')).toContain('## pas une section');
  });

  it('valide un scénario conforme et signale les écarts', () => {
    expect(scenarioProblems('S02-import.md', scenario(FRONT))).toEqual([]);
    expect(scenarioProblems('S03-import.md', scenario(FRONT))).toContain(
      'file name must start with "S02-"',
    );
    expect(
      scenarioProblems('S02-x.md', scenario(FRONT, 'Aucune.', 'Relancer le conteneur.')),
    ).toContain(
      'restores_environment must be true exactly when « Remise en état » is not « Aucune. »',
    );
    expect(scenarioProblems('S02-x.md', scenario(FRONT, 'Clé hb_abcdefghijkl1234')).join()).toMatch(
      /API key/,
    );
    const missing = scenario(FRONT).replace('## Objectif', '## But');
    expect(scenarioProblems('S02-x.md', missing).join()).toMatch(/sections must be exactly/);
  });
});

describe('e2e/lib/routes', () => {
  const table = [
    "| Motif d'URL | Fichier |",
    '|---|---|',
    '| `https://www.amazon.fr/gp/your-account/order-details*` | `tests/fixtures/amazon-fr/real-order-single.html` |',
    '| `https://www.amazon.fr/documents/download/*` | `e2e/fixtures/invoice-fictitious.pdf` |',
  ].join('\n');

  it('lit le tableau des routes', () => {
    expect(parseRoutes(scenario(FRONT, table))).toEqual([
      {
        pattern: 'https://www.amazon.fr/gp/your-account/order-details*',
        file: 'tests/fixtures/amazon-fr/real-order-single.html',
      },
      {
        pattern: 'https://www.amazon.fr/documents/download/*',
        file: 'e2e/fixtures/invoice-fictitious.pdf',
      },
    ]);
    expect(parseRoutes(scenario(FRONT))).toEqual([]);
  });

  it.each([
    ['https://www.example.com/*', 'tests/fixtures/amazon-fr/real-order-single.html'],
    ['http://www.amazon.fr/*', 'tests/fixtures/amazon-fr/real-order-single.html'],
    ['https://www.amazon.fr.example.com/*', 'tests/fixtures/amazon-fr/real-order-single.html'],
    ['https://www.amazon.fr/*', 'homebox/data.html'],
    ['https://www.amazon.fr/*', 'tests/fixtures/../../.env.html'],
    ['https://www.amazon.fr/*', 'tests/fixtures/amazon-fr/raw/page.html'],
    ['https://www.amazon.fr/*', '/etc/passwd.html'],
    ['https://www.amazon.fr/*', 'tests/fixtures/config/valid/package.json'],
  ])('refuse la route %s → %s', (pattern, file) => {
    expect(() =>
      parseRoutes(scenario(FRONT, `| Motif | Fichier |\n|---|---|\n| ${pattern} | ${file} |`)),
    ).toThrow(RouteError);
  });
});
