import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { HomeBoxClient } from '@/background/homebox/client';
import type {
  AttachmentUpload,
  EntityField,
  TemplateOut,
  TreeItem,
} from '@/background/homebox/types';
import { createOrchestrator } from '@/background/import/orchestrator';
import { pendingStore } from '@/background/import/pending-store';
import type { FetchedPhoto } from '@/background/import/photo-fetch';
import { normalizeTemplate } from '@/background/templates/normalize';
import { fail, ok, type ErrorCode, type Result } from '@/shared/errors';
import type { DraftPhoto, ImportDraft, PendingImport, TemplateChoice } from '@/shared/types';
import { PDF_B64, draft, draftPhoto, photoOk } from './orchestrator-harness';

/**
 * Issue #129 (unknown field type, re-check per item), built on the recorder of the TEMPLATE path of the orchestrator (spec 018, Q-C3, contracts/import-templates.md §2 to §5).
 * Local copy of the recorder of `orchestrator-call-sequence.test.ts`, extended with the template methods. Every
 * expectation is a fixed value written by hand (`toEqual`): no snapshot, no git reference. Fictitious values only.
 */
type Script = {
  getTemplate?: Result<unknown>[];
  createFromTemplate?: Result<unknown>[];
  create?: Result<unknown>[];
  update?: Result<unknown>[];
  attach?: Result<void>[];
  get?: Result<unknown>[];
  tree?: Result<TreeItem[]>[];
  search?: Result<unknown[]>[];
  tags?: Result<unknown[]>[];
  createTag?: Result<unknown>[];
};

const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
const upload = (f: AttachmentUpload) => ({ ...f, bytes: `<${f.bytes.length} bytes>` });
const err = (code: ErrorCode, status?: number) => fail(code, status);

function recorder(script: Script) {
  fakeBrowser.reset();
  const trace: [string, ...unknown[]][] = [];
  const rec = (call: string, ...args: unknown[]) => trace.push([call, ...args.map(clone)]);
  let n = 0;
  const next = <T>(queue: Result<T>[] | undefined, fallback: () => Result<T>) =>
    Promise.resolve(queue?.shift() ?? fallback());
  const client = {
    baseUrl: 'https://homebox.example.com',
    getTemplate: async (id: string) => {
      rec('client.getTemplate', id);
      return next(script.getTemplate, () => ok(LIVRE));
    },
    createFromTemplate: async (id: string, body: unknown) => {
      rec('client.createFromTemplate', id, body);
      return next(script.createFromTemplate, () =>
        ok({ id: `e${++n}`, name: 'x', parent: { id: 'loc-1' }, tags: [], fields: CREATED_FIELDS }),
      );
    },
    createEntity: async (data: unknown) => {
      rec('client.createEntity', data);
      return next(script.create, () => ok({ id: `e${++n}`, name: 'x', parent: undefined }));
    },
    updateEntity: async (id: string, data: unknown) => {
      rec('client.updateEntity', id, data);
      return next(script.update, () => ok({ id, name: 'x' }));
    },
    getEntity: async (id: string) => {
      rec('client.getEntity', id);
      return next(script.get, () => ok({ id, name: 'x', tags: [], fields: READ_FIELDS }));
    },
    addAttachment: async (id: string, file: AttachmentUpload) => {
      rec('client.addAttachment', id, upload(file));
      return next(script.attach, () => ok(undefined));
    },
    listLocations: async () => {
      rec('client.listLocations');
      return next(script.tree, () => ok([] as TreeItem[]));
    },
    searchEntities: async (q: string) => {
      rec('client.searchEntities', q);
      return next(script.search, () => ok([]));
    },
    listTags: async () => {
      rec('client.listTags');
      return next(script.tags, () => ok([{ id: 'tag-1', name: 'Livres' }]));
    },
    createTag: async (name: string) => {
      rec('client.createTag', name);
      return next(script.createTag, () => ok({ id: 'tag-new', name }));
    },
  };
  const store = {
    save: async (p: PendingImport) => {
      rec('store.save', p);
      await pendingStore.save(p);
    },
    get: async (id: string) => {
      rec('store.get', id);
      return pendingStore.get(id);
    },
    purge: async (p: PendingImport) => {
      rec('store.purge', p);
      await pendingStore.purge(p);
    },
  };
  let id = 0;
  const orchestrator = createOrchestrator({
    client: client as unknown as HomeBoxClient,
    store,
    downloadDetected: async (tabId: number, url: string) => {
      rec('downloadDetected', tabId, url);
      return ok({ base64: PDF_B64 });
    },
    fetchPhoto: async (photo: DraftPhoto) => {
      rec('fetchPhoto', photo);
      return ok(photoOk as FetchedPhoto);
    },
    rememberLocation: async (locationId: string) => {
      rec('rememberLocation', locationId);
    },
    notify: (p) => rec('notify', p),
    newId: () => `p${++id}`,
  });
  return { orchestrator, trace };
}

