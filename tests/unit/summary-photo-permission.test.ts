import { flushPromises, mount } from '@vue/test-utils';
import { hasOrigin, requestOrigin } from '@/platform';
import { ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import type { ConfigView, DetectedPurchase, ImportDraft } from '@/shared/types';
import SummaryView from '@/ui/popup/SummaryView.vue';

/** A shop whose image server needs an optional permission (issue #55). Fictitious values only. */
vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  hasOrigin: vi.fn(),
  requestOrigin: vi.fn(),
}));

const PHOTO = 'https://i2.cdscdn.com/pdt2/0/0/0/1/700x700/fictif000001.jpg';
const config: ConfigView = {
  configured: true,
  instances: [
    {
      id: 'inst-a',
      name: 'homebox.example.com',
      baseUrl: 'https://homebox.example.com',
      maskedKey: 'hb_••••a1b2',
      lastCheck: null,
      keyState: 'ready',
    },
  ],
  defaultInstanceId: 'inst-a',
};
const found = <T>(value: T) => ({ value, selector: 'x' });
const purchase = (
  source: DetectedPurchase['source'],
  count: number,
  photos: number,
): DetectedPurchase => ({
  source,
  pageUrl: 'https://clients.cdiscount.com/x',
  orderNumber: found('999-0000000-0000001'),
  orderDate: found('2026-11-03'),
  seller: { value: null, reason: 'not_found' },
  products: Array.from({ length: count }, (_, i) => ({
    key: `item-${i}`,
    name: found(`Produit fictif ${i + 1}`),
    unitPrice: found(33.33),
    currency: found('EUR'),
    quantity: found(1),
    imageUrl: i < photos ? found(PHOTO) : { value: null, reason: 'not_found' as const },
  })),
  documents: [{ id: 'invoice-0', origin: 'detected', kind: 'invoice', label: 'facture-999.pdf' }],
});

async function open(
  source: DetectedPurchase['source'] = 'cdiscount.com',
  allowed = false,
  count = 1,
  photos = count,
) {
  vi.mocked(hasOrigin).mockResolvedValue(allowed);
  vi.mocked(send).mockImplementation(((msg: { type: string }) => {
    if (msg.type === 'detect/run')
      return Promise.resolve(ok({ purchase: purchase(source, count, photos), warnings: [] }));
    if (msg.type === 'duplicate/check')
      return Promise.resolve(
        ok({ matches: [], similar: [], moreSimilar: false, incomplete: false }),
      );
    if (msg.type === 'template/list')
      return Promise.resolve(ok({ templates: [], defaultTemplate: null, defaultState: 'none' }));
    return Promise.resolve(ok({ locations: [], lastUsedId: null }));
  }) as never);
  const wrapper = mount(SummaryView, { props: { tabId: 1, config } });
  await flushPromises();
  return wrapper;
}
type Mounted = Awaited<ReturnType<typeof open>>;

const box = (w: Mounted) => w.get('.photo input[type="checkbox"]').element as HTMLInputElement;
const allow = (w: Mounted) => w.find('.photo button');
async function sentPhoto(w: Mounted) {
  await w.find('button.primary').trigger('click');
  await flushPromises();
  return (w.emitted('submit')![0] as [{ drafts: ImportDraft[] }])[0].drafts[0]!.photo;
}

beforeEach(() => {
  vi.mocked(hasOrigin).mockReset();
  vi.mocked(requestOrigin).mockReset();
});

describe('photo behind a permission', () => {
  it('without it: the photo is shown but not sent, and a button asks', async () => {
    const w = await open();
    expect(w.get('.photo img').attributes('src')).toBe(PHOTO);
    expect([box(w).disabled, box(w).checked]).toEqual([true, false]);
    expect(allow(w).exists()).toBe(true);
    expect(w.get('.photo').text()).toContain('i2.cdscdn.com');
    expect(requestOrigin).not.toHaveBeenCalled();
    expect((await sentPhoto(w))!.include).toBe(false);
  });

  it('asks inside the click, then sends the photo once given', async () => {
    vi.mocked(requestOrigin).mockResolvedValue(true);
    const w = await open();
    allow(w).element.dispatchEvent(new MouseEvent('click'));
    // Before any await: the browser only prompts inside the user gesture.
    expect(requestOrigin).toHaveBeenCalledWith('https://i2.cdscdn.com');
    await flushPromises();
    expect([box(w).disabled, box(w).checked]).toEqual([false, true]);
    expect(allow(w).exists()).toBe(false);
    expect((await sentPhoto(w))!.include).toBe(true);
  });

  it.each([
    ['refused', () => Promise.resolve(false)],
    ['failing', () => Promise.reject(new Error('no prompt'))],
  ])('a request %s: nothing changes', async (_how, reply) => {
    vi.mocked(requestOrigin).mockImplementation(reply);
    const w = await open();
    await allow(w).trigger('click');
    await flushPromises();
    expect([box(w).disabled, box(w).checked]).toEqual([true, false]);
    expect(allow(w).exists()).toBe(true);
  });

  it('a photo that did not load stays unsent after the permission', async () => {
    vi.mocked(requestOrigin).mockResolvedValue(true);
    const w = await open('cdiscount.com', false, 2);
    await w.findAll('.photo img')[0]!.trigger('error');
    await allow(w).trigger('click');
    await flushPromises();
    const boxes = w.findAll('.photo input[type="checkbox"]');
    expect(boxes.map((b) => (b.element as HTMLInputElement).checked)).toEqual([false, true]);
  });

  it('a product without a photo is left alone', async () => {
    vi.mocked(requestOrigin).mockResolvedValue(true);
    const w = await open('cdiscount.com', false, 2, 1);
    expect(w.findAll('.photo button')).toHaveLength(1);
    await allow(w).trigger('click');
    await flushPromises();
    await w.find('button.primary').trigger('click');
    await flushPromises();
    const { drafts } = (w.emitted('submit')![0] as [{ drafts: ImportDraft[] }])[0];
    expect(drafts.map((d) => d.photo?.include ?? null)).toEqual([true, null]);
  });

  it('already given: nothing to ask', async () => {
    const w = await open('cdiscount.com', true);
    expect([box(w).disabled, box(w).checked]).toEqual([false, true]);
    expect(allow(w).exists()).toBe(false);
  });

  it('asks for the image server of Fnac too (issue #56)', async () => {
    vi.mocked(requestOrigin).mockResolvedValue(false);
    const w = await open('fnac.com');
    expect(w.get('.photo').text()).toContain('static.fnac-static.com');
    await allow(w).trigger('click');
    expect(requestOrigin).toHaveBeenCalledWith('https://static.fnac-static.com');
  });

  it('a shop whose images need none is never asked about', async () => {
    const w = await open('boulanger.com');
    expect(hasOrigin).not.toHaveBeenCalled();
    expect(box(w).checked).toBe(true);
    expect(allow(w).exists()).toBe(false);
  });
});
