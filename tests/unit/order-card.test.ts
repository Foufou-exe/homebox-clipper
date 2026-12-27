import { fakeBrowser } from 'wxt/testing/fake-browser';
import { registerBadge, updateBadge } from '@/background/badge';
import { dispatch } from '@/background/router';
import { createOrderCard } from '@/content/order-card';
import script from '@/entrypoints/amazon.content';
import { ok } from '@/shared/errors';
import { isMessage } from '@/shared/messages';
import { loadFixture, ORDER_URL } from './fixtures';

/** The card on an order page that proposes to add its products (issue #260, step 1). Fictitious values only. */
const HREF = 'https://www.amazon.fr/gp/your-account/order-details?orderID=999-0000000-0000001';

let roots: ShadowRoot[];

beforeEach(() => {
  fakeBrowser.reset();
  const attach = HTMLElement.prototype.attachShadow;
  roots = [];
  vi.spyOn(HTMLElement.prototype, 'attachShadow').mockImplementation(function (
    this: HTMLElement,
    init: ShadowRootInit,
  ) {
    const root = attach.call(this, init);
    roots.push(root);
    return root;
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const root of roots) root.host.remove();
});

/** The card on screen, if any: its host is the only element added to the page. */
const onScreen = () => roots.findLast((root) => root.host.isConnected);
const text = () => onScreen()?.textContent ?? '';
const close = () => onScreen()?.querySelector<HTMLButtonElement>('button[aria-label]')?.click();
const addButton = () =>
  onScreen()?.querySelector<HTMLButtonElement>('button:not([aria-label])') ?? null;

describe('the card', () => {
  beforeEach(() => vi.stubGlobal('location', new URL(HREF)));

  it('proposes the products, in the singular or the plural', () => {
    const card = createOrderCard();
    card.show(1);
    expect(text()).toContain('1 produit sur cette page. L’ajouter à HomeBox ?');
    card.show(3);
    expect(text()).toContain('3 produits sur cette page. Les ajouter à HomeBox ?');
    expect(addButton()?.textContent).toBe('Ajouter');
    expect(roots.filter((r) => r.host.isConnected)).toHaveLength(1);
  });

  it('shows the logo, drawn in place: the page serves no file of the extension', () => {
    createOrderCard().show(2);
    expect(onScreen()?.querySelector('svg')).not.toBeNull();
    expect(onScreen()?.querySelector('img')).toBeNull();
    expect(text()).toContain('HomeBox Clipper');
  });

  it('closes once the extension has opened on its button', async () => {
    const open = vi.fn(async () => true);
    const card = createOrderCard(open);
    card.show(2);
    addButton()?.click();
    await vi.waitFor(() => expect(onScreen()).toBeUndefined());
    expect(open).toHaveBeenCalledOnce();
    card.show(2);
    expect(onScreen()).toBeUndefined();
  });

  it('says to click the icon when the browser does not open the extension', async () => {
    const card = createOrderCard(async () => false);
    card.show(2);
    expect(text()).not.toContain('Cliquez sur l’icône');
    addButton()?.focus();
    addButton()?.click();
    await vi.waitFor(() => expect(text()).toContain('Cliquez sur l’icône HomeBox Clipper'));
    expect(addButton()).toBeNull();
    // The button that held the keyboard is gone: its place goes to the sentence, read aloud.
    expect(onScreen()?.activeElement?.textContent).toContain('Cliquez sur l’icône');
  });

  it('leaves the keyboard where the user took it while the browser was answering', async () => {
    let answer: (opened: boolean) => void = () => undefined;
    const card = createOrderCard(() => new Promise((resolve) => (answer = resolve)));
    card.show(2);
    const field = document.body.appendChild(document.createElement('input'));
    addButton()?.focus();
    addButton()?.click();
    field.focus();
    answer(false);
    await vi.waitFor(() => expect(text()).toContain('Cliquez sur l’icône'));
    expect(document.activeElement).toBe(field);
    field.remove();
  });

  it('sits outside the body, closed to the page, with nothing naming the extension', () => {
    createOrderCard().show(2);
    const { host, mode } = onScreen()!;
    expect(mode).toBe('closed');
    expect(host.parentElement).toBe(document.documentElement);
    expect(host.id).toBe('');
    expect(host.className).toBe('');
    expect(onScreen()?.querySelector('button[aria-label]')?.getAttribute('aria-label')).toBe(
      'Fermer',
    );
  });

  it('goes away when there is nothing left to count', () => {
    const card = createOrderCard();
    card.show(2);
    card.show(0);
    expect(onScreen()).toBeUndefined();
  });

  it('stays closed on this page, not on the next one', () => {
    const card = createOrderCard();
    card.show(2);
    close();
    card.show(2);
    expect(onScreen()).toBeUndefined();
    vi.stubGlobal('location', new URL(HREF.replace('0000001', '0000002')));
    card.show(2);
    expect(onScreen()).toBeDefined();
  });

  it('stays closed when a link moves within the page', () => {
    const card = createOrderCard();
    card.show(2);
    close();
    vi.stubGlobal('location', new URL(`${HREF}#invoice`));
    card.show(2);
    expect(onScreen()).toBeUndefined();
  });

  it('speaks the language of its own words, not that of the shop', () => {
    createOrderCard().show(2);
    expect((onScreen()!.host as HTMLElement).lang).toBe('fr');
  });

  it('is left off the printed page', () => {
    createOrderCard().show(2);
    const host = onScreen()!.host as HTMLElement;
    window.dispatchEvent(new Event('beforeprint'));
    expect(host.style.display).toBe('none');
    window.dispatchEvent(new Event('afterprint'));
    expect(host.style.display).toBe('');
  });

  it('comes back after it was taken away, unless the user closed it', () => {
    const card = createOrderCard();
    card.show(2);
    card.show(0);
    card.show(2);
    expect(onScreen()).toBeDefined();
  });
});

describe('the injected script shows it', () => {
  type Listener = (raw: unknown, sender: object, respond: (answer: unknown) => void) => boolean;

  function inject() {
    const { doc, url } = loadFixture('real-order-multi.html');
    Reflect.deleteProperty(window, '__homeboxClipper');
    const add = vi.spyOn(fakeBrowser.runtime.onMessage, 'addListener');
    add.mockImplementation(() => undefined);
    vi.stubGlobal('location', url);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.error()),
    );
    document.body.innerHTML = doc.body.innerHTML;
    script.main(undefined as never);
    const listener = add.mock.calls[0]?.[0] as unknown as Listener;
    const ask = (message: object) => {
      const respond = vi.fn();
      listener(message, { id: fakeBrowser.runtime.id }, respond);
      return respond;
    };
    return Object.assign(ask, { card: { type: 'amazon/card', count: 2, url: String(url) } });
  }

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('shows the card on request', () => {
    const ask = inject();
    expect(ask(ask.card)).toHaveBeenCalledWith(ok(undefined));
    expect(text()).toContain('2 produits sur cette page');
  });

  it('closes it for good once the popup reads the page', () => {
    const ask = inject();
    ask(ask.card);
    ask({ type: 'amazon/extract' });
    expect(onScreen()).toBeUndefined();
    ask(ask.card);
    expect(onScreen()).toBeUndefined();
  });

  it('ignores a number read at another address', () => {
    const ask = inject();
    ask({ ...ask.card, url: 'https://www.amazon.fr/another-order' });
    expect(onScreen()).toBeUndefined();
  });

  it('takes a whole number only', () => {
    expect(isMessage({ type: 'amazon/card', count: 2 })).toBe(true);
    expect(isMessage({ type: 'amazon/card', count: '2' })).toBe(false);
    expect(isMessage({ type: 'amazon/card' })).toBe(false);
  });
});

