import { flushPromises, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { fail, ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import type {
  ConfigView,
  DetectedProduct,
  DetectedPurchase,
  ImportDraft,
  TemplateDetail,
} from '@/shared/types';
import CompletionDialog from '@/ui/components/CompletionDialog.vue';
import DocumentPicker from '@/ui/components/DocumentPicker.vue';
import DuplicateDialog from '@/ui/components/DuplicateDialog.vue';
import FieldEditor from '@/ui/components/FieldEditor.vue';
import InstancePicker from '@/ui/components/InstancePicker.vue';
import LocationPicker from '@/ui/components/LocationPicker.vue';
import TagPicker from '@/ui/components/TagPicker.vue';
import TemplatePicker from '@/ui/components/TemplatePicker.vue';
import SummaryView from '@/ui/popup/SummaryView.vue';
import { loadCatalog, makeGetMessage } from './i18n-harness';

/** Summary: no target instance, failed reads, and documents. Fictitious values only. */
vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

const fr = loadCatalog('fr');
const A = {
  id: 'inst-a',
  name: 'Maison',
  baseUrl: 'https://homebox.example.com',
  maskedKey: 'hb_••••xxxx',
  lastCheck: null,
  keyState: 'ready' as const,
};
const CONFIG: ConfigView = { configured: true, instances: [A], defaultInstanceId: 'inst-a' };
const NO_TARGET: ConfigView = { configured: true, instances: [], defaultInstanceId: null };

const found = <T>(value: T) => ({ value, selector: 'x' });
const ROMAN: DetectedProduct = {
  key: 'a',
  name: found('Roman exemple'),
  unitPrice: found(9.9),
  currency: found('EUR'),
  quantity: found(1),
  imageUrl: { value: null, reason: 'not_found' },
};
const purchase = (): DetectedPurchase => ({
  source: 'amazon.fr',
  pageUrl: 'https://www.amazon.fr/your-orders/order-details',
  orderNumber: found('999-0000000-0000001'),
  orderDate: found('2026-11-03'),
  seller: found('Amazon EU S.à r.l.'),
  products: [ROMAN],
  documents: [
    { id: 'detected-0', origin: 'detected', kind: 'invoice', label: 'facture-999.pdf', size: 2048 },
  ],
});
const LOCATIONS = [{ id: 'loc-1', name: 'Bureau', path: ['Maison', 'Bureau'] }];
const OPTIONS = [
  { id: 'tpl-1', name: 'Livre', description: '' },
  { id: 'tpl-2', name: 'Jeu', description: '' },
];

type Handler = (msg: { type: string } & Record<string, unknown>) => unknown;
/** Default answers; `over` replaces the answer of a message type (a function may throw: a transport failure). */
async function mountSummary(
  over: Record<string, Handler> = {},
  config = CONFIG,
  attachTo = document.body,
) {
  vi.mocked(send).mockImplementation(((msg: { type: string } & Record<string, unknown>) => {
    const custom = over[msg.type];
    if (custom) return Promise.resolve().then(() => custom(msg));
    switch (msg.type) {
      case 'detect/run':
        return Promise.resolve(ok({ purchase: purchase(), warnings: [] }));
      case 'duplicate/check':
        return Promise.resolve(
          ok({ matches: [], similar: [], moreSimilar: false, incomplete: false }),
        );
      case 'tag/list':
        return Promise.resolve(ok({ tags: [] }));
      case 'location/list':
        return Promise.resolve(ok({ locations: LOCATIONS, lastUsedId: null }));
      case 'template/list':
        return Promise.resolve(
          ok({ templates: OPTIONS, defaultTemplate: null, defaultState: 'none' }),
        );
      case 'template/get-default':
        return Promise.resolve(ok({ defaultTemplate: null }));
      default:
        return Promise.resolve(ok(undefined));
    }
  }) as never);
  const w = mount(SummaryView, { props: { tabId: 1, config }, attachTo });
  await flushPromises();
  return w;
}
type Mounted = Awaited<ReturnType<typeof mountSummary>>;
const addButton = (w: Mounted) => w.get('.footer button.primary');
const sent = (type: string) =>
  vi
    .mocked(send)
    .mock.calls.map((c) => c[0] as { type: string })
    .filter((m) => m.type === type);
const submitted = (w: Mounted) =>
  (w.emitted('submit')?.[0] as [{ drafts: ImportDraft[] }] | undefined)?.[0];
const boom = () => {
  throw new Error('worker stopped');
};

describe('SummaryView: no target instance', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.mocked(send).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('nothing is read from HomeBox, the location is reported as not configured', async () => {
    const w = await mountSummary({}, NO_TARGET);
    expect(sent('location/list')).toEqual([]);
    expect(sent('template/list')).toEqual([]);
    expect(w.text()).toContain(fr['error.NOT_CONFIGURED']);
  });

  it('confirming sends nothing and shows NOT_CONFIGURED (no fallback to another instance)', async () => {
    const w = await mountSummary({}, NO_TARGET);
    await addButton(w).trigger('click');
    await flushPromises();
    expect(sent('duplicate/check')).toEqual([]);
    expect(w.emitted('submit')).toBeUndefined();
    expect(w.text()).toContain(fr['error.NOT_CONFIGURED']);
  });
});

describe('SummaryView: reads that fail never block the summary', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.mocked(send).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('a location list that throws is reported as unavailable, the product is still shown', async () => {
    const w = await mountSummary({ 'location/list': boom });
    expect(w.text()).toContain(fr['error.LOCATIONS_UNAVAILABLE']);
    expect((w.get('input[maxlength="255"]').element as HTMLInputElement).value).toBe(
      'Roman exemple',
    );
  });

  it('a malformed location answer is reported as unavailable', async () => {
    const w = await mountSummary({ 'location/list': () => ok({ locations: null }) });
    expect(w.text()).toContain(fr['error.LOCATIONS_UNAVAILABLE']);
  });

  it('a template list that throws: no picker, the import without template stays possible', async () => {
    const w = await mountSummary({ 'template/list': boom });
    expect(w.findComponent(TemplatePicker).exists()).toBe(false);
    await addButton(w).trigger('click');
    await flushPromises();
    expect(submitted(w)?.drafts).toHaveLength(1);
    expect(submitted(w)?.drafts[0]?.template).toBeUndefined();
  });

  it('a template detail the service worker cannot give (malformed): back to « Aucun » with the unavailable message', async () => {
    const w = await mountSummary({ 'template/get': () => ok({ template: { id: 'tpl-1' } }) });
    w.findComponent(TemplatePicker).vm.$emit('update:modelValue', 'tpl-1');
    await flushPromises();
    expect(w.findComponent(TemplatePicker).props('modelValue')).toBeNull();
    expect(w.text()).toContain(fr['error.TEMPLATES_UNAVAILABLE']);
  });
});

