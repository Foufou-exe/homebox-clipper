import { flushPromises, mount } from '@vue/test-utils';
import { randomUUID } from 'node:crypto';
import { ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import type { ConfigView, InstanceView } from '@/shared/types';
import PassphraseCard from '@/ui/options/PassphraseCard.vue';
import { loadCatalog, makeGetMessage } from './i18n-harness';

vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

/** Change of passphrase (spec 016, US5-3). Passphrases are generated at run time. */
const fr = loadCatalog('fr');
const tr = makeGetMessage(fr);
const CURRENT = randomUUID();
const NEXT = randomUUID();
const INSTANCE: InstanceView = {
  id: 'inst-a',
  name: 'Maison',
  baseUrl: 'https://homebox.example.com',
  maskedKey: 'hb_••••xxxx',
  lastCheck: null,
  keyState: 'ready',
};
const VIEW: ConfigView = { configured: true, locked: false, instances: [INSTANCE] };

async function openCard(view = VIEW) {
  const w = mount(PassphraseCard, { props: { view }, attachTo: document.body });
  await w.get('button').trigger('click');
  return w;
}
type W = Awaited<ReturnType<typeof openCard>>;
const field = (w: W, name: string) => w.get<HTMLInputElement>(`input[name="${name}"]`);
async function submit(w: W, next: string = NEXT) {
  await field(w, 'current').setValue(CURRENT);
  await field(w, 'next').setValue(next);
  await field(w, 'confirm').setValue(next);
  await w.get('form').trigger('submit');
  await flushPromises();
}

beforeEach(() => {
  vi.mocked(send).mockReset();
});
afterEach(() => {
  document.body.innerHTML = '';
});

describe('PassphraseCard: edge cases', () => {
  it('closing the form forgets what was typed', async () => {
    const w = await openCard();
    await field(w, 'current').setValue(CURRENT);
    await w.get('button').trigger('click');
    await w.get('button').trigger('click');
    expect(field(w, 'current').element.value).toBe('');
  });

  it('a new passphrase that is too short is refused before anything is sent', async () => {
    const w = await openCard();
    await submit(w, randomUUID().slice(0, 5));
    expect(w.text()).toContain(fr['error.WEAK_PASSPHRASE']);
    expect(send).not.toHaveBeenCalled();
  });

  it('a lost message is shown and the form stays open', async () => {
    vi.mocked(send).mockRejectedValue(new Error('closed'));
    const w = await openCard();
    await submit(w);
    expect(w.text()).toContain(fr['error.BAD_MESSAGE']);
    expect(w.find('form').exists()).toBe(true);
    expect(w.emitted('changed')).toBeUndefined();
  });

  const bare: ConfigView = { configured: true, locked: false };
  it.each([
    ['the answered view', VIEW, bare, 'Maison'],
    ['the current view', bare, VIEW, 'Maison'],
    ['its id when no view knows it', bare, bare, 'inst-a'],
  ])('a key to type again is named from %s', async (_case, answered, shown, name) => {
    vi.mocked(send).mockResolvedValue(ok({ view: answered, reenter: ['inst-a'] }) as never);
    const w = await openCard(shown);
    await submit(w);
    expect(w.get('.passphrase-status').text()).toBe(tr('instances.reenterAfterChange', [name]));
    expect(w.emitted('changed')).toHaveLength(1);
  });
});
