/**
 * Each rewrite of a super-linear or too complex regex (SonarCloud S8786 / S5843) is checked here against the
 * original regex, copied verbatim. Inputs are fictional.
 */
import { edgeSpaces, findEmails } from '../../scripts/fixtures/anonymize-amazon';
import { withoutInvoice, withoutPdf } from '../../scripts/fixtures/reconstruct-amazon';
import { NOT_AN_INVOICE } from '@/content/merchants/document-labels';
import { cleanLabel, parseWarrantyText } from '@/content/merchants/warranty-text';

/** Deterministic pseudo-random generator (no flaky test). */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
function fuzz(pieces: string[], count: number, maxParts: number, seed: number): string[] {
  const next = rng(seed);
  return Array.from({ length: count }, () =>
    Array.from(
      { length: Math.floor(next() * maxParts) },
      () => pieces[Math.floor(next() * pieces.length)],
    ).join(''),
  );
}

describe('warranty-text: tag removal and LIFETIME', () => {
  const cleanOriginal = (text: string): string | null => {
    let label = text
      .replace(/<[^>]*>/g, ' ')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (label.length > 200) {
      label = label.slice(0, 200);
      const last = label.codePointAt(label.length - 1) ?? 0;
      if (last >= 0xd800 && last <= 0xdbff) label = label.slice(0, -1);
      label = label.trimEnd();
    }
    return label === '' ? null : label;
  };
  const LIFETIME_ORIGINAL =
    /garantie\s+(?:[àa]\s+vie|illimit[ée]e)|lifetime\s+warranty|lebenslange\s+garantie|garant[ií]a\s+(?:de\s+por\s+vida|ilimitada|vitalicia)|garanzia\s+a\s+vita|levenslange\s+garantie/i;

  it('cleanLabel equals the original on tags, lone brackets and long runs', () => {
    const fixed = [
      '<b>3 ans</b> garantie',
      'a < b > c',
      'a < b',
      '<<>>',
      '<<<a>',
      '<',
      '>',
      '<>',
      'x<y<z>w',
      '<a\nb>c',
      'garantie <span class="x">2 ans</span>',
      `${'<'.repeat(5000)} garantie 2 ans`,
      `${'<'.repeat(300)}>`,
    ];
    const random = fuzz(
      ['<', '>', 'a', ' ', '\n', '\u0001', 'garantie ', '2 ans', '</b>'],
      600,
      14,
      7,
    );
    for (const t of [...fixed, ...random])
      expect(cleanLabel(t), JSON.stringify(t)).toEqual(cleanOriginal(t));
  });

  it('lifetime detection equals the original regex in the 7 languages', () => {
    const phrases = [
      'garantie à vie',
      'garantie a vie',
      'GARANTIE  ILLIMITÉE',
      'garantie illimitee',
      'lifetime warranty',
      'Lifetime   Warranty',
      'lebenslange Garantie',
      'garantía de por vida',
      'garantia ilimitada',
      'garantía vitalicia',
      'garanzia a vita',
      'levenslange garantie',
      'garantie',
      'warranty lifetime',
      'garantie 3 ans',
      '3 years warranty',
      'garantie vie',
      'garantiea vie',
      'lifetimewarranty',
      '<i>garantie</i> à vie',
      'garantía de por  vida 5 años',
      'garanzia a  vita',
    ];
    const pieces = [
      'garantie',
      'garantía',
      'garanzia',
      ' ',
      'a vita',
      'à vie',
      'illimitée',
      'lifetime',
      'warranty',
      'lebenslange',
      'levenslange',
      'de por vida',
      'vitalicia',
      'ilimitada',
      'x',
    ];
    for (const p of [...phrases, ...fuzz(pieces, 800, 6, 11)]) {
      const label = cleanLabel(p);
      expect(parseWarrantyText(p)?.lifetime === true, p).toBe(
        label !== null && LIFETIME_ORIGINAL.test(label),
      );
    }
  });
});

