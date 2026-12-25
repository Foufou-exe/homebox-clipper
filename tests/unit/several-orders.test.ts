import { flushPromises, mount } from '@vue/test-utils';
import { detect } from '@/background/detect';
import { extractPage } from '@/content/merchants/extract-all';
import { MERCHANTS } from '@/content/merchants/registry';
import { ok } from '@/shared/errors';
import { send, sendToTab, type DetectedOrder } from '@/shared/messages';
import type { ConfigView, ImportDraft } from '@/shared/types';
import OrderFlow from '@/ui/popup/OrderFlow.vue';
import { loadFixture } from './fixtures';
import { loadCatalog } from './i18n-harness';
import { SEVERAL_ORDERS_MERCHANT } from './several-orders-merchant';

/** A page that lists several orders (issue #227): one is chosen, and nothing of the others reaches the import. */
vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
  sendToTab: vi.fn(),
}));
vi.mock('@/platform', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/platform')>();
  original.browser.tabs.get = vi.fn(async () => ({ url: 'https://www.amazon.fr/achats' })) as never;
  original.browser.scripting = { executeScript: vi.fn(async () => []) } as never;
  return original;
});

const fr = loadCatalog('fr');
const load = () =>
  loadFixture(
    'orders.html',
    'https://boutique.example.com/achats?annee=2026',
    'several-orders-test',
  );
const noFetch = vi.fn() as unknown as typeof fetch;

async function detected(keep = 3): Promise<Awaited<ReturnType<typeof detect>>> {
  const { doc, url } = load();
  [...doc.querySelectorAll('.order')].slice(keep).forEach((el) => el.remove());
  vi.mocked(sendToTab).mockResolvedValue(
    ok(await extractPage(SEVERAL_ORDERS_MERCHANT, doc, url, noFetch)) as never,
  );
  return detect(1);
}
async function orders(): Promise<DetectedOrder[]> {
  const res = await detected();
  if (!res.ok || !('orders' in res.value)) throw new Error('several orders expected');
  return res.value.orders;
}

describe('detection of a page with several orders', () => {
  it('every order keeps its own number, date, products and documents; an unreadable one is not dropped', async () => {
    const seen = (await orders()).map(({ purchase: p }) => [
      p.orderNumber.value,
      p.orderDate.value,
      p.products.map((x) => x.name.value),
      p.documents.map((d) => d.label),
    ]);
    expect(seen).toEqual([
      ['CMD-000001', '2026-11-02', ['Lampe Exemple', 'Tapis Exemple'], ['facture-CMD-000001.pdf']],
      ['CMD-000002', '2026-11-05', ['Chaise Exemple'], []],
      [null, null, [], []],
    ]);
    expect(noFetch).not.toHaveBeenCalled();
  });

  it('the warnings are those of each order', async () => {
    expect((await orders()).map((o) => o.warnings)).toEqual([
      [],
      ['INVOICE_MISSING'],
      ['PRODUCT_NOT_FOUND', 'INVOICE_MISSING'],
    ]);
  });

  it('a single order gives the usual result, without a list', async () => {
    const res = await detected(1);
    expect(res).toMatchObject({
      ok: true,
      value: { purchase: { orderNumber: { value: 'CMD-000001' } }, warnings: [] },
    });
    expect(res.ok && 'orders' in res.value).toBe(false);
  });

  it('no order: usual path, nothing invented', async () => {
    const { doc, url } = load();
    doc.querySelectorAll('.order').forEach((el) => el.remove());
    expect(SEVERAL_ORDERS_MERCHANT.isOrderPage(doc, url)).toBe(false);
    expect(await extractPage(SEVERAL_ORDERS_MERCHANT, doc, url, noFetch)).not.toBeInstanceOf(Array);
  });

  it('the Amazon stores still read one order per page', () => {
    expect(MERCHANTS.filter((m) => m.id.startsWith('amazon.') && m.extractOrders)).toEqual([]);
  });
});

const instance = (id: string, name: string) => ({
  id,
  name,
  baseUrl: `https://${id}.example.com`,
  maskedKey: 'hb_••••xxxx',
  lastCheck: null,
  keyState: 'ready' as const,
});
const config: ConfigView = {
  configured: true,
  instances: [instance('inst-a', 'Maison'), instance('inst-b', 'Bureau')],
  defaultInstanceId: 'inst-a',
};