describe('SummaryView: documents', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.mocked(send).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  const manual = {
    id: 'manual-1',
    origin: 'manual' as const,
    kind: 'manual' as const,
    label: 'notice.pdf',
    size: 1024,
  };
  const file = { name: 'notice.pdf', mimeType: 'application/pdf', base64: 'JVBERi0=' };

  it('a manual document can be added then removed; the detected one stays', async () => {
    const w = await mountSummary();
    w.findComponent(DocumentPicker).vm.$emit('add', { doc: manual, file, replaceDetected: false });
    await flushPromises();
    expect(w.text()).toContain('notice.pdf');
    const remove = w.findAll('ul.docs button.link').find((b) => b.text() === fr['summary.remove'])!;
    await remove.trigger('click');
    expect(w.text()).not.toContain('notice.pdf');
    expect(w.text()).toContain('facture-999.pdf');
  });

  it('without any selected document, a confirmation asks before creating; « Retour » closes it and sends nothing', async () => {
    const w = await mountSummary();
    await w.get('ul.docs input[type="checkbox"]').setValue(false);
    await addButton(w).trigger('click');
    await flushPromises();
    expect(w.get('[role="alertdialog"]').text()).toContain(fr['summary.noInvoicePrompt']);
    // The question is in view (issue #238): it replaces the form and takes the focus.
    expect((w.get('.form').element as HTMLElement).style.display).toBe('none');
    expect(document.activeElement?.textContent?.trim()).toBe(fr['summary.back']);
    await w
      .findAll('.dialog button')
      .find((b) => b.text() === fr['summary.back'])!
      .trigger('click');
    await flushPromises();
    expect(w.find('[role="alertdialog"]').exists()).toBe(false);
    expect((w.get('.form').element as HTMLElement).style.display).toBe('');
    expect(document.activeElement?.textContent?.trim()).toBe(fr['summary.add']);
    expect(w.emitted('submit')).toBeUndefined();
    expect(sent('duplicate/check')).toEqual([]);
  });

  // `.content` scrolls in a full-size popup; in a lower window it is `visible` and the page scrolls (App.vue).
  it.each([
    ['the popup content scrolls', 'auto'],
    ['the window is low, the page scrolls', 'visible'],
  ])(
    'a question is read from its top, then the form comes back where it was: %s',
    async (_case, overflowY) => {
      const content = document.body.appendChild(document.createElement('div'));
      content.className = 'content';
      content.style.overflowY = overflowY;
      const scroller = overflowY === 'auto' ? content : document.documentElement;
      const w = await mountSummary({}, CONFIG, content.appendChild(document.createElement('div')));
      await w.get('ul.docs input[type="checkbox"]').setValue(false);
      scroller.scrollTop = 250;
      await addButton(w).trigger('click');
      await flushPromises();
      expect(scroller.scrollTop).toBe(0);
      await w
        .findAll('.dialog button')
        .find((b) => b.text() === fr['summary.back'])!
        .trigger('click');
      await flushPromises();
      expect(scroller.scrollTop).toBe(250);
      scroller.scrollTop = 0;
    },
  );
});

