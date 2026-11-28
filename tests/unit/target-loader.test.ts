import { createTargetLoader, type TargetRead } from '@/ui/popup/target-loader';

/** Reads of the summary bound to the target and its generation (issue #151: extracted from SummaryView, unchanged). */

function setup(initial: string | null = 'inst-1') {
  const state = { target: initial, generation: 0 };
  const load = createTargetLoader(
    () => state.target,
    () => state.generation,
  );
  const calls: string[] = [];
  const spec = (read: TargetRead<string>['read']): TargetRead<string> => ({
    none: () => calls.push('none'),
    read,
    apply: (value, instanceId, gen) => {
      calls.push(`apply:${value}:${instanceId}:${gen}`);
    },
    failed: () => calls.push('failed'),
  });
  return { state, load, calls, spec };
}

describe('createTargetLoader', () => {
  it('without a target: nothing is read', async () => {
    const { load, calls, spec } = setup(null);
    const read = vi.fn(() => Promise.resolve('x'));
    await load(spec(read));
    expect(read).not.toHaveBeenCalled();
    expect(calls).toEqual(['none']);
  });

  it('applies the answer with the target and generation captured at the start', async () => {
    const { load, calls, spec } = setup();
    await load(spec((id) => Promise.resolve(`value-of-${id}`)));
    expect(calls).toEqual(['apply:value-of-inst-1:inst-1:0']);
  });

  it('ignores an answer, or a failure, for a former generation', async () => {
    const { state, load, calls, spec } = setup();
    const answered = load(
      spec(() => {
        state.generation++;
        return Promise.resolve('late');
      }),
    );
    const thrown = load(
      spec(() => {
        state.generation++;
        return Promise.reject(new Error('fictitious'));
      }),
    );
    await Promise.all([answered, thrown]);
    expect(calls).toEqual([]);
  });

  it('a failure of the current generation, thrown by the read or by apply', async () => {
    const { load, calls, spec } = setup();
    await load(spec(() => Promise.reject(new Error('fictitious'))));
    await load({
      ...spec(() => Promise.resolve('x')),
      apply: () => {
        throw new Error('fictitious');
      },
    });
    expect(calls).toEqual(['failed', 'failed']);
  });

  it('waits for an asynchronous apply', async () => {
    const { load, calls, spec } = setup();
    await load({
      ...spec(() => Promise.resolve('x')),
      apply: async () => {
        await Promise.resolve();
        calls.push('async-done');
      },
    });
    expect(calls).toEqual(['async-done']);
  });
});