const LIVRE: TemplateOut = {
  id: 'tpl-1',
  name: 'Livre',
  updatedAt: '2026-11-01T10:00:00Z',
  defaultInsured: true,
  defaultManufacturer: 'Éditions Exemple',
  fields: [
    { id: 'tf1', type: 'text', name: 'Auteur', textValue: '' },
    { id: 'tf2', type: 'text', name: 'Collection', textValue: 'Poche' },
  ],
};
/** Fields copied by HomeBox on the created object (text only). */
const CREATED_FIELDS: EntityField[] = [
  { id: 'f1', type: 'text', name: 'Auteur', textValue: '', numberValue: 0, booleanValue: false },
  {
    id: 'f2',
    type: 'text',
    name: 'Collection',
    textValue: 'Poche',
    numberValue: 0,
    booleanValue: false,
  },
];
/** Fields read back after the PUT: the confirmed values. */
const READ_FIELDS: EntityField[] = [
  {
    id: 'f1',
    type: 'text',
    name: 'Auteur',
    textValue: 'Jane Doe',
    numberValue: 0,
    booleanValue: false,
  },
  {
    id: 'f2',
    type: 'text',
    name: 'Collection',
    textValue: 'Poche',
    numberValue: 0,
    booleanValue: false,
  },
];

let FP = '';
beforeAll(async () => {
  const res = await normalizeTemplate(LIVRE);
  if (!res.ok) throw new Error('fixture');
  FP = res.value.fingerprint;
});

const LOC = { id: 'loc-1', path: ['Maison', 'Bureau'] };
const choice = (over: Partial<TemplateChoice> = {}): TemplateChoice => ({
  id: 'tpl-1',
  name: 'Livre',
  fingerprint: FP,
  insured: true,
  manufacturer: 'Éditions Exemple',
  modelNumber: '',
  fields: [
    {
      type: 'text',
      kind: 'text',
      name: 'Auteur',
      textValue: 'Jane Doe',
      numberValue: 0,
      booleanValue: false,
    },
    {
      type: 'text',
      kind: 'text',
      name: 'Collection',
      textValue: 'Poche',
      numberValue: 0,
      booleanValue: false,
    },
  ],
  ...over,
});
const withTemplate = (over: Partial<ImportDraft> = {}): ImportDraft =>
  draft({
    photo: draftPhoto(),
    location: LOC,
    tags: [{ name: 'Livres', id: 'tag-1' }],
    template: choice(),
    ...over,
  });

const callsOf = (trace: [string, ...unknown[]][], name: string) =>
  trace.filter((c) => c[0] === name);
const pendingOf = (r: Result<PendingImport[]>) => (r.ok ? r.value[0]! : null);

