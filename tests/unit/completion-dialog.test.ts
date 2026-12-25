import { mount } from '@vue/test-utils';
import type { CompletionChoice, CompletionPreview } from '@/shared/types';
import CompletionDialog, { type CompletionItem } from '@/ui/components/CompletionDialog.vue';
import { draft } from '../contract/orchestrator-harness';
import { loadCatalog } from './i18n-harness';

/** Confirmation of a completion (spec 021): each product, its changes by category, what is already set. */
const fr = loadCatalog('fr');
const URL = 'https://homebox.example.com/item/e1';

const preview = (over: Partial<CompletionPreview> = {}): CompletionPreview => ({
  entityId: 'e1',
  itemName: 'Clavier HomeBox',
  quantity: 2,
  changes: [
    { key: 'purchasePrice', category: 'purchase' },
    { key: 'tag:amazon', category: 'tags' },
  ],
  filled: [],
  ...over,
});
const item = (over: Partial<CompletionItem> = {}): CompletionItem => ({
  key: 'line-1',
  product: 'Clavier sans fil',
  entityId: 'e1',
  itemName: 'Clavier (liste)',
  url: URL,
  draft: draft({ documents: [], tags: [{ name: 'Amazon' }], quantity: 3 }),
  preview: preview(),
  error: null,
  hasTemplate: false,
  hasLocation: false,
  ...over,
});
const mountDialog = (items: CompletionItem[], busy = false) =>
  mount(CompletionDialog, { props: { items, busy } });
const confirmButton = (w: ReturnType<typeof mountDialog>) => w.get('button.primary');
const choicesOf = (w: ReturnType<typeof mountDialog>) =>
  w.emitted('confirm')![0]![0] as Record<string, CompletionChoice>;

describe('CompletionDialog', () => {
  it('categories with changes are checked, the others disabled; the target link shows the item read', () => {
    const w = mountDialog([item()]);
    const box = (c: string) => w.get(`input[data-category="${c}"]`);
    expect((box('purchase').element as HTMLInputElement).checked).toBe(true);
    expect((box('tags').element as HTMLInputElement).checked).toBe(true);
    expect(box('attachments').attributes('disabled')).toBeDefined();
    expect((box('order').element as HTMLInputElement).checked).toBe(false);
    expect(w.get('a').text()).toBe('Clavier HomeBox');
    expect(w.get('a').attributes('href')).toBe(URL);
  });

  it('confirm sends only the keys of the checked categories; the quantity box is off by default', async () => {
    const w = mountDialog([item()]);
    await w.get('input[data-category="tags"]').setValue(false);
    await confirmButton(w).trigger('click');
    expect(choicesOf(w)['line-1']).toEqual({
      entityId: 'e1',
      itemName: 'Clavier HomeBox',
      keys: ['purchasePrice'],
    });
  });

  it('checking the quantity box adds the quantity of the draft to the choice', async () => {
    const w = mountDialog([item()]);
    await w.get('input[data-quantity]').setValue(true);
    await confirmButton(w).trigger('click');
    expect(choicesOf(w)['line-1']).toMatchObject({ quantityIncrease: 3 });
  });

  it('a product whose preview failed shows the error and blocks the confirmation', async () => {
    const w = mountDialog([
      item(),
      item({ key: 'line-2', preview: null, error: 'ITEM_NOT_FOUND' }),
    ]);
    expect(w.find('[role="alert"]').exists()).toBe(true);
    expect(confirmButton(w).attributes('disabled')).toBeDefined();
    await confirmButton(w).trigger('click');
    expect(w.emitted('confirm')).toBeUndefined();
  });

  it('a pending preview (not read yet) blocks the confirmation and falls back to the listed item name', async () => {
    const w = mountDialog([item({ preview: null })]);
    expect(w.get('a').text()).toBe('Clavier (liste)');
    expect(confirmButton(w).attributes('disabled')).toBeDefined();
  });

  it('busy blocks the confirmation', async () => {
    const w = mountDialog([item()], true);
    expect(confirmButton(w).attributes('disabled')).toBeDefined();
    await confirmButton(w).trigger('click');
    expect(w.emitted('confirm')).toBeUndefined();
  });

  it('nothing to add: says so, and every category is disabled', () => {
    const w = mountDialog([item({ preview: preview({ changes: [] }) })]);
    expect(w.get('output').text()).toBe(fr['completion.nothing']);
    for (const c of w.findAll('input[data-category]'))
      expect(c.attributes('disabled')).toBeDefined();
  });

  it('lists what is already set (names only) apart from the documents already attached', () => {
    const doc = {
      id: 'detected-0',
      origin: 'detected',
      kind: 'invoice',
      label: 'facture.pdf',
      url: 'https://x.example.com/f.pdf',
    } as const;
    const w = mountDialog([
      item({
        draft: draft({ documents: [doc] }),
        preview: preview({ filled: ['purchaseFrom', 'doc:detected-0'] }),
      }),
    ]);
    const muted = w.findAll('p.muted').map((p) => p.text());
    expect(muted.some((x) => x.includes('facture.pdf'))).toBe(true);
    expect(muted.some((x) => x.includes(fr['completion.name.purchaseFrom']!))).toBe(true);
  });

  it('tells that a template and a location do not apply to an existing item', () => {
    const w = mountDialog([item({ hasTemplate: true, hasLocation: true })]);
    const text = w.text();
    expect(text).toContain(fr['completion.templateIgnored']);
    expect(text).toContain(fr['completion.locationIgnored']);
  });

  it('shows the instance name only when given, and Back is emitted', async () => {
    const w = mount(CompletionDialog, { props: { items: [item()], instanceName: 'Maison' } });
    expect(w.text()).toContain('Maison');
    expect(mountDialog([item()]).text()).not.toContain('Maison');
    await w.findAll('button')[0]!.trigger('click');
    expect(w.emitted('back')).toHaveLength(1);
  });
});

describe('CompletionDialog : guards', () => {
  /** A plain event reaches the handler even when the button is disabled. */
  const forceClick = (w: ReturnType<typeof mountDialog>) =>
    confirmButton(w).element.dispatchEvent(new Event('click'));

  it('Escape goes back without reaching the page', async () => {
    const w = mountDialog([item()]);
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    w.element.dispatchEvent(escape);
    expect(w.emitted('back')).toHaveLength(1);
    expect(escape.defaultPrevented).toBe(true);
  });

  it('busy: nothing is confirmed, even if the button is forced', () => {
    const w = mountDialog([item()], true);
    forceClick(w);
    expect(w.emitted('confirm')).toBeUndefined();
  });

  it.each([
    ['without preview', { preview: null, error: 'HOMEBOX_UNREACHABLE' as const }],
    ['with an error', { error: 'HOMEBOX_UNREACHABLE' as const }],
  ])('a product %s: nothing is confirmed at all', (_case, over) => {
    const w = mountDialog([item(), item({ key: 'line-2', ...over })]);
    forceClick(w);
    expect(w.emitted('confirm')).toBeUndefined();
  });
});
