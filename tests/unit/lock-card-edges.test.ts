import { flushPromises, mount } from '@vue/test-utils';
import { send } from '@/shared/messages';
import LockCard from '@/ui/options/LockCard.vue';
import { loadCatalog } from './i18n-harness';

vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

const fr = loadCatalog('fr');

async function card() {
  vi.mocked(send).mockImplementation(
    (msg) =>
      (msg.type === 'session/get-policy'
        ? Promise.resolve({ v: 1, policy: 'browser-close' })
        : Promise.reject(new Error('closed'))) as never,
  );
  const w = mount(LockCard);
  await flushPromises();
  return w;
}
const radio = (w: Awaited<ReturnType<typeof card>>, value: string) =>
  w.get<HTMLInputElement>(`input[value="${value}"]`);

describe('LockCard: failures', () => {
  it('a lost message restores the previous policy and says so', async () => {
    const w = await card();
    const other = w
      .findAll<HTMLInputElement>('input[type="radio"]')
      .find((r) => r.element.value !== 'browser-close')!;
    await other.setValue();
    await flushPromises();
    expect(radio(w, 'browser-close').element.checked).toBe(true);
    expect(w.get('[role="alert"]').text()).toBe(fr['lock.settings.saveFailed']);
  });

  it('a value that is not a policy is never sent', async () => {
    const w = await card();
    const forged = w.findAll<HTMLInputElement>('input[type="radio"]')[0]!;
    forged.element.value = 'never';
    await forged.trigger('change');
    await flushPromises();
    expect(vi.mocked(send).mock.calls.map(([m]) => m.type)).toEqual(['session/get-policy']);
  });
});
