import { fakeBrowser } from 'wxt/testing/fake-browser';
import { configStore, maskKey } from '@/background/config/config-store';
import { instanceStore } from '@/background/config/instance-store';
import { historyStore } from '@/background/history/history-store';
import type { InstancesStore } from '@/shared/types';
import { A, B, PASSPHRASE, buildStore, seedStore } from './instances-fixture';
import { randomUUID } from 'node:crypto';

const SHORT_PASS = randomUUID().slice(0, 5); // ADAPTED (#165)
const WRONG_PASS = randomUUID(); // ADAPTED (#165)

const URL = 'https://homebox.example.com';
const KEY = `hb_${randomUUID().replaceAll('-', '')}`; // ADAPTED (#165)
const PASS = randomUUID(); // ADAPTED (#165)
const save = (over: Partial<{ baseUrl: string; apiKey: string; passphrase: string }> = {}) =>
  configStore.save({ baseUrl: URL, apiKey: KEY, passphrase: PASS, ...over }, 1_000);

const local = async () => JSON.stringify(await fakeBrowser.storage.local.get(null));
// ADAPTED (016): getCredentials names its instance; the id is the default instance of the view.
const credentials = async () =>
  configStore.getCredentials((await configStore.getView()).defaultInstanceId ?? '');

describe('config-store (encrypted key)', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    // ADAPTED (016): getCredentials now checks the origin permission (granted here, as after configuration).
    vi.spyOn(fakeBrowser.permissions, 'contains').mockResolvedValue(true as never);
  });

  it('the key is never written in plaintext to storage.local', async () => {
    await save();
    const stored = await local();
    expect(stored).toContain(URL);
    expect(stored).not.toContain(KEY);
    expect(stored).toContain('"ct"');
  });

  it('after saving, the session is unlocked', async () => {
    await save();
    expect(await credentials()).toEqual({
      ok: true,
      value: { id: (await configStore.getView()).defaultInstanceId, baseUrl: URL, apiKey: KEY },
    });
    expect(await configStore.getView()).toMatchObject({
      configured: true,
      locked: false,
      needsPassphrase: false,
    });
  });

  it('locking removes the key from the session; unlocking restores it', async () => {
    await save();
    await configStore.lock();
    expect(await credentials()).toEqual({ ok: false, error: 'LOCKED' });
    expect((await configStore.getView()).locked).toBe(true);

    expect(await configStore.unlock(WRONG_PASS)).toEqual({
      ok: false,
      error: 'WRONG_PASSPHRASE',
    });
    expect(await configStore.unlock(PASS)).toEqual({ ok: true, value: undefined });
    expect(await credentials()).toMatchObject({ ok: true, value: { apiKey: KEY } });
  });

  it('browser closed (session cleared) → locked', async () => {
    await save();
    await fakeBrowser.storage.session.clear();
    expect(await credentials()).toEqual({ ok: false, error: 'LOCKED' });
  });

  it('a URL modified directly in storage prevents unlocking', async () => {
    await save();
    await configStore.lock();
    // ADAPTED (016): the address of the instance is falsified in the new storage format.
    const stored = (await fakeBrowser.storage.local.get('homeboxInstances'))
      .homeboxInstances as InstancesStore;
    await fakeBrowser.storage.local.set({
      homeboxInstances: {
        ...stored,
        instances: [{ ...stored.instances[0]!, baseUrl: 'https://attaquant.example.com' }],
      },
    });
    expect(await configStore.unlock(PASS)).toEqual({ ok: false, error: 'WRONG_PASSPHRASE' });
  });

  it('currentKey: decrypts with the passphrase', async () => {
    await save();
    await configStore.lock();
    expect(await configStore.currentKey(PASS)).toEqual({ ok: true, value: KEY });
    expect(await configStore.currentKey(WRONG_PASS)).toEqual({
      ok: false,
      error: 'WRONG_PASSPHRASE',
    });
  });

  it('the view exposed to the UI never contains the key', async () => {
    await save();
    const view = await configStore.getView();
    // ADAPTED (016): the view also lists the instances (without key) and the default instance.
    const id = view.defaultInstanceId!;
    // ADAPTED (016, T100): no top-level compatibility fields (baseUrl, maskedKey, lastCheck): only per instance.
    expect(view).toEqual({
      configured: true,
      locked: false,
      needsPassphrase: false,
      instances: [
        {
          id,
          name: 'homebox.example.com',
          baseUrl: URL,
          maskedKey: `hb_••••${KEY.slice(-4)}` /* ADAPTED (#165) */,
          lastCheck: null,
          keyState: 'ready',
        },
      ],
      defaultInstanceId: id,
      maxInstances: 10,
    });
    expect(JSON.stringify(view)).not.toContain('secret');
  });

  it('masks the key: first 3 characters + •••• + last 4', () => {
    expect(maskKey('hb_0123456789abcd')).toBe('hb_••••abcd');
    expect(maskKey('court')).toBe('••••');
  });

  it('rejects an empty key or one containing spaces', async () => {
    await expect(save({ apiKey: '  ' })).rejects.toThrow('invalid API key');
    await expect(save({ apiKey: 'hb a' })).rejects.toThrow('invalid API key');
  });

  describe('migration from the old plaintext format', () => {
    beforeEach(async () => {
      await fakeBrowser.storage.local.set({
        homeboxConfig: { baseUrl: URL, apiKey: KEY, lastCheck: null },
      });
      await configStore.migrateLegacy();
    });

    it('removes the key from disk and keeps it in session memory', async () => {
      expect(await local()).not.toContain(KEY);
      expect(await credentials()).toMatchObject({ ok: true, value: { apiKey: KEY } });
      // ADAPTED (016, T100): the masked key is read from the instance (no top-level compatibility field).
      expect(await configStore.getView()).toMatchObject({
        needsPassphrase: true,
        locked: false,
        instances: [{ maskedKey: `hb_••••${KEY.slice(-4)}` /* ADAPTED (#165) */ }],
      });
    });

    it('currentKey returns the migrated key so it can be encrypted with a new passphrase', async () => {
      expect(await configStore.currentKey('peu importe')).toEqual({ ok: true, value: KEY });
      await save();
      expect(await configStore.getView()).toMatchObject({ needsPassphrase: false });
    });

    it('if the session is lost before the passphrase, the key must be re-entered', async () => {
      await fakeBrowser.storage.session.clear();
      expect(await credentials()).toEqual({ ok: false, error: 'NOT_CONFIGURED' });
      expect(await configStore.currentKey('x')).toEqual({ ok: false, error: 'NOT_CONFIGURED' });
    });
  });

  it('deletion erases the whole lastLocationByInstance key, all instances included (FR-021, scenario 21)', async () => {
    await save();
    vi.spyOn(fakeBrowser.permissions, 'remove').mockResolvedValue(undefined);
    await fakeBrowser.storage.local.set({
      lastLocationByInstance: {
        'https://homebox.example.com': 'loc-1',
        'https://autre.example.com': 'loc-2',
      },
    });

    await configStore.delete();

    expect(await fakeBrowser.storage.local.get('lastLocationByInstance')).toEqual({});
    expect(await fakeBrowser.storage.local.get(null)).toEqual({});
  });

  it('deletion erases everything: config, session key, imports, origin permission', async () => {
    await save({ baseUrl: 'https://homebox.example.com/sub' });
    const remove = vi.spyOn(fakeBrowser.permissions, 'remove').mockResolvedValue(undefined);
    await fakeBrowser.storage.session.set({ 'pendingImport:1': { id: 'x' }, other: 1 });

    await configStore.delete();

    expect(remove).toHaveBeenCalledWith({ origins: ['https://homebox.example.com/*'] });
    expect(await fakeBrowser.storage.session.get(null)).toEqual({ other: 1 });
    expect(await fakeBrowser.storage.local.get(null)).toEqual({});
  });
});

