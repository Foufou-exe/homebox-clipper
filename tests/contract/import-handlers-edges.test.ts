import { fakeBrowser } from 'wxt/testing/fake-browser';
import { configStore } from '@/background/config/config-store';
import { activeImports, registerImportHandlers } from '@/background/import/handlers';
import { historyStore } from '@/background/history/history-store';
import { pendingStore } from '@/background/import/pending-store';
import { lastEntityType } from '@/background/entity-types/last-entity-type';
import { dispatch } from '@/background/router';
import { fail, ok } from '@/shared/errors';
import type { PendingImport, TemplateChoice } from '@/shared/types';
import { draft } from './orchestrator-harness';
import { A, B, buildStore, seedStore } from '../unit/instances-fixture';

const EXT = 'chrome-extension://abcdefghijklmnop/';
const call = (msg: unknown) =>
  dispatch(msg, { id: fakeBrowser.runtime.id, url: `${EXT}popup.html` });
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const CREDS = ok({ id: 'inst-a', baseUrl: 'https://homebox.example.com', apiKey: 'hb_xxxxxxxx' });

const pendingOf = (over: Partial<PendingImport> = {}): PendingImport => ({
  id: 'r1',
  tabId: 5,
  pageUrl: null,
  draft: draft({ documents: [] }),
  entityId: null,
  steps: { create: 'failed', update: 'pending', attachments: {}, photo: 'unavailable' },
  photoError: null,
  photoAttempted: false,
  status: 'failed',
  error: 'CREATE_FAILED',
  ...over,
});

const TEMPLATE = {
  id: 'tpl-1',
  name: 'Livre',
  fingerprint: 'fp',
  insured: false,
  manufacturer: '',
  modelNumber: '',
  fields: [],
} as TemplateChoice;

