import { getMessage, getUILanguage } from '@/platform/i18n';

/**
 * Card of an order page that says its products can be added (issue #260, step 1). It holds their number and nothing
 * from HomeBox. Plain elements in a closed shadow root, styled one property at a time: nothing is added to the
 * manifest, and the Content-Security-Policy of a shop cannot strip the look.
 */
export function createOrderCard() {
  let host: HTMLElement | null = null;
  const line = document.createElement('p');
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

  function element(tag: string, style: Partial<CSSStyleDeclaration>, text = ''): HTMLElement {
    const node = document.createElement(tag);
    Object.assign(node.style, style);
    node.textContent = text;
    return node;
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
    const box = element('div', {
      colorScheme: 'light dark',
      background: 'Canvas',
      color: 'CanvasText',
      border: '1px solid GrayText',
      borderRadius: '12px',
      boxShadow: '0 6px 24px rgb(0 0 0 / 25%)',
      padding: '12px 48px 12px 16px',
      maxWidth: 'min(320px, calc(100vw - 96px))',
      font: '14px/1.4 system-ui, sans-serif',
    });
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'HomeBox Clipper');
    const close = element(
      'button',
      {
        position: 'absolute',
        top: '6px',
        right: '6px',
        width: '32px',
        height: '32px',
        border: '0',
        borderRadius: '8px',
        background: 'transparent',
        color: 'inherit',
        font: '20px/1 system-ui, sans-serif',
        cursor: 'pointer',
      },
      '×',
    );
    close.setAttribute('type', 'button');
    close.setAttribute('aria-label', getMessage('card.close'));
    close.addEventListener('click', dismiss);
    Object.assign(line.style, { margin: '0 0 4px', fontWeight: '600' });
    const hint = element('p', { margin: '0' }, getMessage('card.hint'));
    box.append(line, hint, close);
    host.attachShadow({ mode: 'closed' }).append(box);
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