async function open(result?: unknown) {
  const reply = result ?? (await detected());
  vi.mocked(send).mockReset();
  vi.mocked(send).mockImplementation(((msg: { type: string }) => {
    switch (msg.type) {
      case 'detect/run':
        return Promise.resolve(reply);
      case 'duplicate/check':
        return Promise.resolve(
          ok({ matches: [], similar: [], moreSimilar: false, incomplete: false }),
        );
      case 'tag/list':
        return Promise.resolve(ok({ tags: [] }));
      case 'location/list':
        return Promise.resolve(ok({ locations: [], lastUsedId: null }));
      case 'template/list':
        return Promise.resolve(ok({ templates: [], defaultTemplate: null, defaultState: 'none' }));
      default:
        return Promise.resolve(ok(undefined));
    }
  }) as never);
  const w = mount(OrderFlow, { props: { tabId: 1, config }, attachTo: document.body });
  await flushPromises();
  return w;
}
type Flow = Awaited<ReturnType<typeof open>>;
const choices = (w: Flow) => w.findAll('.orders button');
const pick = async (w: Flow, i: number) => {
  await choices(w)[i]!.trigger('click');
  await flushPromises();
};
const back = async (w: Flow) => {
  await w.get('button.back').trigger('click');
  await flushPromises();
};
const values = (w: Flow) => w.findAll('input').map((i) => (i.element as HTMLInputElement).value);
const add = async (w: Flow) => {
  await w.get('.footer button.primary').trigger('click');
  await flushPromises();
  const dialog = w.find('[role="alertdialog"] button.primary');
  if (dialog.exists()) {
    await dialog.trigger('click');
    await flushPromises();
  }
  return (w.emitted('submit')?.at(-1)?.[0] ?? null) as {
    instanceId: string;
    drafts: ImportDraft[];
  } | null;
};

describe('choice of the order in the popup', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('lists the orders first; no summary and no import button before a choice', async () => {
    const w = await open();
    expect(
      choices(w).map((b) => b.findAll('strong, span').map((e) => e.text().replace(/\s/g, ' '))),
    ).toEqual([
      ['Commande CMD-000001', '02/11/2026 · 30,00 €', 'Lampe Exemple (autres produits : 1)'],
      ['Commande CMD-000002', '05/11/2026 · 45,50 €', 'Chaise Exemple'],
      [fr['orders.noNumber'], fr['orders.unreadable']],
    ]);
    expect(w.find('.summary').exists()).toBe(false);
    expect(document.activeElement).toBe(choices(w)[0]!.element);
  });

  it('one order: straight to the summary, no list and no way back', async () => {
    const w = await open(await detected(1));
    expect(w.find('.orders').exists()).toBe(false);
    expect(w.find('button.back').exists()).toBe(false);
    expect(values(w)).toContain('Lampe Exemple');
  });

  it('imports the chosen order only: its products, number and invoice; the page is read once', async () => {
    const w = await open();
    await pick(w, 0);
    expect(document.activeElement).toBe(w.get('button.back').element);
    const sent = await add(w);
    expect(
      sent?.drafts.map((d) => [
        d.name,
        d.orderNumber,
        d.purchaseDate,
        d.documents.map((x) => x.label),
      ]),
    ).toEqual([
      ['Lampe Exemple', 'CMD-000001', '2026-11-02', ['facture-CMD-000001.pdf']],
      ['Tapis Exemple', 'CMD-000001', '2026-11-02', ['facture-CMD-000001.pdf']],
    ]);
    expect(vi.mocked(send).mock.calls.filter(([m]) => m.type === 'detect/run')).toHaveLength(1);
  });

  it('back, then another order: nothing of the first one remains', async () => {
    const w = await open();
    await pick(w, 0);
    await back(w);
    expect(document.activeElement).toBe(choices(w)[0]!.element);
    await pick(w, 1);
    const sent = await add(w);
    expect(sent?.drafts.map((d) => [d.name, d.orderNumber, d.purchasePrice, d.documents])).toEqual([
      ['Chaise Exemple', 'CMD-000002', 45.5, []],
    ]);
  });

  it('back, then the same order: the edits are forgotten, document type included', async () => {
    const w = await open();
    await pick(w, 0);
    await w.get('select.kind').setValue('manual');
    await back(w);
    await pick(w, 0);
    expect((w.get('select.kind').element as HTMLSelectElement).value).toBe('invoice');
  });

  it('the HomeBox instance chosen for an order is kept for the next one', async () => {
    const w = await open();
    await pick(w, 0);
    const picker = w
      .findAll('select')
      .find((s) => s.findAll('option').some((o) => o.element.value === 'inst-b'))!;
    await picker.setValue('inst-b');
    await flushPromises();
    await back(w);
    await pick(w, 1);
    expect((await add(w))?.instanceId).toBe('inst-b');
  });

  it('an order that could not be read opens on manual entry', async () => {
    const w = await open();
    await pick(w, 2);
    expect(w.get('.footer button.primary').attributes('disabled')).toBeDefined();
    expect(w.findAll('.missing').length).toBeGreaterThan(0);
  });
});