const tr = makeGetMessage(fr);
const B = { ...A, id: 'inst-b', name: 'Atelier', baseUrl: 'https://inventaire.example.org' };
const TWO: ConfigView = { configured: true, instances: [A, B], defaultInstanceId: 'inst-a' };
const PLACES = [...LOCATIONS, { id: 'loc-2', name: 'Cave', path: ['Maison', 'Cave'] }];
const JEU: DetectedProduct = { ...ROMAN, key: 'b', name: found('Jeu exemple') };
const places = () => ok({ locations: PLACES, lastUsedId: null });
const twoProducts = () => ok({ purchase: { ...purchase(), products: [ROMAN, JEU] }, warnings: [] });

const detail = (over: Partial<TemplateDetail> = {}): TemplateDetail => ({
  id: 'tpl-1',
  name: 'Livre',
  fingerprint: 'a'.repeat(64),
  description: '',
  quantity: null,
  insured: false,
  manufacturer: '',
  modelNumber: '',
  lifetimeWarranty: false,
  warrantyDetails: '',
  locationId: null,
  tags: [],
  fields: [],
  ...over,
});
const template =
  (over: Partial<TemplateDetail> = {}) =>
  () =>
    ok({ template: detail(over) });

function deferred() {
  let resolve!: (value: unknown) => void;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
}
const choose = async (w: Mounted, id: string | null, i = 0) => {
  w.findAllComponents(TemplatePicker)[i]!.vm.$emit('update:modelValue', id);
  await flushPromises();
};
const switchTo = async (w: Mounted, id: string) => {
  w.findComponent(InstancePicker).vm.$emit('update:modelValue', id);
  await flushPromises();
};
const confirm = async (w: Mounted) => {
  await addButton(w).trigger('click');
  await flushPromises();
};
const button = (w: Mounted, text: string) => w.findAll('button').find((b) => b.text() === text)!;
/** Two native clicks before the screen re-renders: the second one reaches the handler. */
const doubleClick = async (w: Mounted, text: string) => {
  const element = button(w, text).element as HTMLButtonElement;
  element.click();
  element.click();
  await flushPromises();
};
const orderPlace = async (w: Mounted, place: { id: string; path: string[] } | null) => {
  w.findComponent({ name: 'OrderLocationField' }).vm.$emit('update:modelValue', place);
  await flushPromises();
};
const reset = () => {
  fakeBrowser.reset();
  vi.mocked(send).mockReset();
};
const clear = () => {
  document.body.innerHTML = '';
};

