import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  anonymizePage,
  MissingContentError,
  runAnonymize,
} from '../../scripts/fixtures/anonymize-page';
import {
  ConfigError,
  parseConfig,
  parseConfigText,
} from '../../scripts/fixtures/lib/anonymize-config';
import { parseCapture } from '../../scripts/fixtures/lib/dom';
import { skeletonOf } from '../../scripts/fixtures/page-skeleton';
import { runCheck } from '../../scripts/fixtures/check-fixture';

const ROOT = resolve(__dirname, '../..');
// Markers are built here so that no secret scanner flags this file.
const NAME = ['Marqueur', 'ZZ1'].join('-');
const MAIL = ['zz1', 'exemple.invalid'].join('@');
const PHONE = '+33 6 00 00 00 99';
const REAL_ORDER = '305-1234567-7654321';

const CONFIG = {
  merchant: 'example-shop',
  lang: 'fr',
  root: '#orderDetails',
  removeSelectors: ['.address', "[data-component*='payment' i]"],
  keepLabels: ['Détails de la commande', 'Facture'],
  orderNumber: { pattern: '\\d{3}-\\d{7}-\\d{7}', fictional: '999-0000000-{n:7}' },
  kinds: [
    { selector: '.title', kind: 'product' },
    { selector: '.price', kind: 'price' },
    { selector: '.order-date', kind: 'date', sample: '15 mars 2024' },
    { selector: '.qty', kind: 'quantity' },
    { selector: '.seller', kind: 'seller' },
  ],
  links: [
    { pattern: '^/p/[^/?#]+', fictional: '/p/produit-fictif-{n:3}' },
    {
      pattern: '^/documents/[^?#]+\\.pdf',
      fictional: '/documents/download/00000000-0000-0000-0000-{n:12}/invoice.pdf',
    },
  ],
  imageHosts: ['img.shop.test'],
  dataAttributes: ['data-component'],
  expectLabels: ['Facture'],
};

const PAGE = `<html><head><title>${NAME}</title><script>var t="${NAME}"</script></head><body>
<header>${NAME} menu</header>
<div id="orderDetails" class="a-section" onclick="x()" style="color:red" aria-label="${NAME}">
  <h1>Détails de la commande</h1>
  <p class="order-no">${REAL_ORDER}</p>
  <span class="order-date">3 avril 2023</span>
  <div class="address">${NAME}, 12 rue Marqueur, 75011 Paris, ${PHONE}</div>
  <div data-component="payment">Carte se terminant par 4242</div>
  <div data-component="item" data-secret="${NAME}">
    <a class="title" href="/p/${NAME}-B00ABC1234?ref=${NAME}">Gadget ${NAME}</a>
    <span class="price">1 234,56 €</span><span class="qty">3</span><span class="seller">Vendu par ${NAME}</span>
    <img src="https://img.shop.test/i/${NAME}.jpg" alt="${NAME}"><img src="https://tracker.test/${NAME}.gif">
  </div>
  <a href="https://www.shop.test/documents/${NAME}.pdf?sig=${NAME}">Facture</a>
  <a href="https://other.test/${NAME}">Contact ${MAIL}</a>
  <input type="hidden" value="${NAME}"><!-- ${NAME} -->
  <p>Texte libre de ${NAME}</p>
</div></body></html>`;

