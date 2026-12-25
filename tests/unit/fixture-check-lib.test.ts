import {
  EXIT_FINDINGS,
  EXIT_OK,
  exitCodeFor,
  formatFinding,
  formatSummary,
  sortFindings,
  type Finding,
} from '../../scripts/fixtures/lib/findings';
import {
  LINE_RULES,
  elementHits,
  runRule,
  scanTags,
  type LineRule,
} from '../../scripts/fixtures/lib/patterns';
import { isFictionalShape, isReservedHost } from '../../scripts/fixtures/lib/fictional';

describe('isFictionalShape', () => {
  it.each([
    '0000000000',
    '999-0000000-0000001',
    '999-0000000-0000021',
    '+00 0 00 00 00 00',
    '000-000-0000',
    '0000',
  ])('accepts %s', (v) => expect(isFictionalShape(v)).toBe(true));
  it.each([
    '123-4567890-1234567',
    '4111 1111 1111 1111',
    '999-1234567-0000001',
    '0001234',
    'abc',
    '',
    '12',
  ])('rejects %s', (v) => expect(isFictionalShape(v)).toBe(false));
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
    const sorted = sortFindings([
      f('b.html', 1, 1, 'CHK-IP'),
      f('a.html', 2, 1, 'CHK-IP'),
      f('a.html', 1, 9, 'CHK-A'),
      f('a.html', 1, 9, 'CHK-B'),
    ]);
    expect(sorted.map(formatFinding)).toEqual([
      'a.html:1:9 CHK-A len=7',
      'a.html:1:9 CHK-B len=7',
      'a.html:2:1 CHK-IP len=7',
      'b.html:1:1 CHK-IP len=7',
    ]);
  });

  it('summarizes with sorted unique rules', () => {
    expect(formatSummary(2, [])).toBe('summary: files=2 findings=0');
    expect(
      formatSummary(2, [f('a', 1, 1, 'CHK-IP'), f('a', 2, 1, 'CHK-EMAIL'), f('a', 3, 1, 'CHK-IP')]),
    ).toBe('summary: files=2 findings=3 rules=CHK-EMAIL,CHK-IP');
  });

  it('maps findings to exit codes', () => {
    expect(exitCodeFor([])).toBe(EXIT_OK);
    expect(exitCodeFor([f('a', 1, 1, 'X')])).toBe(EXIT_FINDINGS);
  });
});