describe('SummaryView: answers that arrive for a former target', () => {
  beforeEach(reset);
  afterEach(clear);

  it('a template read on the first instance is dropped, and read again on the second one', async () => {
    const slow = deferred();
    const w = await mountSummary(
      {
        'template/get': (msg) =>
          msg.instanceId === 'inst-a' ? slow.promise : ok({ template: detail() }),
      },
      TWO,
    );
    await choose(w, 'tpl-1');
    await switchTo(w, 'inst-b');
    slow.resolve(ok({ template: detail({ description: 'Description de Maison' }) }));
    await flushPromises();
    expect(w.findComponent(TemplatePicker).props('modelValue')).toBeNull();
    expect((w.get('textarea').element as HTMLTextAreaElement).value).toBe('');

    await choose(w, 'tpl-1');
    expect(sent('template/get')).toMatchObject([
      { instanceId: 'inst-a' },
      { instanceId: 'inst-b' },
    ]);
    expect(w.findComponent(TemplatePicker).props('modelValue')).toBe('tpl-1');
  });

  it('an instance that is not configured is never taken as the target', async () => {
    const w = await mountSummary({}, TWO);
    await switchTo(w, 'inst-unknown');
    expect(sent('location/list')).toHaveLength(1);
    expect(w.findComponent(InstancePicker).props('modelValue')).toBe('inst-a');
  });

  it('a configuration without instance list reads nothing from HomeBox', async () => {
    const w = await mountSummary({}, { configured: true });
    expect(sent('location/list')).toEqual([]);
    expect(w.text()).toContain(fr['error.NOT_CONFIGURED']);
  });
});

