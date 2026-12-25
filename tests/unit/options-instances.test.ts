import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { requestOrigin } from '@/platform';
import { fail, ok } from '@/shared/errors';
import { send, type MessageOf, type MessageType } from '@/shared/messages';
import type { ConfigView, InstanceView } from '@/shared/types';
import OptionsApp from '@/ui/options/App.vue';
import InstancesCard from '@/ui/options/InstancesCard.vue';
import InstanceForm from '@/ui/options/InstanceForm.vue';
import ErrorBanner from '@/ui/components/ErrorBanner.vue';
import { loadCatalog, makeGetMessage, setTestLanguage } from './i18n-harness';
import { randomUUID } from 'node:crypto';

const NEXT_PASS = randomUUID(); // ADAPTED (#165)
const OTHER_PASS = randomUUID(); // ADAPTED (#165)
const SHORT_PASS = randomUUID().slice(0, 5); // ADAPTED (#165)
const WRONG_PASS = randomUUID(); // ADAPTED (#165)

/** Spec 016, delivery B, Q-U5: the instances in the options (part "add", US2, T059). Fictitious values only. */

vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  requestOrigin: vi.fn(),
}));

const fr = loadCatalog('fr');
const tr = makeGetMessage(fr);
const PASSPHRASE = randomUUID(); // ADAPTED (#165)

const inst = (over: Partial<InstanceView> = {}): InstanceView => ({
  id: 'inst-a',
  name: 'Maison',
  baseUrl: 'https://homebox.example.com',
  maskedKey: 'hb_••••xxxx',
  lastCheck: null,
  keyState: 'ready',
  ...over,
});
const B = inst({
  id: 'inst-b',
  name: 'Atelier',
  baseUrl: 'https://inventaire.example.org',
  maskedKey: 'hb_••••bbbb',
});
const view = (instances: InstanceView[], over: Partial<ConfigView> = {}): ConfigView => ({
  configured: true,
  locked: false,
  needsPassphrase: false,
  instances,
  defaultInstanceId: instances[0]?.id ?? null,
  maxInstances: 10,
  ...over,
});

type Reply = (msg: MessageOf<MessageType>) => unknown;
let order: string[] = [];
function serve(
  current: () => ConfigView,
  replies: Partial<Record<MessageType, unknown | Reply>> = {},
) {
  vi.mocked(send).mockImplementation(((msg: MessageOf<MessageType>) => {
    order.push(`send:${msg.type}`);
    if (msg.type in replies) {
      const r = replies[msg.type];
      return Promise.resolve(typeof r === 'function' ? (r as Reply)(msg) : r);
    }
    if (msg.type === 'config/get' || msg.type === 'session/open') return Promise.resolve(current());
    if (msg.type === 'session/get-policy')
      return Promise.resolve({ v: 1, policy: 'browser-close' });
    if (msg.type === 'history/list')
      return Promise.resolve(ok({ state: 'locked', enabled: true, entries: [] }));
    return Promise.resolve(ok(undefined));
  }) as never);
}
const sent = (type: MessageType) =>
  vi
    .mocked(send)
    .mock.calls.map(([m]) => m)
    .filter((m) => m.type === type);

async function options() {
  const w = mount(OptionsApp, { attachTo: document.body });
  await flushPromises();
  return w;
}
const button = (w: VueWrapper, text: string) => w.findAll('button').find((b) => b.text() === text);
const addButton = (w: VueWrapper) => button(w, fr['instances.add']!)!;
async function openForm(w: VueWrapper) {
  await addButton(w).trigger('click');
  await flushPromises();
  return w.get('form.instance-form');
}
async function fill(
  w: VueWrapper,
  values: {
    name?: string;
    baseUrl?: string;
    apiKey?: string;
    passphrase?: string;
    confirmation?: string;
  },
) {
  const form = w.get('form.instance-form');
  if (values.name !== undefined) await form.get('input[name="name"]').setValue(values.name);
  if (values.baseUrl !== undefined)
    await form.get('input[name="baseUrl"]').setValue(values.baseUrl);
  if (values.apiKey !== undefined) await form.get('input[name="apiKey"]').setValue(values.apiKey);
  if (values.passphrase !== undefined)
    await form.get('input[name="passphrase"]').setValue(values.passphrase);
  if (values.confirmation !== undefined)
    await form.get('input[name="confirmation"]').setValue(values.confirmation);
}
async function submit(w: VueWrapper) {
  await w.get('form.instance-form').trigger('submit');
  await flushPromises();
}

beforeEach(() => {
  fakeBrowser.reset();
  order = [];
  vi.mocked(send).mockReset();
  vi.mocked(requestOrigin).mockReset();
  vi.mocked(requestOrigin).mockImplementation(async (origin: string) => {
    order.push(`requestOrigin:${origin}`);
    return true;
  });
});
afterEach(() => {
  document.body.innerHTML = '';
});

describe('options: list of the instances (016, US2, T059 a)', () => {
  it('two instances: one card per instance with name, address, masked key and badge, under « Instances HomeBox »', async () => {
    serve(() => view([inst(), B]));
    const w = await options();
    expect(w.get('h1').text()).toBe(fr['options.instancesTitle']);
    const cards = w.findAll('section[role="group"]');
    expect(cards).toHaveLength(2);
    expect(cards.map((c) => c.attributes('aria-label'))).toEqual([
      tr('instances.cardAria', ['Maison']),
      tr('instances.cardAria', ['Atelier']),
    ]);
    expect(cards[0]!.get('h2').text()).toBe('Maison');
    expect(cards[0]!.text()).toContain('https://homebox.example.com');
    expect(cards[0]!.text()).toContain('hb_••••xxxx');
    expect(cards[1]!.get('h2').text()).toBe('Atelier');
    expect(cards[1]!.text()).toContain('https://inventaire.example.org');
    expect(cards[1]!.find('.instance').exists()).toBe(true); // InstanceBadge
  });
});

