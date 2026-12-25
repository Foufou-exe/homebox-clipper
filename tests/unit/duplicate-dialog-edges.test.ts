import { mount } from '@vue/test-utils';
import DuplicateDialog from '@/ui/components/DuplicateDialog.vue';
import type { LineChoice } from '@/ui/popup/completion';

/** Duplicate dialog (spec 021): going back to « create a new item ». Fictitious values only. */
const MATCH = { id: 'e1', name: 'Clavier HomeBox', url: 'https://homebox.example.com/item/e1' };

describe('DuplicateDialog: choice of creation', () => {
  it('choosing « create » again after an item sends that choice', async () => {
    const choices = new Map<string, LineChoice>([
      ['line-1', { kind: 'complete', entityId: 'e1', itemName: MATCH.name, url: MATCH.url }],
    ]);
    const w = mount(DuplicateDialog, {
      props: {
        groups: [
          {
            key: 'line-1',
            product: 'Clavier',
            matches: [MATCH],
            similar: [],
            moreSimilar: false,
          },
        ],
        unchecked: [],
        choices,
        previewing: false,
        submitting: false,
        idPrefix: 'dup',
      },
    });
    await w.get('input[value="create"]').trigger('change');
    expect(w.emitted('choose')).toEqual([['line-1', { kind: 'create' }]]);
  });
});