describe('anonymize-config', () => {
  it('accepts the example configuration', () => {
    expect(parseConfig(CONFIG).kinds).toHaveLength(5);
    expect(parseConfigText(JSON.stringify({ merchant: 'a', lang: 'en' })).root).toBeNull();
  });

  it.each([
    [{ ...CONFIG, extra: 1 }, 'extra'],
    [{ ...CONFIG, merchant: 'Bad Name' }, 'merchant'],
    [{ ...CONFIG, kinds: [{ selector: 'a', kind: 'nope' }] }, 'kinds[0].kind'],
    [{ ...CONFIG, kinds: [{ selector: 'a', kind: 'date' }] }, 'kinds[0].sample'],
    [{ ...CONFIG, kinds: [{ selector: 'a', kind: 'price', sample: 'x' }] }, 'kinds[0].sample'],
    [{ ...CONFIG, links: [{ pattern: '(a+)+$', fictional: '/x' }] }, 'links[0].pattern'],
    [{ ...CONFIG, links: [{ pattern: '(a)\\1', fictional: '/x' }] }, 'links[0].pattern'],
    [{ ...CONFIG, links: [{ pattern: '[', fictional: '/x' }] }, 'links[0].pattern'],
    [{ ...CONFIG, links: [{ pattern: '^/p', fictional: '/x/{bad}' }] }, 'links[0].fictional'],
    [{ ...CONFIG, imageHosts: 'x' }, 'imageHosts'],
  ])('refuses an invalid configuration (%#)', (cfg, key) => {
    expect(() => parseConfig(cfg)).toThrow(ConfigError);
    expect(() => parseConfig(cfg)).toThrow(key);
  });

  it('refuses invalid JSON without echoing it', () => {
    expect(() => parseConfigText(`{"merchant": "${NAME}`)).toThrow('not valid JSON');
    try {
      parseConfigText(`{"merchant": "${NAME}`);
    } catch (e) {
      expect((e as Error).message).not.toContain('Marqueur');
    }
  });
});

