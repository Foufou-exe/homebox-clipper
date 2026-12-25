import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** WCAG 2.x contrast between two `#rrggbb` colors of tokens.css. */
function ratio(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, b2] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [
      number,
      number,
      number,
    ];
    const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b2);
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const css = readFileSync(resolve(__dirname, '../../src/ui/styles/tokens.css'), 'utf8');
const variables = (block: string) =>
  Object.fromEntries(
    [...block.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)].map((m) => [m[1]!, m[2]!]),
  );
const [darkStart, lightStart, systemStart] = [
  ":root,\n[data-theme='dark']",
  "[data-theme='light'] {",
  '@media (prefers-color-scheme: light)',
].map((m) => css.indexOf(m));
const blocks = {
  sombre: variables(css.slice(darkStart, lightStart)),
  clair: variables(css.slice(lightStart, systemStart)),
  systeme: variables(css.slice(systemStart)),
};

describe('action text contrast (--color-accent-text on --color-surface, WCAG AA 4.5:1)', () => {
  it.each(Object.entries(blocks))('theme %s', (_name, vars) => {
    expect(vars['--color-accent-text']).toBeDefined();
    expect(ratio(vars['--color-accent-text']!, vars['--color-surface']!)).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it('the "Modifier" (Edit) button (.link) uses --color-accent-text', () => {
    const view = readFileSync(resolve(__dirname, '../../src/ui/popup/SummaryView.vue'), 'utf8');
    expect(view).toMatch(/\.link\s*{[^}]*color:\s*var\(--color-accent-text\)/);
  });

  it('project links (.project-link) use --color-accent-text on a --color-surface footer (004, FR-011)', () => {
    const links = readFileSync(
      resolve(__dirname, '../../src/ui/components/ProjectLinks.vue'),
      'utf8',
    );
    expect(links).toMatch(/\.project-link\s*{[^}]*color:\s*var\(--color-accent-text\)/);
    const popup = readFileSync(resolve(__dirname, '../../src/ui/popup/App.vue'), 'utf8');
    expect(popup).toMatch(/\.project-footer\s*{[^}]*background:\s*var\(--color-surface\)/);
  });
});

describe('import history status badges (012, Q-U26, WCAG AA 4.5:1)', () => {
  const pairs = [
    ['complete', '--color-accent-text', '--color-accent-soft'],
    ['partial', '--color-warning-text', '--color-warning-bg'],
    ['running', '--color-warning-text', '--color-warning-bg'],
    ['failed', '--color-danger', '--color-danger-bg'],
  ] as const;

  it.each(
    Object.entries(blocks).flatMap(([name, vars]) =>
      pairs.map(([status, fg, bg]) => [name, status, vars, fg, bg] as const),
    ),
  )('theme %s, badge %s', (_name, _status, vars, fg, bg) => {
    expect(ratio(vars[fg]!, vars[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  it('HistoryList.vue uses these tokens for each badge and has a visible link focus', () => {
    const src = readFileSync(resolve(__dirname, '../../src/ui/components/HistoryList.vue'), 'utf8');
    for (const [status, fg, bg] of pairs) {
      const rule = new RegExp(
        `\\.badge-${status}[^{]*{[^}]*background:\\s*var\\(${bg}\\)[^}]*color:\\s*var\\(${fg}\\)`,
      );
      expect(src, status).toMatch(rule);
    }
    expect(src).toMatch(/a:focus-visible\s*{[^}]*outline:\s*2px solid var\(--color-focus\)/);
  });
});

describe('automatic lock card (013, T022)', () => {
  const src = readFileSync(resolve(__dirname, '../../src/ui/options/LockCard.vue'), 'utf8');
  const style = src.slice(src.indexOf('<style'));

  it('only theme variables for colors (no literal color)', () => {
    expect(style).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/);
    for (const m of style.matchAll(
      /(?:^|[\s;{])(?:color|background(?:-color)?|border(?:-color)?|outline):\s*([^;]+);/g,
    )) {
      const value = m[1]!;
      if (/none|transparent|inherit|^0$/.test(value.trim())) continue;
      expect(value, m[0]).toMatch(/var\(--/);
    }
  });

  it('a visible focus on the radios', () => {
    expect(style).toMatch(/focus-visible\s*{[^}]*outline:\s*2px solid var\(--color-focus\)/);
  });

  it.each(Object.entries(blocks))(
    'theme %s: the help text (--color-text-muted on --color-surface) is readable',
    (_name, vars) => {
      const bg = vars['--color-surface'];
      expect(ratio(vars['--color-text-muted']!, bg!)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(vars['--color-text']!, bg!)).toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe('update banner (013, T040)', () => {
  const src = readFileSync(resolve(__dirname, '../../src/ui/components/UpdateBanner.vue'), 'utf8');
  const style = src.slice(src.indexOf('<style'));

  it('only theme variables for colors (no literal color)', () => {
    expect(style).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/);
  });

  it('the notice uses --color-accent-text on --color-accent-soft, the link --color-accent-text or --color-accent-text', () => {
    expect(style).toMatch(
      /\.update-banner\s*{[^}]*background:\s*var\(--color-accent-soft\)[^}]*color:\s*var\(--color-accent-text\)/,
    );
  });

  it.each(Object.entries(blocks))(
    'theme %s: --color-accent-text on --color-accent-soft is readable (AA)',
    (_name, vars) => {
      expect(
        ratio(vars['--color-accent-text']!, vars['--color-accent-soft']!),
      ).toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe('version number (013, T055)', () => {
  const links = readFileSync(
    resolve(__dirname, '../../src/ui/components/ProjectLinks.vue'),
    'utf8',
  );

  it('.project-version uses --color-text-muted or --color-text', () => {
    expect(links).toMatch(/\.project-version\s*{[^}]*color:\s*var\(--color-(text-muted|text)\)/);
  });

  it.each(Object.entries(blocks))(
    'theme %s: --color-text-muted on --color-surface is readable (AA)',
    (_name, vars) => {
      expect(ratio(vars['--color-text-muted']!, vars['--color-surface']!)).toBeGreaterThanOrEqual(
        4.5,
      );
    },
  );
});

describe('tag mentions « new » / « not verified » (014, T029 c, FR-021)', () => {
  const src = readFileSync(resolve(__dirname, '../../src/ui/components/TagPicker.vue'), 'utf8');
  const style = src.slice(src.indexOf('<style'));

  it('only theme variables for colors (no literal color)', () => {
    expect(style).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/);
  });

  it('« new » uses --color-accent-text on --color-accent-soft, « not verified » --color-warning-text on --color-warning-bg', () => {
    expect(style).toMatch(
      /\.badge-new\s*{[^}]*background:\s*var\(--color-accent-soft\)[^}]*color:\s*var\(--color-accent-text\)/,
    );
    expect(style).toMatch(
      /\.badge-unverified\s*{[^}]*background:\s*var\(--color-warning-bg\)[^}]*color:\s*var\(--color-warning-text\)/,
    );
  });

  it.each(Object.entries(blocks))('theme %s: both mentions are readable (AA)', (_name, vars) => {
    expect(
      ratio(vars['--color-accent-text']!, vars['--color-accent-soft']!),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      ratio(vars['--color-warning-text']!, vars['--color-warning-bg']!),
    ).toBeGreaterThanOrEqual(4.5);
  });
});

describe('automatic tags card (014, T046)', () => {
  const src = readFileSync(resolve(__dirname, '../../src/ui/options/TagsCard.vue'), 'utf8');
  const style = src.slice(src.indexOf('<style'));

  it('only theme variables for colors (no literal color)', () => {
    expect(style).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/);
    for (const m of style.matchAll(
      /(?:^|[\s;{])(?:color|background(?:-color)?|border(?:-color)?|outline):\s*([^;]+);/g,
    )) {
      const value = m[1]!;
      if (/none|transparent|inherit|^0$/.test(value.trim())) continue;
      expect(value, m[0]).toMatch(/var\(--/);
    }
  });

  it.each(Object.entries(blocks))(
    'theme %s: help (--color-text-muted) and errors (--color-danger) readable on --color-surface',
    (_name, vars) => {
      expect(ratio(vars['--color-text-muted']!, vars['--color-surface']!)).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(ratio(vars['--color-danger']!, vars['--color-surface']!)).toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe('edges of fields and switches (#238, WCAG 1.4.11, 3:1)', () => {
  const backgrounds = ['--color-surface', '--color-input', '--color-bg', '--color-surface-raised'];

  it.each(
    Object.entries(blocks).flatMap(([name, vars]) =>
      backgrounds.map((bg) => [name, bg, vars] as const),
    ),
  )('theme %s, on %s', (_name, bg, vars) => {
    expect(ratio(vars['--color-field-border']!, vars[bg]!)).toBeGreaterThanOrEqual(3);
    expect(ratio(vars['--color-switch-off']!, vars[bg]!)).toBeGreaterThanOrEqual(3);
  });

  it.each(Object.entries(blocks))('theme %s: the knob of a switch turned off', (_name, vars) => {
    expect(ratio(vars['--color-switch-knob']!, vars['--color-switch-off']!)).toBeGreaterThanOrEqual(
      3,
    );
  });
});

describe('popup lower than 600 px (#238)', () => {
  it('no height in vh: the browser sizes the window from the content, the popup would stay stuck', () => {
    const popup = readFileSync(resolve(__dirname, '../../src/ui/popup/App.vue'), 'utf8');
    expect(popup.slice(popup.indexOf('<style'))).not.toMatch(/height:[^;]*\d[sld]?vh/);
  });
});

describe('high contrast mode (#238)', () => {
  const read = (file: string) => readFileSync(resolve(__dirname, '../../src/ui', file), 'utf8');

  // A control that keeps its own colours also keeps the app's focus colour, which the system palette ignores.
  it.each(['styles/components.css', 'options/App.vue'])(
    '%s: the focus ring of an opted-out control takes a system colour',
    (file) => {
      const rules = [...read(file).matchAll(/\{[^{}]*forced-color-adjust: none;[^{}]*\}/g)].map(
        (m) => m[0],
      );
      expect(rules.length).toBeGreaterThan(0);
      for (const rule of rules) expect(rule).toContain('--color-focus: CanvasText;');
    },
  );

  it('under 900 px the ring of the current menu entry is drawn inside it, on Highlight', () => {
    expect(read('options/App.vue')).toMatch(
      /\(forced-colors: active\) and \(max-width: 900px\)[^@]*--color-focus: HighlightText;/,
    );
  });
});