describe('options: adding an instance (016, US2, T059 b–e)', () => {
  it('(b) order inside the click: local checks → requestOrigin → send(instance/add)', async () => {
    let current = view([inst()]);
    serve(() => current, {
      'instance/add': () => {
        current = view([inst(), B]);
        return ok(current);
      },
    });
    const w = await options();
    await openForm(w);
    await fill(w, {
      name: ' Atelier ',
      baseUrl: 'https://inventaire.example.org/',
      apiKey: 'hb_bbbbbbbb',
      passphrase: PASSPHRASE,
    });
    order = [];
    await submit(w);
    expect(order.slice(0, 2)).toEqual([
      'requestOrigin:https://inventaire.example.org',
      'send:instance/add',
    ]);
    expect(sent('instance/add')).toEqual([
      {
        type: 'instance/add',
        baseUrl: 'https://inventaire.example.org',
        apiKey: 'hb_bbbbbbbb',
        name: 'Atelier',
        passphrase: PASSPHRASE,
        newPassphrase: false,
      },
    ]);
    // Announced by name, the form closes and the list shows both instances.
    expect(w.get('.instances-announce').text()).toBe(tr('instances.added', ['Atelier']));
    expect(w.find('form.instance-form').exists()).toBe(false);
    expect(w.findAll('section[role="group"]')).toHaveLength(2);
  });

  it('(b) an address already configured: message naming the existing instance, no permission asked, nothing sent', async () => {
    serve(() => view([inst(), B]));
    const w = await options();
    await openForm(w);
    await fill(w, {
      baseUrl: 'https://INVENTAIRE.example.org:443/',
      apiKey: 'hb_cccccccc',
      passphrase: PASSPHRASE,
    });
    await submit(w);
    expect(w.text()).toContain(tr('instances.existing', ['Atelier']));
    expect(requestOrigin).not.toHaveBeenCalled();
    expect(sent('instance/add')).toHaveLength(0);
  });

  it.each([
    ['an invalid address', { baseUrl: 'pas une adresse' }, 'INVALID_URL'],
    ['public HTTP', { baseUrl: 'http://inventaire.example.org' }, 'INSECURE_URL'],
    ['a name longer than 50', { name: 'x'.repeat(51) }, 'INSTANCE_NAME_INVALID'],
    ['a name already taken (case ignored)', { name: 'MAISON' }, 'INSTANCE_NAME_TAKEN'],
    ['an empty key', { apiKey: '' }, 'UNAUTHORIZED'],
    ['a short passphrase', { passphrase: SHORT_PASS }, 'WEAK_PASSPHRASE'],
  ])(
    '(b) %s: refused locally, before any permission request or message',
    async (_n, over, code) => {
      serve(() => view([inst()]));
      const w = await options();
      await openForm(w);
      await fill(w, {
        name: '',
        baseUrl: 'https://inventaire.example.org',
        apiKey: 'hb_bbbbbbbb',
        passphrase: PASSPHRASE,
        ...over,
      });
      await submit(w);
      expect(w.get('form.instance-form [role="alert"]').text()).toContain(fr[`error.${code}`]!);
      expect(requestOrigin).not.toHaveBeenCalled();
      expect(sent('instance/add')).toHaveLength(0);
    },
  );

  it('(c) permission refused: nothing sent, the access message is shown (US2-4)', async () => {
    vi.mocked(requestOrigin).mockResolvedValue(false);
    serve(() => view([inst()]));
    const w = await options();
    await openForm(w);
    await fill(w, {
      baseUrl: 'https://inventaire.example.org',
      apiKey: 'hb_bbbbbbbb',
      passphrase: PASSPHRASE,
    });
    await submit(w);
    expect(requestOrigin).toHaveBeenCalledWith('https://inventaire.example.org');
    expect(sent('instance/add')).toHaveLength(0);
    expect(w.get('form.instance-form [role="alert"]').text()).toContain(
      fr['error.PERMISSION_DENIED']!,
    );
  });

  it('(c) a refusal from the service worker (wrong passphrase) keeps the form open with the error, named', async () => {
    serve(() => view([inst()]), { 'instance/add': fail('WRONG_PASSPHRASE') });
    const w = await options();
    await openForm(w);
    await fill(w, {
      name: 'Atelier',
      baseUrl: 'https://inventaire.example.org',
      apiKey: 'hb_bbbbbbbb',
      passphrase: WRONG_PASS,
    });
    await submit(w);
    expect(w.find('form.instance-form').exists()).toBe(true);
    expect(w.get('form.instance-form [role="alert"]').text()).toBe(
      tr('common.instanceError', ['Atelier', fr['error.WRONG_PASSPHRASE']!]),
    );
  });

  it('(c) connection test failed after saving: the form closes, the error is named with the default name (host)', async () => {
    let current = view([inst()]);
    serve(() => current, {
      'instance/add': () => {
        current = view([
          inst(),
          inst({
            id: 'x',
            name: 'inventaire.example.org',
            baseUrl: 'https://inventaire.example.org',
          }),
        ]);
        return fail('HOMEBOX_UNREACHABLE');
      },
    });
    const w = await options();
    await openForm(w);
    await fill(w, {
      baseUrl: 'https://inventaire.example.org',
      apiKey: 'hb_bbbbbbbb',
      passphrase: PASSPHRASE,
    });
    await submit(w);
    expect(w.find('form.instance-form').exists()).toBe(false);
    expect(w.text()).toContain(
      tr('common.instanceError', ['inventaire.example.org', fr['error.HOMEBOX_UNREACHABLE']!]),
    );
  });

  it('(d) 10 instances: the add button is disabled and described by the reason (US2-8)', async () => {
    const ten = Array.from({ length: 10 }, (_, i) =>
      inst({ id: `i${i}`, name: `n${i}`, baseUrl: `https://h${i}.example.com` }),
    );
    serve(() => view(ten));
    const w = await options();
    const add = addButton(w);
    expect(add.attributes('disabled')).toBeDefined();
    const describedBy = add.attributes('aria-describedby')!;
    expect(w.get(`#${describedBy}`).text()).toBe(tr('instances.limitReached', ['10']));
  });

  it('(d) under the limit: enabled, no aria-describedby', async () => {
    serve(() => view([inst()]));
    const w = await options();
    expect(addButton(w).attributes('disabled')).toBeUndefined();
    expect(addButton(w).attributes('aria-describedby')).toBeUndefined();
  });

  it.each([
    ['unlocked', false],
    ['locked', true],
  ])(
    '(e) %s: the current passphrase is asked at every add, without confirmation',
    async (_n, locked) => {
      serve(() => view([inst()], { locked }));
      const w = await options();
      const form = await openForm(w);
      expect(form.find('input[name="passphrase"]').exists()).toBe(true);
      expect(form.find('input[name="passphrase"]').attributes('required')).toBeDefined();
      expect(form.text()).toContain(fr['options.passphraseCurrent']);
      expect(form.find('input[name="confirmation"]').exists()).toBe(false);
    },
  );

  it('(e) legacy key without passphrase: a new passphrase with confirmation; a mismatch sends nothing', async () => {
    serve(() => view([inst({ keyState: 'ready' })], { needsPassphrase: true }));
    const w = await options();
    const form = await openForm(w);
    expect(form.text()).toContain(fr['options.passphraseNew']);
    await fill(w, {
      baseUrl: 'https://inventaire.example.org',
      apiKey: 'hb_bbbbbbbb',
      passphrase: PASSPHRASE,
      confirmation: OTHER_PASS,
    });
    await submit(w);
    expect(w.text()).toContain(fr['options.mismatch']);
    expect(requestOrigin).not.toHaveBeenCalled();
    expect(sent('instance/add')).toHaveLength(0);
    await fill(w, { confirmation: PASSPHRASE });
    await submit(w);
    expect(sent('instance/add')[0]).toMatchObject({ newPassphrase: true });
  });

  it('(e) first installation: the add form chooses the passphrase (with confirmation) and sends newPassphrase: true', async () => {
    let current: ConfigView = { configured: false };
    serve(() => current, {
      'instance/add': () => {
        current = view([inst({ name: 'homebox.example.com' })]);
        return ok(current);
      },
    });
    const w = await options();
    expect(w.get('h1').text()).toBe(fr['options.title']);
    const form = w.get('form.instance-form');
    expect(form.text()).toContain(fr['options.passphraseNew']);
    await fill(w, {
      baseUrl: 'https://homebox.example.com',
      apiKey: 'hb_xxxxxxxx',
      passphrase: PASSPHRASE,
      confirmation: PASSPHRASE,
    });
    await submit(w);
    expect(order.filter((o) => o.startsWith('requestOrigin') || o === 'send:instance/add')).toEqual(
      ['requestOrigin:https://homebox.example.com', 'send:instance/add'],
    );
    expect(sent('instance/add')[0]).toMatchObject({ newPassphrase: true, name: '' });
    expect(w.text()).toContain(fr['options.savedAndConnected']);
  });
});

