import { fakeBrowser } from 'wxt/testing/fake-browser';
import { configStore } from '@/background/config/config-store';
import { updateStore } from '@/background/update/update-store';
import background from '@/entrypoints/background';

/** The service worker entry point: a storage failure never becomes an unhandled rejection. */
const broken = () => Promise.reject(new Error('storage unavailable'));

type InstalledListener = (details: { reason: string; previousVersion?: string }) => unknown;
type UpdateListener = (details: { version: string }) => unknown;

function start() {
  const installed = vi.spyOn(fakeBrowser.runtime.onInstalled, 'addListener');
  const available = vi.spyOn(fakeBrowser.runtime.onUpdateAvailable, 'addListener');
  const messages = vi.spyOn(fakeBrowser.runtime.onMessage, 'addListener');
  background.main();
  return {
    onInstalled: installed.mock.calls.at(-1)?.[0] as unknown as InstalledListener,
    onUpdateAvailable: available.mock.calls.at(-1)?.[0] as unknown as UpdateListener,
    messages,
  };
}

beforeEach(() => {
  fakeBrowser.reset();
  vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({ version: '1.2.0' } as never);
});

describe('background entry point when storage fails', () => {
  it('still listens to messages when the expired session cannot be locked', async () => {
    const expire = vi.spyOn(configStore, 'expireIfDue').mockImplementation(broken);
    const { messages } = start();
    expect(expire).toHaveBeenCalled();
    expect(messages).toHaveBeenCalled();
    await expect(expire.mock.results[0]?.value).rejects.toThrow('storage unavailable');
  });

  it('settles the update listeners when the notice cannot be recorded', async () => {
    const updated = vi.spyOn(updateStore, 'recordUpdate').mockImplementation(broken);
    const ready = vi.spyOn(updateStore, 'recordUpdateReady').mockImplementation(broken);
    const { onInstalled, onUpdateAvailable } = start();

    await expect(onInstalled({ reason: 'update', previousVersion: '1.0.0' })).resolves.toBe(
      undefined,
    );
    await expect(onUpdateAvailable({ version: '9.9.9' })).resolves.toBe(undefined);
    expect(updated).toHaveBeenCalledWith('1.0.0', '1.2.0');
    expect(ready).toHaveBeenCalledWith('9.9.9');
  });
});