describe('import handlers: refusals and edge cases', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.spyOn(fakeBrowser.runtime, 'getURL').mockImplementation(
      (p: string) => EXT + p.replace(/^\//, ''),
    );
    activeImports.clear();
    registerImportHandlers();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('import/start: credentials refused → the error is returned as is, nothing stays active', async () => {
    vi.spyOn(configStore, 'getCredentials').mockResolvedValue(fail('NOT_CONFIGURED'));
    const res = await call({
      type: 'import/start',
      instanceId: 'inst-a',
      tabId: 5,
      manualFiles: [],
      drafts: [draft()],
    });
    expect(res).toEqual({ ok: false, error: 'NOT_CONFIGURED' });
    expect(activeImports.size).toBe(0);
  });

  it('import/start: a batch with a template and no location is refused (BAD_MESSAGE) before any request', async () => {
    vi.spyOn(configStore, 'getCredentials').mockResolvedValue(CREDS);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = await call({
      type: 'import/start',
      instanceId: 'inst-a',
      tabId: 5,
      manualFiles: [],
      drafts: [draft({ documents: [], template: TEMPLATE })],
    });
    expect(res).toEqual({ ok: false, error: 'BAD_MESSAGE' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['the tab script cannot be injected', false],
    ['the tab no longer answers (reloaded or closed)', true],
  ])(
    'import/start: detected document, %s → DOWNLOAD_REFUSED, the item is kept as partial',
    async (_l, injected) => {
      vi.spyOn(configStore, 'getCredentials').mockResolvedValue(CREDS);
      vi.spyOn(fakeBrowser.scripting, 'executeScript').mockImplementation(async () => {
        if (!injected) throw new Error('no access');
        return [];
      });
      vi.spyOn(fakeBrowser.tabs, 'sendMessage').mockRejectedValue(new Error('gone'));
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => reply(201, { id: 'e1', name: 'x' })),
      );
      const res = (await call({
        type: 'import/start',
        instanceId: 'inst-a',
        tabId: 5,
        manualFiles: [],
        drafts: [draft()],
      })) as {
        ok: boolean;
        value: PendingImport[];
      };
      expect(res.ok).toBe(true);
      expect(res.value[0]).toMatchObject({
        status: 'partial',
        error: 'DOWNLOAD_REFUSED',
        instanceId: 'inst-a',
      });
    },
  );

  it('import/retry: a second call on an identifier active but unknown to the store → BAD_MESSAGE', async () => {
    activeImports.add('ghost');
    expect(await call({ type: 'import/retry', pendingId: 'ghost', manualFiles: [] })).toEqual({
      ok: false,
      error: 'BAD_MESSAGE',
    });
  });

  it('import/retry: a template item without location is refused before any request', async () => {
    await pendingStore.save(
      pendingOf({ instanceId: 'inst-a', draft: draft({ documents: [], template: TEMPLATE }) }),
    );
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(
      await call({ type: 'import/retry', pendingId: 'r1', manualFiles: [], location: null }),
    ).toEqual({
      ok: false,
      error: 'BAD_MESSAGE',
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(activeImports.has('r1')).toBe(false);
  });

  it('import/retry: a state without instance and no instance stored → NOT_CONFIGURED', async () => {
    await pendingStore.save(pendingOf());
    expect(await call({ type: 'import/retry', pendingId: 'r1', manualFiles: [] })).toEqual({
      ok: false,
      error: 'NOT_CONFIGURED',
    });
  });

  it('import/retry: a state without instance among two instances → INSTANCE_NOT_FOUND (no guess)', async () => {
    await seedStore(await buildStore({ instances: [A, B] }));
    await pendingStore.save(pendingOf());
    expect(await call({ type: 'import/retry', pendingId: 'r1', manualFiles: [] })).toEqual({
      ok: false,
      error: 'INSTANCE_NOT_FOUND',
    });
  });

  it('import/retry: credentials of the target refused → error returned, the import is not declared active', async () => {
    await pendingStore.save(pendingOf({ instanceId: 'inst-a' }));
    vi.spyOn(configStore, 'getCredentials').mockResolvedValue(fail('LOCKED'));
    expect(await call({ type: 'import/retry', pendingId: 'r1', manualFiles: [] })).toEqual({
      ok: false,
      error: 'LOCKED',
    });
    expect(activeImports.has('r1')).toBe(false);
  });

  it('import/abandon: an unknown identifier is accepted without error, a known one is purged', async () => {
    expect(await call({ type: 'import/abandon', pendingId: 'nope' })).toEqual({
      ok: true,
      value: undefined,
    });
    await pendingStore.save(pendingOf());
    expect(await call({ type: 'import/abandon', pendingId: 'r1' })).toEqual({
      ok: true,
      value: undefined,
    });
    expect(await pendingStore.get('r1')).toBeNull();
  });

  it('import/complete-preview: an item without a text name gets an empty name', async () => {
    vi.spyOn(configStore, 'getCredentials').mockResolvedValue(CREDS);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply(200, { id: 'e1', quantity: 1, fields: [] })),
    );
    const res = (await call({
      type: 'import/complete-preview',
      instanceId: 'inst-a',
      entityId: 'e1',
      draft: draft({ documents: [] }),
    })) as { ok: boolean; value: { itemName: string; entityId: string } };
    expect(res.ok).toBe(true);
    expect(res.value).toMatchObject({ entityId: 'e1', itemName: '' });
  });

  it('import/pending: an orphaned import is recovered even if the history write fails (no error goes up)', async () => {
    vi.spyOn(configStore, 'getHistoryKey').mockResolvedValue(new Uint8Array(32));
    vi.spyOn(historyStore, 'reconcile').mockRejectedValue(new Error('storage full'));
    await pendingStore.save(pendingOf({ status: 'running', instanceId: 'inst-a' }));
    const list = (await call({ type: 'import/pending', tabId: 5 })) as PendingImport[];
    expect(list[0]).toMatchObject({ id: 'r1', status: 'failed', orphaned: true });
  });

  it('import/start: a refused manual file is returned as is, without any request', async () => {
    vi.spyOn(configStore, 'getCredentials').mockResolvedValue(CREDS);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = await call({
      type: 'import/start',
      instanceId: 'inst-a',
      tabId: 5,
      manualFiles: [{ docId: 'manual-1', filename: 'a.pdf', base64: btoa('plain text') }],
      drafts: [draft({ documents: [] })],
    });
    expect(res).toEqual({ ok: false, error: 'NOT_A_PDF' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(activeImports.size).toBe(0);
  });

  it('import/start: the entity type of the created product is remembered for this instance', async () => {
    vi.spyOn(configStore, 'getCredentials').mockResolvedValue(CREDS);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => reply(200, { id: 'e1', name: 'x', tags: [], fields: [] })),
    );
    const res = await call({
      type: 'import/start',
      instanceId: 'inst-a',
      tabId: 5,
      manualFiles: [],
      drafts: [draft({ documents: [], entityTypeId: 'type-1' })],
      entityTypesRead: true,
    });
    expect(res).toMatchObject({ ok: true, value: [{ status: 'success' }] });
    expect(await lastEntityType.get('inst-a')).toBe('type-1');
  });

  it('import/retry: locked right after the credentials check → LOCKED, the import is kept and released', async () => {
    const stored = pendingOf({ instanceId: 'inst-a' });
    await pendingStore.save(stored);
    vi.spyOn(configStore, 'getCredentials')
      .mockResolvedValueOnce(CREDS)
      .mockResolvedValue(fail('LOCKED'));
    const res = await call({ type: 'import/retry', pendingId: 'r1', manualFiles: [] });
    expect(res).toEqual({ ok: false, error: 'LOCKED' });
    expect(await pendingStore.get('r1')).toEqual(stored);
    expect(activeImports.size).toBe(0);
  });
});
