import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { checkText, runCheck } from '../../scripts/fixtures/check-fixture';

const ROOT = resolve(__dirname, '../..');
const SCRIPT = join(ROOT, 'scripts/fixtures/check-fixture.ts');

const rulesOf = (text: string, allowedHosts: string[] = [], denylist: string[] = []) => [
  ...new Set(checkText('f.html', text, { allowedHosts, denylist }).map((f) => f.rule)),
];

// Leak values are built here (never written whole in the source) so that no scanner flags this file.
const at = '@';
const hex32 = ['0123456789', 'abcdef0123', '456789abcd', 'ef'].join('');
const b64 = ['Zm9vYmFy', 'QmF6MTIz', 'NDU2Nzg5', 'MEFiQ2Rl'].join('');

const POSITIVE: [string, string[]][] = [
  ['CHK-EMAIL', [`jane${at}gmail.com`, `a.b+c${at}mail.fr`, `<p>X${at}corp.co.uk</p>`]],
  ['CHK-PHONE', ['+33 6 12 34 56 78', '06 12 34 56 78', '(415) 555-2671', '+44 20 7946 0958']],
  [
    'CHK-IBAN',
    ['FR76 3000 6000 0112 3456 7890 189', 'DE89 3704 0044 0532 0130 00', 'GB82WEST12345698765432'],
  ],
  [
    'CHK-CARD',
    [
      '4111 1111 1111 1111',
      '5500-0000-0000-0004',
      '3782 822463 10005',
      'se terminant par 4242',
      'ending in 1234',
      'endet auf 9876',
    ],
  ],
  ['CHK-ORDERNO', ['123-4567890-1234567', '12345678', '305-1234567-7654321', 'n° 9876543210']],
  ['CHK-POSTAL', ['75011 Paris', 'Springfield, CA 90210', '1011 AB', 'SW1A 1AA']],
  ['CHK-TOKEN', [hex32, 'eyJhbGciOiJI.eyJzdWIiOiIx', '123e4567-e89b-12d3-a456-426614174000', b64]],
  [
    'CHK-COOKIE',
    [
      'Set-Cookie: abc',
      'csrf-token=xyz123',
      'session-id=123',
      'Authorization: Bearer abcdefghijkl',
    ],
  ],
  ['CHK-SIGURL', ['/a?X-Amz-Signature=abc', '/a?x=1&token=abc', '/a?key=1', '/a?x=1&amp;sig=zz']],
  ['CHK-IP', ['10.1.2.3', '8.8.8.8', '2a01:4f8::1', 'ip 172.16.254.1']],
  [
    'CHK-ELEMENT',
    [
      '<script>x</script>',
      '<iframe src="#"></iframe>',
      '<div onclick="x">a</div>',
      '<input value="abc">',
      '<div style="background:url(x)">a</div>',
      '<meta name="a" content="b">',
      '<form action="https://x.test/y"></form>',
    ],
  ],
  [
    'CHK-HOST',
    [
      '<a href="https://evil.test.com/x">a</a>',
      '<img src="//cdn.other.net/x.png">',
      '<a href="http://shop.fr:8080/a">a</a>',
    ],
  ],
];

const NEGATIVE: [string, string[]][] = [
  [
    'CHK-EMAIL',
    [`x${at}example.com`, `x${at}mail.example.org`, `see ${at}mention`, `x${at}localhost`],
  ],
  ['CHK-PHONE', ['+00 0 00 00 00 00', '000 000 0000', '2024-03-15 10:30', 'version 12 34']],
  ['CHK-IBAN', ['FR00 0000 0000 0000 0000 0000 000', 'AB12 CDEF', 'DE89 3704 0044 0532 0130 01']],
  [
    'CHK-CARD',
    [
      '0000 0000 0000 0000',
      '4111 1111 1111 1112',
      'ending in 0000',
      'Commande 999-0000000-0000001',
    ],
  ],
  ['CHK-ORDERNO', ['999-0000000-0000001', '00000000', 'B00FAKE001', '1234567']],
  ['CHK-POSTAL', ['00000 Ville Fictive', 'version 12', '0000 AA', 'Texte fictif']],
  [
    'CHK-TOKEN',
    [
      '00000000-0000-0000-0000-000000000001',
      `<p class="${b64}">a</p>`,
      'productDetails_techSpec_section_1',
      '0'.repeat(40),
    ],
  ],
  ['CHK-COOKIE', ['Cookie', 'nonce', 'Mes cookies', 'session expirée']],
  ['CHK-SIGURL', ['/p?ref=x', '/documents/a.pdf', '<a href="#">a</a>', '/a?tokenizer=1']],
  ['CHK-IP', ['192.0.2.10', '198.51.100.7', '2001:db8::1', 'v1.2.3', '12:30:45', '999.1.1.1']],
  [
    'CHK-ELEMENT',
    [
      '<meta charset="utf-8">',
      '<input type="submit" value="OK">',
      '<div class="a">a</div>',
      '<form action="/x"></form>',
      '<!-- note -->',
    ],
  ],
  [
    'CHK-HOST',
    [
      '<a href="https://example.com/x">a</a>',
      '<img src="https://img.example.com/a.png">',
      '<a href="#">a</a>',
      '<a href="/p/1">a</a>',
    ],
  ],
];

