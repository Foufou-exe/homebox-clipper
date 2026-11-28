/**
 * Scenario files `e2e/scenarios/S<NN>-<slug>.md` (spec 029, contracts/scenario-format.md).
 * Pure logic, tested by tests/unit/e2e-scenario.test.ts and tests/unit/e2e-scenarios-lint.test.ts.
 */

export interface ScenarioMeta {
  id: string;
  title: string;
  priority: 'P1' | 'P2' | 'P3';
  story: string;
  specs: string[];
  depends_on: string[];
  restores_environment: boolean;
}

/** Level-2 sections, in this order, all required (« Aucune. » when empty). */
export const SECTIONS = [
  'Objectif',
  'Préconditions',
  'Routes',
  'Étapes',
  'Résultat attendu',
  'Vérifications HomeBox',
  'Remise en état',
] as const;

export class ScenarioError extends Error {}

type YamlValue = string | boolean | string[];

function scalar(raw: string): string {
  const text = raw.trim();
  const quoted = /^"(.*)"$/.exec(text) ?? /^'(.*)'$/.exec(text);
  return quoted ? (quoted[1] ?? '') : text;
}

/** Value of one front matter line: `[a, "b"]` list, `true`/`false`, or a scalar (comments after ` #` removed). */
function yamlValue(raw: string): YamlValue {
  const text = raw.replace(/\s+#.*$/, '').trim();
  if (text.startsWith('[')) {
    if (!text.endsWith(']')) throw new ScenarioError(`unterminated list: ${text}`);
    const inner = text.slice(1, -1).trim();
    return inner === '' ? [] : inner.split(',').map(scalar);
  }
  if (text === 'true') return true;
  if (text === 'false') return false;
  return scalar(text);
}

/** The front matter block (`---` … `---`) as `key: value` pairs (flat YAML subset of the contract). */
export function frontMatter(markdown: string): Record<string, YamlValue> {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(markdown.replace(/\r\n/g, '\n'));
  if (!match) throw new ScenarioError('no front matter (--- … ---) at the top of the file');
  const out: Record<string, YamlValue> = {};
  for (const line of (match[1] ?? '').split('\n')) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    const kv = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (!kv) throw new ScenarioError(`invalid front matter line: ${line}`);
    out[kv[1] ?? ''] = yamlValue(kv[2] ?? '');
  }
  return out;
}

/** Typed and checked front matter. */
export function parseMeta(markdown: string): ScenarioMeta {
  const fm = frontMatter(markdown);
  const str = (key: string): string => {
    const v = fm[key];
    if (typeof v !== 'string' || v === '')
      throw new ScenarioError(`front matter: "${key}" must be a non-empty text`);
    return v;
  };
  const list = (key: string): string[] => {
    const v = fm[key];
    if (!Array.isArray(v)) throw new ScenarioError(`front matter: "${key}" must be a list [ … ]`);
    return v;
  };
  const id = str('id');
  if (!/^S\d{2}$/.test(id)) throw new ScenarioError(`front matter: id "${id}" must look like S01`);
  const priority = str('priority');
  if (priority !== 'P1' && priority !== 'P2' && priority !== 'P3') {
    throw new ScenarioError(`front matter: priority "${priority}" must be P1, P2 or P3`);
  }
  const story = str('story');
  if (!/^US[1-5]$/.test(story))
    throw new ScenarioError(`front matter: story "${story}" must be US1 to US5`);
  const restores = fm.restores_environment;
  if (typeof restores !== 'boolean')
    throw new ScenarioError('front matter: "restores_environment" must be true or false');
  return {
    id,
    title: str('title'),
    priority,
    story,
    specs: list('specs'),
    depends_on: list('depends_on'),
    restores_environment: restores,
  };
}

/** Level-2 sections (`## Title` → body), in file order. */
export function sectionsOf(markdown: string): Map<string, string> {
  const sections = new Map<string, string>();
  let current: string | undefined;
  let body: string[] = [];
  let inFence = false;
  for (const line of markdown.replace(/\r\n/g, '\n').split('\n')) {
    if (line.startsWith('```')) inFence = !inFence;
    const heading = inFence ? null : /^## (.+?)\s*$/.exec(line);
    if (heading) {
      if (current !== undefined) sections.set(current, body.join('\n').trim());
      current = heading[1] ?? '';
      body = [];
    } else if (current !== undefined) {
      body.push(line);
    }
  }
  if (current !== undefined) sections.set(current, body.join('\n').trim());
  return sections;
}

/** Problems of a scenario file against the contract (empty list = valid). */
export function scenarioProblems(fileName: string, markdown: string): string[] {
  const problems: string[] = [];
  let meta: ScenarioMeta | undefined;
  try {
    meta = parseMeta(markdown);
  } catch (e) {
    problems.push((e as Error).message);
  }
  if (meta && !fileName.startsWith(`${meta.id}-`))
    problems.push(`file name must start with "${meta.id}-"`);
  const sections = sectionsOf(markdown);
  const titles = [...sections.keys()];
  if (titles.join('|') !== SECTIONS.join('|')) {
    problems.push(
      `sections must be exactly, in order: ${SECTIONS.join(', ')} (found: ${titles.join(', ')})`,
    );
  }
  for (const [title, body] of sections) {
    if (body === '') problems.push(`section « ${title} » is empty (write « Aucune. »)`);
  }
  const restore = sections.get('Remise en état');
  if (meta && restore !== undefined) {
    const empty = /^Aucune\.?$/.test(restore);
    if (meta.restores_environment === empty) {
      problems.push(
        'restores_environment must be true exactly when « Remise en état » is not « Aucune. »',
      );
    }
  }
  if (/hb_[A-Za-z0-9]{12,}/.test(markdown))
    problems.push('looks like a literal API key (hb_…): use --from-state');
  return problems;
}
