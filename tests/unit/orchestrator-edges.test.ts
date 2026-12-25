import type { EntityOut, TemplateOut } from '@/background/homebox/types';
import { settleTags } from '@/background/import/steps/tags';
import { normalizeTemplate } from '@/background/templates/normalize';
import { getMessage } from '@/platform/i18n';
import { fail, ok, type Result } from '@/shared/errors';
import type {
  ImportDraft,
  OrderFieldValue,
  PendingImport,
  TemplateChoice,
  TemplateFieldValue,
} from '@/shared/types';
import {
  ITEM_ID,
  NUMBER,
  completeDraft,
  completionSetup,
  existing,
  firstOf,
} from '../contract/completion-harness';
import { draft, invoice } from '../contract/orchestrator-harness';

/**
 * Resumes and rare answers of the import steps (specs 018, 019, 021, 025), on the simulated HomeBox of the completion
 * tests: each case checks what is written again, what is left untouched and the state reported. Fictitious values only.
 */

const CREATED = 'created';
const offline = () => fail('HOMEBOX_UNREACHABLE');
const ORDER: OrderFieldValue[] = [{ role: 'orderNumber', name: 'Order number', value: NUMBER }];
const AUTHOR: TemplateFieldValue = {
  type: 'text',
  kind: 'text',
  name: 'Auteur',
  textValue: 'Jane Doe',
  numberValue: 0,
  booleanValue: false,
};
const TEMPLATE_OUT: TemplateOut = {
  id: 'tpl-1',
  name: 'Livre',
  fields: [{ id: 'tf1', type: 'text', name: 'Auteur', textValue: '' }],
};
const LOCATION = { id: 'loc-1', path: ['Maison'] };
const TAGGED: Partial<ImportDraft> = { documents: [], tags: [{ name: 'Amazon' }] };

let template: TemplateChoice;
beforeAll(async () => {
  const detail = await normalizeTemplate(TEMPLATE_OUT);
  if (!detail.ok) throw new Error('fixture');
  template = {
    id: 'tpl-1',
    name: 'Livre',
    fingerprint: detail.value.fingerprint,
    insured: false,
    manufacturer: '',
    modelNumber: '',
    fields: [AUTHOR],
  };
});

/** The simulated HomeBox, with a template whose created item is stored like any other. */
function hbSetup(script: Parameters<typeof completionSetup>[0] = {}) {
  const hb = completionSetup(script);
  hb.client.getTemplate.mockResolvedValue(ok(TEMPLATE_OUT) as never);
  hb.client.createFromTemplate.mockImplementation(async () => {
    const item: EntityOut = { id: CREATED, name: 'x', tags: [], attachments: [], fields: [] };
    hb.items.set(CREATED, item);
    return ok(item);
  });
  return hb;
}
type Hb = ReturnType<typeof hbSetup>;

const templated = (over: Partial<ImportDraft> = {}) =>
  draft({ documents: [], location: LOCATION, template, ...over });

const start = async (hb: Hb, d: ImportDraft) =>
  firstOf(await hb.orchestrator.startImport(5, [d], []));

async function retry(hb: Hb, first: PendingImport): Promise<PendingImport> {
  const res = await hb.orchestrator.retryImport(first.id);
  if (!res.ok) throw new Error(res.error);
  return res.value;
}

/** Calls of one kind made after `from`, to isolate what a resume does. */
const since = (hb: Hb, from: number, method: string) =>
  hb.calls.slice(from).filter((c) => c.startsWith(method));