describe('SummaryView: templates', () => {
  beforeEach(reset);
  afterEach(clear);

  it('a template read that fails can be retried', async () => {
    let fails = true;
    const w = await mountSummary({
      'template/get': () => (fails ? boom() : ok({ template: detail() })),
    });
    await choose(w, 'tpl-1');
    expect(w.text()).toContain(tr('templates.loadFailed', ['Livre']));
    expect(w.text()).toContain(fr['error.TEMPLATES_UNAVAILABLE']);
    fails = false;
    await button(w, fr['templates.retry']!).trigger('click');
    await flushPromises();
    expect(w.findComponent(TemplatePicker).props('modelValue')).toBe('tpl-1');
  });

  it('a re-check that fails sends nothing and says the templates cannot be read', async () => {
    const w = await mountSummary({
      'template/get': template({ locationId: 'loc-1' }),
      'template/check': boom,
    });
    await choose(w, 'tpl-1');
    await confirm(w);
    expect(w.text()).toContain(fr['error.TEMPLATES_UNAVAILABLE']);
    expect(w.emitted('submit')).toBeUndefined();
  });

  it('a location chosen by the user is not replaced by the one of the template', async () => {
    const w = await mountSummary({
      'location/list': places,
      'template/get': template({ locationId: 'loc-2' }),
    });
    await orderPlace(w, { id: 'loc-1', path: ['Maison', 'Bureau'] });
    await choose(w, 'tpl-1');
    await choose(w, null);
    await confirm(w);
    expect(submitted(w)?.drafts[0]?.location?.id).toBe('loc-1');
  });

  it('« no location » chosen by the user stays, even with a template that has one', async () => {
    const w = await mountSummary({
      'location/list': places,
      'template/get': template({ locationId: 'loc-2' }),
    });
    await orderPlace(w, null);
    await choose(w, 'tpl-1');
    expect(w.findComponent({ name: 'OrderLocationField' }).props('modelValue')).toBeNull();
    // Spec 018 (FR-005): a templated product needs a location, so nothing can be sent yet.
    expect(addButton(w).attributes('disabled')).toBeDefined();
  });

  it('removing a template keeps the location changed after it was applied', async () => {
    const w = await mountSummary({
      'location/list': places,
      'template/get': template({ locationId: 'loc-2' }),
    });
    await choose(w, 'tpl-1');
    await orderPlace(w, { id: 'loc-1', path: ['Maison', 'Bureau'] });
    await choose(w, null);
    await confirm(w);
    expect(submitted(w)?.drafts[0]?.location?.id).toBe('loc-1');
  });

  it('several products: removing a template keeps the location edited on the product', async () => {
    const w = await mountSummary({
      'detect/run': twoProducts,
      'location/list': places,
      'template/get': template({ locationId: 'loc-2' }),
    });
    await choose(w, 'tpl-1');
    const edit = w.get('.product-location button[aria-expanded]');
    await edit.trigger('click');
    w.getComponent('.line-location')
      .findComponent(LocationPicker)
      .vm.$emit('update:modelValue', { id: 'loc-1', path: ['Maison', 'Bureau'] });
    await flushPromises();
    await choose(w, null);
    await confirm(w);
    expect(submitted(w)?.drafts.map((d) => d.location?.id)).toEqual(['loc-1', undefined]);
  });

  it('a remembered default that is no longer in the list is not read', async () => {
    const w = await mountSummary({
      'template/list': () =>
        ok({
          templates: OPTIONS,
          defaultTemplate: { id: 'tpl-gone', name: 'Ancien' },
          defaultState: 'ok',
        }),
    });
    expect(sent('template/get')).toEqual([]);
    expect(w.findComponent(TemplatePicker).props('modelValue')).toBeNull();
  });

  it('a list without default information says nothing about a default', async () => {
    const w = await mountSummary({ 'template/list': () => ok({ templates: OPTIONS }) });
    expect(w.findComponent(TemplatePicker).exists()).toBe(true);
    expect(w.text()).not.toContain(fr['templates.defaultMissing']);
    expect(w.text()).not.toContain(fr['templates.defaultNotApplied']);
  });

  it('a changed template that lost its description empties the one it had set', async () => {
    let changed = true;
    const w = await mountSummary({
      'template/get': template({ description: 'Ancienne description', locationId: 'loc-1' }),
      'template/check': () => {
        const next = detail({ fingerprint: 'b'.repeat(64), locationId: 'loc-1' });
        const result = changed
          ? { id: 'tpl-1', state: 'changed', template: next }
          : { id: 'tpl-1', state: 'same' };
        changed = false;
        return ok({ results: [result] });
      },
    });
    await choose(w, 'tpl-1');
    await confirm(w);
    expect(w.emitted('submit')).toBeUndefined();
    expect(w.text()).toContain(tr('templates.changedList', ['Livre', fr['fields.description']!]));
    await confirm(w);
    expect(submitted(w)?.drafts[0]?.description).toBe('');
  });

  it('a re-check about a template no line uses names it by its identifier and sends nothing', async () => {
    const w = await mountSummary({
      'template/get': template({ locationId: 'loc-1' }),
      'template/check': () => ok({ results: [{ id: 'tpl-unknown', state: 'missing' }] }),
    });
    await choose(w, 'tpl-1');
    await confirm(w);
    expect(w.text()).toContain(tr('templates.goneBeforeImport', ['tpl-unknown', '']));
    expect(w.emitted('submit')).toBeUndefined();
  });

  it('tags that arrive after the template take the HomeBox spelling, unless HomeBox name is invalid', async () => {
    const list = deferred();
    const w = await mountSummary({
      'tag/list': () => list.promise,
      'template/check': () => ok({ results: [{ id: 'tpl-1', state: 'same' }] }),
      'template/get': template({
        locationId: 'loc-1',
        tags: [
          { id: 'tag-1', name: 'livres' },
          { id: 'tag-2', name: 'Jeux' },
        ],
      }),
    });
    await choose(w, 'tpl-1');
    list.resolve(
      ok({
        tags: [
          { id: 'tag-1', name: 'Livres' },
          { id: 'tag-2', name: 'a'.repeat(256) },
        ],
      }),
    );
    await flushPromises();
    expect(w.findComponent(TagPicker).exists()).toBe(true);
    await confirm(w);
    expect(submitted(w)?.drafts[0]?.tags).toEqual(
      expect.arrayContaining([
        { name: 'Livres', id: 'tag-1', noCreate: true },
        { name: 'Jeux', id: 'tag-2', noCreate: true },
      ]),
    );
  });
});

