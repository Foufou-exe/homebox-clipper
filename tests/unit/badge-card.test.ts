import { flushPromises, mount } from '@vue/test-utils';
import { MERCHANT_CATALOG } from '@/content/merchants/catalog';
import { hasOrigin, removeOrigin, requestOrigin } from '@/platform';
import BadgeCard from '@/ui/options/BadgeCard.vue';

/** One box per shop: the permission of its site is the setting itself. */
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  hasOrigin: vi.fn(),
  requestOrigin: vi.fn(),
  removeOrigin: vi.fn(),
}));

const granted = new Set<string>();

beforeEach(() => {
  granted.clear();
  vi.mocked(hasOrigin).mockImplementation(async (origin) => granted.has(origin));
  vi.mocked(requestOrigin).mockImplementation(async (origin) => {
    granted.add(origin);
    return true;
  });
  vi.mocked(removeOrigin).mockImplementation(async (origin) => {
    granted.delete(origin);
  });
});

async function card() {
  const wrapper = mount(BadgeCard);
  await flushPromises();
  return wrapper;
}

const first = MERCHANT_CATALOG[0]?.origin ?? '';
type Card = Awaited<ReturnType<typeof card>>;
const box = (wrapper: Card) => wrapper.get<HTMLInputElement>('input[type="checkbox"]');

describe('the card of the icon number', () => {
  it('offers one box per shop, none checked at first', async () => {
    const boxes = (await card()).findAll<HTMLInputElement>('input[type="checkbox"]');
    expect(boxes).toHaveLength(MERCHANT_CATALOG.length);
    expect(boxes.filter((b) => b.element.checked)).toHaveLength(0);
  });

  it('shows them as on/off switches: several shops at once, unlike a list of choices', async () => {
    const wrapper = await card();
    expect(wrapper.findAll('input[role="switch"]')).toHaveLength(MERCHANT_CATALOG.length);
    expect(wrapper.find('.hb-choice').exists()).toBe(false);
  });

  it('shows the shops already allowed', async () => {
    granted.add(first);
    expect(box(await card()).element.checked).toBe(true);
  });

  it('asks the browser for the site of the shop, in the click', async () => {
    const wrapper = await card();
    vi.mocked(hasOrigin).mockClear();
    void box(wrapper).setValue(true);
    // Before any other wait: the browser only asks on a user gesture.
    expect(requestOrigin).toHaveBeenCalledWith(first);
    expect(hasOrigin).not.toHaveBeenCalled();
    await flushPromises();
    expect(box(wrapper).element.checked).toBe(true);
  });

  it.each([
    ['refused', async () => false],
    ['impossible', async () => Promise.reject(new Error('no gesture'))],
  ])('unchecks the box when the permission is %s', async (_, answer) => {
    vi.mocked(requestOrigin).mockImplementation(answer);
    const wrapper = await card();
    await box(wrapper).setValue(true);
    await flushPromises();
    expect(box(wrapper).element.checked).toBe(false);
  });

  it('gives the permission back when the box is unchecked', async () => {
    granted.add(first);
    const wrapper = await card();
    await box(wrapper).setValue(false);
    await flushPromises();
    expect(removeOrigin).toHaveBeenCalledWith(first);
    expect(box(wrapper).element.checked).toBe(false);
  });
});