describe('options: a single instance looks as before (016, US2, T059 f)', () => {
  it('same fields as before (address, key, passphrase, « Tester et enregistrer »), plus « Ajouter une instance »', async () => {
    serve(() => view([inst()]));
    const w = await options();
    expect(w.get('h1').text()).toBe(fr['options.title']);
    expect(w.findAll('section[role="group"]')).toHaveLength(0);
    expect(w.find('#baseUrl').exists()).toBe(true);
    expect(w.find('#apiKey').exists()).toBe(true);
    expect(w.find('#passphrase').exists()).toBe(true);
    expect(button(w, fr['options.saveAndTest']!)).toBeDefined();
    expect(button(w, fr['options.deleteConfig']!)).toBeDefined();
    expect(addButton(w)).toBeDefined();
    // The optional name is in the add form.
    const form = await openForm(w);
    expect(form.text()).toContain(fr['instances.name']);
    expect(form.text()).toContain(fr['instances.nameHelp']);
    expect(form.get('input[name="name"]').attributes('maxlength')).toBe('50');
  });
});

describe('options: focus, text only, no log (016, US2, T059 g–i)', () => {
  it('(g) opening focuses the first field; closing (Escape or the add button) gives the focus back to the button', async () => {
    serve(() => view([inst()]));
    const w = await options();
    const form = await openForm(w);
    expect(addButton(w).attributes('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(form.get('input[name="name"]').element);
    await form.trigger('keydown', { key: 'Escape' });
    await flushPromises();
    expect(w.find('form.instance-form').exists()).toBe(false);
    expect(document.activeElement).toBe(addButton(w).element);
    expect(addButton(w).attributes('aria-expanded')).toBe('false');
  });

  it('(h) instance names are rendered as text, never as HTML', async () => {
    const evil = '<img src=x onerror=alert(1)>';
    serve(() => view([inst({ name: evil }), B]));
    const w = await options();
    expect(w.find('img[src="x"]').exists()).toBe(false);
    expect(w.findAll('section[role="group"]')[0]!.get('h2').text()).toBe(evil);
  });

  it('(i) nothing is written to the console while adding', async () => {
    const spies = (['log', 'debug', 'info', 'warn', 'error'] as const).map((k) =>
      vi.spyOn(console, k).mockImplementation(() => undefined),
    );
    serve(() => view([inst()]), { 'instance/add': fail('WRONG_PASSPHRASE') });
    const w = await options();
    await openForm(w);
    await fill(w, {
      name: 'Atelier',
      baseUrl: 'https://inventaire.example.org',
      apiKey: 'hb_bbbbbbbb',
      passphrase: PASSPHRASE,
    });
    await submit(w);
    expect(spies.flatMap((s) => s.mock.calls)).toEqual([]);
  });
});

describe('options: InstancesCard alone, in English (016, US2, T059/T060)', () => {
  it('renders the add button and the limit text from the English catalog', async () => {
    setTestLanguage('en');
    const en = loadCatalog('en');
    const ten = Array.from({ length: 10 }, (_, i) =>
      inst({ id: `i${i}`, name: `n${i}`, baseUrl: `https://h${i}.example.com` }),
    );
    const w = mount(InstancesCard, { props: { view: view(ten) } });
    await flushPromises();
    expect(w.text()).toContain(en['instances.add']);
    expect(w.text()).toContain(makeGetMessage(en)('instances.limitReached', ['10']));
    expect(w.findAll('section[role="group"]')[0]!.attributes('aria-label')).toBe(
      makeGetMessage(en)('instances.cardAria', ['n0']),
    );
  });
});

describe('options: managing the instances (016, US4, T081)', () => {
  const card = (w: VueWrapper, name: string) =>
    w.findAll('section[role="group"]').find((c) => c.get('h2').text() === name)!;
  const inCard = (w: VueWrapper, name: string, text: string) =>
    card(w, name)
      .findAll('button')
      .find((b) => b.text() === text);

  it('(a) « Renommer »: inline field + « Enregistrer le nom », instance/rename without passphrase', async () => {
    let current = view([inst(), B]);
    serve(() => current, {
      'instance/rename': (m: MessageOf<MessageType>) => {
        current = view([inst(), { ...B, name: (m as { name: string }).name }]);
        return ok(current);
      },
    });
    const w = await options();
    await inCard(w, 'Atelier', fr['instances.rename']!)!.trigger('click');
    const field = card(w, 'Atelier').get('form.rename input');
    expect((field.element as HTMLInputElement).value).toBe('Atelier');
    expect(field.attributes('maxlength')).toBe('50');
    expect(document.activeElement).toBe(field.element);
    await field.setValue('Garage');
    await inCard(w, 'Atelier', fr['instances.saveName']!)!.trigger('click');
    await flushPromises();
    expect(sent('instance/rename')).toEqual([
      { type: 'instance/rename', instanceId: 'inst-b', name: 'Garage' },
    ]);
    expect(JSON.stringify(sent('instance/rename'))).not.toMatch(/passphrase/);
    expect(card(w, 'Garage')).toBeDefined();
  });

  it('(a) a refused name: the error is shown on the card, prefixed with the instance name', async () => {
    serve(() => view([inst(), B]), { 'instance/rename': fail('INSTANCE_NAME_TAKEN') });
    const w = await options();
    await inCard(w, 'Atelier', fr['instances.rename']!)!.trigger('click');
    await card(w, 'Atelier').get('form.rename input').setValue('maison');
    await card(w, 'Atelier').get('form.rename').trigger('submit');
    await flushPromises();
    expect(card(w, 'Atelier').get('[role="alert"]').text()).toBe(
      tr('common.instanceError', ['Atelier', fr['error.INSTANCE_NAME_TAKEN']!]),
    );
  });

  it('(b) « Tester la connexion » sends instance/test with the id of the card; only while unlocked', async () => {
    serve(() => view([inst(), B]), { 'instance/test': ok(view([inst(), B])) });
    const w = await options();
    await inCard(w, 'Atelier', fr['options.test']!)!.trigger('click');
    await flushPromises();
    expect(sent('instance/test')).toEqual([{ type: 'instance/test', instanceId: 'inst-b' }]);
    serve(() => view([inst(), B], { locked: true }));
    const locked = await options();
    expect(inCard(locked, 'Atelier', fr['options.test']!)).toBeUndefined();
  });

  it('(c) « Modifier l’adresse ou la clé »: the form in edit mode; requestOrigin only for a new origin, then instance/update', async () => {
    serve(() => view([inst(), B]), { 'instance/update': ok(view([inst(), B])) });
    const w = await options();
    await inCard(w, 'Atelier', fr['instances.edit']!)!.trigger('click');
    const form = card(w, 'Atelier').get('form.instance-edit-form');
    expect((form.get('input[name="baseUrl"]').element as HTMLInputElement).value).toBe(
      'https://inventaire.example.org',
    );
    expect(form.get('input[name="apiKey"]').attributes('placeholder')).toBe('hb_••••bbbb');
    expect(form.find('input[name="confirmation"]').exists()).toBe(false);
    await form.get('input[name="passphrase"]').setValue(PASSPHRASE);
    order = [];
    await form.trigger('submit');
    await flushPromises();
    // Same origin: no permission request.
    expect(order.filter((o) => o.startsWith('requestOrigin'))).toEqual([]);
    expect(sent('instance/update')).toEqual([
      {
        type: 'instance/update',
        instanceId: 'inst-b',
        baseUrl: 'https://inventaire.example.org',
        apiKey: '',
        passphrase: PASSPHRASE,
        newPassphrase: false,
      },
    ]);

    await inCard(w, 'Atelier', fr['instances.edit']!)!.trigger('click');
    const again = card(w, 'Atelier').get('form.instance-edit-form');
    await again.get('input[name="baseUrl"]').setValue('https://autre.example.net');
    await again.get('input[name="apiKey"]').setValue('hb_dddddddd');
    await again.get('input[name="passphrase"]').setValue(PASSPHRASE);
    order = [];
    await again.trigger('submit');
    await flushPromises();
    expect(order.slice(0, 2)).toEqual([
      'requestOrigin:https://autre.example.net',
      'send:instance/update',
    ]);
    // With several instances, a new key keeps the current passphrase.
    expect(sent('instance/update')[1]).toMatchObject({
      apiKey: 'hb_dddddddd',
      newPassphrase: false,
    });
  });

  it('(c) the address of another instance: named, no permission asked, nothing sent', async () => {
    serve(() => view([inst(), B]));
    const w = await options();
    await inCard(w, 'Atelier', fr['instances.edit']!)!.trigger('click');
    const form = card(w, 'Atelier').get('form.instance-edit-form');
    await form.get('input[name="baseUrl"]').setValue('https://homebox.example.com/');
    await form.get('input[name="passphrase"]').setValue(PASSPHRASE);
    await form.trigger('submit');
    await flushPromises();
    expect(card(w, 'Atelier').text()).toContain(tr('instances.existing', ['Maison']));
    expect(requestOrigin).not.toHaveBeenCalled();
    expect(sent('instance/update')).toHaveLength(0);
  });

  it('(d) « Supprimer cette instance »: the confirmation names it; refused → nothing sent', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    serve(() => view([inst(), B]));
    const w = await options();
    await inCard(w, 'Atelier', fr['instances.delete']!)!.trigger('click');
    expect(confirm).toHaveBeenCalledWith(tr('instances.confirmDelete', ['Atelier']));
    expect(sent('instance/delete')).toHaveLength(0);
    vi.unstubAllGlobals();
  });

  it('(d) confirmed: instance/delete, announced by name in a status region, the history is reloaded', async () => {
    vi.stubGlobal('confirm', () => true);
    let current = view([inst(), B]);
    serve(() => current, {
      'instance/delete': () => {
        current = view([inst()]);
        return ok(current);
      },
    });
    const w = await options();
    const before = sent('history/list').length;
    await inCard(w, 'Atelier', fr['instances.delete']!)!.trigger('click');
    await flushPromises();
    expect(sent('instance/delete')).toEqual([{ type: 'instance/delete', instanceId: 'inst-b' }]);
    const status = w.get('.instances-announce');
    expect(status.element.tagName).toBe('OUTPUT');
    expect(status.text()).toBe(tr('instances.deleted', ['Atelier']));
    expect(sent('history/list').length).toBe(before + 1);
    vi.unstubAllGlobals();
  });

  it('(d) INSTANCE_BUSY is shown on the card, named', async () => {
    vi.stubGlobal('confirm', () => true);
    serve(() => view([inst(), B]), { 'instance/delete': fail('INSTANCE_BUSY') });
    const w = await options();
    await inCard(w, 'Atelier', fr['instances.delete']!)!.trigger('click');
    await flushPromises();
    expect(card(w, 'Atelier').get('[role="alert"]').text()).toBe(
      tr('common.instanceError', ['Atelier', fr['error.INSTANCE_BUSY']!]),
    );
    vi.unstubAllGlobals();
  });

  it('(e) two instances: global « Supprimer toute la configuration » with its own confirmation; one instance: unchanged', async () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    serve(() => view([inst(), B]));
    const w = await options();
    expect(button(w, fr['options.deleteConfig']!)).toBeUndefined();
    await button(w, fr['options.deleteAll']!)!.trigger('click');
    await flushPromises();
    expect(confirm).toHaveBeenLastCalledWith(fr['options.confirmDeleteAll']);
    expect(sent('config/delete')).toHaveLength(1);

    serve(() => view([inst()]));
    const one = await options();
    expect(button(one, fr['options.deleteAll']!)).toBeUndefined();
    await button(one, fr['options.deleteConfig']!)!.trigger('click');
    expect(confirm).toHaveBeenLastCalledWith(fr['options.confirmDelete']);
    vi.unstubAllGlobals();
  });

  it.each(['unreadable', 'missing'] as const)(
    '(f) keyState %s: « Clé à ressaisir » in a status region of the card',
    async (keyState) => {
      serve(() => view([inst(), { ...B, keyState }]));
      const w = await options();
      const status = card(w, 'Atelier').get('.key-state');
      expect(status.attributes('role')).toBe('status');
      expect(status.text()).toBe(fr['instances.keyUnreadable']);
      expect(card(w, 'Maison').find('.key-state').exists()).toBe(false);
    },
  );

  it('(g) PERMISSION_DENIED from a test: « Redemander l’accès » asks for the origin of this instance in the click', async () => {
    serve(() => view([inst(), B]), { 'instance/test': fail('PERMISSION_DENIED') });
    const w = await options();
    await inCard(w, 'Atelier', fr['options.test']!)!.trigger('click');
    await flushPromises();
    expect(requestOrigin).not.toHaveBeenCalled();
    await inCard(w, 'Atelier', fr['instances.requestAccess']!)!.trigger('click');
    await flushPromises();
    expect(requestOrigin).toHaveBeenCalledWith('https://inventaire.example.org');
  });

  it('(c) a single instance: the former form is the edit form (instance/update), with the name; a name alone is a rename', async () => {
    let current = view([inst()]);
    serve(() => current, {
      'instance/update': ok(view([inst()])),
      'instance/rename': () => {
        current = view([inst({ name: 'Chalet' })]);
        return ok(current);
      },
    });
    const w = await options();
    expect((w.get('#instanceName').element as HTMLInputElement).value).toBe('Maison');
    await w.get('#passphrase').setValue(PASSPHRASE);
    await w
      .findAll('form')
      .find((f) => f.find('#baseUrl').exists())!
      .trigger('submit');
    await flushPromises();
    expect(sent('instance/update')).toEqual([
      {
        type: 'instance/update',
        instanceId: 'inst-a',
        baseUrl: 'https://homebox.example.com',
        apiKey: '',
        passphrase: PASSPHRASE,
        newPassphrase: false,
      },
    ]);
    expect(w.text()).toContain(fr['options.savedAndConnected']);

    // A name alone: no passphrase required, instance/rename only.
    await w.get('#instanceName').setValue('Chalet');
    expect(w.get('#passphrase').attributes('required')).toBeUndefined();
    await w
      .findAll('form')
      .find((f) => f.find('#baseUrl').exists())!
      .trigger('submit');
    await flushPromises();
    expect(sent('instance/rename')).toEqual([
      { type: 'instance/rename', instanceId: 'inst-a', name: 'Chalet' },
    ]);
    expect(sent('instance/update')).toHaveLength(1);
  });

  it('(c) a single instance, new key typed: a new passphrase with confirmation (as before), newPassphrase: true', async () => {
    serve(() => view([inst()]), { 'instance/update': ok(view([inst()])) });
    const w = await options();
    await w.get('#apiKey').setValue('hb_dddddddd');
    expect(w.text()).toContain(fr['options.passphraseNew']);
    await w.get('#passphrase').setValue(PASSPHRASE);
    await w.get('#confirmation').setValue(PASSPHRASE);
    await w
      .findAll('form')
      .find((f) => f.find('#baseUrl').exists())!
      .trigger('submit');
    await flushPromises();
    expect(sent('instance/update')[0]).toMatchObject({
      apiKey: 'hb_dddddddd',
      newPassphrase: true,
    });
  });

  it('(b) a single instance: the test button of the session sends instance/test for it', async () => {
    serve(() => view([inst()]), { 'instance/test': ok(view([inst()])) });
    const w = await options();
    await button(w, fr['options.test']!)!.trigger('click');
    await flushPromises();
    expect(sent('instance/test')).toEqual([{ type: 'instance/test', instanceId: 'inst-a' }]);
    expect(w.text()).toContain(fr['options.connected']);
  });
});

