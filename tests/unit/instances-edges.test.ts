import { mount } from '@vue/test-utils';
import { fail, ok } from '@/shared/errors';
import { send } from '@/shared/messages';
import type { InstanceView } from '@/shared/types';
import { readTargetCollection } from '@/ui/collections';
import InstancePicker from '@/ui/components/InstancePicker.vue';
import { defaultInstance, instanceById } from '@/ui/instances';

vi.mock('@/shared/messages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/messages')>()),
  send: vi.fn(),
}));

/** Helpers of the interface for several instances and their target collection. Fictitious values only. */
const inst = (id: string, name: string): InstanceView => ({
  id,
  name,
  baseUrl: `https://${id}.example.com`,
  maskedKey: 'hb_••••xxxx',
  lastCheck: null,
  keyState: 'ready',
});
const A = inst('a', 'Maison');
const B = inst('b', 'Atelier');

afterEach(() => {
  document.body.innerHTML = '';
});

describe('instances helpers', () => {
  it('nothing configured: no default instance', () => {
    expect(defaultInstance({ configured: false })).toBeNull();
  });

  it('an unknown id, or no id with several instances, matches none', () => {
    expect(instanceById([A, B], 'gone')).toBeNull();
    expect(instanceById([A, B], null)).toBeNull();
    expect(instanceById([], undefined)).toBeNull();
    expect(instanceById([B], null)).toEqual(B);
  });
});

describe('readTargetCollection', () => {
  const MAISON = { id: 'c1', name: 'Maison' };
  const list = (missing: boolean) =>
    ok({
      collections: [MAISON],
      defaultCollection: MAISON,
      setting: { chosen: null, seen: null },
      missing,
    });
  const read = (reply: () => Promise<unknown>) => {
    vi.mocked(send).mockImplementation(reply as never);
    return readTargetCollection('a');
  };

  it.each([
    ['the default collection', list(false), { name: 'Maison' }],
    ['a chosen collection gone', list(true), { error: 'COLLECTION_UNAVAILABLE' }],
    ['a refusal', fail('UNAUTHORIZED'), { error: 'UNAUTHORIZED' }],
    ['no value', ok(undefined), null],
    ['no answer', undefined, null],
  ])('%s', async (_case, reply, expected) => {
    await expect(read(() => Promise.resolve(reply))).resolves.toEqual(expected);
  });

  it('a lost message is reported, never silent', async () => {
    await expect(read(() => Promise.reject(new Error('closed')))).resolves.toEqual({
      error: 'COLLECTIONS_UNAVAILABLE',
    });
  });
});

describe('InstancePicker', () => {
  const picker = (instances: InstanceView[], modelValue: string) =>
    mount(InstancePicker, {
      props: { instances, modelValue, submitting: false, announce: '' },
    });

  it('a target that no longer exists shows the badge of the first instance', () => {
    expect(picker([A, B], 'gone').get('#instance-target-badge').text()).toContain('a.example.com');
  });

  it('without any instance there is no badge', () => {
    expect(picker([], 'gone').find('#instance-target-badge').exists()).toBe(false);
  });
});
