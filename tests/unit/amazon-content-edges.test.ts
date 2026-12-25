import { AMAZON_STORES } from '@/content/merchants/amazon/stores';
import script from '@/entrypoints/amazon.content';
import { browser } from '@/platform';
import { fail } from '@/shared/errors';
import { loadFixture, ORDER_URL } from './fixtures';

/** The injected script: who may talk to it, and which origin its downloads are bound to (FR-008). */
const AMAZON_FR = new URL(ORDER_URL).origin;
const SHOP = 'https://www.boutique.example.com';
const PDF = '%PDF-1.7\n1 0 obj\n';
const INVOICE = `${AMAZON_FR}/documents/download/x/invoice.pdf`;

interface Sender {
  id?: string;
  tab?: { id: number };
}
type Listener = (raw: unknown, sender: Sender, respond: (answer: unknown) => void) => boolean;

const extension = (): Sender => ({ id: browser.runtime.id });
const download = (url: string) => ({ type: 'amazon/download', url });

const fetchMock = vi.fn(async (url: string) =>
  url.endsWith('.pdf')
    ? new Response(PDF, { headers: { 'Content-Type': 'application/pdf' } })
    : new Response('', { status: 404 }),
);

/** Injects the script in a tab showing `doc` at `url`; gives back the listeners it registered. */
function inject(url: string, doc: Document = document) {
  const add = vi
    .spyOn(browser.runtime.onMessage, 'addListener')
    .mockImplementation(() => undefined);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('location', new URL(url));
  script.main(undefined as never);
  return add.mock.calls.map(([listener]) => listener as unknown as Listener);
}

function listenerAt(url: string, doc?: Document): Listener {
  const [listener] = inject(url, doc);
  if (!listener) throw new Error('no listener registered');
  return listener;
}

beforeEach(() => {
  Reflect.deleteProperty(window, '__homeboxClipper');
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockClear();
});

afterEach(() => vi.unstubAllGlobals());

describe('amazon.content: declaration and injection', () => {
  it('is registered at run time for the store origins only', () => {
    expect(script.registration).toBe('runtime');
    expect(script.matches).toEqual(AMAZON_STORES.map((s) => `${s.origin}/*`));
  });

  it('two injections in the same tab register one listener', () => {
    inject(ORDER_URL);
    // The spy is the same: it holds the registrations of both injections.
    expect(inject(ORDER_URL)).toHaveLength(1);
  });
});

describe('amazon.content: only the extension pages are listened to', () => {
  it('answers a download asked by the extension', async () => {
    const respond = vi.fn();
    expect(listenerAt(ORDER_URL)(download(INVOICE), extension(), respond)).toBe(true);
    await vi.waitFor(() => expect(respond).toHaveBeenCalled());
    expect(respond).toHaveBeenCalledWith({
      ok: true,
      value: { base64: btoa(PDF), size: PDF.length, contentType: 'application/pdf' },
    });
    expect(fetchMock).toHaveBeenCalledWith(INVOICE, { credentials: 'include', redirect: 'follow' });
  });

  it.each([
    ['another extension', () => ({ id: 'another-extension' }), download(INVOICE)],
    ['a sender without id', () => ({}), download(INVOICE)],
    [
      'a content script (tab sender)',
      () => ({ ...extension(), tab: { id: 1 } }),
      download(INVOICE),
    ],
    ['an unknown message', extension, { type: 'amazon/other', url: INVOICE }],
    ['a download without address', extension, { type: 'amazon/download' }],
    ['a message for the service worker', extension, { type: 'session/lock' }],
  ])('ignores %s: no answer, no request', (_what, sender, message) => {
    const respond = vi.fn();
    expect(listenerAt(ORDER_URL)(message, sender(), respond)).toBe(false);
    expect(respond).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('amazon.content: amazon/extract', () => {
  it('answers the order of the page', async () => {
    const { doc } = loadFixture('order-single-item-invoice.html');
    const respond = vi.fn();
    expect(listenerAt(ORDER_URL, doc)({ type: 'amazon/extract' }, extension(), respond)).toBe(true);
    await vi.waitFor(() => expect(respond).toHaveBeenCalled());
    expect(respond.mock.calls[0]?.[0]).toMatchObject({
      ok: true,
      value: { source: 'amazon.fr', orderNumber: { value: '999-0000000-0000001' } },
    });
  });

  it('a page that is not an order is refused at once', () => {
    const { doc, url } = loadFixture('not-an-order.html', `${AMAZON_FR}/gp/help`);
    const respond = vi.fn();
    expect(listenerAt(url.href, doc)({ type: 'amazon/extract' }, extension(), respond)).toBe(false);
    expect(respond).toHaveBeenCalledWith(fail('NOT_AN_ORDER_PAGE'));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('amazon.content: downloads stay on the exact origin of the tab', () => {
  it.each([
    ['another store', AMAZON_FR, 'https://www.amazon.de/documents/download/x/invoice.pdf'],
    ['another host from a store', AMAZON_FR, `${SHOP}/invoice.pdf`],
    ['another host from a shop', `${SHOP}/orders/1`, INVOICE],
    ['a sub-domain of the shop', `${SHOP}/orders/1`, 'https://cdn.boutique.example.com/i.pdf'],
  ])('%s is refused without a request', async (_what, tab, url) => {
    const respond = vi.fn();
    expect(listenerAt(tab)(download(url), extension(), respond)).toBe(true);
    await vi.waitFor(() => expect(respond).toHaveBeenCalled());
    expect(respond).toHaveBeenCalledWith(fail('DOWNLOAD_REFUSED'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a shop without a module downloads from its own origin', async () => {
    const respond = vi.fn();
    listenerAt(`${SHOP}/orders/1`)(download(`${SHOP}/invoice.pdf`), extension(), respond);
    await vi.waitFor(() => expect(respond).toHaveBeenCalled());
    expect(respond.mock.calls[0]?.[0]).toMatchObject({ ok: true, value: { size: PDF.length } });
  });

  it.each([
    [{ type: 'amazon/extract' }, 'NOT_AN_ORDER_PAGE'],
    [download('http://localhost/invoice.pdf'), 'DOWNLOAD_REFUSED'],
  ] as const)('on a page that is not https, %j is refused', (message, code) => {
    const respond = vi.fn();
    expect(listenerAt('http://localhost/orders/1')(message, extension(), respond)).toBe(false);
    expect(respond).toHaveBeenCalledWith(fail(code));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