describe('options: changing the passphrase (016, US5, T089)', () => {
  const open = async (w: VueWrapper) => {
    await button(w, fr['passphrase.changeTitle']!)!.trigger('click');
    await flushPromises();
    return w.get('form.passphrase-form');
  };
  const fillPass = async (
    form: ReturnType<VueWrapper['get']>,
    current: string,
    next: string,
    confirm: string,
  ) => {
    await form.get('input[name="current"]').setValue(current);
    await form.get('input[name="next"]').setValue(next);
    await form.get('input[name="confirm"]').setValue(confirm);
  };

  it('three fields, session/change-passphrase, « Phrase de passe changée… » in a status region', async () => {
    serve(() => view([inst(), B]), {
      'session/change-passphrase': ok({ view: view([inst(), B]), reenter: [] }),
    });
    const w = await options();
    const form = await open(w);
    expect(form.text()).toContain(fr['passphrase.current']);
    expect(form.text()).toContain(fr['passphrase.next']);
    expect(form.text()).toContain(fr['passphrase.confirm']);
    expect(document.activeElement).toBe(form.get('input[name="current"]').element);
    await fillPass(form, PASSPHRASE, NEXT_PASS, NEXT_PASS);
    await form.trigger('submit');
    await flushPromises();
    expect(sent('session/change-passphrase')).toEqual([
      { type: 'session/change-passphrase', current: PASSPHRASE, next: NEXT_PASS },
    ]);
    expect(w.get('.passphrase-status').attributes('role')).toBe('status');
    expect(w.get('.passphrase-status').text()).toBe(fr['passphrase.changed']);
  });

  it('a different confirmation is refused without sending', async () => {
    serve(() => view([inst()]));
    const w = await options();
    const form = await open(w);
    await fillPass(form, PASSPHRASE, NEXT_PASS, OTHER_PASS);
    await form.trigger('submit');
    await flushPromises();
    expect(form.text()).toContain(fr['options.mismatch']);
    expect(sent('session/change-passphrase')).toHaveLength(0);
  });

  it('wrong current passphrase: the error is shown', async () => {
    serve(() => view([inst()]), { 'session/change-passphrase': fail('WRONG_PASSPHRASE') });
    const w = await options();
    const form = await open(w);
    await fillPass(form, WRONG_PASS, NEXT_PASS, NEXT_PASS);
    await form.trigger('submit');
    await flushPromises();
    expect(form.get('[role="alert"]').text()).toBe(fr['error.WRONG_PASSPHRASE']);
  });

  it('keys to re-enter: « instances.reenterAfterChange » lists their NAMES', async () => {
    const after = view([inst(), { ...B, keyState: 'missing' }]);
    serve(() => after, { 'session/change-passphrase': ok({ view: after, reenter: ['inst-b'] }) });
    const w = await options();
    const form = await open(w);
    await fillPass(form, PASSPHRASE, NEXT_PASS, NEXT_PASS);
    await form.trigger('submit');
    await flushPromises();
    expect(w.get('.passphrase-status').text()).toBe(
      tr('instances.reenterAfterChange', ['Atelier']),
    );
  });

  it('not offered for a legacy key without passphrase', async () => {
    serve(() => view([inst()], { needsPassphrase: true }));
    const w = await options();
    expect(button(w, fr['passphrase.changeTitle']!)).toBeUndefined();
  });
});