describe('configStore.delete keeps the tag rules (014, Q-U7, US2-9)', () => {
  it('storage.local.tagSettings is intact after the deletion of the configuration', async () => {
    fakeBrowser.reset();
    const value = {
      v: 1,
      merchantTag: false,
      rules: [{ id: 'r1', contains: 'SSD', tag: 'Informatique' }],
    };
    await fakeBrowser.storage.local.set({ tagSettings: value });
    await configStore.save(
      {
        baseUrl: 'https://homebox.example.com',
        apiKey: 'hb_xxxxxxxx',
        passphrase: PASS,
      },
      1_000,
    );
    await configStore.delete();
    expect((await fakeBrowser.storage.local.get('tagSettings')).tagSettings).toEqual(value);
  });
});

describe('config-store: several instances in one vault (016, Q-U4, T010)', () => {
  const C = {
    id: 'inst-c',
    name: 'Bureau',
    baseUrl: 'https://autre.example.net',
    apiKey: 'hb_cccccccc',
  };
  const contains = () => vi.spyOn(fakeBrowser.permissions, 'contains');
  const stored = async () =>
    (await fakeBrowser.storage.local.get('homeboxInstances')).homeboxInstances as InstancesStore;
  const tamper = (s: { iv: string; ct: string }) => ({ ...s, ct: `${s.ct.slice(0, -6)}AAAAAA` });

  beforeEach(() => {
    fakeBrowser.reset();
    contains().mockResolvedValue(true as never);
  });

  it('unlock opens every key with a single derivation (10 instances)', async () => {
    const seeds = Array.from({ length: 10 }, (_, i) => ({
      id: `i${i}`,
      name: `n${i}`,
      baseUrl: `https://h${i}.example.com`,
      apiKey: `hb_key_${i}_xxxxxx`,
    }));
    await seedStore(
      await buildStore({
        instances: seeds,
        historyKey: crypto.getRandomValues(new Uint8Array(32)),
      }),
    );
    const spy = vi.spyOn(crypto.subtle, 'deriveKey');
    expect(await configStore.unlock(PASSPHRASE)).toEqual({ ok: true, value: undefined });
    expect(spy).toHaveBeenCalledTimes(1);
    for (const seed of seeds) {
      expect(await configStore.getCredentials(seed.id)).toEqual({
        ok: true,
        value: { id: seed.id, baseUrl: seed.baseUrl, apiKey: seed.apiKey },
      });
    }
    expect(
      (await fakeBrowser.storage.session.get('homeboxUnlocked')).homeboxUnlocked,
    ).toMatchObject({ v: 2 });
  });

  it('unlock of a migrated vault (no check) creates the check seal, written in a single set', async () => {
    await seedStore(await buildStore({ instances: [A], check: false }));
    expect((await stored()).vault).not.toHaveProperty('check');
    const set = vi.spyOn(fakeBrowser.storage.local, 'set');
    expect(await configStore.unlock(PASSPHRASE)).toEqual({ ok: true, value: undefined });
    const writes = set.mock.calls.filter(([items]) => 'homeboxInstances' in items);
    expect(writes).toHaveLength(1);
    expect((await stored()).vault!.check).toMatchObject({
      iv: expect.any(String),
      ct: expect.any(String),
    });
    await configStore.lock();
    expect(await configStore.unlock(WRONG_PASS)).toEqual({
      ok: false,
      error: 'WRONG_PASSPHRASE',
    });
  });

  it('a damaged key: unlock ok, that instance "unreadable" (KEY_UNREADABLE), the others ready (FR-022)', async () => {
    const store = await buildStore({ instances: [A, B, C] });
    store.instances[1] = { ...store.instances[1]!, key: tamper(store.instances[1]!.key!) };
    await seedStore(store);
    expect(await configStore.unlock(PASSPHRASE)).toEqual({ ok: true, value: undefined });
    const view = await configStore.getView();
    expect(view.instances!.map((i) => [i.id, i.keyState])).toEqual([
      ['inst-a', 'ready'],
      ['inst-b', 'unreadable'],
      ['inst-c', 'ready'],
    ]);
    expect(await configStore.getCredentials('inst-b')).toEqual({
      ok: false,
      error: 'KEY_UNREADABLE',
    });
    expect(await configStore.getCredentials('inst-c')).toEqual({
      ok: true,
      value: { id: 'inst-c', baseUrl: C.baseUrl, apiKey: C.apiKey },
    });
  });

  it('getCredentials: NOT_CONFIGURED → INSTANCE_NOT_FOUND → LOCKED → KEY_UNREADABLE → PERMISSION_DENIED → ok', async () => {
    expect(await configStore.getCredentials('inst-a')).toEqual({
      ok: false,
      error: 'NOT_CONFIGURED',
    });
    const store = await buildStore({ instances: [A, B] });
    store.instances[1] = { ...store.instances[1]!, key: tamper(store.instances[1]!.key!) };
    await seedStore(store);
    expect(await configStore.getCredentials('inconnu')).toEqual({
      ok: false,
      error: 'INSTANCE_NOT_FOUND',
    });
    expect(await configStore.getCredentials('inst-a')).toEqual({ ok: false, error: 'LOCKED' });
    expect(await configStore.getCredentials('inst-b')).toEqual({ ok: false, error: 'LOCKED' });
    await configStore.unlock(PASSPHRASE);
    expect(await configStore.getCredentials('inconnu')).toEqual({
      ok: false,
      error: 'INSTANCE_NOT_FOUND',
    });
    expect(await configStore.getCredentials('inst-b')).toEqual({
      ok: false,
      error: 'KEY_UNREADABLE',
    });
    contains().mockResolvedValue(false as never);
    expect(await configStore.getCredentials('inst-a')).toEqual({
      ok: false,
      error: 'PERMISSION_DENIED',
    });
    contains().mockResolvedValue(true as never);
    expect(await configStore.getCredentials('inst-a')).toEqual({
      ok: true,
      value: { id: 'inst-a', baseUrl: A.baseUrl, apiKey: A.apiKey },
    });
    expect(contains()).toHaveBeenLastCalledWith({ origins: ['https://homebox.example.com/*'] });
  });

  it('currentKey without id: only for a single instance; with several, INSTANCE_NOT_FOUND (no implicit fallback)', async () => {
    await seedStore(await buildStore({ instances: [A, B] }));
    expect(await configStore.currentKey(PASSPHRASE)).toEqual({
      ok: false,
      error: 'INSTANCE_NOT_FOUND',
    });
    expect(await configStore.currentKey(PASSPHRASE, 'inst-b')).toEqual({
      ok: true,
      value: B.apiKey,
    });
    await seedStore(await buildStore({ instances: [A] }));
    expect(await configStore.currentKey(PASSPHRASE)).toEqual({ ok: true, value: A.apiKey });
  });

  it('an unknown id is never resolved to the first instance (invariant 1)', async () => {
    await save();
    expect(await configStore.getCredentials('inconnu')).toEqual({
      ok: false,
      error: 'INSTANCE_NOT_FOUND',
    });
    expect(await configStore.getCredentials('')).toEqual({
      ok: false,
      error: 'INSTANCE_NOT_FOUND',
    });
  });

  it('lock(): LOCKED for every instance, no key survives (SC-007, FR-021)', async () => {
    await seedStore(await buildStore({ instances: [A, B, C] }));
    await configStore.unlock(PASSPHRASE);
    await configStore.lock();
    for (const id of ['inst-a', 'inst-b', 'inst-c']) {
      expect(await configStore.getCredentials(id)).toEqual({ ok: false, error: 'LOCKED' });
    }
    expect(await fakeBrowser.storage.session.get(null)).toEqual({});
    expect((await configStore.getView()).instances!.every((i) => i.keyState === 'locked')).toBe(
      true,
    );
  });

  describe('keyState (data-model §3)', () => {
    it('ready, locked, unreadable, missing (key null with a vault), missing (legacy key lost)', async () => {
      const store = await buildStore({ instances: [A, B, C] });
      store.instances[1] = { ...store.instances[1]!, key: tamper(store.instances[1]!.key!) };
      store.instances[2] = { ...store.instances[2]!, key: null };
      await seedStore(store);
      const states = async () => (await configStore.getView()).instances!.map((i) => i.keyState);
      expect(await states()).toEqual(['locked', 'locked', 'missing']);
      await configStore.unlock(PASSPHRASE);
      expect(await states()).toEqual(['ready', 'unreadable', 'missing']);

      fakeBrowser.reset();
      contains().mockResolvedValue(true as never);
      await seedStore({
        v: 1,
        vault: null,
        instances: [
          {
            id: 'migrated',
            name: 'homebox.example.com',
            baseUrl: URL,
            key: null,
            maskedKey: `hb_••••${KEY.slice(-4)}` /* ADAPTED (#165) */,
            lastCheck: null,
          },
        ],
      });
      expect(await states()).toEqual(['missing']);
      expect(await configStore.getView()).toMatchObject({ needsPassphrase: true, locked: true });
      await fakeBrowser.storage.session.set({ homeboxUnlocked: { v: 2, keys: { migrated: KEY } } });
      expect(await states()).toEqual(['ready']);
    });
  });

  describe('session v1 { apiKey, historyKey? } (data-model §3)', () => {
    it('read as v2 with a single instance', async () => {
      await seedStore({
        v: 1,
        vault: null,
        instances: [
          {
            id: 'migrated',
            name: 'homebox.example.com',
            baseUrl: URL,
            key: null,
            maskedKey: `hb_••••${KEY.slice(-4)}` /* ADAPTED (#165) */,
            lastCheck: null,
          },
        ],
      });
      await fakeBrowser.storage.session.set({ homeboxUnlocked: { apiKey: KEY } });
      expect(await configStore.getCredentials('migrated')).toEqual({
        ok: true,
        value: { id: 'migrated', baseUrl: URL, apiKey: KEY },
      });
      expect((await configStore.getView()).locked).toBe(false);
    });

    it('ignored (locked) with two instances', async () => {
      await seedStore(await buildStore({ instances: [A, B] }));
      await fakeBrowser.storage.session.set({ homeboxUnlocked: { apiKey: A.apiKey } });
      expect(await configStore.getCredentials('inst-a')).toEqual({ ok: false, error: 'LOCKED' });
      expect((await configStore.getView()).locked).toBe(true);
    });
  });

  it('save (single instance) keeps the instance id, updates instances[0] in a single set (R2)', async () => {
    await save();
    const id = (await configStore.getView()).defaultInstanceId;
    const set = vi.spyOn(fakeBrowser.storage.local, 'set');
    await save({ baseUrl: 'https://homebox.example.com/sub' });
    expect(set.mock.calls.filter(([items]) => 'homeboxInstances' in items)).toHaveLength(1);
    const after = await stored();
    expect(after.instances).toHaveLength(1);
    expect(after.instances[0]).toMatchObject({ id, baseUrl: 'https://homebox.example.com/sub' });
  });

  it('save refuses to replace a vault of several instances', async () => {
    await seedStore(await buildStore({ instances: [A, B] }));
    await expect(save()).rejects.toThrow();
    expect((await stored()).instances).toHaveLength(2);
  });

  it('delete(): every instance key, lastInstanceId, lastLocationByInstance, session, pending imports, then each distinct origin', async () => {
    const remove = vi.spyOn(fakeBrowser.permissions, 'remove').mockResolvedValue(undefined);
    const second = { ...C, baseUrl: 'https://homebox.example.com/second' };
    await seedStore(await buildStore({ instances: [A, B, second] }));
    await configStore.unlock(PASSPHRASE);
    await fakeBrowser.storage.local.set({
      lastInstanceId: 'inst-b',
      lastLocationByInstance: { 'inst-a': 'loc-1' },
      importHistorySettings: { v: 1, enabled: true },
      tagSettings: { v: 1, merchantTag: true, rules: [] },
    });
    await fakeBrowser.storage.session.set({
      'pendingImport:1:x': { id: 'x', instanceId: 'inst-a' },
    });
    await configStore.delete();
    expect(await fakeBrowser.storage.local.get(null)).toEqual({
      importHistorySettings: { v: 1, enabled: true },
      tagSettings: { v: 1, merchantTag: true, rules: [] },
    });
    expect(await fakeBrowser.storage.session.get(null)).toEqual({});
    expect(remove.mock.calls.map(([p]) => p)).toEqual([
      { origins: ['https://homebox.example.com/*'] },
      { origins: ['https://inventaire.example.org/*'] },
    ]);
  });

  it('delete(): a refused origin removal neither stops the other origins nor fails the reset', async () => {
    const remove = vi
      .spyOn(fakeBrowser.permissions, 'remove')
      .mockRejectedValueOnce(new Error('already absent'))
      .mockResolvedValue(undefined);
    const second = { ...C, baseUrl: 'https://homebox.example.com/second' };
    await seedStore(await buildStore({ instances: [A, B, second] }));
    await expect(configStore.delete()).resolves.toBeUndefined();
    expect(remove).toHaveBeenCalledTimes(2);
    expect(await fakeBrowser.storage.local.get(null)).toEqual({});
  });
});