describe('anonymizePage', () => {
  const result = anonymizePage(PAGE, parseConfig(CONFIG), 7);
  const doc = new DOMParser().parseFromString(result.html, 'text/html');

  it('removes everything outside the root, sensitive components, comments and active elements', () => {
    expect(result.html).not.toContain('menu');
    expect(result.html).not.toContain('<script');
    expect(result.html).not.toContain('<input');
    expect(result.html).not.toContain('<!--');
    expect(doc.querySelector('.address')).toBeNull();
    expect(doc.querySelector('[data-component=payment]')).toBeNull();
    expect(result.counts.elementsRemoved).toBe(3);
  });

  it('keeps only allow-listed attributes', () => {
    const root = doc.querySelector('#orderDetails')!;
    expect(root.getAttributeNames().sort()).toEqual(['class', 'id']);
    expect(doc.querySelector('[data-component=item]')!.hasAttribute('data-secret')).toBe(false);
    expect(result.html).not.toContain('aria-label');
    expect(result.counts.attributesDropped).toBeGreaterThan(3);
  });

  it('replaces texts by kind with fictional values of the same format', () => {
    const text = (sel: string) => doc.querySelector(sel)!.textContent;
    expect(text('.title')).toBe('Produit fictif 1');
    expect(text('.price')).toMatch(/^\d \d{3},\d{2} €$/);
    expect(text('.price')).not.toContain('234');
    expect(text('.order-date')).toBe('15 mars 2024');
    expect(text('.qty')).toBe('1');
    expect(text('.seller')).toBe('Vendeur Fictif');
    expect(text('.order-no')).toBe('999-0000000-0000007');
    expect(doc.body.textContent).toContain('Détails de la commande');
    expect(doc.body.textContent).toMatch(/Texte fictif \d+/);
  });

  it('rebuilds links from the patterns, keeps declared image hosts only', () => {
    const hrefs = Array.from(doc.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual([
      '/p/produit-fictif-001',
      '/documents/download/00000000-0000-0000-0000-000000000002/invoice.pdf',
      '#',
    ]);
    const imgs = Array.from(doc.querySelectorAll('img')).map((i) => i.getAttribute('src'));
    expect(imgs).toEqual(['https://img.shop.test/images/fictional-1.jpg', null]);
  });

  it('leaves no marker and no real value, and passes the checker', () => {
    for (const marker of [
      NAME,
      'Marqueur',
      'ZZ1',
      MAIL,
      PHONE,
      REAL_ORDER,
      'rue',
      'Paris',
      '4242',
      '1234',
      'sig=',
      'tracker',
      'other.test',
    ]) {
      expect(result.html).not.toContain(marker);
    }
    expect(result.leaks).toBe(0);
    expect(result.checkFindings).toBe(0);
  });

  it('reuses the same fictional value for the same product and link', () => {
    const page = `<div id="orderDetails"><p>Facture</p><a class="title" href="/p/a1">Alpha</a><a class="title" href="/p/a1">Alpha</a><a class="title" href="/p/b2">Beta</a></div>`;
    const r = anonymizePage(page, parseConfig(CONFIG));
    expect(r.html).toContain(
      '>Produit fictif 1</a><a class="title" href="/p/produit-fictif-001">Produit fictif 1</a><a class="title" href="/p/produit-fictif-002">Produit fictif 2</a>',
    );
  });

  it('throws when an expected label or the root is missing', () => {
    expect(() => anonymizePage('<div id="orderDetails">x</div>', parseConfig(CONFIG))).toThrow(
      MissingContentError,
    );
    expect(() => anonymizePage('<p>Facture</p>', parseConfig(CONFIG))).toThrow(MissingContentError);
  });

  it('counts a leak when a value of the capture survives in the fixture', () => {
    const cfg = parseConfig({
      ...CONFIG,
      links: [{ pattern: '^/p/z', fictional: '/p/leakvalue' }],
    });
    const page =
      '<div id="orderDetails"><p>Facture</p><p class="x">/p/leakvalue</p><a href="/p/z">z</a></div>';
    expect(anonymizePage(page, cfg).leaks).toBeGreaterThan(0);
  });
});

describe('anonymizePage: a page listing several orders', () => {
  const [first, second] = ['A111BC22222', 'D333EF44444'];
  const list = `<ul id="orderDetails"><li>N° ${first}</li><li>N° ${second}</li><li>Suivi ${first}</li><li>Facture</li></ul>`;
  const config = parseConfig({
    ...CONFIG,
    keepLabels: ['N°', 'Facture'],
    orderNumber: { pattern: '[A-Z]\\d{3}[A-Z]{2}\\d{5}', fictional: '999-0000000-{n:7}' },
  });

  it('gives each order its own number, and keeps the text around it only when it is a declared label', () => {
    const { html, leaks, checkFindings } = anonymizePage(list, config, 7);
    expect(html).toContain(
      '<li>N° 999-0000000-0000007</li><li>N° 999-0000000-0000008</li><li>999-0000000-0000007</li>',
    );
    expect(html).not.toContain(first);
    expect({ leaks, checkFindings }).toEqual({ leaks: 0, checkFindings: 0 });
  });

  it('leaves no script when removing one brings the halves of another together', () => {
    const page = `<scr<script>1</script>ipt>${NAME}</script>${list}`;
    expect(parseCapture(page).querySelector('script')).toBeNull();
    expect(anonymizePage(page, config).html).toContain('N° 999-0000000-0000002');
  });

  it('reads what follows a style or a script nested in an svg', () => {
    const svg = '<svg><defs><style>.a{fill:red}</style><script>1</script></defs></svg>';
    expect(anonymizePage(svg + list, config).html).toContain('N° 999-0000000-0000002');
    expect(skeletonOf(svg + list).text).toContain('"Aaaaaaa"');
  });
});

describe('anonymizePage: shadow DOM and visible text', () => {
  const shadow = (label: string) =>
    `<html><body><div id="host"><template shadowrootmode="open"><div id="orderDetails"><p>${label}</p><a href="/documents/a.pdf">Facture</a></div></template></div><script>var s="Facture"</script></body></html>`;

  it('sees through serialized declarative shadow roots', () => {
    const r = anonymizePage(shadow('texte'), parseConfig(CONFIG));
    expect(r.html).toContain('id="orderDetails"');
    expect(r.html).toContain('>Facture</a>');
  });

  it('does not count a label found only in a script as present', () => {
    const page =
      '<html><body><div id="orderDetails"><p>x</p></div><script>var s="Facture"</script></body></html>';
    expect(() => anonymizePage(page, parseConfig(CONFIG))).toThrow(MissingContentError);
  });
});

describe('anonymize-page: command line', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'hbc-anon-'));
    mkdirSync(join(dir, 'cap'));
    writeFileSync(join(dir, 'cap/order.html'), PAGE);
    writeFileSync(join(dir, 'anonymize.config.json'), JSON.stringify(CONFIG));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const run = (...extra: string[]) =>
    runAnonymize(['--config', 'anonymize.config.json', '--in', 'cap/order.html', ...extra], dir);

  it('writes the fixture, prints counters only, and the checker accepts it', () => {
    const r = run('--out', 'out/fixture.html', '--order-index', '3');
    expect(r.code).toBe(0);
    expect(r.stdout[0]).toMatch(
      /^textsReplaced=\d+ attributesDropped=\d+ elementsRemoved=\d+ leaks=0 checkFindings=0$/,
    );
    const out = [...r.stdout, ...r.stderr].join('\n');
    expect(out).not.toMatch(/Marqueur|ZZ1|zz1|305-/);
    expect(readFileSync(join(dir, 'out/fixture.html'), 'utf8')).toContain('999-0000000-0000003');
    expect(runCheck(['--allow-host', 'img.shop.test', 'out'], dir).code).toBe(0);
  });

  it.each([['out/raw/fixture.html'], ['out/.hbc-capture-x/fixture.html']])(
    'refuses --out %s',
    (out) => {
      const r = run('--out', out);
      expect(r.code).toBe(2);
      expect(existsSync(join(dir, out))).toBe(false);
    },
  );

  it('refuses an --in under tests/fixtures outside raw/', () => {
    const r = runAnonymize(
      [
        '--config',
        'anonymize.config.json',
        '--in',
        join(ROOT, 'tests/fixtures/amazon-fr/not-an-order.html'),
        '--out',
        'o.html',
      ],
      dir,
    );
    expect(r.code).toBe(2);
    expect(existsSync(join(dir, 'o.html'))).toBe(false);
  });

  it('exits 2 on usage, invalid configuration and missing expected content', () => {
    expect(runAnonymize([], dir).code).toBe(2);
    writeFileSync(join(dir, 'bad.json'), JSON.stringify({ ...CONFIG, bogus: true }));
    expect(
      runAnonymize(['--config', 'bad.json', '--in', 'cap/order.html', '--out', 'o.html'], dir).code,
    ).toBe(2);
    writeFileSync(join(dir, 'cap/empty.html'), '<div id="orderDetails">x</div>');
    const r = runAnonymize(
      ['--config', 'anonymize.config.json', '--in', 'cap/empty.html', '--out', 'o.html'],
      dir,
    );
    expect(r.code).toBe(2);
    expect(r.stderr.join()).toContain('expected content missing');
    expect(existsSync(join(dir, 'o.html'))).toBe(false);
  });

  it('exits 1 and writes nothing on a leak', () => {
    writeFileSync(
      join(dir, 'cap/l2.html'),
      '<div id="orderDetails"><p>Facture</p><p>/p/leakvalue</p><a href="/p/z">z</a></div>',
    );
    writeFileSync(
      join(dir, 'l2.config.json'),
      JSON.stringify({ ...CONFIG, links: [{ pattern: '^/p/z', fictional: '/p/leakvalue' }] }),
    );
    const r2 = runAnonymize(
      ['--config', 'l2.config.json', '--in', 'cap/l2.html', '--out', 'o2.html'],
      dir,
    );
    expect(r2.code).toBe(1);
    expect(r2.stdout[0]).toMatch(/leaks=[1-9]/);
    expect(existsSync(join(dir, 'o2.html'))).toBe(false);
  });

  it('exits 1 and writes nothing when the checker finds something', () => {
    // A kept label that looks like an e-mail: labels are kept as is, the checker must still refuse.
    const leak = ['jane', 'gmail.com'].join('@');
    writeFileSync(
      join(dir, 'cap/leak.html'),
      `<div id="orderDetails"><p>Facture</p><p>${leak}</p></div>`,
    );
    writeFileSync(join(dir, 'leak.config.json'), JSON.stringify({ ...CONFIG, keepLabels: [leak] }));
    const r = runAnonymize(
      ['--config', 'leak.config.json', '--in', 'cap/leak.html', '--out', 'o.html'],
      dir,
    );
    expect(r.code).toBe(1);
    expect(existsSync(join(dir, 'o.html'))).toBe(false);
    expect([...r.stdout, ...r.stderr].join('\n')).not.toContain('jane');
  });
});
