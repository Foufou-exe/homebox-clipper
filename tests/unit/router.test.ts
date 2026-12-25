import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { dispatch, register, startRouter } from '@/background/router';
import { isExtensionPage, setUiActivityHook } from '@/background/router';
import { randomUUID } from 'node:crypto';

const NEXT_PASS = randomUUID(); // ADAPTED (#165)
const PASSPHRASE_VALUE = randomUUID(); // ADAPTED (#165)

const BASE = 'chrome-extension://abcdefghijklmnop/';

describe('router — message origin', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.spyOn(fakeBrowser.runtime, 'getURL').mockImplementation(
      (path: string) => BASE + path.replace(/^\//, ''),
    );
    register('config/get', async () => ({ configured: false }));
  });

  const id = () => fakeBrowser.runtime.id;

  it('accepts the popup (no tab)', async () => {
    expect(await dispatch({ type: 'config/get' }, { id: id(), url: `${BASE}popup.html` })).toEqual({
      configured: false,
    });
  });

  it('accepts the options page opened in a tab', async () => {
    const sender = { id: id(), url: `${BASE}options.html`, tab: { id: 12 } };
    expect(await dispatch({ type: 'config/get' }, sender)).toEqual({ configured: false });
  });

  it('rejects a config/* message coming from the script injected on amazon.fr', async () => {
    const sender = {
      id: id(),
      url: 'https://www.amazon.fr/your-orders/order-details',
      tab: { id: 12 },
    };
    expect(await dispatch({ type: 'config/get' }, sender)).toEqual({
      ok: false,
      error: 'BAD_MESSAGE',
    });
  });

  it('rejects a sender without a URL', async () => {
    expect(await dispatch({ type: 'config/get' }, { id: id() })).toEqual({
      ok: false,
      error: 'BAD_MESSAGE',
    });
  });

  it('rejects another extension', async () => {
    expect(
      await dispatch({ type: 'config/get' }, { id: 'autre', url: `${BASE}popup.html` }),
    ).toEqual({
      ok: false,
      error: 'BAD_MESSAGE',
    });
  });

  // ADAPTED (016, T079): config/save is withdrawn; instance/update is the same message per instance.
  it('rejects a malformed message', async () => {
    expect(
      await dispatch(
        { type: 'instance/update', instanceId: 'inst-1', baseUrl: 1 },
        { id: id(), url: `${BASE}options.html` },
      ),
    ).toEqual({
      ok: false,
      error: 'BAD_MESSAGE',
    });
  });

  describe('import/start: shape of drafts[].photo (T043)', () => {
    const sender = () => ({ id: id(), url: `${BASE}popup.html` });
    // ADAPTED (016): import/start names its target instance (shape only).
    const start = (photo: unknown) => ({
      type: 'import/start',
      instanceId: 'inst-a',
      tabId: 1,
      manualFiles: [],
      drafts: [{ name: 'x', documents: [], photo }],
    });

    beforeEach(() => register('import/start', async () => ({ ok: true, value: [] })));

    it.each([
      ['null', null],
      ['absente', undefined],
      [
        'well-formed',
        {
          url: 'https://m.media-amazon.com/images/I/x.jpg',
          merchantId: 'amazon.fr',
          include: true,
        },
      ],
    ])('accepts a photo: %s', async (_label, photo) => {
      expect(await dispatch(start(photo), sender())).toEqual({ ok: true, value: [] });
    });

    it.each([
      ['missing url', { merchantId: 'amazon.fr', include: true }],
      ['non-string url', { url: 3, merchantId: 'amazon.fr', include: true }],
      ['merchantId absent', { url: 'https://x', include: true }],
      ['non-boolean include', { url: 'https://x', merchantId: 'amazon.fr', include: 'oui' }],
      ['string instead of an object', 'https://x'],
    ])('rejects a malformed photo: %s', async (_label, photo) => {
      expect(await dispatch(start(photo), sender())).toEqual({ ok: false, error: 'BAD_MESSAGE' });
    });

    it('rejects a draft that is not an object', async () => {
      // ADAPTED (016): with the target instance, so that only the draft is refused.
      expect(
        await dispatch(
          { type: 'import/start', instanceId: 'inst-a', tabId: 1, manualFiles: [], drafts: [42] },
          sender(),
        ),
      ).toEqual({
        ok: false,
        error: 'BAD_MESSAGE',
      });
    });
  });
  describe('emplacements (US2)', () => {
    const sender = () => ({ id: id(), url: `${BASE}popup.html` });
    const web = () => ({
      id: id(),
      url: 'https://www.amazon.fr/your-orders/order-details',
      tab: { id: 12 },
    });
    const good = { id: 'l1', path: ['Maison', 'Garage'] };

    beforeEach(() => {
      register('location/list', async () => ({
        ok: true,
        value: { locations: [], lastUsedId: null },
      }));
      register('import/start', async () => ({ ok: true, value: [] }));
      register('import/retry', async () => ({ ok: true, value: {} as never }));
    });

    // ADAPTED (016): location/list names its target instance (shape only).
    it('location/list from the popup: accepted', async () => {
      expect(await dispatch({ type: 'location/list', instanceId: 'inst-a' }, sender())).toEqual({
        ok: true,
        value: { locations: [], lastUsedId: null },
      });
    });

    it('location/list from an injected script: BAD_MESSAGE (scenario 25, principle I)', async () => {
      expect(await dispatch({ type: 'location/list', instanceId: 'inst-a' }, web())).toEqual({
        ok: false,
        error: 'BAD_MESSAGE',
      });
    });

    // ADAPTED (016): import/start names its target instance (shape only).
    const start = (extra: Record<string, unknown>) => ({
      type: 'import/start',
      instanceId: 'inst-a',
      tabId: 1,
      manualFiles: [],
      drafts: [],
      ...extra,
    });

    it.each([undefined, null, 'loc-1'])(
      'import/start accepts orderLocationId = %s',
      async (orderLocationId) => {
        expect(await dispatch(start({ orderLocationId }), sender())).toEqual({
          ok: true,
          value: [],
        });
      },
    );

    it.each([3, {}, ['x'], true])(
      'import/start rejects orderLocationId = %j',
      async (orderLocationId) => {
        expect(await dispatch(start({ orderLocationId }), sender())).toEqual({
          ok: false,
          error: 'BAD_MESSAGE',
        });
      },
    );

    it('import/start rejects a malformed drafts[].location and accepts a well-formed choice or null', async () => {
      const withLoc = (location: unknown) =>
        start({ drafts: [{ name: 'x', documents: [], location }] });
      expect(await dispatch(withLoc(good), sender())).toEqual({ ok: true, value: [] });
      expect(await dispatch(withLoc(null), sender())).toEqual({ ok: true, value: [] });
      for (const bad of [
        'l1',
        { id: 3, path: [] },
        { id: 'l1' },
        { id: 'l1', path: 'Maison' },
        { id: 'l1', path: [1] },
      ]) {
        expect(await dispatch(withLoc(bad), sender()), JSON.stringify(bad)).toEqual({
          ok: false,
          error: 'BAD_MESSAGE',
        });
      }
    });

    const retry = (extra: Record<string, unknown>) => ({
      type: 'import/retry',
      pendingId: 'p1',
      ...extra,
    });

    it.each([undefined, null, good])('import/retry accepts location = %j', async (location) => {
      expect(await dispatch(retry({ location }), sender())).toMatchObject({ ok: true });
    });

    it.each(['l1', 3, {}, { id: 3, path: [] }, { id: 'l1', path: 'Maison' }])(
      'import/retry rejects location = %j',
      async (location) => {
        expect(await dispatch(retry({ location }), sender())).toEqual({
          ok: false,
          error: 'BAD_MESSAGE',
        });
      },
    );
  });
});

