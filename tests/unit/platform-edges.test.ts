import { fakeBrowser } from 'wxt/testing/fake-browser';
import { removeOrigin, requestOrigin } from '@/platform';
import { log } from '@/shared/logger';

describe('platform layer', () => {
  it('asks the permission of the origin only, and gives the answer back', async () => {
    const request = vi.spyOn(fakeBrowser.permissions, 'request').mockResolvedValue(false as never);
    await expect(requestOrigin('https://homebox.example.com')).resolves.toBe(false);
    expect(request).toHaveBeenCalledWith({ origins: ['https://homebox.example.com/*'] });
  });

  it('asks several origins in one request, so in one prompt, and gives them back together', async () => {
    const request = vi.spyOn(fakeBrowser.permissions, 'request').mockResolvedValue(true as never);
    const remove = vi.spyOn(fakeBrowser.permissions, 'remove').mockResolvedValue(true as never);
    const shops = ['https://a.example.com', 'https://b.example.com'];
    const origins = ['https://a.example.com/*', 'https://b.example.com/*'];
    await requestOrigin(...shops);
    expect(request).toHaveBeenCalledExactlyOnceWith({ origins });
    await removeOrigin(...shops);
    expect(remove).toHaveBeenCalledExactlyOnceWith({ origins });
  });

  it('gives the language of the browser interface', async () => {
    // setup-i18n replaces this module for every test: the real one is the subject here.
    const { getUILanguage } =
      await vi.importActual<typeof import('@/platform/i18n')>('@/platform/i18n');
    vi.spyOn(fakeBrowser.i18n, 'getUILanguage').mockReturnValue('nl');
    expect(getUILanguage()).toBe('nl');
  });
});

describe('log', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('writes nothing outside a development build', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    vi.stubEnv('DEV', false);
    log('import.start', { status: 200 });
    expect(debug).not.toHaveBeenCalled();
  });
});
