import {
  EXIT_FINDINGS,
  EXIT_OK,
  exitCodeFor,
  formatFinding,
  formatSummary,
  sortFindings,
  type Finding,
} from '../../scripts/fixtures/lib/findings';
import { isFictionalShape, isReservedHost } from '../../scripts/fixtures/lib/fictional';

describe('isFictionalShape', () => {
  it.each(['0000000000', '999-0000000-0000001', '999-0000000-0000021', '+00 0 00 00 00 00', '000-000-0000', '0000'])(
    'accepts %s',
    (v) => expect(isFictionalShape(v)).toBe(true),
  );
  it.each(['123-4567890-1234567', '4111 1111 1111 1111', '999-1234567-0000001', '0001234', 'abc', '', '12'])(
    'rejects %s',
    (v) => expect(isFictionalShape(v)).toBe(false),
  );
});

describe('isReservedHost', () => {
  it('accepts reserved domains, subdomains and extra hosts only', () => {
    expect(isReservedHost('example.com')).toBe(true);
    expect(isReservedHost('img.Example.com')).toBe(true);
    expect(isReservedHost('autre.example.net')).toBe(true);
    expect(isReservedHost('notexample.com')).toBe(false);
    expect(isReservedHost('cdn.shop.test', ['shop.test'])).toBe(true);
  });
});

describe('findings', () => {
  const f = (file: string, line: number, column: number, rule: string): Finding => ({
    file,
    line,
    column,
    rule,
    length: 7,
  });

  it('formats a finding without any value', () => {
    expect(formatFinding(f('a.html', 3, 12, 'CHK-EMAIL'))).toBe('a.html:3:12 CHK-EMAIL len=7');
  });

  it('sorts deterministically by file, line, column, rule', () => {
    const sorted = sortFindings([f('b.html', 1, 1, 'CHK-IP'), f('a.html', 2, 1, 'CHK-IP'), f('a.html', 1, 9, 'CHK-A'), f('a.html', 1, 9, 'CHK-B')]);
    expect(sorted.map(formatFinding)).toEqual([
      'a.html:1:9 CHK-A len=7',
      'a.html:1:9 CHK-B len=7',
      'a.html:2:1 CHK-IP len=7',
      'b.html:1:1 CHK-IP len=7',
    ]);
  });

  it('summarizes with sorted unique rules', () => {
    expect(formatSummary(2, [])).toBe('summary: files=2 findings=0');
    expect(formatSummary(2, [f('a', 1, 1, 'CHK-IP'), f('a', 2, 1, 'CHK-EMAIL'), f('a', 3, 1, 'CHK-IP')])).toBe(
      'summary: files=2 findings=3 rules=CHK-EMAIL,CHK-IP',
    );
  });

  it('maps findings to exit codes', () => {
    expect(exitCodeFor([])).toBe(EXIT_OK);
    expect(exitCodeFor([f('a', 1, 1, 'X')])).toBe(EXIT_FINDINGS);
  });
});
