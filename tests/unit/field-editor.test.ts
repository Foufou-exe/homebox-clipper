import { mount } from '@vue/test-utils';
import { reactive } from 'vue';
import type { ImportDraft } from '@/shared/types';
import FieldEditor from '@/ui/components/FieldEditor.vue';
import { draft as makeDraft } from '../contract/orchestrator-harness';

const mountEditor = (over: Partial<ImportDraft> = {}, missing?: string[]) => {
  const model = reactive(makeDraft({ documents: [], ...over }));
  const w = mount(FieldEditor, {
    props: {
      modelValue: model,
      'onUpdate:modelValue': (v: ImportDraft) => w.setProps({ modelValue: v }),
      missing,
    },
  });
  return w;
};
const model = (w: ReturnType<typeof mountEditor>) => w.props('modelValue') as ImportDraft;
const input = (w: ReturnType<typeof mountEditor>, suffix: string) => w.get(`input[id$="-${suffix}"]`);

describe('FieldEditor', () => {
  it('price: a decimal comma is accepted, an empty or invalid entry clears the price', async () => {
    const w = mountEditor();
    await input(w, 'price').setValue('12,5');
    expect(model(w).purchasePrice).toBe(12.5);
    await input(w, 'price').setValue('abc');
    expect(model(w).purchasePrice).toBeNull();
    await input(w, 'price').setValue('7');
    await input(w, 'price').setValue('  ');
    expect(model(w).purchasePrice).toBeNull();
  });

  it('price: shows an empty field when no price is known', () => {
    const w = mountEditor({ purchasePrice: null });
    expect((input(w, 'price').element as HTMLInputElement).value).toBe('');
  });

  it('order number: edge spaces are trimmed, an empty entry becomes null', async () => {
    const w = mountEditor();
    await input(w, 'order').setValue('  999-0000000-0000001  ');
    expect(model(w).orderNumber).toBe('999-0000000-0000001');
    await input(w, 'order').setValue('   ');
    expect(model(w).orderNumber).toBeNull();
  });

  it('date: clearing the field stores null', async () => {
    const w = mountEditor();
    await input(w, 'date').setValue('2026-10-22');
    expect(model(w).purchaseDate).toBe('2026-10-22');
    await input(w, 'date').setValue('');
    expect(model(w).purchaseDate).toBeNull();
  });

  it('flags every field the detection did not find', () => {
    const w = mountEditor({}, ['name', 'purchasePrice', 'purchaseDate', 'orderNumber', 'purchaseFrom']);
    expect(w.findAll('.missing')).toHaveLength(5);
    expect(mountEditor().findAll('.missing')).toHaveLength(0);
  });

  it('warns when the currency is not EUR, and only then', () => {
    expect(mountEditor({ currency: 'USD' }).find('.warn').text()).toContain('USD');
    expect(mountEditor({ currency: 'EUR' }).find('.warn').exists()).toBe(false);
  });

  it('lists the validation errors in an alert', async () => {
    const w = mountEditor({ name: '' });
    expect(w.find('ul.errors[role="alert"]').exists()).toBe(true);
    await input(w, 'name').setValue('Clavier');
    expect(w.find('ul.errors').exists()).toBe(false);
  });
});