describe('configStore.addInstance (016, US2, Q-U2, T058)', () => {
  const stored = async () =>
    (await fakeBrowser.storage.local.get('homeboxInstances')).homeboxInstances as InstancesStore;
  const input = (over: Partial<Parameters<typeof configStore.addInstance>[0]> = {}) => ({
    baseUrl: B.baseUrl,
    apiKey: B.apiKey,
    name: '',
    passphrase: PASSPHRASE,
    newPassphrase: false,
    ...over,
  });

  beforeEach(() => {
    fakeBrowser.reset();
    vi.spyOn(fakeBrowser.permissions, 'contains').mockResolvedValue(true as never);
  });

  it('one derivation, one set of homeboxInstances; the new key opens with B’s address only (FR-002)', async () => {
    await seedStore(
      await buildStore({ instances: [A], historyKey: crypto.getRandomValues(new Uint8Array(32)) }),
    );
    const derive = vi.spyOn(crypto.subtle, 'deriveKey');
    const set = vi.spyOn(fakeBrowser.storage.local, 'set');
    const res = await configStore.addInstance(input());
    expect(res).toMatchObject({ ok: true, value: { id: expect.any(String) } });
    expect(derive).toHaveBeenCalledTimes(1);
    expect(set.mock.calls.filter(([items]) => 'homeboxInstances' in items)).toHaveLength(1);

    const store = await stored();
    expect(store.instances.map((i) => i.name)).toEqual(['Maison', 'inventaire.example.org']);
    const added = store.instances[1]!;
    expect(added).toMatchObject({
      baseUrl: B.baseUrl,
      maskedKey: maskKey(B.apiKey),
      lastCheck: null,
    });
    expect(JSON.stringify(store)).not.toContain(B.apiKey);

    const { deriveVaultKey, openApiKeyWith } = await import('@/background/config/vault-crypto');
    const key = await deriveVaultKey(PASSPHRASE, store.vault!);
    expect(await openApiKeyWith(key, added.key!, B.baseUrl)).toBe(B.apiKey);
    expect(await openApiKeyWith(key, added.key!, A.baseUrl)).toBeNull();
    // Full unlock: both keys in the session.
    expect(await configStore.getCredentials(A.id)).toMatchObject({
      ok: true,
      value: { apiKey: A.apiKey },
    });
    expect(await configStore.getCredentials(added.id)).toMatchObject({
      ok: true,
      value: { apiKey: B.apiKey },
    });
  });

  it('a failed set leaves storage.local identical byte for byte and the session untouched', async () => {
    await seedStore(await buildStore({ instances: [A] }));
    const before = JSON.stringify(await fakeBrowser.storage.local.get(null));
    const session = JSON.stringify(await fakeBrowser.storage.session.get(null));
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValueOnce(new Error('quota'));
    await expect(configStore.addInstance(input())).rejects.toThrow();
    expect(JSON.stringify(await fakeBrowser.storage.local.get(null))).toBe(before);
    expect(JSON.stringify(await fakeBrowser.storage.session.get(null))).toBe(session);
  });

  it('wrong passphrase: WRONG_PASSPHRASE, nothing written, the probe never runs (no network)', async () => {
    await seedStore(await buildStore({ instances: [A] }));
    const before = JSON.stringify(await fakeBrowser.storage.local.get(null));
    const probe = vi.fn();
    expect(await configStore.addInstance(input({ passphrase: WRONG_PASS }), { probe })).toEqual({
      ok: false,
      error: 'WRONG_PASSPHRASE',
    });
    expect(probe).not.toHaveBeenCalled();
    expect(JSON.stringify(await fakeBrowser.storage.local.get(null))).toBe(before);
  });

  it('the probe result is saved as the last check; a refused probe writes nothing', async () => {
    await seedStore(await buildStore({ instances: [A] }));
    const check = {
      status: 'error' as const,
      code: 'HOMEBOX_UNREACHABLE' as const,
      at: '2026-11-19T10:00:00.000Z',
    };
    expect(
      await configStore.addInstance(input(), { probe: async () => ({ ok: true, value: check }) }),
    ).toMatchObject({ ok: true });
    expect((await stored()).instances[1]!.lastCheck).toEqual(check);

    await seedStore(await buildStore({ instances: [A] }));
    const before = JSON.stringify(await fakeBrowser.storage.local.get(null));
    expect(
      await configStore.addInstance(input(), {
        probe: async () => ({ ok: false, error: 'PERMISSION_DENIED' }),
      }),
    ).toEqual({
      ok: false,
      error: 'PERMISSION_DENIED',
    });
    expect(JSON.stringify(await fakeBrowser.storage.local.get(null))).toBe(before);
  });

  it('the vault key is never written: only homeboxUnlocked { v, keys, historyKey } and the activity in session', async () => {
    await seedStore(
      await buildStore({ instances: [A], historyKey: crypto.getRandomValues(new Uint8Array(32)) }),
    );
    await configStore.addInstance(input());
    const session = await fakeBrowser.storage.session.get(null);
    expect(Object.keys(session).sort()).toEqual(['homeboxActivity', 'homeboxUnlocked']);
    expect(Object.keys(session.homeboxUnlocked as object).sort()).toEqual([
      'historyKey',
      'keys',
      'v',
    ]);
  });

  it('configStore.save (single instance) is unchanged: it still replaces the only instance', async () => {
    await configStore.save({ baseUrl: A.baseUrl, apiKey: A.apiKey, passphrase: PASSPHRASE }, 1_000);
    const id = (await stored()).instances[0]!.id;
    await configStore.save(
      { baseUrl: A.baseUrl, apiKey: 'hb_cccccccc', passphrase: PASSPHRASE },
      1_000,
    );
    expect((await stored()).instances.map((i) => i.id)).toEqual([id]);
  });
});

