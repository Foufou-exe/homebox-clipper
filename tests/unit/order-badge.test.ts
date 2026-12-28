import { fakeBrowser } from 'wxt/testing/fake-browser';
import { registerBadge, updateBadge } from '@/background/badge';
import { productCount } from '@/content/merchants/extract-all';
import { MERCHANTS } from '@/content/merchants/registry';
import script from '@/entrypoints/amazon.content';
import { fail, ok } from '@/shared/errors';
import { amazonFr, loadFixture, ORDER_URL } from './fixtures';

/** The number of products of an order page, on the icon of the extension. Fictitious values only. */
const merchant = (id: string) => {
  const found = MERCHANTS.find((m) => m.id === id);
  if (!found) throw new Error(`${id} missing from the registry`);
  return found;
};
const BOULANGER = 'https://www.boulanger.com/account/my-orders/finished/';
const CDISCOUNT =
  'https://clients.cdiscount.com/DisplayOrderTrackingByScopusId/999-0000000-0000001.html';

describe('what is counted', () => {
  it('counts one per line of the summary, not one per unit', () => {
    const { doc, url } = loadFixture('real-order-qty.html');
    const { products } = amazonFr().extract(doc, url);
    expect(productCount(amazonFr(), doc, url)).toBe(products.length);
    expect(products.reduce((n, p) => n + (p.quantity.value ?? 1), 0)).toBeGreaterThan(
      products.length,
    );
  });

  it('counts the products of every order of a list', () => {
    const { doc, url } = loadFixture('real-orders-list.html', BOULANGER, 'boulanger');
    const orders = merchant('boulanger.com').extractOrders?.(doc, url) ?? [];
    const lines = orders.flatMap((o) => o.products).filter((p) => p.name.value !== null);
    expect(orders.length).toBeGreaterThan(1);
    expect(productCount(merchant('boulanger.com'), doc, url)).toBe(lines.length);
  });

  it('counts the products of a Cdiscount order', () => {
    const { doc, url } = loadFixture('real-order-details.html', CDISCOUNT, 'cdiscount');
    const { products } = merchant('cdiscount.com').extract(doc, url);
    expect(products.length).toBeGreaterThan(0);
    expect(productCount(merchant('cdiscount.com'), doc, url)).toBe(products.length);
  });

  it('knows the order pages of Amazon among the pages of the store', () => {
    const isOrder = (href: string) => amazonFr().matchesOrderUrl?.(new URL(href));
    expect(isOrder(ORDER_URL)).toBe(true);
    expect(isOrder('https://www.amazon.fr/dp/B000000000')).toBe(false);
    expect(isOrder('https://www.amazon.fr/')).toBe(false);
    expect(isOrder('https://www.amazon.de/your-orders/order-details')).toBe(false);
  });
});

