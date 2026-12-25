import { fakeBrowser } from 'wxt/testing/fake-browser';
import { requestOrigin } from '@/platform';
import { log } from '@/shared/logger';

describe('platform layer', () => {
  it('asks the permission of the origin only, and gives the answer back', async () => {
    const request = vi.spyOn(fakeBrowser.permissions, 'request').mockResolvedValue(false as never);
    await expect(requestOrigin('https://homebox.example.com')).resolves.toBe(false);
    expect(request).toHaveBeenCalledWith({ origins: ['https://homebox.example.com/*'] });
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
