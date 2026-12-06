import { fakeBrowser } from 'wxt/testing/fake-browser';
import { initTheme } from '@/ui/theme';

describe('initTheme: follows the stored preference', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    delete document.documentElement.dataset.theme;
  });

  it('applies the saved theme, then follows changes made from another page', async () => {
    await fakeBrowser.storage.local.set({ uiTheme: 'dark' });
    await initTheme();
    expect(document.documentElement.dataset.theme).toBe('dark');

    await fakeBrowser.storage.local.set({ uiTheme: 'light' });
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('falls back to auto when the changed value is invalid or removed', async () => {
    await fakeBrowser.storage.local.set({ uiTheme: 'dark' });
    await initTheme();
    await fakeBrowser.storage.local.set({ uiTheme: 'fluo' });
    expect(document.documentElement.dataset.theme).toBeUndefined();
    await fakeBrowser.storage.local.set({ uiTheme: 'light' });
    await fakeBrowser.storage.local.remove('uiTheme');
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('ignores changes from other storage areas', async () => {
    await initTheme();
    await fakeBrowser.storage.sync.set({ uiTheme: 'dark' });
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });
});
