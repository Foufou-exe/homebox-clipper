import { getMessage, getUILanguage } from '@/platform/i18n';

const SVG = 'http://www.w3.org/2000/svg';
const TILE = '#0f7f59';

/** The toolbar tile (docs/site/public/favicon.svg), drawn in place: a file would have to be exposed to the shops. */
const LOGO: [string, Record<string, string>][] = [
  ['rect', { width: '64', height: '64', rx: '14.5', fill: TILE }],
  ['polygon', { points: '11.86,20.22 29.34,28.96 29.34,48.72 11.86,39.98', fill: '#cdeadd' }],
  ['polygon', { points: '29.34,28.96 46.82,20.22 46.82,39.98 29.34,48.72', fill: '#fff' }],
  ['polygon', { points: '11.86,20.22 29.34,11.48 29.34,17.864 18.244,23.412', fill: '#2b9370' }],
  ['polygon', { points: '29.34,11.48 46.82,20.22 40.436,23.412 29.34,17.864', fill: '#1d7657' }],
  ['polygon', { points: '18.244,23.412 29.34,17.864 40.436,23.412 29.34,28.96', fill: '#0b4a34' }],
  // The gap around the badge, in the colour of the tile.
  ['circle', { cx: '45.3', cy: '44.54', r: '10.488', fill: TILE }],
  ['circle', { cx: '45.3', cy: '44.54', r: '8.512', fill: '#063a28' }],
  [
    'path',
    {
      d: 'M45.3 40.454v8.172M41.214 44.54h8.172',
      stroke: '#fff',
      'stroke-width': '2.128',
      'stroke-linecap': 'round',
    },
  ],
];

function logo(): SVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  for (const [name, value] of [
    ['viewBox', '0 0 64 64'],
    ['width', '40'],
    ['height', '40'],
    ['aria-hidden', 'true'],
  ] as const)
    svg.setAttribute(name, value);
  svg.style.flex = 'none';
  for (const [tag, attributes] of LOGO) {
    const shape = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
    svg.append(shape);
  }
  return svg;
}

type Style = Partial<CSSStyleDeclaration>;

function element(tag: string, style: Style, text = ''): HTMLElement {
  const node = document.createElement(tag);
  Object.assign(node.style, style);
  node.textContent = text;
  return node;
}

function button(style: Style, text: string, onClick: () => void): HTMLElement {
  const node = element('button', { border: '0', cursor: 'pointer', ...style }, text);
  node.setAttribute('type', 'button');
  node.addEventListener('click', onClick);
  return node;
}

/** The button that opens the extension. Where it cannot, the card says where to click instead. */
function addButton(open: () => Promise<boolean>, done: () => void): HTMLElement {
  const style = {
    marginTop: '8px',
    padding: '8px 16px',
    borderRadius: '8px',
    background: TILE,
    color: '#fff',
    font: '600 14px/1.2 system-ui, sans-serif',
  };
  // Read now: after a reload of the extension, the page that stayed open can no longer ask for a text.
  const hint = getMessage('card.hint');
  const add = button(style, getMessage('card.add'), () => {
    void open()
      .catch(() => false)
      .then((opened) => {
        if (opened) return done();
        const note = element('p', { margin: '8px 0 0', outlineOffset: '4px' }, hint);
        note.tabIndex = -1;
        // The user may have moved on while the browser answered: their place is not taken back.
        const held = (add.getRootNode() as ShadowRoot).activeElement === add;
        add.replaceWith(note);
        // The focused button is gone: the sentence takes its place, so it is read aloud.
        if (held) note.focus();
      });
  });
  return add;
}

function closeButton(onClick: () => void): HTMLElement {
  const style = {
    position: 'absolute',
    top: '6px',
    right: '6px',
    width: '32px',
    height: '32px',
    borderRadius: '8px',
    background: 'transparent',
    color: 'inherit',
    font: '20px/1 system-ui, sans-serif',
  };
  const close = button(style, '×', onClick);
  close.setAttribute('aria-label', getMessage('card.close'));
  return close;
}

/** The visible box: the logo, the question, the button and the cross. */
function box(line: HTMLElement, add: HTMLElement, close: HTMLElement): HTMLElement {
  const node = element('div', {
    display: 'flex',
    gap: '12px',
    colorScheme: 'light dark',
    background: 'Canvas',
    color: 'CanvasText',
    border: '1px solid GrayText',
    borderRadius: '12px',
    boxShadow: '0 6px 24px rgb(0 0 0 / 25%)',
    padding: '12px 48px 12px 16px',
    maxWidth: 'min(300px, calc(100vw - 96px))',
    font: '14px/1.4 system-ui, sans-serif',
  });
  node.setAttribute('role', 'region');
  node.setAttribute('aria-label', 'HomeBox Clipper');
  const column = element('div', {});
  column.append(
    element('p', { margin: '0 0 4px', fontWeight: '600' }, 'HomeBox Clipper'),
    line,
    add,
  );
  node.append(logo(), column, close);
  return node;
}

/**
 * Card of an order page that proposes to add its products (issue #260). `open` opens the extension, and answers
 * false where the browser does not let it. The card holds their number and nothing from HomeBox. Plain elements in a
 * closed shadow root, styled one property at a time: nothing is added to the manifest, and the
 * Content-Security-Policy of a shop cannot strip the look.
 */
export function createOrderCard(open: () => Promise<boolean> = async () => false) {
  let host: HTMLElement | null = null;
  const line = element('p', { margin: '0' });
  // shortcut: closed for this document only, so it comes back after a reload; store it if that annoys.
  const closed = new Set<string>();
  // Without the hash: a link within the page does not bring a closed card back.
  const address = () => location.origin + location.pathname + location.search;

  // Not on the paper copy of an order.
  addEventListener('beforeprint', () => host?.style.setProperty('display', 'none'));
  addEventListener('afterprint', () => host?.style.removeProperty('display'));

  function remove(): void {
    host?.remove();
    host = null;
  }

  function dismiss(): void {
    closed.add(address());
    remove();
  }

  function build(): void {
    // Outside <body>: a page that draws itself again leaves it alone.
    host = element('div', {
      all: 'initial',
      position: 'fixed',
      right: '16px',
      bottom: '16px',
      zIndex: '2147483647',
    });
    // Read aloud in the language of its words, not in that of the shop.
    host.lang = getUILanguage().toLowerCase().startsWith('fr') ? 'fr' : 'en';
    host
      .attachShadow({ mode: 'closed' })
      .append(box(line, addButton(open, dismiss), closeButton(dismiss)));
    document.documentElement.append(host);
  }

  /** `0` takes the card away, without closing it for later. */
  function show(count: number): void {
    if (count < 1 || closed.has(address())) return remove();
    if (!host?.isConnected) build();
    line.textContent =
      count === 1 ? getMessage('card.foundOne') : getMessage('card.foundMany', [String(count)]);
  }

  return { show, dismiss };
}