/**
 * Characterization of `InstanceForm` `submit` / `submitEdit` (Sonar S3776 refactor): every refusal, with its code and
 * its prefix, the order requestOrigin → send, and what is kept, cleared or emitted. Secrets generated at run time.
 */
describe('InstanceForm: every path of submit and submitEdit', () => {
  const newKey = () => `hb_${randomUUID().replaceAll('-', '')}`;
  type Values = {
    name?: string;
    baseUrl?: string;
    apiKey?: string;
    passphrase?: string;
    confirmation?: string;
  };
  async function form(
    props: { view: ConfigView; mode?: 'add' | 'edit'; instance?: InstanceView | null },
    values: Values,
    replies: Partial<Record<MessageType, unknown>> = {},
  ) {
    vi.mocked(send).mockImplementation(((msg: MessageOf<MessageType>) => {
      order.push(`send:${msg.type}`);
      const r = replies[msg.type];
      if (r instanceof Error) return Promise.reject(r);
      return Promise.resolve(r ?? ok(props.view));
    }) as never);
    const w = mount(InstanceForm, { props });
    for (const [field, value] of Object.entries(values))
      await w.get(`input[name="${field}"]`).setValue(value);
    await w.get('form').trigger('submit');
    await flushPromises();
    const banner = w.findComponent(ErrorBanner);
    const input = (field: string) =>
      (w.find(`input[name="${field}"]`).element as HTMLInputElement | undefined)?.value;
    return {
      error: banner.exists()
        ? { code: banner.props('code'), instance: banner.props('instance') }
        : null,
      existing: w.findAll('p.error').map((p) => p.text()),
      mismatch: w.findAll('p.error').some((p) => p.text() === fr['options.mismatch']),
      success: w.find('p.success').exists(),
      done: w.emitted('done') ?? [],
      apiKey: input('apiKey'),
      passphrase: input('passphrase'),
      baseUrl: input('baseUrl'),
      name: input('name'),
    };
  }
  const two = view([inst(), B]);

  describe('submit (add)', () => {
    const add = (values: Values, over: Partial<ConfigView> = {}, replies = {}) =>
      form(
        { view: { ...two, ...over } },
        {
          baseUrl: 'https://trois.example.net',
          apiKey: newKey(),
          passphrase: PASSPHRASE,
          ...values,
        },
        replies,
      );

    it('local refusals, in order, with the prefix (shown name when configured); nothing asked, nothing sent', async () => {
      const long = 'x'.repeat(60);
      const ten = Array.from({ length: 10 }, (_, i) =>
        inst({ id: `i${i}`, name: `n${i}`, baseUrl: `https://h${i}.example.com` }),
      );
      const cases: [Values, Partial<ConfigView>, string, string | undefined][] = [
        [{ baseUrl: 'pas une adresse', name: long }, {}, 'INVALID_URL', undefined],
        [{ name: long, apiKey: '' }, { instances: ten }, 'INSTANCE_LIMIT', long],
        [{ name: long, apiKey: '' }, {}, 'INSTANCE_NAME_INVALID', long],
        [{ name: 'maison', apiKey: '' }, {}, 'INSTANCE_NAME_TAKEN', 'maison'],
        [{ apiKey: '', passphrase: SHORT_PASS }, {}, 'UNAUTHORIZED', 'trois.example.net'],
        [
          { apiKey: `${newKey()} x`, passphrase: SHORT_PASS },
          {},
          'UNAUTHORIZED',
          'trois.example.net',
        ],
        [{ passphrase: SHORT_PASS }, {}, 'WEAK_PASSPHRASE', 'trois.example.net'],
        [
          { passphrase: SHORT_PASS },
          { configured: false, instances: [] },
          'WEAK_PASSPHRASE',
          undefined,
        ],
      ];
      for (const [values, over, code, prefix] of cases) {
        order = [];
        const r = await add(values, over);
        expect(r.error, code).toEqual({ code, instance: prefix });
        expect(order).toEqual([]);
        expect(r.done).toEqual([]);
      }
    });

    it('INSTANCE_LIMIT without maxInstances in the view: the default limit (10) applies', async () => {
      const ten = Array.from({ length: 10 }, (_, i) =>
        inst({ id: `i${i}`, name: `n${i}`, baseUrl: `https://h${i}.example.com` }),
      );
      const r = await add({}, { instances: ten, maxInstances: undefined });
      expect(r.error).toEqual({ code: 'INSTANCE_LIMIT', instance: 'trois.example.net' });
    });

    it('an address already configured: the existing instance is named, no error, nothing asked', async () => {
      const r = await add({ baseUrl: 'https://HOMEBOX.example.com/', passphrase: SHORT_PASS });
      expect(r.existing).toEqual([tr('instances.existing', ['Maison'])]);
      expect(r.error).toBeNull();
      expect(order).toEqual([]);
    });

    it('a new passphrase with a different confirmation: mismatch, nothing asked', async () => {
      const r = await add({ confirmation: NEXT_PASS }, { configured: false, instances: [] });
      expect(r.mismatch).toBe(true);
      expect(r.error).toBeNull();
      expect(order).toEqual([]);
    });

    it('permission refused or throwing: PERMISSION_DENIED, nothing sent', async () => {
      vi.mocked(requestOrigin).mockImplementationOnce(async (o: string) => {
        order.push(`requestOrigin:${o}`);
        return false;
      });
      let r = await add({});
      expect(r.error).toEqual({ code: 'PERMISSION_DENIED', instance: 'trois.example.net' });
      expect(order).toEqual(['requestOrigin:https://trois.example.net']);
      order = [];
      vi.mocked(requestOrigin).mockImplementationOnce(async () => {
        throw new Error('not covered');
      });
      r = await add({});
      expect(r.error).toEqual({ code: 'PERMISSION_DENIED', instance: 'trois.example.net' });
      expect(order).toEqual([]);
    });

    it('a refusal of the service worker keeps the input; a send that throws → BAD_MESSAGE', async () => {
      const apiKey = newKey();
      let r = await add(
        { apiKey, name: 'Bureau' },
        {},
        { 'instance/add': fail('WRONG_PASSPHRASE') },
      );
      expect(order).toEqual(['requestOrigin:https://trois.example.net', 'send:instance/add']);
      expect(r.error).toEqual({ code: 'WRONG_PASSPHRASE', instance: 'Bureau' });
      expect([r.apiKey, r.passphrase, r.name]).toEqual([apiKey, PASSPHRASE, 'Bureau']);
      expect(r.done).toEqual([]);
      r = await add({ apiKey }, {}, { 'instance/add': new Error('closed') });
      expect(r.error).toEqual({ code: 'BAD_MESSAGE', instance: 'trois.example.net' });
      expect(r.done).toEqual([]);
    });

    it('saved (ok, or a failed connection test): everything cleared, done with the shown name and the error', async () => {
      let r = await add({ name: ' Bureau ' });
      expect(sent('instance/add').at(-1)).toMatchObject({
        name: 'Bureau',
        baseUrl: 'https://trois.example.net',
        newPassphrase: false,
      });
      expect([r.apiKey, r.passphrase, r.name, r.baseUrl]).toEqual(['', '', '', '']);
      expect(r.done).toEqual([[{ name: 'Bureau', error: null }]]);
      r = await add({}, {}, { 'instance/add': fail('HOMEBOX_UNREACHABLE') });
      expect(r.done).toEqual([[{ name: 'trois.example.net', error: 'HOMEBOX_UNREACHABLE' }]]);
      expect(r.error).toBeNull();
    });
  });

  describe('submitEdit', () => {
    const edit = (
      values: Values,
      {
        instance = B,
        current = two,
        replies = {},
      }: { instance?: InstanceView; current?: ConfigView; replies?: object } = {},
    ) =>
      form(
        { view: current, mode: 'edit', instance },
        { passphrase: PASSPHRASE, ...values },
        replies,
      );

    it('local refusals, in order, prefixed with the instance name (none with a single instance); nothing asked, nothing sent', async () => {
      const bad = `${newKey()} x`;
      const cases: [Values, InstanceView, ConfigView, string, string | undefined][] = [
        [{ baseUrl: 'pas une adresse', name: '' }, B, two, 'INVALID_URL', 'Atelier'],
        [{ baseUrl: 'pas une adresse' }, inst(), view([inst()]), 'INVALID_URL', undefined],
        [{ name: '', apiKey: bad }, B, two, 'INSTANCE_NAME_INVALID', 'Atelier'],
        [{ name: 'x'.repeat(60) }, B, two, 'INSTANCE_NAME_INVALID', 'Atelier'],
        [{ name: 'MAISON', apiKey: bad }, B, two, 'INSTANCE_NAME_TAKEN', 'Atelier'],
        [{ apiKey: bad, passphrase: SHORT_PASS }, B, two, 'UNAUTHORIZED', 'Atelier'],
        [{ passphrase: SHORT_PASS }, B, two, 'WEAK_PASSPHRASE', 'Atelier'],
      ];
      for (const [values, instance, current, code, prefix] of cases) {
        order = [];
        const r = await edit(values, { instance, current });
        expect(r.error, code).toEqual({ code, instance: prefix });
        expect(order).toEqual([]);
      }
    });

    it('the address of another instance: named; single instance + new key + different confirmation: mismatch', async () => {
      let r = await edit({ baseUrl: 'https://homebox.example.com', name: '' });
      expect(r.existing).toEqual([tr('instances.existing', ['Maison'])]);
      expect(r.error).toBeNull();
      r = await edit(
        { apiKey: newKey(), confirmation: NEXT_PASS },
        { instance: inst(), current: view([inst()]) },
      );
      expect(r.mismatch).toBe(true);
      expect(order).toEqual([]);
    });

    it('a name alone: instance/rename only, done with the new name; refused → its error; throwing → BAD_MESSAGE', async () => {
      let r = await edit({ name: 'Garage', passphrase: '' });
      expect(order).toEqual(['send:instance/rename']);
      expect(sent('instance/rename').at(-1)).toEqual({
        type: 'instance/rename',
        instanceId: 'inst-b',
        name: 'Garage',
      });
      expect(r.done).toEqual([[{ name: 'Garage', error: null }]]);
      r = await edit(
        { name: 'Garage', passphrase: '' },
        { replies: { 'instance/rename': fail('INSTANCE_NAME_TAKEN') } },
      );
      expect(r.error).toEqual({ code: 'INSTANCE_NAME_TAKEN', instance: 'Atelier' });
      expect(r.done).toEqual([]);
      r = await edit(
        { name: 'Garage', passphrase: '' },
        { replies: { 'instance/rename': new Error('closed') } },
      );
      expect(r.error).toEqual({ code: 'BAD_MESSAGE', instance: 'Atelier' });
    });

    it('a new origin: requested before the update; refused or throwing → PERMISSION_DENIED, nothing sent', async () => {
      vi.mocked(requestOrigin).mockImplementationOnce(async (o: string) => {
        order.push(`requestOrigin:${o}`);
        return false;
      });
      order = [];
      let r = await edit({ baseUrl: 'https://autre.example.net' });
      expect(order).toEqual(['requestOrigin:https://autre.example.net']);
      expect(r.error).toEqual({ code: 'PERMISSION_DENIED', instance: 'Atelier' });
      vi.mocked(requestOrigin).mockImplementationOnce(async () => {
        throw new Error('not covered');
      });
      order = [];
      r = await edit({ baseUrl: 'https://autre.example.net' });
      expect(r.error).toEqual({ code: 'PERMISSION_DENIED', instance: 'Atelier' });
      expect(order).toEqual([]);
    });

    it('a refusal that keeps the input (UNAUTHORIZED included): error shown, nothing cleared, no rename, no done', async () => {
      const apiKey = newKey();
      order = [];
      const r = await edit(
        { apiKey, name: 'Garage' },
        { replies: { 'instance/update': fail('UNAUTHORIZED') } },
      );
      expect(order).toEqual(['send:instance/update']);
      expect(r.error).toEqual({ code: 'UNAUTHORIZED', instance: 'Atelier' });
      expect([r.apiKey, r.passphrase]).toEqual([apiKey, PASSPHRASE]);
      expect(r.done).toEqual([]);
    });

    it('update ok then rename: requestOrigin → update → rename; success, done with the new name, input cleared', async () => {
      order = [];
      const r = await edit({
        baseUrl: 'https://autre.example.net',
        apiKey: newKey(),
        name: 'Garage',
      });
      expect(order).toEqual([
        'requestOrigin:https://autre.example.net',
        'send:instance/update',
        'send:instance/rename',
      ]);
      expect(r.success).toBe(true);
      expect(r.error).toBeNull();
      expect([r.apiKey, r.passphrase]).toEqual(['', '']);
      expect(r.done).toEqual([[{ name: 'Garage', error: null }]]);
    });

    it('update ok but the rename refused: input cleared, the rename error, no success, no done', async () => {
      order = [];
      const r = await edit(
        { name: 'Garage', apiKey: newKey() },
        { replies: { 'instance/rename': fail('INSTANCE_NAME_TAKEN') } },
      );
      expect(order).toEqual(['send:instance/update', 'send:instance/rename']);
      expect(r.error).toEqual({ code: 'INSTANCE_NAME_TAKEN', instance: 'Atelier' });
      expect(r.success).toBe(false);
      expect(r.passphrase).toBe('');
      expect(r.done).toEqual([]);
    });

    it('connection test failed after saving: cleared, rename still sent, the error shown and in done', async () => {
      order = [];
      const r = await edit(
        { name: 'Garage', apiKey: newKey() },
        { replies: { 'instance/update': fail('HOMEBOX_UNREACHABLE') } },
      );
      expect(order).toEqual(['send:instance/update', 'send:instance/rename']);
      expect(r.error).toEqual({ code: 'HOMEBOX_UNREACHABLE', instance: 'Atelier' });
      expect(r.success).toBe(false);
      expect(r.done).toEqual([[{ name: 'Garage', error: 'HOMEBOX_UNREACHABLE' }]]);
    });

    it('no rename when the name is unchanged; a send that throws → BAD_MESSAGE', async () => {
      order = [];
      let r = await edit({});
      expect(order).toEqual(['send:instance/update']);
      expect(r.done).toEqual([[{ name: 'Atelier', error: null }]]);
      r = await edit({}, { replies: { 'instance/update': new Error('closed') } });
      expect(r.error).toEqual({ code: 'BAD_MESSAGE', instance: 'Atelier' });
      expect(r.done).toEqual([]);
    });
  });
});
