const app = vi.hoisted(() => ({ mount: vi.fn(), initTheme: vi.fn() }));
vi.mock('vue', async (original) => ({
  ...(await original<typeof import('vue')>()),
  createApp: () => ({ mount: app.mount }),
}));
vi.mock('@/ui/theme', () => ({ initTheme: app.initTheme }));
vi.mock('@/ui/theme.css', () => ({}));

describe.each(['popup', 'options'])('%s entrypoint', (name) => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('mounts the app only once the theme is applied', async () => {
    let apply!: () => void;
    const reached = new Promise<void>((called) => {
      app.initTheme.mockImplementation(() => {
        called();
        return new Promise<void>((resolve) => (apply = resolve));
      });
    });
    const loaded = import(`../../src/entrypoints/${name}/main.ts`);
    await reached;
    expect(app.mount).not.toHaveBeenCalled();
    apply();
    await loaded;
    expect(app.mount).toHaveBeenCalledWith('#app');
  });

  it('still mounts it when the theme cannot be read', async () => {
    const unreadable = new Error('storage unavailable');
    app.initTheme.mockRejectedValue(unreadable);
    await expect(import(`../../src/entrypoints/${name}/main.ts`)).rejects.toBe(unreadable);
    expect(app.mount).toHaveBeenCalledWith('#app');
  });
});
