import { mount } from '@vue/test-utils';
import OrderFieldsSection from '@/ui/components/OrderFieldsSection.vue';
import type { OrderFieldRow } from '@/ui/popup/order-fields';
import { loadCatalog, makeGetMessage } from './i18n-harness';

/** Order fields of a product (spec 019): rows without the details of the template field. */
const tr = makeGetMessage(loadCatalog('fr'));
const row = (over: Partial<OrderFieldRow>): OrderFieldRow => ({
  role: 'merchant',
  name: 'Boutique',
  value: 'Amazon',
  state: 'create',
  error: null,
  ...over,
});
const section = (rows: OrderFieldRow[]) =>
  mount(OrderFieldsSection, {
    props: {
      rows,
      idPrefix: 'p',
      modelValue: {
        merchant: { value: 'Amazon', edited: false },
        orderUrl: { value: '', edited: false },
      },
    },
  });

describe('OrderFieldsSection: template field without details', () => {
  it('merged: the field is named by the order field itself', () => {
    const w = section([row({ state: 'merged' })]);
    expect(w.text()).toContain(tr('orderFields.merged', ['Boutique']));
  });

  it('conflict: the value is not editable and the conflict is said without a type', () => {
    const w = section([row({ state: 'conflict' })]);
    expect(w.find('input').exists()).toBe(false);
    expect(w.get('output').text()).toBe(tr('orderFields.typeConflict', ['Boutique', '']).trim());
  });
});