describe('resume of the order fields (spec 019)', () => {
  it('purchase not saved and item unreadable: nothing is written, both steps stay failed', async () => {
    const hb = hbSetup();
    hb.client.updateEntity.mockResolvedValueOnce(offline());
    const first = await start(hb, draft({ documents: [], orderFields: ORDER }));
    expect(first.steps).toMatchObject({ update: 'failed', orderFields: 'failed' });

    hb.client.getEntity.mockResolvedValueOnce(offline());
    const again = await retry(hb, first);
    expect(again.steps).toMatchObject({ update: 'failed', orderFields: 'failed' });
    expect(again.status).toBe('partial');
    expect(hb.client.updateEntity).toHaveBeenCalledTimes(1);
  });

  it('fields left and item unreadable: no PUT, the fields stay failed', async () => {
    const hb = hbSetup();
    hb.client.getEntity.mockResolvedValueOnce(offline()); // read-back of the first run
    const first = await start(hb, draft({ documents: [], orderFields: ORDER }));
    expect(first.steps).toMatchObject({ update: 'done', orderFields: 'failed' });

    hb.client.getEntity.mockResolvedValueOnce(offline());
    const again = await retry(hb, first);
    expect(again.steps.orderFields).toBe('failed');
    expect(again.orderFieldsError).toBe('ORDER_FIELDS_FAILED');
    expect(hb.client.updateEntity).toHaveBeenCalledTimes(1);
  });

  it('fields and tags left: one PUT carries both', async () => {
    const hb = hbSetup();
    hb.client.createTag.mockResolvedValueOnce(fail('TAG_FAILED') as never);
    hb.client.getEntity.mockResolvedValueOnce(offline());
    const first = await start(hb, draft({ ...TAGGED, orderFields: ORDER }));
    expect(first.steps).toMatchObject({ tags: 'failed', orderFields: 'failed' });

    const again = await retry(hb, first);
    expect(again.status).toBe('success');
    expect(again.steps).toMatchObject({ tags: 'done', orderFields: 'done' });
    expect(hb.puts).toHaveLength(2);
    expect(hb.puts[1]!.body.tagIds).toEqual(['tag-1']);
    expect(hb.puts[1]!.body.fields?.map((f) => f.name)).toEqual(['Order number']);
  });

  it('fields written, only a document left: the resume sends no PUT', async () => {
    const hb = hbSetup({ attach: [fail('ATTACHMENT_FAILED', 500)] });
    const first = await start(hb, draft({ orderFields: ORDER }));
    expect(first.steps).toMatchObject({ update: 'done', orderFields: 'done' });

    const again = await retry(hb, first);
    expect(again.status).toBe('success');
    expect(hb.puts).toHaveLength(1);
  });

  it('fields written, only a tag left: the resume sends a PUT for the tag', async () => {
    const hb = hbSetup();
    hb.client.createTag.mockResolvedValueOnce(fail('TAG_FAILED') as never);
    const first = await start(hb, draft({ ...TAGGED, orderFields: ORDER }));
    expect(first.steps).toMatchObject({ tags: 'failed', orderFields: 'done' });

    const again = await retry(hb, first);
    expect(again.steps).toMatchObject({ tags: 'done', orderFields: 'done' });
    expect(hb.puts).toHaveLength(2);
    expect(hb.items.get(CREATED)!.fields?.map((f) => f.textValue)).toEqual([NUMBER]);
    expect(hb.items.get(CREATED)!.tags?.map((t) => t.id)).toEqual(['tag-1']);
  });

  it('order fields written, template fields not read back: the resume writes the template fields', async () => {
    const hb = hbSetup();
    const onlyOrder: EntityOut = {
      id: CREATED,
      name: 'x',
      fields: [{ type: 'text', name: 'Order number', textValue: NUMBER }],
    };
    hb.client.getEntity.mockResolvedValueOnce(ok(onlyOrder));
    const first = await start(hb, templated({ orderFields: ORDER }));
    expect(first.steps).toMatchObject({ templateFields: 'failed', orderFields: 'done' });

    const again = await retry(hb, first);
    expect(again.status).toBe('success');
    expect(again.steps).toMatchObject({ templateFields: 'done', orderFields: 'done' });
    expect(hb.puts).toHaveLength(2);
  });
});

describe('template path (spec 018): rare answers and resumes', () => {
  it('a template that became unusable refuses the import before any creation', async () => {
    const hb = hbSetup();
    const fields = Array.from({ length: 101 }, (_, i) => ({ type: 'text', name: `Champ ${i}` }));
    hb.client.getTemplate.mockResolvedValue(ok({ ...TEMPLATE_OUT, fields }) as never);
    expect(await hb.orchestrator.startImport(5, [templated()], [])).toEqual({
      ok: false,
      error: 'TEMPLATES_UNAVAILABLE',
    });
    expect(hb.client.createFromTemplate).not.toHaveBeenCalled();
  });

  it('an empty description is not sent at the creation from the template', async () => {
    const hb = hbSetup();
    await start(hb, templated({ description: '' }));
    expect(hb.client.createFromTemplate).toHaveBeenCalledWith(
      'tpl-1',
      expect.objectContaining({ description: undefined, parentId: 'loc-1' }),
    );
  });

  it('purchase not saved and item unreadable: no PUT, the template fields fail', async () => {
    const hb = hbSetup();
    hb.client.updateEntity.mockResolvedValueOnce(offline());
    const first = await start(hb, templated());
    expect(first.steps).toMatchObject({ update: 'failed', templateFields: 'failed' });

    hb.client.getEntity.mockResolvedValueOnce(offline());
    const again = await retry(hb, first);
    expect(again.steps).toMatchObject({ update: 'failed', templateFields: 'failed' });
    expect(hb.client.updateEntity).toHaveBeenCalledTimes(1);
  });

  it('fields left and item unreadable: no PUT, the fields stay failed', async () => {
    const hb = hbSetup();
    hb.client.getEntity.mockResolvedValueOnce(offline());
    const first = await start(hb, templated());
    expect(first.steps).toMatchObject({ update: 'done', templateFields: 'failed' });

    hb.client.getEntity.mockResolvedValueOnce(offline());
    const again = await retry(hb, first);
    expect(again.steps.templateFields).toBe('failed');
    expect(hb.client.updateEntity).toHaveBeenCalledTimes(1);
  });

  it('template fields written, only a tag left: the PUT of the resume carries the tag', async () => {
    const hb = hbSetup();
    hb.client.createTag.mockResolvedValueOnce(fail('TAG_FAILED') as never);
    const first = await start(hb, templated({ tags: [{ name: 'Amazon' }] }));
    expect(first.steps).toMatchObject({ tags: 'failed', templateFields: 'done' });

    const again = await retry(hb, first);
    expect(again.status).toBe('success');
    expect(hb.puts).toHaveLength(2);
    expect(hb.puts[1]!.body.tagIds).toEqual(['tag-1']);
  });

  it('template fields written, only a document left: the resume sends no PUT', async () => {
    const hb = hbSetup({ attach: [fail('ATTACHMENT_FAILED', 500)] });
    const first = await start(hb, templated({ documents: [invoice] }));
    expect(first.steps.templateFields).toBe('done');

    const again = await retry(hb, first);
    expect(again.status).toBe('success');
    expect(hb.puts).toHaveLength(1);
  });
});