describe('configStore.changePassphrase (016, US5, Q-U2, T087)', () => {
  const NEXT = randomUUID(); // ADAPTED (#165)
  const C = {
    id: 'inst-c',
    name: 'Bureau',
    baseUrl: 'https://autre.example.net',
    apiKey: 'hb_cccccccc',
  };
  const stored = async () =>
    (await fakeBrowser.storage.local.get('homeboxInstances')).homeboxInstances as InstancesStore;

  beforeEach(async () => {
    fakeBrowser.reset();
    vi.spyOn(fakeBrowser.permissions, 'contains').mockResolvedValue(true as never);
    await seedStore(
      await buildStore({
        instances: [A, B, C],
        historyKey: crypto.getRandomValues(new Uint8Array(32)),
      }),
    );
  });

  it('refusals: WEAK_PASSPHRASE (next < 10), WRONG_PASSPHRASE; nothing written', async () => {
    const before = JSON.stringify(await fakeBrowser.storage.local.get(null));
    expect(await configStore.changePassphrase(PASSPHRASE, SHORT_PASS, 1_000)).toEqual({
      ok: false,
      error: 'WEAK_PASSPHRASE',
    });
    expect(await configStore.changePassphrase(WRONG_PASS, NEXT, 1_000)).toEqual({
      ok: false,
      error: 'WRONG_PASSPHRASE',
    });
    expect(JSON.stringify(await fakeBrowser.storage.local.get(null))).toBe(before);
  });

  it('two derivations, one set; the old passphrase is refused, the new one opens the 3 keys and the history key; session unchanged', async () => {
    expect(await configStore.unlock(PASSPHRASE)).toEqual({ ok: true, value: undefined });
    const historyKey = await configStore.getHistoryKey();
    const session = JSON.stringify(await fakeBrowser.storage.session.get(null));
    const derive = vi.spyOn(crypto.subtle, 'deriveKey');
    const set = vi.spyOn(fakeBrowser.storage.local, 'set');
    expect(await configStore.changePassphrase(PASSPHRASE, NEXT, 1_000)).toEqual({
      ok: true,
      value: { reenter: [] },
    });
    expect(derive).toHaveBeenCalledTimes(2);
    expect(set.mock.calls.filter(([items]) => 'homeboxInstances' in items)).toHaveLength(1);
    expect(JSON.stringify(await fakeBrowser.storage.session.get(null))).toBe(session);

    await configStore.lock();
    for (const i of [A, B, C])
      expect(await configStore.getCredentials(i.id)).toEqual({ ok: false, error: 'LOCKED' });
    expect(await configStore.unlock(PASSPHRASE)).toEqual({ ok: false, error: 'WRONG_PASSPHRASE' });
    expect(await configStore.unlock(NEXT)).toEqual({ ok: true, value: undefined });
    for (const i of [A, B, C])
      expect(await configStore.getCredentials(i.id)).toMatchObject({
        ok: true,
        value: { apiKey: i.apiKey },
      });
    expect(await configStore.getHistoryKey()).toEqual(historyKey);
  });

  it('a failed set: storage identical byte for byte, the old passphrase still valid (FR-023, US5-3)', async () => {
    const before = JSON.stringify(await fakeBrowser.storage.local.get(null));
    vi.spyOn(fakeBrowser.storage.local, 'set').mockRejectedValueOnce(new Error('quota'));
    await expect(configStore.changePassphrase(PASSPHRASE, NEXT, 1_000)).rejects.toThrow();
    expect(JSON.stringify(await fakeBrowser.storage.local.get(null))).toBe(before);
    expect(await configStore.unlock(PASSPHRASE)).toEqual({ ok: true, value: undefined });
  });

  it('a key unreadable before the change: key null, keyState missing, listed in reenter; the others unlocked (US5-4)', async () => {
    const store = await stored();
    store.instances[1] = {
      ...store.instances[1]!,
      key: { ...store.instances[1]!.key!, ct: store.instances[0]!.key!.ct },
    };
    await seedStore(store);
    expect(await configStore.unlock(PASSPHRASE)).toEqual({ ok: true, value: undefined });
    expect((await configStore.getView()).instances!.map((i) => i.keyState)).toEqual([
      'ready',
      'unreadable',
      'ready',
    ]);
    expect(await configStore.changePassphrase(PASSPHRASE, NEXT, 1_000)).toEqual({
      ok: true,
      value: { reenter: [B.id] },
    });
    expect((await stored()).instances[1]!.key).toBeNull();
    expect((await configStore.getView()).instances!.map((i) => i.keyState)).toEqual([
      'ready',
      'missing',
      'ready',
    ]);
    await configStore.lock();
    expect(await configStore.unlock(NEXT)).toEqual({ ok: true, value: undefined });
    expect(await configStore.getCredentials(B.id)).toEqual({ ok: false, error: 'KEY_UNREADABLE' });
    expect(await configStore.getCredentials(C.id)).toMatchObject({ ok: true });
  });

  it('a legacy key without passphrase (no vault): WRONG_PASSPHRASE, nothing written', async () => {
    fakeBrowser.reset();
    await seedStore({
      v: 1,
      vault: null,
      instances: [
        {
          id: 'migrated',
          name: 'homebox.example.com',
          baseUrl: A.baseUrl,
          key: null,
          maskedKey: 'hb_••••xxxx',
          lastCheck: null,
        },
      ],
    });
    const before = JSON.stringify(await fakeBrowser.storage.local.get(null));
    expect(await configStore.changePassphrase(PASSPHRASE, NEXT, 1_000)).toEqual({
      ok: false,
      error: 'WRONG_PASSPHRASE',
    });
    expect(JSON.stringify(await fakeBrowser.storage.local.get(null))).toBe(before);
  });
});

