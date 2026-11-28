import { fail, ok, type Result } from '@/shared/errors';
import type { CompletionPreview, ImportDraft } from '@/shared/types';
import { previewItem, type PreviewRequest } from '@/ui/popup/completion';
import { emptyDraft } from '@/ui/popup/drafts';

/** Preview of one completion (spec 021; issue #151: extracted from SummaryView, unchanged). Fictitious values only. */

const base: ImportDraft = {
  ...emptyDraft(),
  name: 'Produit fictif 1',
  orderNumber: '999-0000000-0000001',
  location: { id: 'loc-1', path: ['Maison'] },
  template: {
    id: 'tpl-1',
    name: 'Modèle',
    fingerprint: 'f',
    insured: false,
    manufacturer: '',
    modelNumber: '',
    fields: [],
  },
  entityTypeId: 'type-1',
  identifiers: { serialNumber: 'SN-1' },
};

const request: PreviewRequest = {
  key: 'B00FAKE001',
  product: 'Produit fictif 1',
  choice: {
    kind: 'complete',
    entityId: 'item-1',
    itemName: 'Objet existant',
    url: 'https://homebox.example.com/item/item-1',
  },
  base,
  hasTemplate: true,
  hasLocation: true,
};

const preview: CompletionPreview = {
  entityId: 'item-1',
  itemName: 'Objet existant',
  quantity: 1,
  changes: [],
  filled: [],
};

describe('previewItem', () => {
  it('reads the preview with the reduced draft and returns the item', async () => {
    const read = vi.fn<(draft: ImportDraft) => Promise<Result<CompletionPreview>>>(() =>
      Promise.resolve(ok(preview)),
    );
    const item = await previewItem(request, read);
    const sent = read.mock.calls[0]?.[0];
    expect(sent?.location).toBeNull();
    for (const key of ['template', 'entityTypeId', 'identifiers', 'complete'])
      expect(sent).not.toHaveProperty(key);
    expect(item).toEqual({
      key: 'B00FAKE001',
      product: 'Produit fictif 1',
      entityId: 'item-1',
      itemName: 'Objet existant',
      url: 'https://homebox.example.com/item/item-1',
      draft: sent,
      hasTemplate: true,
      hasLocation: true,
      preview,
      error: null,
    });
  });

  it('an error answer is kept, a missing or thrown answer is HOMEBOX_UNREACHABLE', async () => {
    expect(
      (await previewItem(request, () => Promise.resolve(fail('INSTANCE_NOT_FOUND')))).error,
    ).toBe('INSTANCE_NOT_FOUND');
    const missing = await previewItem(request, () => Promise.resolve(undefined));
    expect(missing).toMatchObject({ preview: null, error: 'HOMEBOX_UNREACHABLE' });
    const thrown = await previewItem(request, () => Promise.reject(new Error('fictitious')));
    expect(thrown).toMatchObject({ preview: null, error: 'HOMEBOX_UNREACHABLE' });
  });
});