describe('check-fixture: rules (contracts/fixture-check.md)', () => {
  it.each(POSITIVE.flatMap(([rule, cases]) => cases.map((c) => [rule, c] as const)))(
    '%s flags %s',
    (rule, text) => {
      expect(rulesOf(text)).toContain(rule);
    },
  );

  it.each(NEGATIVE.flatMap(([rule, cases]) => cases.map((c) => [rule, c] as const)))(
    '%s ignores %s',
    (rule, text) => {
      expect(rulesOf(text)).not.toContain(rule);
    },
  );

  it('covers every rule of the contract with at least 3 cases each way', () => {
    expect(POSITIVE.every(([, c]) => c.length >= 3)).toBe(true);
    expect(NEGATIVE.every(([, c]) => c.length >= 3)).toBe(true);
    expect(POSITIVE.length + 2 /* DENY, SIZE below */).toBe(14);
  });

  it('M1: a button value is exempt only when it is a short label without digit or @', () => {
    expect(
      rulesOf('<input type="submit" value="Jean Dupont Martin Durand Lefebvre Moreau Girard">'),
    ).toContain('CHK-ELEMENT');
    expect(rulesOf(`<input type="submit" value="jane${at}x">`)).toContain('CHK-ELEMENT');
    expect(rulesOf('<input type="button" value="Agent 007">')).toContain('CHK-ELEMENT');
    expect(rulesOf('<input type="submit" value="Ajouter au panier">')).not.toContain('CHK-ELEMENT');
  });

  it.each([
    '/a?sessionToken=abc',
    '/a?access_token=abc',
    '/a?x=1&sid=abc',
    '/a?SESSION=abc',
    '/a?Key=abc',
    '/a?x=1&AUTH=abc',
  ])('M2: CHK-SIGURL flags %s', (text) => expect(rulesOf(text)).toContain('CHK-SIGURL'));

  it.each([
    [`x&#64;evil.net`, 'CHK-EMAIL'],
    [`x&#x40;evil.net`, 'CHK-EMAIL'],
    [`x&commat;evil.net`, 'CHK-EMAIL'],
    ['https&#58;//evil.net/a', 'CHK-HOST'],
    ['https&colon;//evil.net/a', 'CHK-HOST'],
    ['/a?x=1&amp;token=abc', 'CHK-SIGURL'],
    ['10&period;1&period;2&period;3', 'CHK-IP'],
  ])('M3: decodes entities before the rules: %s', (text, rule) => {
    expect(rulesOf(text)).toContain(rule);
  });

  it('M3: keeps the original line and column of an entity-encoded finding, without value', () => {
    const f = checkText('f.html', `<p>ok</p>\n<p>a b x&#64;evil.net</p>`, {
      allowedHosts: [],
      denylist: [],
    });
    expect(f.map((x) => [x.line, x.column, x.rule])).toEqual([[2, 8, 'CHK-EMAIL']]);
    expect(f[0]!.length).toBe('x&#64;evil.net'.length);
  });

  it('M3: entity-encoded fictional values stay accepted', () => {
    expect(rulesOf(`x&#64;example.com https&#58;//example.com/a &quot;ok&quot;`)).toEqual([]);
  });

  it('M4: CHK-POSTAL also flags an upper-case city', () => {
    expect(rulesOf('75002 PARIS')).toContain('CHK-POSTAL');
    expect(rulesOf('<li>69001 LYON</li>')).toContain('CHK-POSTAL');
    expect(rulesOf('00000 VILLE')).not.toContain('CHK-POSTAL');
    expect(rulesOf('75000 PARIS')).not.toContain('CHK-POSTAL');
    expect(rulesOf('33000 BORDEAUX')).toContain('CHK-POSTAL');
    expect(rulesOf('31000 Toulouse')).toContain('CHK-POSTAL');
  });

  it('CHK-HOST accepts hosts given with allowedHosts (exact and subdomain)', () => {
    const html = '<img src="https://img.shop.test/a.png">';
    expect(rulesOf(html)).toContain('CHK-HOST');
    expect(rulesOf(html, ['shop.test'])).not.toContain('CHK-HOST');
  });

  it('CHK-DENY: case, accents, separators and words of 3+ characters', () => {
    const deny = ['Jean Dupônt'];
    expect(rulesOf('<p>JEAN-DUPONT</p>', [], deny)).toContain('CHK-DENY');
    expect(rulesOf('<p>jeandupont</p>', [], deny)).toContain('CHK-DENY');
    expect(rulesOf('<p>M. Dupont</p>', [], deny)).toContain('CHK-DENY');
    expect(rulesOf('<p>Jeanne Martin</p>', [], deny)).not.toContain('CHK-DENY');
    expect(rulesOf('<p>Dup</p>', [], deny)).not.toContain('CHK-DENY');
    expect(rulesOf('<p>Dupont</p>')).not.toContain('CHK-DENY');
  });

  it('CHK-SIZE flags a file above 1 MiB only', () => {
    expect(rulesOf('<p>x</p>\n'.repeat(120_000))).toContain('CHK-SIZE');
    expect(rulesOf('<p>x</p>\n'.repeat(1000))).not.toContain('CHK-SIZE');
  });

  it('reports line and column, in a deterministic order', () => {
    const text = `<p>ok</p>\n<p>${hex32} 10.1.2.3</p>\n`;
    const a = checkText('f.html', text, { allowedHosts: [], denylist: [] });
    expect(a.map((f) => [f.line, f.column, f.rule])).toEqual([
      [2, 4, 'CHK-TOKEN'],
      [2, 4 + hex32.length + 1, 'CHK-IP'],
    ]);
    expect(checkText('f.html', text, { allowedHosts: [], denylist: [] })).toEqual(a);
  });
});