describe('018: « Delete the settings » also erases the default templates (Q-U3, US4-7)', () => {
  it('configStore.delete(): the defaultTemplateByInstance key is removed with every instance', async () => {
    fakeBrowser.reset();
    await save();
    vi.spyOn(fakeBrowser.permissions, 'remove').mockResolvedValue(undefined);
    await fakeBrowser.storage.local.set({
      defaultTemplateByInstance: {
        'inst-a': { id: 'tpl-1', name: 'Livre' },
        'inst-b': { id: 'tpl-2', name: 'Jeu' },
      },
    });
    await configStore.delete();
    expect(await fakeBrowser.storage.local.get('defaultTemplateByInstance')).toEqual({});
  });
});

describe('019: « Delete the settings » also erases the order-fields settings (Q-U3, FR-008)', () => {
  it('configStore.delete(): the orderFieldsByInstance key is removed with every instance', async () => {
    fakeBrowser.reset();
    await save();
    vi.spyOn(fakeBrowser.permissions, 'remove').mockResolvedValue(undefined);
    await fakeBrowser.storage.local.set({
      orderFieldsByInstance: {
        'inst-a': {
          enabled: true,
          names: { orderNumber: 'Order number', merchant: 'Merchant', orderUrl: 'Order URL' },
        },
      },
    });
    await configStore.delete();
    expect(await fakeBrowser.storage.local.get('orderFieldsByInstance')).toEqual({});
  });

  it('ORDER_FIELDS_KEY is re-exported by the configuration store', async () => {
    const { ORDER_FIELDS_KEY } = await import('@/background/config/config-store');
    expect(ORDER_FIELDS_KEY).toBe('orderFieldsByInstance');
  });
});

/**
 * Characterization of `addInstance` / `updateInstance` (Sonar S3776 refactor): every refusal path, the order of the
 * writes (history erase → one set of the vault → session → history attach) and the refusal of a concurrent change.
 * Secrets generated at run time (never a literal).
 */
