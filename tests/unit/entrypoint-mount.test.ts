const app = vi.hoisted(() => ({ mount: vi.fn(), initTheme: vi.fn() }));
vi.mock('vue', async (original) => ({
  ...(await original<typeof import('vue')>()),
  createApp: () => ({ mount: app.mount }),
}));
vi.mock('@/ui/theme', () => ({ initTheme: app.initTheme }));
vi.mock('@/ui/theme.css', () => ({}));

describe.each(['popup', 'options'])('%s entrypoint', (name) => {
  beforeEach(() => vi.resetModules());

  it('mounts the app once the theme is applied', async () => {
    app.initTheme.mockResolvedValue(undefined);
    await import(`../../src/entrypoints/${name}/main.ts`);
    expect(app.mount).toHaveBeenCalledWith('#app');
  });

  it('still mounts it when the theme cannot be read', async () => {
    const unreadable = new Error('storage unavailable');
    app.initTheme.mockRejectedValue(unreadable);
    await expect(import(`../../src/entrypoints/${name}/main.ts`)).rejects.toBe(unreadable);
    expect(app.mount).toHaveBeenCalledWith('#app');
  });
});