describe('resume of the tags (spec 014)', () => {
  const tagsLeft = async () => {
    const hb = hbSetup();
    hb.client.createTag.mockResolvedValueOnce(fail('TAG_FAILED') as never);
    const first = await start(hb, draft(TAGGED));
    expect(first.steps).toMatchObject({ update: 'done', tags: 'failed' });
    return { hb, first, from: hb.calls.length };
  };

  it('the tag still cannot be created: the item is neither read nor written', async () => {
    const { hb, first, from } = await tagsLeft();
    hb.client.createTag.mockResolvedValueOnce(fail('TAG_FAILED') as never);
    const again = await retry(hb, first);
    expect(again.failedTags).toEqual(['Amazon']);
    expect(since(hb, from, 'GET /entities/')).toEqual([]);
    expect(since(hb, from, 'PUT')).toEqual([]);
  });

  it('the item cannot be read: no PUT, the tag stays failed', async () => {
    const { hb, first, from } = await tagsLeft();
    hb.client.getEntity.mockResolvedValueOnce(offline());
    const again = await retry(hb, first);
    expect(again.steps.tags).toBe('failed');
    expect(again.failedTags).toEqual(['Amazon']);
    expect(since(hb, from, 'PUT')).toEqual([]);
  });

  it('a draft without tags has nothing left to apply', () => {
    const p = { draft: draft(), steps: { tags: 'failed' }, failedTags: ['x'] } as PendingImport;
    expect(settleTags(p, { resolved: [], failed: [], error: null }, true)).toBeNull();
    expect(p.steps.tags).toBe('done');
    expect(p.failedTags).toBeUndefined();
  });
});

type AddExternalLink = (id: string, link: { url: string; title: string }) => Promise<Result<void>>;

describe('order page link (spec 025)', () => {
  const withLinks = () => {
    const hb = hbSetup();
    const addExternalLink = vi.fn<AddExternalLink>(async () => ok(undefined));
    Object.assign(hb.client, { addExternalLink });
    return { hb, addExternalLink };
  };

  it('resume of an item read without attachments: the link is sent again', async () => {
    const { hb, addExternalLink } = withLinks();
    addExternalLink.mockResolvedValueOnce(offline());
    const first = await start(hb, draft({ documents: [], orderLink: true }));
    expect(first.steps.orderLink).toBe('failed');

    hb.client.getEntity.mockResolvedValueOnce(ok({ id: CREATED, name: 'x' }));
    const again = await retry(hb, first);
    expect(again.steps.orderLink).toBe('done');
    expect(addExternalLink).toHaveBeenCalledTimes(2);
  });

  it('an unknown shop is named by its host in the title, without the order number', async () => {
    const { hb, addExternalLink } = withLinks();
    const pageUrl = 'https://shop.example.com/orders/1';
    await start(hb, draft({ documents: [], orderLink: true, pageUrl }));
    expect(addExternalLink).toHaveBeenCalledWith(CREATED, {
      url: pageUrl,
      title: getMessage('orderLink.title', ['example.com']),
    });
  });
});