describe('anonymize-amazon: edgeSpaces and findEmails', () => {
  it('edgeSpaces equals /^\\s*/ and /\\s*$/', () => {
    const fixed = ['', ' ', '  a  ', 'a', '\n\t a b  ﻿', ' ', 'a ', ' x ', `${' '.repeat(5000)}a`];
    const random = fuzz([' ', '\n', '\t', ' ', '﻿', ' ', 'a', 'b c'], 500, 8, 3);
    for (const t of [...fixed, ...random]) {
      expect(edgeSpaces(t), JSON.stringify(t)).toEqual([
        /^\s*/.exec(t)?.[0] ?? '',
        /\s*$/.exec(t)?.[0] ?? '',
      ]);
    }
  });

  const EMAIL_ORIGINAL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
  const emailsOriginal = (t: string) => [...t.matchAll(EMAIL_ORIGINAL)].map((m) => m[0]);

  it('findEmails finds what the original regex finds', () => {
    const fixed = [
      'jean.dupont@exemple.org',
      'a+b@sub.exemple.org, c@d.e',
      'x@y',
      '@exemple.org',
      'a@@b.c',
      'a@b@c.d',
      'a@b..c',
      'a@b.c.',
      'a@b.-c',
      'a@b.c-d.e_f',
      'a.b.c@d-e.f',
      'mailto:user@exemple.org?subject=1',
      'a@b.c@d.e',
      'a@b.cd@ef.gh',
      '.@a.b',
      '-@a.b',
      'é@a.b',
      'ab@éa.b',
      'ab@a.é',
      'user@192.0.2.1',
      'a'.repeat(4000),
      'a.'.repeat(4000),
      'a@'.repeat(4000),
      `${'a'.repeat(4000)}@exemple.org`,
      `x@${'a.'.repeat(4000)}`,
      `${'a'.repeat(4000)}@${'b'.repeat(4000)}.${'c'.repeat(4000)}`,
    ];
    for (const t of fixed) expect(findEmails(t), t.slice(0, 40)).toEqual(emailsOriginal(t));
  });

  it('findEmails equals the original on random mixes', () => {
    const random = fuzz(
      [
        'a',
        'B',
        '1',
        '_',
        '.',
        '+',
        '-',
        '@',
        '@',
        ' ',
        '\n',
        '<',
        '"',
        'é',
        'exemple',
        '.org',
        '..',
      ],
      3000,
      16,
      5,
    );
    for (const t of random) expect(findEmails(t), JSON.stringify(t)).toEqual(emailsOriginal(t));
  });
});

describe('reconstruct-amazon: withoutInvoice and withoutPdf', () => {
  const invoiceOriginal = (html: string) =>
    html.replace(
      /\s*<div data-component="orderInvoice">[\s\S]*?<\/div>/,
      '\n<div data-component="orderInvoice"></div>',
    );
  const pdfOriginal = (html: string) =>
    html.replace(
      /\s*<li>\s*<span class="a-list-item">\s*<a [^>]*\/documents\/download\/[\s\S]*?<\/li>/g,
      '',
    );

  const INV = '<div data-component="orderInvoice">';
  const LI = '<li>';
  const SPAN = '<span class="a-list-item">';
  const A = '<a ';
  const DOC = '/documents/download/';
  const fixedInvoice = [
    `<p>x</p>\n  ${INV}<div>menu</div></div><p>y</p>`,
    `${INV}</div>`,
    `${INV}<a>no close`,
    'no invoice here',
    `${INV}a</div>${INV}b</div>`,
    `a  \n\t${INV}x</div> tail`,
    `<div>${INV}x</div></div>`,
    `${' '.repeat(4000)}x`,
    `${' '.repeat(4000)}${INV}</div>`,
    `${INV.slice(0, -1)} ${INV}</div>`,
  ];
  const fixedPdf = [
    `<ul>\n  ${LI}\n ${SPAN}\n<a href="${DOC}1" class="x">pdf</a></span></li>\n<li>keep</li></ul>`,
    `${LI}${SPAN}${A}x ${DOC}a ${DOC}b>t</a></li>`,
    `${LI}${SPAN}${A}x>${DOC}</a></li>`,
    `${LI}${SPAN}${A}${DOC}</li>`,
    `${LI}${SPAN}${A}x ${DOC}`,
    `${LI}${SPAN}${A}x ${DOC}</li>y</li>`,
    `${LI}${SPAN}${A}${DOC}${DOC}</li>`,
    `${LI}${LI}${SPAN}${A}${DOC}x</li>z</li>`,
    ` ${LI}${SPAN}${A}${DOC}1</li> ${LI}${SPAN}${A}${DOC}2</li> ${LI}k</li>`,
    `${LI}k</li>${LI}${SPAN}${A}${DOC}</li>`,
    `${LI}${SPAN}${A}x</li>${DOC}</li>`,
    `${' '.repeat(4000)}${LI}x`,
    `${(LI + ' ').repeat(5000)}`,
  ];
  const pieces = [
    INV,
    '</div>',
    LI,
    '</li>',
    SPAN,
    A,
    DOC,
    ' ',
    '\n',
    '>',
    '<',
    'x',
    '<div>',
    '<ul>',
  ];

  it('withoutInvoice equals the original replace', () => {
    for (const t of [...fixedInvoice, ...fuzz(pieces, 3000, 14, 21)]) {
      expect(withoutInvoice(t), JSON.stringify(t.slice(0, 80))).toBe(invoiceOriginal(t));
    }
  });

  it('withoutPdf equals the original replace', () => {
    for (const t of [...fixedPdf, ...fuzz(pieces, 6000, 16, 22)]) {
      expect(withoutPdf(t), JSON.stringify(t.slice(0, 80))).toBe(pdfOriginal(t));
    }
  });
});

describe('document-labels: NOT_AN_INVOICE split in two halves', () => {
  it('is the same expression as before the split', () => {
    const original =
      /retour|return|\brma\b|[ée]tiquette|label|avoir|credit|cr[ée]dito|gutschrift|creditnota|rectificativ|r[ée]capitulatif|summary|imprimable|printable|adresse|address|direcci[oó]n|indirizzo|adres\b/i;
    expect(NOT_AN_INVOICE.source).toBe(original.source);
    expect(NOT_AN_INVOICE.flags).toBe(original.flags);
  });
});
