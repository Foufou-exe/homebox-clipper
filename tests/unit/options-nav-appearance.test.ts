import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { ok } from '@/shared/errors';
import { send, type MessageOf, type MessageType } from '@/shared/messages';
import type { ConfigView } from '@/shared/types';
import OptionsApp from '@/ui/options/App.vue';
import { loadCatalog } from './i18n-harness';

/** #190: side navigation of the settings page and the "Appearance" segmented control. Fictitious values only. */

vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

const fr = loadCatalog('fr');
const config: ConfigView = {
  configured: true,
  locked: false,
  needsPassphrase: false,
  instances: [
    {
      id: 'inst-a',
      name: 'Maison',
      baseUrl: 'https://homebox.example.com',
      maskedKey: 'hb_••••xxxx',
      lastCheck: null,
      keyState: 'ready',
    },
  ],
  defaultInstanceId: 'inst-a',
  maxInstances: 10,
};

beforeEach(() => {
  fakeBrowser.reset();
  delete document.documentElement.dataset.theme;
  vi.mocked(send).mockReset();
  vi.mocked(send).mockImplementation(((msg: MessageOf<MessageType>) => {
    if (msg.type === 'config/get' || msg.type === 'session/open') return Promise.resolve(config);
    if (msg.type === 'session/get-policy')
      return Promise.resolve({ v: 1, policy: 'browser-close' });
    if (msg.type === 'history/list')
      return Promise.resolve(ok({ state: 'locked', enabled: true, entries: [] }));
    return Promise.resolve(ok(undefined));
  }) as never);
});
afterEach(() => {
  history.replaceState(null, '', location.pathname);
  document.body.innerHTML = '';
});

async function options(): Promise<VueWrapper> {
  const w = mount(OptionsApp, { attachTo: document.body });
  await flushPromises();
  return w;
}
const current = (w: VueWrapper) => w.findAll('nav a[aria-current]').map((a) => a.text());

describe('side navigation (#190)', () => {
  it('every link points to a section of the page, and a click makes it the only current entry', async () => {
    const w = await options();
    const links = w.findAll('nav a');
    // ADAPTED: the « Number on the icon » card adds an entry, after the tags one.
    expect(links.length).toBe(8);
    for (const a of links) {
      const id = a.attributes('href')!.slice(1);
      expect(document.getElementById(id), id).not.toBeNull();
    }
    expect(current(w)).toEqual([fr['options.title']]);

    await links.find((a) => a.text() === fr['tags.settings.title'])!.trigger('click');
    expect(current(w)).toEqual([fr['tags.settings.title']]);
  });

  it('opened on an anchor: that entry is the current one', async () => {
    history.replaceState(null, '', '#sec-tags');
    const w = await options();
    expect(current(w)).toEqual([fr['tags.settings.title']]);
  });

  it('focusing a link with Tab does not make it current', async () => {
    const w = await options();
    await w
      .findAll('nav a')
      .find((a) => a.text() === fr['tags.settings.title'])!
      .trigger('focus');
    expect(current(w)).toEqual([fr['options.title']]);
  });
});

describe('"Appearance" segmented control (#190, replaces ThemeToggle)', () => {
  it('choosing Dark applies and saves the theme; Automatic goes back to the system theme', async () => {
    const w = await options();
    const radio = (value: string) => w.find(`input[name="theme"][value="${value}"]`);
    expect((radio('auto').element as HTMLInputElement).checked).toBe(true);

    await radio('dark').setValue(true);
    await flushPromises();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(await fakeBrowser.storage.local.get('uiTheme')).toEqual({ uiTheme: 'dark' });

    await radio('auto').setValue(true);
    await flushPromises();
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(await fakeBrowser.storage.local.get('uiTheme')).toEqual({ uiTheme: 'auto' });
  });
});
