import { mount } from '@vue/test-utils';
import type { DetectedOrder } from '@/shared/messages';
import OrderPicker from '@/ui/popup/OrderPicker.vue';
import { loadCatalog, makeGetMessage } from './i18n-harness';

/** Choice of the order (issue #227): products whose name was not read. Fictitious values only. */
const tr = makeGetMessage(loadCatalog('fr'));
const none = { value: null, reason: 'not_found' as const };
const found = <T>(value: T) => ({ value, selector: 'x' });

const order = (...names: (string | null)[]) =>
  ({
    purchase: {
      orderNumber: found('999-0000000-0000001'),
      orderDate: none,
      products: names.map((name) => ({ name: name === null ? none : found(name) })),
    },
    warnings: [],
  }) as unknown as DetectedOrder;

describe('OrderPicker: unreadable product names', () => {
  it('only the names that were read are listed and counted', () => {
    const w = mount(OrderPicker, {
      props: { orders: [order(null, 'Roman exemple', null, 'Jeu exemple')], focused: 0 },
    });
    expect(w.get('button').text()).toContain(tr('orders.moreProducts', ['Roman exemple', '1']));
  });
});
