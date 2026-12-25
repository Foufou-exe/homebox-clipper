import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import type { ConfigView, InstanceView } from '@/shared/types';
import InstancesCard from '@/ui/options/InstancesCard.vue';
import { loadCatalog } from './i18n-harness';

vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

/** Cards of the instances (spec 016): closing the panels. Fictitious values only. */
const fr = loadCatalog('fr');
const inst = (id: string, name: string): InstanceView => ({
  id,
  name,
  baseUrl: `https://${id}.example.com`,
  maskedKey: 'hb_••••xxxx',
  lastCheck: null,
  keyState: 'ready',
});
const A = inst('a', 'Maison');
const B = inst('b', 'Atelier');
const C = inst('c', 'Grenier');
const view = (instances: InstanceView[]): ConfigView => ({
  configured: true,
  locked: true,
  instances,
});

async function card(config: ConfigView = view([A, B, C])) {
  const w = mount(InstancesCard, { props: { view: config }, attachTo: document.body });
  await flushPromises();
  return w;
}
const button = (w: VueWrapper, text: string) => w.findAll('button').find((b) => b.text() === text)!;
async function openRename(w: VueWrapper) {
  await button(w, fr['instances.rename']!).trigger('click');
  await flushPromises();
}

beforeEach(() => {
  vi.mocked(send).mockReset();
  vi.mocked(send).mockResolvedValue(ok(undefined) as never);
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('InstancesCard: panels', () => {
  it('without instances in the view, only « add » is offered', async () => {
    const w = await card({ configured: false });
    expect(w.findAll('.instance-card')).toEqual([]);
    expect(button(w, fr['instances.add']!).attributes('disabled')).toBeUndefined();
  });

  it('a second click on « add » closes the form and gives the focus back', async () => {
    const w = await card();
    const add = button(w, fr['instances.add']!);
    await add.trigger('click');
    await add.trigger('click');
    await flushPromises();
    expect(w.find('form.instance-form').exists()).toBe(false);
    expect(document.activeElement).toBe(add.element);
  });

  it('Escape closes the renaming without sending anything', async () => {
    const w = await card();
    await openRename(w);
    await w.get('form.rename').trigger('keydown.esc');
    expect(w.find('form.rename').exists()).toBe(false);
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'instance/rename' }));
  });

  it('deleting the instance being renamed closes its panel', async () => {
    vi.stubGlobal('confirm', () => true);
    const w = await card();
    await openRename(w);
    await button(w, fr['instances.delete']!).trigger('click');
    await flushPromises();
    expect(w.find('form.rename').exists()).toBe(false);
    expect(w.emitted('changed')).toEqual([[true]]);
  });

  it('a rename answered after its card left the page still announces the change', async () => {
    let answer!: (v: unknown) => void;
    vi.mocked(send).mockReturnValue(new Promise((resolve) => (answer = resolve)) as never);
    const w = await card();
    await openRename(w);
    await w.get('form.rename').trigger('submit');
    await w.setProps({ view: view([B, C]) });
    answer(ok(undefined));
    await flushPromises();
    expect(w.emitted('changed')).toHaveLength(1);
    expect(w.find('form.rename').exists()).toBe(false);
  });
});