describe('completion of an existing item (spec 021): rare reads and resumes', () => {
  const TAGS = [{ id: 't-amazon', name: 'Amazon' }];

  it('a quantity skipped on two resumes is reported once', async () => {
    const hb = hbSetup({ items: [existing()], tags: TAGS });
    hb.client.updateEntity.mockResolvedValueOnce(offline()).mockResolvedValueOnce(offline());
    const first = await start(
      hb,
      completeDraft(['purchasePrice'], { documents: [], photo: null }, { quantityIncrease: 1 }),
    );
    hb.items.get(ITEM_ID)!.quantity = 7;
    const second = await retry(hb, first);
    expect(second.completion?.skipped).toEqual(['quantity']);

    const third = await retry(hb, second);
    expect(third.completion?.skipped).toEqual(['quantity']);
    expect(hb.items.get(ITEM_ID)!.quantity).toBe(7);
  });

  it('an item read without quantity counts as none', async () => {
    const hb = hbSetup({ items: [existing({ quantity: undefined })], tags: TAGS });
    await start(hb, completeDraft([], { documents: [], photo: null }, { quantityIncrease: 2 }));
    expect(hb.puts[0]!.body.quantity).toBe(2);
  });

  it('tags applied, a document left: the resume sends no second PUT', async () => {
    const hb = hbSetup({
      items: [existing()],
      tags: TAGS,
      attach: [fail('ATTACHMENT_FAILED', 500)],
    });
    const first = await start(hb, completeDraft(['tag:amazon', 'doc:detected-0'], { photo: null }));
    expect(first.steps).toMatchObject({ update: 'done', tags: 'done' });

    const again = await retry(hb, first);
    expect(again.status).toBe('success');
    expect(hb.puts).toHaveLength(1);
  });

  it('PUT refused: the confirmed order fields are reported as not written', async () => {
    const hb = hbSetup({ items: [existing()], tags: TAGS });
    hb.client.updateEntity.mockResolvedValueOnce(offline());
    const p = await start(
      hb,
      completeDraft(['field:orderNumber'], { documents: [], photo: null, orderFields: ORDER }),
    );
    expect(p.steps).toMatchObject({ update: 'failed', orderFields: 'failed' });
    expect(p.orderFieldsError).toBe('ORDER_FIELDS_FAILED');
  });

  it('a tag that cannot be created and nothing else to write: no PUT, the tag is reported', async () => {
    const hb = hbSetup({ items: [existing()] });
    hb.client.createTag.mockResolvedValueOnce(fail('TAG_FAILED') as never);
    const p = await start(hb, completeDraft(['tag:amazon'], { documents: [], photo: null }));
    expect(hb.puts).toEqual([]);
    expect(p.steps).toMatchObject({ update: 'done', tags: 'failed' });
    expect(p.completion?.noChange).toBe(true);
    expect(p.error).toBe('TAG_FAILED');
  });

  it('tags of the item unknown: nothing is written, the order fields fail too', async () => {
    const hb = hbSetup({ items: [existing({ tags: undefined })] });
    const p = await start(
      hb,
      completeDraft(['field:orderNumber'], { documents: [], photo: null, orderFields: ORDER }),
    );
    expect(hb.puts).toEqual([]);
    expect(p.steps).toMatchObject({ update: 'failed', orderFields: 'failed' });
    expect(p.steps.tags).toBeUndefined();
  });

  it('a document already sent is not sent again on a resume', async () => {
    const hb = hbSetup({
      items: [existing()],
      tags: TAGS,
      attach: [null, fail('ATTACHMENT_FAILED', 500)],
    });
    const second = { ...invoice, id: 'detected-1', label: 'bon.pdf' };
    const first = await start(
      hb,
      completeDraft(['doc:detected-0', 'doc:detected-1'], {
        documents: [invoice, second],
        photo: null,
      }),
    );
    expect(first.steps.attachments).toEqual({ 'detected-0': 'done', 'detected-1': 'failed' });

    const again = await retry(hb, first);
    expect(again.status).toBe('success');
    expect(hb.uploads.map((u) => u.file.filename)).toEqual([invoice.label, 'bon.pdf', 'bon.pdf']);
  });
});

describe('retry and abandon refusals', () => {
  it('a refused manual file: nothing is sent and the import is left as it was', async () => {
    const hb = hbSetup({ attach: [fail('ATTACHMENT_FAILED', 500)] });
    const first = await start(hb, draft());
    const from = hb.calls.length;
    const notPdf = { docId: 'detected-0', filename: 'a.pdf', base64: btoa('plain text') };
    expect(await hb.orchestrator.retryImport(first.id, [notPdf])).toEqual({
      ok: false,
      error: 'NOT_A_PDF',
    });
    expect(hb.calls.slice(from)).toEqual([]);
  });

  it('abandoning an import that no longer exists succeeds without effect', async () => {
    const hb = hbSetup();
    expect(await hb.orchestrator.abandonImport('p-unknown')).toEqual(ok(undefined));
    expect(hb.calls).toEqual([]);
  });
});