/** The split rules must find exactly what the original single regex found (same columns and lengths). */
describe('split patterns stay equivalent to the original single regex', () => {
  const hitsOf = (id: string, line: string) =>
    runRule(LINE_RULES.find((r) => r.id === id) as LineRule, line);
  const reference = (
    re: RegExp,
    line: string,
    keep: (m: RegExpExecArray) => boolean = () => true,
  ) =>
    [...line.matchAll(re)]
      .filter(keep)
      .map((m) => ({ column: (m.index ?? 0) + 1, length: m[0].length }));

  const CARD_ENDING_ORIGINAL =
    /(?:se terminant par|terminant par|finissant par|ending in|ends in|endet auf|terminada en|eindigend op|termina in)[ \t]{0,3}:?[ \t]{0,3}(?:\*{1,12}|•{1,12}|x{1,12}|\.{3})?[ \t]{0,3}(\d{4})(?!\d)/gi;
  const COOKIE_ORIGINAL =
    /(?<![\w-])(?:set-cookie|cookie|session-?id|sessionid|jsessionid|csrf[-_a-z]{0,20}|xsrf[-_a-z]{0,20}|authenticity_token|nonce|x-api-key)[ \t]{0,3}[:=][ \t]{0,3}["']?[^\s"'<>]{1,}/gi;
  const SIGURL_ORIGINAL =
    /[?&;](?:signature|sig|sid|session|[a-z0-9_-]{0,30}token|expires|x-amz-[a-z0-9-]{1,40}|key|auth)=[^&\s"'#<>]{1,}/gi;

  it('CHK-CARD ending keywords', () => {
    const lines = [
      'se terminant par 4242',
      'Se Terminant Par : **** 4242',
      'ending in 1234',
      'ends in  x1234 and endet auf 9876',
      'termina in ...5678',
      'terminada en   :   •••• 4321',
      'eindigend op 12345',
      'ending in 1234x',
      'finissant par xxxxxxxxxxxxx1234',
      'ending in         1234',
      'ending in 12',
      'se terminant par',
      'no keyword 4242',
      'ending in •••• 4242',
      'ending in ••••••••••••• 4242',
      'ending in XXXX1234',
      'ending in x x1234',
      'ending in ***1234',
      'ending in **** **** 1234',
      'ending in ...1234',
      'ending in .. 1234',
      'ending in .... 1234',
      'ending in *x1234',
      'ending in ... 0000',
      'ending in xxxx0000',
      'ending in *1234 and ending in •5678',
    ];
    for (const line of lines) {
      expect(hitsOf('CHK-CARD', line), line).toEqual(
        reference(CARD_ENDING_ORIGINAL, line, (m) => m[1] !== '0000'),
      );
    }
    expect(hitsOf('CHK-CARD', 'ending in 0000')).toEqual([]);
  });

  it('CHK-COOKIE names and values', () => {
    const lines = [
      'Set-Cookie: abc',
      'cookie=x',
      'session-id = 123',
      'sessionid:"abc"',
      'JSESSIONID=ZZ',
      'csrf-token=xyz',
      'XSRF_TOKEN : a',
      'csrf' + 'a'.repeat(25) + ':x',
      'x-csrf=1',
      'authenticity_token="k"',
      'nonce',
      'nonce:',
      'my-cookie=1',
      'x-api-key:   v',
      'cookie ="',
    ];
    for (const line of lines) {
      expect(hitsOf('CHK-COOKIE', line), line).toEqual(reference(COOKIE_ORIGINAL, line));
    }
  });

  it('CHK-SIGURL names and values', () => {
    const lines = [
      '/a?X-Amz-Signature=abc&b=1',
      '/a?x=1&token=abc',
      '/a?key=1;sig=2',
      '/a?access_token=',
      '/a?auth=&sid=z',
      '/a?' + 'a'.repeat(40) + 'token=1',
      '/a?expires=12"',
      '/a?x-amz-=1',
    ];
    for (const line of lines)
      expect(hitsOf('CHK-SIGURL', line), line).toEqual(reference(SIGURL_ORIGINAL, line));
  });

  it('scanTags reads attributes as the single ATTR regex did', () => {
    const tags = scanTags(`<a href="x" data-v='y' disabled class=z title = "t" =oops 'q'>`);
    expect(tags).toHaveLength(1);
    expect(tags[0]?.attrs).toEqual([
      { name: 'href', value: 'x' },
      { name: 'data-v', value: 'y' },
      { name: 'disabled', value: '' },
      { name: 'class', value: 'z' },
      { name: 'title', value: 't' },
      { name: 'oops', value: '' },
      { name: 'q', value: '' },
    ]);
  });

  it('CHK-ELEMENT: a form action is forbidden when absolute or carrying a query, allowed otherwise', () => {
    expect(elementHits('<form action="//x.test/y">')).toHaveLength(1);
    expect(elementHits('<form action="https://x.test">')).toHaveLength(1);
    expect(elementHits('<form action="/path?a">')).toHaveLength(1);
    expect(elementHits('<form action="/a=b">')).toHaveLength(1);
    expect(elementHits('<form action="/path/x">')).toHaveLength(0);
    expect(elementHits('<form action="relative//x">')).toHaveLength(0);
  });

  it('IBAN, IPv4 and email host keep their behaviour after the regex clean-ups', () => {
    expect(hitsOf('CHK-IBAN', 'GB82WEST12345698765432')).toHaveLength(1);
    expect(hitsOf('CHK-IP', 'ip 10.1.2.3.')).toHaveLength(1);
    expect(hitsOf('CHK-IP', '10.1.2.3.4')).toEqual([]);
    expect(hitsOf('CHK-EMAIL', `a${'@'}gmail.com...`)).toHaveLength(1);
    expect(hitsOf('CHK-EMAIL', `a${'@'}localhost...`)).toEqual([]);
  });
});
