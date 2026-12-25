/** A finding of the fixture checker. It NEVER carries the value found: only where and how long. */
export interface Finding {
  file: string;
  line: number;
  column: number;
  rule: string;
  length: number;
}

export const EXIT_OK = 0;
export const EXIT_FINDINGS = 1;
export const EXIT_USAGE = 2;

export function formatFinding(f: Finding): string {
  return `${f.file}:${f.line}:${f.column} ${f.rule} len=${f.length}`;
}

/** Deterministic order: file, line, column, rule. */
export function sortFindings(findings: readonly Finding[]): Finding[] {
  return [...findings].sort(
    (a, b) =>
      a.file.localeCompare(b.file, 'en') ||
      a.line - b.line ||
      a.column - b.column ||
      a.rule.localeCompare(b.rule, 'en'),
  );
}

export function formatSummary(files: number, findings: readonly Finding[]): string {
  if (findings.length === 0) return `summary: files=${files} findings=0`;
  const rules = [...new Set(findings.map((f) => f.rule))].sort((a, b) => a.localeCompare(b, 'en'));
  return `summary: files=${files} findings=${findings.length} rules=${rules.join(',')}`;
}

/** 0 when clean, 1 when at least one finding (2 is reserved to usage errors). */
export function exitCodeFor(findings: readonly Finding[]): typeof EXIT_OK | typeof EXIT_FINDINGS {
  return findings.length === 0 ? EXIT_OK : EXIT_FINDINGS;
}
