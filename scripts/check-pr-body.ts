/**
 * Checks that a pull request description follows `.github/PULL_REQUEST_TEMPLATE.md`.
 * Usage: PR_BODY="<description>" bun scripts/check-pr-body.ts
 * Prints each problem as a GitHub `::error::` annotation; non-zero exit if there is one.
 */
import { readFileSync } from 'node:fs';

const NO_AI = 'No AI tool was used';
const AI_USED = 'AI tools helped write this change';

/** Repeated until stable: one pass over `<!<!-- -->-- … -->` would leave a new comment behind. */
function stripComments(text: string): string {
  let previous: string;
  let current = text;
  do {
    previous = current;
    current = current.replaceAll(/<!--[\s\S]*?-->/g, '');
  } while (current !== previous);
  return current;
}

/** Template placeholders and the contributor's own notes live in comments: they never count. */
const normalize = (text: string): string => stripComments(text.replaceAll('\r\n', '\n'));

const headings = (text: string): string[] =>
  [...text.matchAll(/^## (.*)$/gm)].map((m) => (m[1] ?? '').trimEnd());

/** Text of the `## <heading>` section, up to the next `## ` heading. */
function section(text: string, heading: string): string | undefined {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.trimEnd() === `## ${heading}`);
  if (start < 0) return undefined;
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n');
}

const isChecked = (text: string, label?: string): boolean =>
  text.split('\n').some((l) => /^\s*- \[[xX]\]/.test(l) && (!label || l.includes(label)));

/** Returns the problems found in the description (empty list = it follows the template). */
export function checkPrBody(body: string, template: string): string[] {
  const text = normalize(body);
  if (text.trim() === '') {
    return [
      'The pull request description is empty. Fill in the template (.github/PULL_REQUEST_TEMPLATE.md).',
    ];
  }

  const problems: string[] = [];
  const present = new Set(headings(text));
  for (const h of headings(normalize(template))) {
    if (!present.has(h)) {
      problems.push(`Missing section "## ${h}". Keep every section of the pull request template.`);
    }
  }

  const type = section(text, 'Type of change');
  if (type !== undefined && !isChecked(type)) {
    problems.push('Section "Type of change": tick at least one box with [x].');
  }

  const ai = section(text, 'AI assistance');
  if (ai !== undefined) {
    const none = isChecked(ai, NO_AI);
    const used = isChecked(ai, AI_USED);
    if (none === used) {
      problems.push(`Section "AI assistance": tick exactly one box ("${NO_AI}" or "${AI_USED}").`);
    } else if (used && !/^Tools and models:[ \t]*\S/m.test(ai)) {
      problems.push(
        'Section "AI assistance": fill in "Tools and models:" (name the tool and model).',
      );
    }
  }
  return problems;
}

if (import.meta.main) {
  const template = readFileSync(
    new URL('../.github/PULL_REQUEST_TEMPLATE.md', import.meta.url),
    'utf8',
  );
  const problems = checkPrBody(process.env.PR_BODY ?? '', template);
  if (problems.length > 0) {
    // One annotation per line: newlines would end the annotation early.
    for (const p of problems) console.log(`::error::${p}`);
    process.exit(1);
  }
  console.log('The pull request description follows the template.');
}