describe('SummaryView: what is shown and sent', () => {
  beforeEach(reset);
  afterEach(clear);

  it('a replaced draft of the field editor is the one sent', async () => {
    const w = await mountSummary();
    const editor = w.findComponent(FieldEditor);
    editor.vm.$emit('update:modelValue', { ...editor.props('modelValue'), name: 'Nom remplacé' });
    await flushPromises();
    await confirm(w);
    expect(submitted(w)?.drafts[0]?.name).toBe('Nom remplacé');
  });

  it('several products: an emptied name is labelled, a location edit opens then closes', async () => {
    const w = await mountSummary({ 'detect/run': twoProducts });
    await w.get('input[maxlength="255"]').setValue('');
    expect(w.get('.line > label.pick').text()).toBe(fr['summary.unnamedProduct']);
    const edit = w.get('.product-location button[aria-expanded]');
    await edit.trigger('click');
    expect(w.find('.line-location').exists()).toBe(true);
    await edit.trigger('click');
    expect(w.find('.line-location').exists()).toBe(false);
  });

  it('an inherited location without path never shows « undefined »', async () => {
    const w = await mountSummary({ 'detect/run': twoProducts });
    await orderPlace(w, { id: 'loc-root', path: [] });
    expect(w.get('.product-location .muted').text()).toBe(tr('location.inherited', ['']).trim());
  });

  it('manual entry: no order page to attach, even with the option on', async () => {
    await fakeBrowser.storage.local.set({ orderLinkByInstance: { 'inst-a': { enabled: true } } });
    const w = await mountSummary({ 'detect/run': () => fail('NOT_AN_ORDER_PAGE') });
    expect(w.text()).not.toContain(fr['orderLink.fieldLabel']);
  });

  it('a local invoice replacing the detected one leaves the other local documents checked', async () => {
    const w = await mountSummary();
    const add = async (id: string, replaceDetected: boolean) => {
      w.findComponent(DocumentPicker).vm.$emit('add', {
        doc: { id, origin: 'manual', kind: 'invoice', label: `${id}.pdf`, size: 1 },
        file: { docId: id, filename: `${id}.pdf`, base64: 'JVBERi0=' },
        replaceDetected,
      });
      await flushPromises();
    };
    await add('manual-1', false);
    await add('manual-2', true);
    const checked = w
      .findAll('ul.docs input[type="checkbox"]')
      .map((box) => (box.element as HTMLInputElement).checked);
    expect(checked).toEqual([false, true, true]);
  });

  it('closing the popup while a question opens leaves the scroll position alone', async () => {
    const content = document.body.appendChild(document.createElement('div'));
    content.className = 'content';
    content.style.overflowY = 'auto';
    const w = await mountSummary({}, CONFIG, content.appendChild(document.createElement('div')));
    await w.get('ul.docs input[type="checkbox"]').setValue(false);
    content.scrollTop = 250;
    (addButton(w).element as HTMLButtonElement).click();
    await nextTick();
    w.unmount();
    await flushPromises();
    expect(content.scrollTop).toBe(250);
  });
});

describe('SummaryView: repeated or late actions', () => {
  beforeEach(reset);
  afterEach(clear);

  const match = { id: 'item-1', name: 'Roman déjà là', url: 'https://homebox.example.com/item/1' };
  const complete = { kind: 'complete', entityId: match.id, itemName: match.name, url: match.url };
  const preview = () =>
    ok({
      entityId: match.id,
      itemName: match.name,
      quantity: 1,
      changes: [{ key: 'purchaseDate', category: 'purchase' }],
      filled: [],
    });
  /** The duplicate dialog with « complete the existing item » chosen; `answer` serves the preview. */
  async function duplicates(answer: Handler = preview) {
    const w = await mountSummary({
      'duplicate/check': () =>
        ok({ matches: [match], similar: [], moreSimilar: false, incomplete: false }),
      'import/complete-preview': answer,
    });
    await confirm(w);
    w.findComponent(DuplicateDialog).vm.$emit('choose', 'a', complete);
    await flushPromises();
    return w;
  }
  const primary = (w: Mounted) =>
    w.findComponent(DuplicateDialog).findAll('.actions button')[1]!.element as HTMLButtonElement;

  it('a double click on « Ajouter » checks the duplicates once', async () => {
    const w = await mountSummary();
    await doubleClick(w, fr['summary.add']!);
    expect(sent('duplicate/check')).toHaveLength(1);
    expect(w.emitted('submit')).toHaveLength(1);
  });

  it('a double click on « Créer quand même » imports once', async () => {
    const w = await mountSummary();
    await w.get('ul.docs input[type="checkbox"]').setValue(false);
    await confirm(w);
    await doubleClick(w, fr['summary.createAnyway']!);
    expect(w.emitted('submit')).toHaveLength(1);
  });

  it('a double click on « review the changes » reads the item once', async () => {
    const w = await duplicates();
    const element = primary(w);
    element.click();
    element.click();
    await flushPromises();
    expect(sent('import/complete-preview')).toHaveLength(1);
    expect(w.findComponent(CompletionDialog).exists()).toBe(true);
  });

  it('Escape while the previews are read does not close the question', async () => {
    const slow = deferred();
    const w = await duplicates(() => slow.promise);
    primary(w).click();
    await flushPromises();
    await w.findComponent(DuplicateDialog).trigger('keydown', { key: 'Escape' });
    expect(w.findComponent(DuplicateDialog).exists()).toBe(true);
    slow.resolve(preview());
    await flushPromises();
    expect(w.findComponent(CompletionDialog).exists()).toBe(true);
  });

  it('a preview that arrives after the import was confirmed opens nothing', async () => {
    const slow = deferred();
    const w = await duplicates(() => slow.promise);
    primary(w).click();
    await flushPromises();
    // The controls are disabled meanwhile: the events are sent past them to reach the guard.
    const dialog = w.findComponent(DuplicateDialog).vm;
    dialog.$emit('choose', 'a', { kind: 'create' });
    dialog.$emit('primary');
    await flushPromises();
    slow.resolve(preview());
    await flushPromises();
    expect(w.emitted('submit')).toHaveLength(1);
    expect(w.findComponent(CompletionDialog).exists()).toBe(false);
  });

  it('« Annuler » then the primary button at once: nothing is read nor sent', async () => {
    const w = await duplicates();
    const element = primary(w);
    (button(w, fr['summary.cancel']!).element as HTMLButtonElement).click();
    element.click();
    await flushPromises();
    expect(sent('import/complete-preview')).toEqual([]);
    expect(w.emitted('submit')).toBeUndefined();
  });

  it('a double click on « Retour » of the changes comes back to the duplicates once', async () => {
    const w = await duplicates();
    primary(w).click();
    await flushPromises();
    const back = w.findComponent(CompletionDialog).get('button.hb-btn--secondary');
    (back.element as HTMLButtonElement).click();
    (back.element as HTMLButtonElement).click();
    await flushPromises();
    expect(w.findComponent(CompletionDialog).exists()).toBe(false);
    expect(w.findComponent(DuplicateDialog).props('choices').get('a')).toEqual(complete);
  });
});

