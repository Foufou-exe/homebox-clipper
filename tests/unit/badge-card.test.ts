import { flushPromises, mount } from '@vue/test-utils';
import { MERCHANT_CATALOG } from '@/content/merchants/catalog';
import { hasOrigin, removeOrigin, requestOrigin } from '@/platform';
import BadgeCard from '@/ui/options/BadgeCard.vue';

/** One switch for every shop: the permission of their sites is the setting itself. */
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  hasOrigin: vi.fn(),
  requestOrigin: vi.fn(),
  removeOrigin: vi.fn(),
}));

const SHOPS = MERCHANT_CATALOG.map((shop) => shop.origin);
const granted = new Set<string>();

beforeEach(() => {
  granted.clear();
  vi.mocked(hasOrigin).mockImplementation(async (origin) => granted.has(origin));
  vi.mocked(requestOrigin).mockImplementation(async (...origins) => {
    for (const origin of origins) granted.add(origin);
    return true;
  });
  vi.mocked(removeOrigin).mockImplementation(async (...origins) => {
    for (const origin of origins) granted.delete(origin);
  });
});

async function card() {
  const wrapper = mount(BadgeCard);
  await flushPromises();
  return wrapper;
}

type Card = Awaited<ReturnType<typeof card>>;
const box = (wrapper: Card) => wrapper.get<HTMLInputElement>('input[type="checkbox"]');

describe('the card of the icon number', () => {
  it('has one switch for all the shops, off at first: no list to validate', async () => {
    const wrapper = await card();
    expect(wrapper.findAll('input')).toHaveLength(1);
    expect(box(wrapper).attributes('role')).toBe('switch');
    expect(box(wrapper).element.checked).toBe(false);
  });

  it('is on as soon as one shop is allowed, never off while a page is still read', async () => {
    granted.add(SHOPS[3] ?? '');
    expect(box(await card()).element.checked).toBe(true);
  });

  it('is off when the browser cannot be asked', async () => {
    vi.mocked(hasOrigin).mockRejectedValue(new Error('unavailable'));
    expect(box(await card()).element.checked).toBe(false);
  });

  it('asks the browser for every shop at once, in the click', async () => {
    const wrapper = await card();
    vi.mocked(hasOrigin).mockClear();
    void box(wrapper).setValue(true);
    // Before any other wait: the browser only asks on a user gesture.
    expect(requestOrigin).toHaveBeenCalledExactlyOnceWith(...SHOPS);
    expect(hasOrigin).not.toHaveBeenCalled();
    await flushPromises();
    expect(box(wrapper).element.checked).toBe(true);
  });

  it.each([
    ['refused', async () => false],
    ['impossible', async () => Promise.reject(new Error('no gesture'))],
  ])('goes back off when the permission is %s', async (_, answer) => {
    vi.mocked(requestOrigin).mockImplementation(answer);
    const wrapper = await card();
    await box(wrapper).setValue(true);
    await flushPromises();
    expect(box(wrapper).element.checked).toBe(false);
  });

  it('gives every shop back when turned off', async () => {
    granted.add(SHOPS[0] ?? '');
    const wrapper = await card();
    await box(wrapper).setValue(false);
    await flushPromises();
    expect(removeOrigin).toHaveBeenCalledExactlyOnceWith(...SHOPS);
    expect(box(wrapper).element.checked).toBe(false);
  });
});