describe('the background asks for it', () => {
  let contains: ReturnType<typeof vi.spyOn>;
  let send: ReturnType<typeof vi.spyOn>;
  const card = (tabId: number, count: number, url?: string) =>
    expect(send).toHaveBeenCalledWith(tabId, { type: 'amazon/card', count, ...(url && { url }) });

  beforeEach(() => {
    contains = vi.spyOn(fakeBrowser.permissions, 'contains').mockResolvedValue(true as never);
    vi.spyOn(fakeBrowser.scripting, 'executeScript').mockResolvedValue([] as never);
    vi.spyOn(fakeBrowser.action, 'setBadgeText').mockResolvedValue(undefined as never);
    vi.spyOn(fakeBrowser.tabs, 'get').mockResolvedValue({ url: ORDER_URL } as never);
    send = vi.spyOn(fakeBrowser.tabs, 'sendMessage').mockResolvedValue(ok(3) as never);
    vi.useFakeTimers();
  });

  afterEach(() => vi.useRealTimers());

  it('with the number of the icon, on an order page of an allowed shop', async () => {
    const done = updateBadge(7, ORDER_URL);
    await vi.advanceTimersByTimeAsync(5000);
    await done;
    card(7, 3, ORDER_URL);
  });

  it('takes it away once the access is gone, even where the address is now hidden', async () => {
    contains.mockResolvedValue(false as never);
    vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue([{ id: 7 }] as never);
    const removed = vi.spyOn(fakeBrowser.permissions.onRemoved, 'addListener');
    removed.mockImplementation(() => undefined);
    registerBadge();
    (removed.mock.calls[0]?.[0] as unknown as () => void)();
    await vi.waitFor(() => card(7, 0));
  });
});

describe('the button of the card', () => {
  const click = () => dispatch({ type: 'card/open' }, { id: fakeBrowser.runtime.id, tab: {} });

  beforeEach(() => {
    vi.spyOn(fakeBrowser.tabs.onUpdated, 'addListener').mockImplementation(() => undefined);
    registerBadge();
  });

  it('opens the extension', async () => {
    const openPopup = vi.spyOn(fakeBrowser.action, 'openPopup').mockResolvedValue(undefined);
    expect(await click()).toEqual(ok(true));
    expect(openPopup).toHaveBeenCalledOnce();
  });

  it('answers that it could not, where the browser refuses', async () => {
    vi.spyOn(fakeBrowser.action, 'openPopup').mockRejectedValue(new Error('no user gesture'));
    expect(await click()).toEqual(ok(false));
  });
});