const unknownChoice = (): TemplateChoice =>
  choice({
    fields: [
      ...choice().fields,
      {
        type: 'foo',
        kind: 'unknown',
        name: 'Bizarre',
        textValue: 'v',
        numberValue: 0,
        booleanValue: false,
      },
    ],
  });
const base = { photo: null, tags: undefined };

describe('issue #129 - unknown field type', () => {
  it('read-back mismatch with an unknown field: TEMPLATE_FIELD_UNSUPPORTED', async () => {
    const { orchestrator } = recorder({}); // read-back lacks the unknown field
    const res = await orchestrator.startImport(
      5,
      [withTemplate({ ...base, template: unknownChoice() })],
      [],
    );
    const p = pendingOf(res)!;
    expect(p.error).toBe('TEMPLATE_FIELD_UNSUPPORTED');
    expect(p.templateFieldsError).toBe('TEMPLATE_FIELD_UNSUPPORTED');
  });

  it('same mismatch without unknown field: TEMPLATE_FIELDS_FAILED', async () => {
    const { orchestrator } = recorder({
      get: [
        ok({ id: 'e1', name: 'x', tags: [], fields: CREATED_FIELDS }),
        ok({ id: 'e1', name: 'x', tags: [], fields: CREATED_FIELDS }),
      ],
    });
    const p = pendingOf(await orchestrator.startImport(5, [withTemplate(base)], []))!;
    expect(p.error).toBe('TEMPLATE_FIELDS_FAILED');
  });

  it('PUT failing with an unknown field: TEMPLATE_FIELD_UNSUPPORTED; access error kept', async () => {
    const a = recorder({ update: [err('UPDATE_FAILED', 500)] });
    const pa = pendingOf(
      await a.orchestrator.startImport(
        5,
        [withTemplate({ ...base, template: unknownChoice() })],
        [],
      ),
    )!;
    expect(pa.error).toBe('TEMPLATE_FIELD_UNSUPPORTED');
    const b = recorder({ update: [err('UNAUTHORIZED', 401)] });
    const pb = pendingOf(
      await b.orchestrator.startImport(
        5,
        [withTemplate({ ...base, template: unknownChoice() })],
        [],
      ),
    )!;
    expect(pb.error).toBe('UNAUTHORIZED');
  });
});

describe('issue #129 - template re-checked before each item', () => {
  it('fingerprint changed after item 1: item 1 created, item 2 failed TEMPLATE_CHANGED and not created', async () => {
    const changed = {
      ...LIVRE,
      updatedAt: '2026-12-01T10:00:00Z',
      fields: [{ ...LIVRE.fields![0]!, name: 'Autre' }],
    };
    const { orchestrator, trace } = recorder({ getTemplate: [ok(LIVRE), ok(changed)] });
    const res = await orchestrator.startImport(
      5,
      [withTemplate(base), withTemplate({ ...base, name: 'Second' })],
      [],
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value[0]!.entityId).toBe('e1');
    expect(res.value[1]!.entityId).toBeNull();
    expect(res.value[1]).toMatchObject({ status: 'failed', error: 'TEMPLATE_CHANGED' });
    expect(res.value[1]!.steps.create).toBe('failed');
    expect(callsOf(trace, 'client.createFromTemplate')).toHaveLength(1);
    expect((await pendingStore.get(res.value[1]!.id))?.error).toBe('TEMPLATE_CHANGED');
  });

  it('unchanged template: one read per templated item, first item not read twice', async () => {
    const { orchestrator, trace } = recorder({});
    await orchestrator.startImport(
      5,
      [withTemplate(base), withTemplate({ ...base, name: 'Second' })],
      [],
    );
    expect(callsOf(trace, 'client.getTemplate')).toHaveLength(2);
  });

  it('batch without template: no getTemplate call', async () => {
    const { orchestrator, trace } = recorder({});
    await orchestrator.startImport(5, [draft({ photo: null }), draft({ photo: null })], []);
    expect(callsOf(trace, 'client.getTemplate')).toHaveLength(0);
  });
});