describe('configStore.addInstance / updateInstance: paths and order of the effects', () => {
  const newKey = () => `hb_${randomUUID().replaceAll('-', '')}`;
  const badKey = () => `hb_${randomUUID()} x`;
  const stored = async () =>
    (await fakeBrowser.storage.local.get('homeboxInstances')).homeboxInstances as InstancesStore;
  const legacyStore = (id: string): InstancesStore => ({
    v: 1,
    vault: null,
    instances: [
      {
        id,
        name: 'homebox.example.com',
        baseUrl: A.baseUrl,
        key: null,
        maskedKey: 'hb_••••',
        lastCheck: null,
      },
    ],
  });
  const addInput = (over: Partial<Parameters<typeof configStore.addInstance>[0]> = {}) => ({
    baseUrl: B.baseUrl,
    apiKey: newKey(),
    name: '',
    passphrase: PASSPHRASE,
    newPassphrase: false,
    ...over,
  });
  const updInput = (over: Partial<Parameters<typeof configStore.updateInstance>[1]> = {}) => ({
    baseUrl: B.baseUrl,
    apiKey: '',
    passphrase: PASSPHRASE,
    newPassphrase: false,
    ...over,
  });
  /** Log of the storage writes and of the history attach, in call order (the activity-only writes are left out). */
  const recordEffects = async () => {
    const { historyStore } = await import('@/background/history/history-store');
    const log: string[] = [];
    const local = fakeBrowser.storage.local;
    const session = fakeBrowser.storage.session;
    const origSet = local.set.bind(local);
    const origRemove = local.remove.bind(local);
    const origSessionSet = session.set.bind(session);
    vi.spyOn(local, 'set').mockImplementation(async (items: Record<string, unknown>) => {
      log.push(`local.set:${Object.keys(items).sort().join(',')}`);
      return origSet(items);
    });
    vi.spyOn(local, 'remove').mockImplementation(async (keys: string | string[]) => {
      log.push(`local.remove:${([] as string[]).concat(keys).join(',')}`);
      return origRemove(keys);
    });
    vi.spyOn(session, 'set').mockImplementation(async (items: Record<string, unknown>) => {
      const names = Object.keys(items).sort().join(',');
      if (names !== 'homeboxActivity') log.push(`session.set:${names}`);
      return origSessionSet(items);
    });
    vi.spyOn(historyStore, 'attach').mockImplementation(async () => {
      log.push('history.attach');
    });
    return log;
  };
  const resetBrowser = () => {
    fakeBrowser.reset();
    vi.restoreAllMocks();
    vi.spyOn(fakeBrowser.permissions, 'contains').mockResolvedValue(true as never);
  };

  beforeEach(resetBrowser);

  describe('addInstance', () => {
    it('an invalid key → UNAUTHORIZED before any read; nothing written', async () => {
      await seedStore(await buildStore({ instances: [A] }));
      const before = await local();
      const get = vi.spyOn(fakeBrowser.storage.local, 'get');
      expect(await configStore.addInstance(addInput({ apiKey: badKey() }))).toEqual({
        ok: false,
        error: 'UNAUTHORIZED',
      });
      expect(get).not.toHaveBeenCalled();
      expect(await local()).toBe(before);
    });

    it('current passphrase without any store → NOT_CONFIGURED; legacy store without vault → WRONG_PASSPHRASE', async () => {
      expect(await configStore.addInstance(addInput())).toEqual({
        ok: false,
        error: 'NOT_CONFIGURED',
      });
      await fakeBrowser.storage.local.set({ homeboxInstances: legacyStore('migrated') });
      const before = await local();
      const probe = vi.fn();
      expect(await configStore.addInstance(addInput(), { probe })).toEqual({
        ok: false,
        error: 'WRONG_PASSPHRASE',
      });
      expect(probe).not.toHaveBeenCalled();
      expect(await local()).toBe(before);
    });

    it('refusal order: INSTANCE_EXISTS, then the name, then WEAK_PASSPHRASE, all before any derivation', async () => {
      await seedStore(await buildStore({ instances: [A] }));
      const derive = vi.spyOn(crypto.subtle, 'deriveKey');
      expect(
        await configStore.addInstance(
          addInput({ baseUrl: A.baseUrl, name: 'maison', passphrase: SHORT_PASS }),
        ),
      ).toEqual({ ok: false, error: 'INSTANCE_EXISTS' });
      expect(
        await configStore.addInstance(addInput({ name: 'maison', passphrase: SHORT_PASS })),
      ).toEqual({
        ok: false,
        error: 'INSTANCE_NAME_TAKEN',
      });
      expect(await configStore.addInstance(addInput({ passphrase: SHORT_PASS }))).toEqual({
        ok: false,
        error: 'WEAK_PASSPHRASE',
      });
      expect(derive).not.toHaveBeenCalled();
    });

    it('current passphrase: one set of the vault, then the session, then the history attach', async () => {
      await seedStore(
        await buildStore({
          instances: [A],
          historyKey: crypto.getRandomValues(new Uint8Array(32)),
        }),
      );
      const log = await recordEffects();
      expect(await configStore.addInstance(addInput())).toMatchObject({ ok: true });
      expect(log).toEqual([
        'local.set:homeboxInstances',
        'session.set:homeboxActivity,homeboxUnlocked',
        'history.attach',
      ]);
    });

    it('first installation without a history key in session: history entries erased BEFORE the set of the vault', async () => {
      await fakeBrowser.storage.local.set({ 'importHistory:old': { v: 1 } });
      const log = await recordEffects();
      const apiKey = newKey();
      const res = await configStore.addInstance(
        addInput({ baseUrl: A.baseUrl, apiKey, newPassphrase: true }),
        {
          iterations: 1_000,
        },
      );
      expect(res).toMatchObject({ ok: true });
      expect(log).toEqual([
        'local.remove:importHistory:old',
        'local.set:homeboxInstances',
        'session.set:homeboxActivity,homeboxUnlocked',
        'history.attach',
      ]);
      const id = (res as { ok: true; value: { id: string } }).value.id;
      expect(await configStore.getCredentials(id)).toMatchObject({ ok: true, value: { apiKey } });
    });

    it('legacy key with the history key still in session: nothing erased, the history key kept', async () => {
      const historyKey = crypto.getRandomValues(new Uint8Array(32));
      const { bytesToBase64 } = await import('@/shared/pdf');
      await fakeBrowser.storage.local.set({
        homeboxInstances: legacyStore('migrated'),
        'importHistory:old': { v: 1 },
      });
      const legacyKey = newKey();
      await fakeBrowser.storage.session.set({
        homeboxUnlocked: {
          v: 2,
          keys: { migrated: legacyKey },
          historyKey: bytesToBase64(historyKey),
        },
      });
      const log = await recordEffects();
      expect(
        await configStore.addInstance(addInput({ newPassphrase: true }), { iterations: 1_000 }),
      ).toMatchObject({
        ok: true,
      });
      expect(log.some((l) => l.startsWith('local.remove'))).toBe(false);
      expect(await fakeBrowser.storage.local.get('importHistory:old')).toEqual({
        'importHistory:old': { v: 1 },
      });
      expect(await configStore.getHistoryKey()).toEqual(historyKey);
      expect(await configStore.getCredentials('migrated')).toMatchObject({
        ok: true,
        value: { apiKey: legacyKey },
      });
    });

    it('the vault replaced or an instance added meanwhile: "configuration changed", nothing written, session untouched', async () => {
      for (const change of ['salt', 'count'] as const) {
        resetBrowser();
        await seedStore(await buildStore({ instances: [A] }));
        let during = '';
        const probe = async () => {
          const s = await stored();
          if (change === 'salt') await seedStore(await buildStore({ instances: [A] }));
          else
            await seedStore({
              ...s,
              instances: [
                ...s.instances,
                { ...s.instances[0]!, id: 'other', baseUrl: 'https://autre.example.net' },
              ],
            });
          during = await local();
          return { ok: true as const, value: null };
        };
        const session = JSON.stringify(await fakeBrowser.storage.session.get(null));
        await expect(configStore.addInstance(addInput(), { probe })).rejects.toThrow(
          'configuration changed',
        );
        expect(await local()).toBe(during);
        expect(JSON.stringify(await fakeBrowser.storage.session.get(null))).toBe(session);
      }
    });
  });

  describe('updateInstance', () => {
    it('NOT_CONFIGURED, then INSTANCE_NOT_FOUND, INSTANCE_EXISTS, UNAUTHORIZED, WEAK_PASSPHRASE in this order', async () => {
      expect(await configStore.updateInstance(B.id, updInput())).toEqual({
        ok: false,
        error: 'NOT_CONFIGURED',
      });
      await seedStore(await buildStore({ instances: [A, B] }));
      const before = await local();
      const all = { baseUrl: A.baseUrl, apiKey: badKey(), passphrase: SHORT_PASS };
      expect(await configStore.updateInstance('unknown', updInput(all))).toEqual({
        ok: false,
        error: 'INSTANCE_NOT_FOUND',
      });
      expect(await configStore.updateInstance(B.id, updInput(all))).toEqual({
        ok: false,
        error: 'INSTANCE_EXISTS',
      });
      expect(
        await configStore.updateInstance(B.id, updInput({ ...all, baseUrl: B.baseUrl })),
      ).toEqual({
        ok: false,
        error: 'UNAUTHORIZED',
      });
      expect(await configStore.updateInstance(B.id, updInput({ passphrase: SHORT_PASS }))).toEqual({
        ok: false,
        error: 'WEAK_PASSPHRASE',
      });
      expect(await local()).toBe(before);
    });

    it('current passphrase on a legacy store (no vault) → WRONG_PASSPHRASE, nothing written', async () => {
      await fakeBrowser.storage.local.set({ homeboxInstances: legacyStore('migrated') });
      const before = await local();
      expect(
        await configStore.updateInstance(
          'migrated',
          updInput({ baseUrl: A.baseUrl, apiKey: newKey() }),
        ),
      ).toEqual({
        ok: false,
        error: 'WRONG_PASSPHRASE',
      });
      expect(await local()).toBe(before);
    });

    it('newPassphrase, kept key: WRONG_PASSPHRASE with a vault; UNAUTHORIZED when the legacy key is lost', async () => {
      await seedStore(await buildStore({ instances: [A] }));
      let before = await local();
      expect(
        await configStore.updateInstance(
          A.id,
          updInput({ baseUrl: A.baseUrl, newPassphrase: true }),
        ),
      ).toEqual({
        ok: false,
        error: 'WRONG_PASSPHRASE',
      });
      expect(await local()).toBe(before);

      resetBrowser();
      await fakeBrowser.storage.local.set({ homeboxInstances: legacyStore('migrated') });
      before = await local();
      expect(
        await configStore.updateInstance(
          'migrated',
          updInput({ baseUrl: A.baseUrl, newPassphrase: true }),
        ),
      ).toEqual({ ok: false, error: 'UNAUTHORIZED' });
      expect(await local()).toBe(before);
    });

    it('newPassphrase, legacy key in memory: probe with the legacy key and the previous address, then the vault recreated', async () => {
      await fakeBrowser.storage.local.set({ homeboxInstances: legacyStore('migrated') });
      const legacyKey = newKey();
      await fakeBrowser.storage.session.set({
        homeboxUnlocked: { v: 2, keys: { migrated: legacyKey } },
      });
      const check = { status: 'ok' as const, at: '2026-11-19T10:00:00.000Z', version: 'v0.27.0' };
      const probe = vi.fn(async () => ({ ok: true as const, value: check }));
      expect(
        await configStore.updateInstance(
          'migrated',
          updInput({ baseUrl: 'https://autre.example.net', newPassphrase: true }),
          { probe, iterations: 1_000 },
        ),
      ).toEqual({ ok: true, value: { previousBaseUrl: A.baseUrl } });
      expect(probe).toHaveBeenCalledWith('https://autre.example.net', legacyKey, A.baseUrl);
      const store = await stored();
      expect(store.vault).not.toBeNull();
      expect(store.instances).toEqual([
        expect.objectContaining({
          id: 'migrated',
          baseUrl: 'https://autre.example.net',
          lastCheck: check,
        }),
      ]);
      expect(await configStore.getCredentials('migrated')).toMatchObject({
        ok: true,
        value: { apiKey: legacyKey },
      });
    });

    it('newPassphrase, typed key: a refused probe writes nothing and returns its error', async () => {
      await seedStore(await buildStore({ instances: [A] }));
      const before = await local();
      const apiKey = newKey();
      const probe = vi.fn(async () => ({
        ok: false as const,
        error: 'PERMISSION_DENIED' as const,
      }));
      expect(
        await configStore.updateInstance(
          A.id,
          updInput({ baseUrl: A.baseUrl, apiKey, newPassphrase: true, passphrase: WRONG_PASS }),
          { probe },
        ),
      ).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
      expect(probe).toHaveBeenCalledWith(A.baseUrl, apiKey, A.baseUrl);
      expect(await local()).toBe(before);
    });

    it('newPassphrase, typed key, no probe: the vault is recreated with the new passphrase', async () => {
      await seedStore(await buildStore({ instances: [A] }));
      const apiKey = newKey();
      expect(
        await configStore.updateInstance(
          A.id,
          updInput({ baseUrl: A.baseUrl, apiKey, newPassphrase: true, passphrase: WRONG_PASS }),
          { iterations: 1_000 },
        ),
      ).toEqual({ ok: true, value: { previousBaseUrl: A.baseUrl } });
      await configStore.lock();
      expect(await configStore.unlock(WRONG_PASS)).toEqual({ ok: true, value: undefined });
      expect(await configStore.getCredentials(A.id)).toMatchObject({ ok: true, value: { apiKey } });
    });

    it('current passphrase: history attach, then one set of the vault, then the session; lastCheck kept without probe or with a null check', async () => {
      await seedStore(
        await buildStore({
          instances: [A, B],
          historyKey: crypto.getRandomValues(new Uint8Array(32)),
        }),
      );
      const previous = {
        status: 'ok' as const,
        at: '2026-11-18T10:00:00.000Z',
        version: 'v0.26.0',
      };
      const s = await stored();
      await seedStore({
        ...s,
        instances: s.instances.map((i) => (i.id === B.id ? { ...i, lastCheck: previous } : i)),
      });
      const log = await recordEffects();
      const apiKey = newKey();
      expect(await configStore.updateInstance(B.id, updInput({ apiKey }))).toEqual({
        ok: true,
        value: { previousBaseUrl: B.baseUrl },
      });
      expect(log).toEqual([
        'history.attach',
        'local.set:homeboxInstances',
        'session.set:homeboxActivity,homeboxUnlocked',
      ]);
      expect((await stored()).instances.find((i) => i.id === B.id)!.lastCheck).toEqual(previous);
      expect(await configStore.getCredentials(B.id)).toMatchObject({ ok: true, value: { apiKey } });
      expect(await configStore.getCredentials(A.id)).toMatchObject({
        ok: true,
        value: { apiKey: A.apiKey },
      });

      expect(
        await configStore.updateInstance(B.id, updInput(), {
          probe: async () => ({ ok: true, value: null }),
        }),
      ).toMatchObject({ ok: true });
      expect((await stored()).instances.find((i) => i.id === B.id)!.lastCheck).toEqual(previous);
    });

    it('a default name follows the new address; a chosen name is kept', async () => {
      await seedStore(
        await buildStore({ instances: [A, { ...B, name: 'inventaire.example.org' }] }),
      );
      await configStore.updateInstance(B.id, updInput({ baseUrl: 'https://autre.example.net' }));
      expect((await stored()).instances.map((i) => i.name)).toEqual([
        'Maison',
        'autre.example.net',
      ]);
      await configStore.updateInstance(A.id, updInput({ baseUrl: 'https://trois.example.net' }));
      expect((await stored()).instances.map((i) => i.name)).toEqual([
        'Maison',
        'autre.example.net',
      ]);
    });

    it('the vault replaced, the instance removed or its address taken meanwhile: "configuration changed", nothing written', async () => {
      for (const change of ['salt', 'removed', 'taken'] as const) {
        resetBrowser();
        await seedStore(await buildStore({ instances: [A, B] }));
        let during = '';
        const probe = async () => {
          const s = await stored();
          if (change === 'salt') await seedStore(await buildStore({ instances: [A, B] }));
          else if (change === 'removed') await seedStore({ ...s, instances: [s.instances[0]!] });
          else
            await seedStore({
              ...s,
              instances: [
                ...s.instances,
                { ...s.instances[0]!, id: 'other', baseUrl: 'https://autre.example.net' },
              ],
            });
          during = await local();
          return { ok: true as const, value: null };
        };
        const session = JSON.stringify(await fakeBrowser.storage.session.get(null));
        await expect(
          configStore.updateInstance(B.id, updInput({ baseUrl: 'https://autre.example.net' }), {
            probe,
          }),
        ).rejects.toThrow('configuration changed');
        expect(await local()).toBe(during);
        expect(JSON.stringify(await fakeBrowser.storage.session.get(null))).toBe(session);
      }
    });
  });
});

