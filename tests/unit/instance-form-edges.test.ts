import { mount } from '@vue/test-utils';
import type { ConfigView, InstanceView } from '@/shared/types';
import InstanceForm from '@/ui/options/InstanceForm.vue';

/** Form of an instance (spec 016): edit mode without the instance to change. Fictitious values only. */
const INSTANCE: InstanceView = {
  id: 'inst-a',
  name: 'Maison',
  baseUrl: 'https://homebox.example.com',
  maskedKey: 'hb_••••xxxx',
  lastCheck: null,
  keyState: 'ready',
};
const VIEW: ConfigView = { configured: true, locked: false, instances: [INSTANCE] };
const form = (instance: InstanceView | null) =>
  mount(InstanceForm, { props: { view: VIEW, mode: 'edit', instance } });
const value = (w: ReturnType<typeof form>, name: string) =>
  w.get<HTMLInputElement>(`input[name="${name}"]`).element.value;

describe('InstanceForm: edit mode without an instance', () => {
  it('starts as an empty add form, where the key is required', () => {
    const w = form(null);
    expect(w.find('form.instance-form').exists()).toBe(true);
    expect([value(w, 'name'), value(w, 'baseUrl')]).toEqual(['', '']);
    expect(w.get('input[name="apiKey"]').attributes('required')).toBeDefined();
  });

  it('the instance removed meanwhile does not erase what is shown', async () => {
    const w = form(INSTANCE);
    await w.get('input[name="name"]').setValue('Grenier');
    await w.setProps({ instance: null });
    expect([value(w, 'name'), value(w, 'baseUrl')]).toEqual(['Grenier', INSTANCE.baseUrl]);
  });
});