describe('router — runtime.onMessage listener (contracts/runtime-messages.md)', () => {
  type Listener = (
    raw: unknown,
    sender: unknown,
    sendResponse: (r: unknown) => void,
  ) => boolean | undefined;
  let listener: Listener;
  const handler = vi.fn(async () => ({ configured: false }));

  beforeEach(() => {
    fakeBrowser.reset();
    handler.mockClear();
    vi.spyOn(fakeBrowser.runtime, 'getURL').mockImplementation(
      (path: string) => BASE + path.replace(/^\//, ''),
    );
    const add = vi.spyOn(fakeBrowser.runtime.onMessage, 'addListener');
    register('config/get', handler);
    startRouter();
    listener = add.mock.calls[0]![0] as unknown as Listener;
  });

  const call = async (raw: unknown, sender: unknown) => {
    const sendResponse = vi.fn();
    const keepOpen = listener(raw, sender, sendResponse);
    await vi.waitFor(() => expect(sendResponse).toHaveBeenCalled());
    return { keepOpen, response: sendResponse.mock.calls[0]![0] };
  };

  it('a malformed message gets BAD_MESSAGE, without running a handler', async () => {
    const ok = { id: fakeBrowser.runtime.id, url: `${BASE}popup.html` };
    // ADAPTED (016, T079): config/save is withdrawn; instance/update is the same message per instance.
    for (const raw of [
      { type: 'instance/update', instanceId: 'inst-1', baseUrl: 1 },
      { nimporte: 'quoi' },
      'texte',
      null,
    ]) {
      const r = await call(raw, ok);
      expect(r.keepOpen).toBe(false);
      expect(r.response).toEqual({ ok: false, error: 'BAD_MESSAGE' });
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it('a well-formed message coming from the injected script is still rejected', async () => {
    const r = await call(
      { type: 'config/get' },
      { id: fakeBrowser.runtime.id, url: 'https://www.amazon.fr/x', tab: { id: 1 } },
    );
    expect(r.response).toEqual({ ok: false, error: 'BAD_MESSAGE' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('a valid message from the extension page reaches the handler', async () => {
    const r = await call(
      { type: 'config/get' },
      { id: fakeBrowser.runtime.id, url: `${BASE}popup.html` },
    );
    expect(r.response).toEqual({ configured: false });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('router — history/* reserved to extension pages (012, T013)', () => {
  const MESSAGES = [
    { type: 'history/list' },
    { type: 'history/delete', id: 'a' },
    { type: 'history/clear' },
    { type: 'history/set-enabled', enabled: false },
  ] as const;
  const handler = vi.fn(async () => ({ ok: true, value: undefined }));
  const id = () => fakeBrowser.runtime.id;

  beforeEach(() => {
    fakeBrowser.reset();
    handler.mockClear();
    vi.spyOn(fakeBrowser.runtime, 'getURL').mockImplementation(
      (path: string) => BASE + path.replace(/^\//, ''),
    );
    for (const m of MESSAGES) register(m.type, handler as never);
  });

  it.each(MESSAGES)(
    '$type forged by the script injected on amazon.fr: BAD_MESSAGE, handler not called',
    async (msg) => {
      const sender = {
        id: id(),
        url: 'https://www.amazon.fr/your-orders/order-details',
        tab: { id: 12 },
      };
      expect(await dispatch(msg, sender)).toEqual({ ok: false, error: 'BAD_MESSAGE' });
      expect(handler).not.toHaveBeenCalled();
    },
  );

  it.each(MESSAGES)('$type accepted from the popup and from the options page', async (msg) => {
    expect(await dispatch(msg, { id: id(), url: `${BASE}popup.html` })).toEqual({
      ok: true,
      value: undefined,
    });
    expect(await dispatch(msg, { id: id(), url: `${BASE}options.html`, tab: { id: 3 } })).toEqual({
      ok: true,
      value: undefined,
    });
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("source: 'history/' is in UI_ONLY_PREFIXES", () => {
    const source = readFileSync(resolve(__dirname, '../../src/background/router.ts'), 'utf8');
    const line = source.match(/UI_ONLY_PREFIXES = \[[^\]]*\]/)?.[0];
    expect(line).toContain("'history/'");
  });

  it.each([
    [{ type: 'history/delete' }],
    [{ type: 'history/delete', id: 3 }],
    [{ type: 'history/set-enabled' }],
    [{ type: 'history/set-enabled', enabled: 'false' }],
  ])('validators: %j is refused', async (msg) => {
    expect(await dispatch(msg, { id: id(), url: `${BASE}popup.html` })).toEqual({
      ok: false,
      error: 'BAD_MESSAGE',
    });
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('router — session/* and update/* reserved to extension pages, activity hook (013, T009)', () => {
  const MESSAGES = [
    { type: 'session/open' },
    { type: 'session/get-policy' },
    { type: 'session/set-policy', policy: 'idle-1h' },
    { type: 'update/state' },
    { type: 'update/dismiss', version: '0.4.0' },
    { type: 'update/apply' },
  ] as const;
  const order: string[] = [];
  const handler = vi.fn(async () => {
    order.push('handler');
    return { ok: true, value: undefined };
  });
  const hook = vi.fn(async () => {
    order.push('hook');
  });
  const id = () => fakeBrowser.runtime.id;
  const web = () => ({
    id: id(),
    url: 'https://www.amazon.fr/your-orders/order-details',
    tab: { id: 12 },
  });
  const page = () => ({ id: id(), url: `${BASE}popup.html` });

  beforeEach(() => {
    fakeBrowser.reset();
    order.length = 0;
    vi.spyOn(fakeBrowser.runtime, 'getURL').mockImplementation(
      (path: string) => BASE + path.replace(/^\//, ''),
    );
    handler.mockImplementation(async () => {
      order.push('handler');
      return { ok: true, value: undefined };
    });
    hook.mockImplementation(async () => {
      order.push('hook');
    });
    for (const m of MESSAGES) register(m.type, handler as never);
    register('config/get', handler as never);
    setUiActivityHook(hook);
  });

  afterEach(() => setUiActivityHook(null));

  it.each(MESSAGES)(
    '$type forged by the script injected on amazon.fr: BAD_MESSAGE, neither handler nor hook (M-1)',
    async (msg) => {
      expect(await dispatch(msg, web())).toEqual({ ok: false, error: 'BAD_MESSAGE' });
      expect(handler).not.toHaveBeenCalled();
      expect(hook).not.toHaveBeenCalled();
    },
  );

  // ADAPTED (spec 014, T009 a): 'tag/' added last; only expectation of this file that changes.
  // ADAPTED (016, T051): 'instance/' added last (instance management, extension pages only).
  // ADAPTED (018): 'template/' added last (HomeBox item templates, extension pages only).
  // ADAPTED (019): 'order-fields/' added last (order fields as HomeBox custom fields, extension pages only).
  it("source: UI_ONLY_PREFIXES is exactly the expected list, with 'update/', 'tag/', 'instance/', 'template/' and 'order-fields/'", () => {
    const source = readFileSync(resolve(__dirname, '../../src/background/router.ts'), 'utf8');
    const line = source.match(/UI_ONLY_PREFIXES = \[[^\]]*\]/)![0];
    const list = [...line.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    // ADAPTED (023): 'entity-type/' is reserved to extension pages too.
    // ADAPTED (025): 'order-link/' added last (order page link setting, extension pages only).
    expect(list).toEqual([
      'config/',
      'session/',
      'detect/',
      'duplicate/',
      'import/',
      'location/',
      'entity-type/',
      'history/',
      'update/',
      'tag/',
      'instance/',
      'template/',
      'order-fields/',
      'order-link/',
    ]);
  });

  it.each(MESSAGES)(
    '$type from an extension page: the hook runs before the handler',
    async (msg) => {
      expect(await dispatch(msg, page())).toEqual({ ok: true, value: undefined });
      expect(order).toEqual(['hook', 'handler']);
    },
  );

  it('a message accepted from the injected script (no reserved prefix) reaches its handler without calling the hook', async () => {
    register('amazon/download', handler as never);
    expect(
      await dispatch({ type: 'amazon/download', url: 'https://www.amazon.fr/x.pdf' }, web()),
    ).toEqual({
      ok: true,
      value: undefined,
    });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(hook).not.toHaveBeenCalled();
  });

  it('a message from a content script (merchant tab) does not call the hook', async () => {
    register('amazon/extract', handler as never);
    await dispatch({ type: 'amazon/extract' }, web());
    expect(hook).not.toHaveBeenCalled();
  });

  it('a malformed message from a page does not call the hook', async () => {
    expect(await dispatch({ type: 'session/set-policy', policy: 'never' }, page())).toEqual({
      ok: false,
      error: 'BAD_MESSAGE',
    });
    expect(hook).not.toHaveBeenCalled();
  });

  it('a hook that throws is logged by code, without data, and the handler still runs', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    hook.mockImplementation(async () => {
      throw new Error('secret hb_xxxxxxxx');
    });
    expect(await dispatch({ type: 'config/get' }, page())).toEqual({ ok: true, value: undefined });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('hb_xxxxxxxx');
    const meta = warn.mock.calls[0]![1] as Record<string, unknown>;
    expect(Object.keys(meta)).toEqual(['endpoint']);
  });

  it('isExtensionPage is exported', () => {
    expect(isExtensionPage({ url: `${BASE}popup.html` })).toBe(true);
    expect(isExtensionPage({ url: 'https://www.amazon.fr/x' })).toBe(false);
    expect(isExtensionPage({})).toBe(false);
  });
});

describe('router — tag/list is reserved to extension pages (014, T009 b)', () => {
  const handler = vi.fn(async () => ({ ok: true, value: { tags: [] } }));
  const id = () => fakeBrowser.runtime.id;

  beforeEach(() => {
    fakeBrowser.reset();
    handler.mockClear();
    vi.spyOn(fakeBrowser.runtime, 'getURL').mockImplementation(
      (path: string) => BASE + path.replace(/^\//, ''),
    );
    register('tag/list', handler as never);
  });

  it('from the script injected on amazon.fr: BAD_MESSAGE and the handler is not called', async () => {
    const web = {
      id: id(),
      url: 'https://www.amazon.fr/your-orders/order-details',
      tab: { id: 12 },
    };
    // ADAPTED (016): a valid tag/list (with its target instance), refused for its sender only.
    expect(await dispatch({ type: 'tag/list', instanceId: 'inst-a' }, web)).toEqual({
      ok: false,
      error: 'BAD_MESSAGE',
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it('from an extension page: reaches the handler', async () => {
    // ADAPTED (016): tag/list names its target instance (shape only).
    expect(
      await dispatch(
        { type: 'tag/list', instanceId: 'inst-a' },
        { id: id(), url: `${BASE}popup.html` },
      ),
    ).toEqual({ ok: true, value: { tags: [] } });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('router — instance/* and session/change-passphrase are reserved to extension pages (016, T051)', () => {
  const handler = vi.fn(async () => ({ ok: true, value: undefined }));
  const id = () => fakeBrowser.runtime.id;
  const MESSAGES = [
    {
      type: 'instance/add',
      baseUrl: 'https://inventaire.example.org',
      apiKey: 'hb_bbbbbbbb',
      name: '',
      passphrase: PASSPHRASE_VALUE,
      newPassphrase: false,
    },
    {
      type: 'instance/update',
      instanceId: 'inst-b',
      baseUrl: 'https://inventaire.example.org',
      apiKey: '',
      passphrase: PASSPHRASE_VALUE,
      newPassphrase: false,
    },
    { type: 'instance/rename', instanceId: 'inst-b', name: 'Atelier' },
    { type: 'instance/test', instanceId: 'inst-b' },
    { type: 'instance/delete', instanceId: 'inst-b' },
    { type: 'session/change-passphrase', current: PASSPHRASE_VALUE, next: NEXT_PASS },
  ] as const;

  beforeEach(() => {
    fakeBrowser.reset();
    handler.mockClear();
    vi.spyOn(fakeBrowser.runtime, 'getURL').mockImplementation(
      (path: string) => BASE + path.replace(/^\//, ''),
    );
    for (const m of MESSAGES) register(m.type, handler as never);
  });

  it.each(MESSAGES)(
    '$type from the script injected on amazon.fr: BAD_MESSAGE and the handler is not called',
    async (msg) => {
      const web = {
        id: id(),
        url: 'https://www.amazon.fr/your-orders/order-details',
        tab: { id: 12 },
      };
      expect(await dispatch(msg, web)).toEqual({ ok: false, error: 'BAD_MESSAGE' });
      expect(await dispatch(msg, { id: id() })).toEqual({ ok: false, error: 'BAD_MESSAGE' });
      expect(handler).not.toHaveBeenCalled();
    },
  );

  it.each(MESSAGES)('$type from the options page: reaches the handler', async (msg) => {
    expect(await dispatch(msg, { id: id(), url: `${BASE}options.html` })).toEqual({
      ok: true,
      value: undefined,
    });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('router — template/* reserved to extension pages (018, Q-U2, T012)', () => {
  const handler = vi.fn(async () => ({
    ok: true,
    value: { templates: [], defaultTemplate: null, defaultState: 'none' },
  }));
  const id = () => fakeBrowser.runtime.id;

  beforeEach(() => {
    fakeBrowser.reset();
    handler.mockClear();
    vi.spyOn(fakeBrowser.runtime, 'getURL').mockImplementation(
      (path: string) => BASE + path.replace(/^\//, ''),
    );
    register('template/list', handler as never);
  });

  it('template/list from a script injected in a web page: BAD_MESSAGE, handler not called', async () => {
    const sender = {
      id: id(),
      url: 'https://www.amazon.fr/your-orders/order-details',
      tab: { id: 12 },
    };
    expect(await dispatch({ type: 'template/list', instanceId: 'inst-a' }, sender)).toEqual({
      ok: false,
      error: 'BAD_MESSAGE',
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it('template/list from an extension page: accepted', async () => {
    expect(
      await dispatch(
        { type: 'template/list', instanceId: 'inst-a' },
        { id: id(), url: `${BASE}popup.html` },
      ),
    ).toEqual({
      ok: true,
      value: { templates: [], defaultTemplate: null, defaultState: 'none' },
    });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('router — order-fields/* reserved to extension pages (019, Q-U2, T011)', () => {
  const settings = {
    enabled: false,
    names: { orderNumber: 'Order number', merchant: 'Merchant', orderUrl: 'Order URL' },
  };
  const handler = vi.fn(async () => ({ ok: true, value: { settings } }));
  const id = () => fakeBrowser.runtime.id;

  beforeEach(() => {
    fakeBrowser.reset();
    handler.mockClear();
    vi.spyOn(fakeBrowser.runtime, 'getURL').mockImplementation(
      (path: string) => BASE + path.replace(/^\//, ''),
    );
    register('order-fields/get', handler as never);
  });

  it('order-fields/get from a script injected in a web page: BAD_MESSAGE, handler not called', async () => {
    const sender = {
      id: id(),
      url: 'https://www.amazon.fr/your-orders/order-details',
      tab: { id: 12 },
    };
    expect(await dispatch({ type: 'order-fields/get', instanceId: 'inst-a' }, sender)).toEqual({
      ok: false,
      error: 'BAD_MESSAGE',
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it('order-fields/get from an extension page: accepted', async () => {
    expect(
      await dispatch(
        { type: 'order-fields/get', instanceId: 'inst-a' },
        { id: id(), url: `${BASE}options.html` },
      ),
    ).toEqual({
      ok: true,
      value: { settings },
    });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('router — message without a registered handler', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.spyOn(fakeBrowser.runtime, 'getURL').mockImplementation(
      (path: string) => BASE + path.replace(/^\//, ''),
    );
  });

  const UNHANDLED = { type: 'duplicate/check', instanceId: 'inst-a', orderNumber: '', name: 'x' };
  const sender = () => ({ id: fakeBrowser.runtime.id, url: `${BASE}popup.html` });

  it('dispatch gives no answer', async () => {
    expect(await dispatch(UNHANDLED, sender())).toBeUndefined();
  });

  it('the listener leaves the message to the other listeners, without answering', () => {
    const add = vi.spyOn(fakeBrowser.runtime.onMessage, 'addListener');
    startRouter();
    const listener = add.mock.calls[0]![0] as unknown as (
      raw: unknown,
      sender: unknown,
      sendResponse: (r: unknown) => void,
    ) => boolean;
    const sendResponse = vi.fn();
    expect(listener(UNHANDLED, sender(), sendResponse)).toBe(false);
    expect(sendResponse).not.toHaveBeenCalled();
  });
});