describe('configStore: unreadable session, missing configuration and concurrent changes', () => {
  const NEXT = randomUUID();
  const stored = async () =>
    (await fakeBrowser.storage.local.get('homeboxInstances')).homeboxInstances as InstancesStore;
  const setSession = (homeboxUnlocked: unknown) =>
    fakeBrowser.storage.session.set({ homeboxUnlocked });
  const seeded = async (instances = [A, B]) => {
    const store = await buildStore({
      instances,
      historyKey: crypto.getRandomValues(new Uint8Array(32)),
    });
    await seedStore(store);
    return store;
  };
  /** Stored state, to prove that an operation wrote nothing. */
  const snapshot = async () => JSON.stringify(await fakeBrowser.storage.local.get(null));

  beforeEach(() => {
    fakeBrowser.reset();
    vi.spyOn(fakeBrowser.permissions, 'contains').mockResolvedValue(true as never);
  });

  it('a session value that is not an object reads as locked', async () => {
    await seeded();
    await setSession('garbage');
    expect(await configStore.getView()).toMatchObject({ locked: true });
    expect(await configStore.getCredentials(A.id)).toEqual({ ok: false, error: 'LOCKED' });
  });

  it.each([
    ['not 32 bytes long', 'AAAA'],
    ['not base64', '!!!'],
  ])('a session history key %s is ignored, the API keys stay usable', async (_, historyKey) => {
    await seeded();
    await setSession({ v: 2, keys: { [A.id]: A.apiKey }, historyKey });
    expect(await configStore.getHistoryKey()).toBeNull();
    expect(await configStore.historyState()).toBe('unavailable');
    expect(await configStore.getCredentials(A.id)).toMatchObject({ ok: true });
  });

  it('without a configuration: every operation refuses with NOT_CONFIGURED and writes nothing', async () => {
    const refused = { ok: false, error: 'NOT_CONFIGURED' };
    expect(await configStore.currentKey(PASSPHRASE)).toEqual(refused);
    expect(await configStore.removeInstance(A.id)).toEqual(refused);
    expect(await configStore.changePassphrase(PASSPHRASE, NEXT, 1_000)).toEqual(refused);
    expect(await configStore.unlock(PASSPHRASE)).toEqual(refused);
    await configStore.setLastCheck(A.id, {
      status: 'ok',
      version: '0.27.0',
      at: new Date().toISOString(),
    });
    await configStore.delete();
    expect(await snapshot()).toBe('{}');
  });

  it('unlock of a legacy configuration without vault → NOT_CONFIGURED', async () => {
    await seedStore({
      v: 1,
      vault: null,
      instances: [
        {
          id: A.id,
          name: A.name,
          baseUrl: A.baseUrl,
          key: null,
          maskedKey: 'hb_••••',
          lastCheck: null,
        },
      ],
    });
    expect(await configStore.unlock(PASSPHRASE)).toEqual({ ok: false, error: 'NOT_CONFIGURED' });
    expect(await fakeBrowser.storage.session.get(null)).toEqual({});
  });

  it('currentKey: a corrupted key with the right passphrase → KEY_UNREADABLE', async () => {
    const store = await seeded();
    const first = store.instances[0]!;
    const ct = `${first.key!.ct.slice(0, -6)}AAAAAA`;
    await seedStore({
      ...store,
      instances: [{ ...first, key: { ...first.key!, ct } }, store.instances[1]!],
    });
    expect(await configStore.currentKey(PASSPHRASE, A.id)).toEqual({
      ok: false,
      error: 'KEY_UNREADABLE',
    });
  });

  it('renaming to the current name, or recording the check of an unknown instance: nothing is written', async () => {
    await seeded();
    const set = vi.spyOn(fakeBrowser.storage.local, 'set');
    expect(await configStore.renameInstance(A.id, ` ${A.name} `)).toEqual({
      ok: true,
      value: undefined,
    });
    await configStore.setLastCheck('unknown', {
      status: 'ok',
      version: '0.27.0',
      at: new Date().toISOString(),
    });
    expect(set).not.toHaveBeenCalled();
  });

  it('getView: no default id (configuration removed meanwhile) → the first instance', async () => {
    await seeded();
    vi.spyOn(instanceStore, 'defaultId').mockResolvedValueOnce(null);
    expect(await configStore.getView()).toMatchObject({ defaultInstanceId: A.id });
  });

  it('removeInstance: the instance removed meanwhile → INSTANCE_NOT_FOUND, nothing written', async () => {
    const before = await seeded();
    await seedStore({ ...before, instances: [before.instances[0]!] });
    const current = await snapshot();
    vi.spyOn(instanceStore, 'read').mockResolvedValueOnce(before);
    expect(await configStore.removeInstance(B.id)).toEqual({
      ok: false,
      error: 'INSTANCE_NOT_FOUND',
    });
    expect(await snapshot()).toBe(current);
  });

  it.each(['vault replaced', 'instance removed', 'instance swapped', 'address changed'])(
    'changePassphrase: %s meanwhile → "configuration changed", nothing written',
    async (change) => {
      const before = await seeded();
      const [a, b] = before.instances as [
        InstancesStore['instances'][number],
        InstancesStore['instances'][number],
      ];
      const changed: Record<string, InstancesStore> = {
        'vault replaced': { ...before, vault: { ...before.vault!, salt: 'b3RoZXI=' } },
        'instance removed': { ...before, instances: [a] },
        'instance swapped': { ...before, instances: [a, { ...b, id: 'other' }] },
        'address changed': {
          ...before,
          instances: [a, { ...b, baseUrl: 'https://autre.example.net' }],
        },
      };
      await seedStore(changed[change]!);
      const current = await snapshot();
      // The operation opens the former state; the write finds the changed one.
      vi.spyOn(instanceStore, 'read').mockResolvedValueOnce(before);
      await expect(configStore.changePassphrase(PASSPHRASE, NEXT, 1_000)).rejects.toThrow(
        'configuration changed',
      );
      expect(await snapshot()).toBe(current);
    },
  );

  it('updateInstance: the new address taken meanwhile → "configuration changed", nothing written', async () => {
    await seeded();
    const baseUrl = 'https://autre.example.net';
    let current = '';
    const probe = async () => {
      const s = await stored();
      const other = { ...s.instances[0]!, id: 'other', name: 'Bureau', baseUrl };
      await seedStore({ ...s, instances: [...s.instances, other] });
      current = await snapshot();
      return { ok: true as const, value: null };
    };
    const input = { baseUrl, apiKey: '', passphrase: PASSPHRASE, newPassphrase: false };
    await expect(configStore.updateInstance(B.id, input, { probe })).rejects.toThrow(
      'configuration changed',
    );
    expect(await snapshot()).toBe(current);
  });

  it('unlock: the vault replaced while its history key was being created → unlocked without history, nothing written', async () => {
    const before = await buildStore({ instances: [A] });
    await seedStore(await buildStore({ instances: [A] }));
    const current = await snapshot();
    vi.spyOn(instanceStore, 'read').mockResolvedValueOnce(before);
    expect(await configStore.unlock(PASSPHRASE)).toEqual({ ok: true, value: undefined });
    expect(await snapshot()).toBe(current);
    expect(await configStore.getHistoryKey()).toBeNull();
  });

  it('unlock: a history that cannot be attached does not fail it; only the constant endpoint is logged', async () => {
    await seeded();
    vi.spyOn(historyStore, 'attach').mockRejectedValueOnce(new Error('quota'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await configStore.unlock(PASSPHRASE)).toEqual({ ok: true, value: undefined });
    expect(warn.mock.calls).toEqual([
      ['[homebox-clipper] history write failed', { endpoint: 'history/attach' }],
    ]);
  });
});
