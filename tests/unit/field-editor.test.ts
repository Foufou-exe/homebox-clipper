import { mount } from '@vue/test-utils';
import { reactive } from 'vue';
import type { ImportDraft } from '@/shared/types';
import FieldEditor from '@/ui/components/FieldEditor.vue';
import { draft as makeDraft } from '../contract/orchestrator-harness';
import { loadCatalog, makeGetMessage } from './i18n-harness';

const fr = loadCatalog('fr');

const mountEditor = (
  over: Partial<ImportDraft> = {},
  missing?: string[],
  ownCurrency: string | null = null,
) => {
  const model = reactive(makeDraft({ documents: [], ...over }));
  const w = mount(FieldEditor, {
    props: {
      modelValue: model,
      'onUpdate:modelValue': (v: ImportDraft) => w.setProps({ modelValue: v }),
      missing,
      ownCurrency,
    },
  });
  return w;
};
const model = (w: ReturnType<typeof mountEditor>) => w.props('modelValue') as ImportDraft;
const input = (w: ReturnType<typeof mountEditor>, suffix: string) =>
  w.get(`input[id$="-${suffix}"]`);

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
    const w = mountEditor({}, [
      'name',
      'purchasePrice',
      'purchaseDate',
      'orderNumber',
      'purchaseFrom',
    ]);
    expect(w.findAll('.missing')).toHaveLength(5);
    expect(mountEditor().findAll('.missing')).toHaveLength(0);
  });

  it('collection currency unread: warns when the currency is not EUR, and only then', () => {
    expect(mountEditor({ currency: 'USD' }).find('.warn').text()).toContain('USD');
    expect(mountEditor({ currency: 'EUR' }).find('.warn').exists()).toBe(false);
  });

  // #249: detected currency, currency of the collection, currency shown.
  it.each([
    ['EUR', 'USD', 'EUR'],
    ['USD', 'CAD', 'USD'],
    ['$', 'EUR', '$'],
  ])('%s detected in a %s collection: shows %s and names both', (detected, own, shown) => {
    const w = mountEditor({ currency: detected }, undefined, own);
    expect(w.get('.warn').text()).toBe(
      fr['fields.currencyMismatch']!.replace('$1', () => shown).replace('$2', () => own),
    );
    expect(w.get('label[for$="-price"]').text()).toContain(`(${shown})`);
  });

  it.each([
    ['CAD', 'CAD', 'CAD'],
    ['', 'USD', 'USD'],
    ['', null, 'EUR'],
    ['EUR', 'EUR', 'EUR'],
  ])('%j detected in a %s collection: shows %s without warning', (detected, own, shown) => {
    const w = mountEditor({ currency: detected }, undefined, own);
    expect(w.find('.warn').exists()).toBe(false);
    expect(w.get('label[for$="-price"]').text()).toContain(`(${shown})`);
    expect(w.find('.hb-field__suffix').exists()).toBe(shown === 'EUR');
  });

  it.each(['USD', 'CAD'])('a bare `$` guessed from a %s collection: the guess is said', (own) => {
    const w = mountEditor({ currency: '$' }, undefined, own);
    expect(w.get('.warn').text()).toBe(makeGetMessage(fr)('fields.currencyGuessed', own));
    expect(w.get('label[for$="-price"]').text()).toContain(`(${own})`);
  });

  it.each([
    ['name', '', 'fields.errors.nameRequired', 'Clavier'],
    ['price', '-5', 'fields.errors.priceInvalid', '5'],
    ['qty', '0', 'fields.errors.quantityInvalid', '1'],
    ['date', '2999-01-01', 'fields.errors.dateInFuture', '2026-10-22'],
    ['seller', 'x'.repeat(256), 'fields.errors.sellerTooLong', 'Amazon'],
  ])(
    'an invalid %s is marked, with its error tied to the field',
    async (suffix, bad, message, good) => {
      const w = mountEditor();
      expect(w.findAll('[role="alert"]')).toHaveLength(0);
      await input(w, suffix).setValue(bad);
      expect(input(w, suffix).attributes('aria-invalid')).toBe('true');
      const alert = w.get('[role="alert"]');
      expect(alert.text()).toBe(fr[message]);
      expect(input(w, suffix).attributes('aria-describedby')).toBe(alert.attributes('id'));
      await input(w, suffix).setValue(good);
      expect(w.findAll('[role="alert"]')).toHaveLength(0);
      expect(input(w, suffix).attributes('aria-invalid')).toBeUndefined();
    },
  );
});

describe('FieldEditor: description', () => {
  it('a description that is too long is marked, with its error tied to the field', async () => {
    const w = mountEditor();
    const description = w.get('textarea');
    await description.setValue('a'.repeat(1001));
    const alert = w.get('[role="alert"]');
    expect(alert.text()).toBe(fr['fields.errors.descriptionTooLong']);
    expect(description.attributes('aria-describedby')).toBe(alert.attributes('id'));
  });
});