describe('the injected script counts from the page alone', () => {
  type Listener = (raw: unknown, sender: object, respond: (answer: unknown) => void) => boolean;

  function ask(doc: Document, url: URL, type = 'amazon/count') {
    Reflect.deleteProperty(window, '__homeboxClipper');
    const add = vi.spyOn(fakeBrowser.runtime.onMessage, 'addListener');
    add.mockImplementation(() => undefined);
    vi.stubGlobal('document', doc);
    vi.stubGlobal('location', url);
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    script.main(undefined as never);
    const respond = vi.fn();
    (add.mock.calls[0]?.[0] as unknown as Listener)(
      { type },
      { id: fakeBrowser.runtime.id },
      respond,
    );
    return { respond, request };
  }

  afterEach(() => vi.unstubAllGlobals());

  it('answers at once, without any request', () => {
    const { doc, url } = loadFixture('real-order-multi.html');
    const count = amazonFr().extract(doc, url).products.length;
    const { respond, request } = ask(doc, url);
    expect(count).toBeGreaterThan(1);
    expect(respond).toHaveBeenCalledWith(ok(count));
    expect(request).not.toHaveBeenCalled();
  });

  it('gives the order number of the page at once, without any request (#260)', () => {
    const { doc, url } = loadFixture('real-order-multi.html');
    const number = amazonFr().extract(doc, url).orderNumber.value;
    const { respond, request } = ask(doc, url, 'amazon/numbers');
    expect(number).not.toBeNull();
    expect(respond).toHaveBeenCalledWith(ok([number]));
    expect(request).not.toHaveBeenCalled();
  });

  it('gives the number of every order of a list', () => {
    const { doc, url } = loadFixture('real-orders-list.html', BOULANGER, 'boulanger');
    const orders = merchant('boulanger.com').extractOrders?.(doc, url) ?? [];
    const { respond } = ask(doc, url, 'amazon/numbers');
    expect(orders.length).toBeGreaterThan(1);
    expect(respond).toHaveBeenCalledWith(ok(orders.map((o) => o.orderNumber.value)));
  });

  it('gives null for an order whose number is not on the page', () => {
    const { doc, url } = loadFixture('real-order-multi.html');
    const number = amazonFr().extract(doc, url).orderNumber.value!;
    doc.documentElement.innerHTML = doc.documentElement.innerHTML.replaceAll(number, '');
    const { respond } = ask(doc, url, 'amazon/numbers');
    expect(respond).toHaveBeenCalledWith(ok([null]));
  });

  it('refuses, rather than an empty list, a page that is not an order', () => {
    const doc = new DOMParser().parseFromString('<h1>Fictitious</h1>', 'text/html');
    const { respond } = ask(doc, new URL('https://www.amazon.fr/dp/B000000000'), 'amazon/numbers');
    expect(respond).toHaveBeenCalledWith(fail('NOT_AN_ORDER_PAGE'));
  });

  it('counts nothing on a page that is not an order', () => {
    const doc = new DOMParser().parseFromString('<h1>Fictitious</h1>', 'text/html');
    const { respond } = ask(doc, new URL('https://www.amazon.fr/dp/B000000000'));
    expect(respond).toHaveBeenCalledWith(ok(0));
  });
});

