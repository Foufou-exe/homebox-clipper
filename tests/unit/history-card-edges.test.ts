import { flushPromises, mount } from '@vue/test-utils';
import { fail, ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import HistoryCard from '@/ui/options/HistoryCard.vue';
import { loadCatalog } from './i18n-harness';

vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

const fr = loadCatalog('fr');

describe('HistoryCard: refused switch', () => {
  it('a refused deactivation announces nothing and does not reload', async () => {
    const list = ok({ state: 'ready', enabled: true, entries: [] });
    vi.mocked(send).mockImplementation(
      (msg) => Promise.resolve(msg.type === 'history/list' ? list : fail('BAD_MESSAGE')) as never,
    );
    const w = mount(HistoryCard, { props: { instances: [] } });
    await flushPromises();
    await w.get('input[role="switch"]').setValue(false);
    await flushPromises();
    expect(w.get('.card-announce').text()).toBe('');
    expect(w.text()).not.toContain(fr['options.historyDisabled']);
    const types = vi.mocked(send).mock.calls.map(([m]) => m.type);
    expect(types).toEqual(['history/list', 'history/set-enabled']);
  });
});