/** #249: the currency of the target collection. */
describe('SummaryView: currency of the collection', () => {
  const B = { ...A, id: 'inst-b', name: 'Cabane' };
  const inCurrency =
    (value: string): Handler =>
    () =>
      ok({
        purchase: { ...purchase(), products: [{ ...ROMAN, currency: found(value) }] },
        warnings: [],
      });
  const priceLabel = (w: Mounted) => w.get('label[for$="-price"]').text();

  beforeEach(() => {
    fakeBrowser.reset();
    vi.mocked(send).mockReset();
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('is read for the target, shown, and sent with a bare `$`', async () => {
    const w = await mountSummary({
      'detect/run': inCurrency('$'),
      'instance/currency': () => ok({ currency: 'CAD' }),
    });
    expect(sent('instance/currency')).toEqual([
      { type: 'instance/currency', instanceId: 'inst-a' },
    ]);
    expect(priceLabel(w)).toContain('(CAD)');
    await addButton(w).trigger('click');
    await flushPromises();
    expect(submitted(w)?.drafts[0]?.currency).toBe('CAD');
  });

  it('is read again for another target, the draft is not rewritten', async () => {
    const w = await mountSummary(
      {
        'detect/run': inCurrency('$'),
        'instance/currency': (msg) => ok({ currency: msg.instanceId === 'inst-a' ? 'CAD' : 'EUR' }),
      },
      { ...CONFIG, instances: [A, B] },
    );
    expect(priceLabel(w)).toContain('(CAD)');
    w.findComponent(InstancePicker).vm.$emit('update:modelValue', 'inst-b');
    await flushPromises();
    expect(priceLabel(w)).toContain('($)');
    expect(w.get('.warn').text()).toContain('EUR');
  });

  it.each([
    ['refused', () => fail('COLLECTIONS_UNAVAILABLE')],
    ['malformed', () => ok({})],
    ['thrown', boom],
  ] as [string, Handler][])(
    'read %s: the detected currency, compared with the euro',
    async (_, h) => {
      const w = await mountSummary({ 'detect/run': inCurrency('USD'), 'instance/currency': h });
      expect(priceLabel(w)).toContain('(USD)');
      expect(w.get('.warn').text()).toContain(fr['fields.currencyWarning']!.split('$1')[1]!);
    },
  );
});