describe('the icon', () => {
  let contains: ReturnType<typeof vi.spyOn>;
  let inject: ReturnType<typeof vi.spyOn>;
  let count: ReturnType<typeof vi.spyOn>;
  let badge: ReturnType<typeof vi.spyOn>;
  let get: ReturnType<typeof vi.spyOn>;
  const shown = (tabId: number, text: string) =>
    expect(badge).toHaveBeenCalledWith({ tabId, text });

  beforeEach(() => {
    fakeBrowser.reset();
    contains = vi.spyOn(fakeBrowser.permissions, 'contains').mockResolvedValue(true as never);
    inject = vi.spyOn(fakeBrowser.scripting, 'executeScript').mockResolvedValue([] as never);
    count = vi.spyOn(fakeBrowser.tabs, 'sendMessage').mockResolvedValue(ok(3) as never);
    badge = vi.spyOn(fakeBrowser.action, 'setBadgeText').mockResolvedValue(undefined as never);
    get = vi.spyOn(fakeBrowser.tabs, 'get').mockResolvedValue({ url: ORDER_URL } as never);
    vi.useFakeTimers();
  });

  afterEach(() => vi.useRealTimers());

  /** The messages that read the page, without those that draw its card. */
  const reads = () =>
    count.mock.calls.filter(
      (args: unknown[]) => (args[1] as { type: string }).type === 'amazon/count',
    );

  /** The whole window of looks, on fake timers. */
  async function run(href = ORDER_URL) {
    const done = updateBadge(7, href);
    await vi.advanceTimersByTimeAsync(5000);
    await done;
  }

  it('shows the number on an order page of an allowed shop', async () => {
    await run();
    expect(contains).toHaveBeenCalledWith({ origins: ['https://www.amazon.fr/*'] });
    shown(7, '3');
  });

  it('never reads a shop that was not allowed', async () => {
    contains.mockResolvedValue(false as never);
    await run();
    expect(inject).not.toHaveBeenCalled();
    shown(7, '');
  });

  it.each([
    'https://www.amazon.fr/dp/B000000000',
    'https://shop.example.com/account/my-orders',
    'https://homebox.example.com/',
  ])('never reads %s', async (href) => {
    get.mockResolvedValue({ url: href } as never);
    await run(href);
    expect(inject).not.toHaveBeenCalled();
    shown(7, '');
  });

  it('looks again while the page is still drawing', async () => {
    count.mockResolvedValueOnce(ok(0) as never).mockResolvedValueOnce(ok(0) as never);
    await run();
    shown(7, '3');
  });

  it('catches up when more rows appear after the first look', async () => {
    count.mockResolvedValueOnce(ok(1) as never);
    await run();
    expect(badge).toHaveBeenLastCalledWith({ tabId: 7, text: '3' });
  });

  it('keeps the number when a later look fails', async () => {
    count.mockResolvedValueOnce(ok(3) as never).mockRejectedValue(new Error('no receiver'));
    await run();
    expect(badge).toHaveBeenLastCalledWith({ tabId: 7, text: '3' });
  });

  it('stops reading and writes no number once the access is taken back', async () => {
    let granted = true;
    contains.mockImplementation((async () => granted) as never);
    // Taken back while the first look is in flight.
    count.mockImplementation((async () => {
      granted = false;
      return ok(3);
    }) as never);
    await run();
    expect(reads()).toHaveLength(1);
    expect(badge).not.toHaveBeenCalledWith({ tabId: 7, text: '3' });
    shown(7, '');
  });

  it('gives up after three looks and shows nothing', async () => {
    count.mockResolvedValue(ok(0) as never);
    await run();
    expect(reads()).toHaveLength(3);
    shown(7, '');
  });

  it('shows nothing when the page cannot be read', async () => {
    inject.mockRejectedValue(new Error('no access'));
    await run();
    shown(7, '');
  });

  it('writes nothing for a page the tab has left', async () => {
    get.mockResolvedValue({ url: 'https://www.amazon.fr/' } as never);
    await run();
    expect(badge).not.toHaveBeenCalled();
  });

  it('shows nothing when the script does not answer', async () => {
    count.mockRejectedValue(new Error('no receiver'));
    await run();
    shown(7, '');
  });

  it('writes nothing for a tab closed while its page was read', async () => {
    get.mockRejectedValue(new Error('No tab with id: 7'));
    await run();
    expect(badge).not.toHaveBeenCalled();
  });

  describe('when it is updated', () => {
    type Updated = (tabId: number, change: object, tab: object) => void;

    function start() {
      const listen = (event: { addListener: unknown }) =>
        vi
          .spyOn(event as { addListener: (l: unknown) => void }, 'addListener')
          .mockImplementation(() => {});
      const updated = listen(fakeBrowser.tabs.onUpdated);
      const added = listen(fakeBrowser.permissions.onAdded);
      const removed = listen(fakeBrowser.permissions.onRemoved);
      registerBadge();
      const first = <T>(spy: ReturnType<typeof listen>) => spy.mock.calls[0]?.[0] as unknown as T;
      return {
        updated: first<Updated>(updated),
        added: first<() => void>(added),
        removed: first<() => void>(removed),
      };
    }

    it.each([
      ['a loaded page', { status: 'complete' }],
      ['an address changed without a reload', { url: ORDER_URL }],
    ])('reads %s', async (_, change) => {
      start().updated(7, change, { url: ORDER_URL, status: 'complete' });
      await vi.waitFor(() => shown(7, '3'));
    });

    it.each([
      ['a page still loading', { status: 'loading' }, { url: ORDER_URL, status: 'loading' }],
      ['a tab whose address is hidden', { status: 'complete' }, { status: 'complete' }],
    ])('ignores %s', (_, change, tab) => {
      start().updated(7, change, tab);
      expect(contains).not.toHaveBeenCalled();
    });

    it('counts the open order pages as soon as a shop is allowed, and clears when not', async () => {
      vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue([
        { id: 7, url: ORDER_URL },
        { id: 8 },
        // A tab the browser gives no identifier has no icon of its own.
        { url: ORDER_URL },
      ] as never);
      const { added, removed } = start();
      added();
      await vi.waitFor(() => shown(7, '3'));
      shown(8, '');
      expect(badge).not.toHaveBeenCalledWith(expect.objectContaining({ tabId: undefined }));
      contains.mockResolvedValue(false as never);
      removed();
      await vi.waitFor(() => shown(7, ''));
    });
  });
});