describe('check-fixture: command line', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'hbc-check-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const write = (name: string, content: string) => {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), content);
  };

  it('exits 0 on a clean tree, skipping raw/ and node_modules/', () => {
    write('a/ok.html', '<p>Texte fictif</p>');
    write('a/raw/leak.html', `<p>jane${at}gmail.com</p>`);
    write('a/node_modules/leak.html', `<p>jane${at}gmail.com</p>`);
    const r = runCheck(['a'], dir);
    expect(r.code).toBe(0);
    expect(r.stdout).toEqual(['summary: files=1 findings=0']);
  });

  it('exits 1 with rule, line and column but never the value', () => {
    const secret = `jane.doe${at}gmail.com`;
    write('leak.html', `<p>ok</p>\n<p>${secret}</p>\n`);
    const r = runCheck(['leak.html'], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toEqual([
      `leak.html:2:4 CHK-EMAIL len=${secret.length}`,
      'summary: files=1 findings=1 rules=CHK-EMAIL',
    ]);
    const all = [...r.stdout, ...r.stderr].join('\n');
    expect(all).not.toContain('jane');
    expect(all).not.toContain('gmail');
  });

  it('never prints a denylist value either', () => {
    write('p.html', '<p>Marqueur-ZZ1</p>');
    writeFileSync(join(dir, 'deny.txt'), 'Marqueur-ZZ1\n');
    const r = runCheck(['--denylist', 'deny.txt', 'p.html'], dir);
    expect(r.code).toBe(1);
    expect(r.stdout.join('\n')).not.toMatch(/marqueur|zz1/i);
    expect(r.stdout.join('\n')).toContain('CHK-DENY');
  });

  it('--quiet prints only the summary', () => {
    write('leak.html', `<p>jane${at}gmail.com</p>`);
    expect(runCheck(['--quiet', 'leak.html'], dir).stdout).toEqual([
      'summary: files=1 findings=1 rules=CHK-EMAIL',
    ]);
  });

  it('exits 2 on usage errors, unreadable input and a denylist inside the repository', () => {
    expect(runCheck([], dir).code).toBe(2);
    expect(runCheck(['--bogus', 'x'], dir).code).toBe(2);
    expect(runCheck(['--denylist'], dir).code).toBe(2);
    expect(runCheck(['missing.html'], dir).code).toBe(2);
    write('p.html', '<p>x</p>');
    expect(runCheck(['--denylist', join(ROOT, 'package.json'), 'p.html'], dir).code).toBe(2);
  });

  it('is deterministic', () => {
    write('b.html', `<p>jane${at}gmail.com</p>`);
    write('a.html', '<p>10.1.2.3</p>');
    expect(runCheck(['.'], dir)).toEqual(runCheck(['.'], dir));
  });

  it('works as a real command (exit code through bun)', () => {
    write('leak.html', `<p>jane${at}gmail.com</p>`);
    let code = 0;
    try {
      execFileSync('bun', [SCRIPT, join(dir, 'leak.html')], { stdio: 'pipe' });
    } catch (e) {
      code = (e as { status: number }).status;
    }
    expect(code).toBe(1);
  });
});
