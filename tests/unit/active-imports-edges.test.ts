import { activeTargets, beginTarget } from '@/background/import/active-imports';

/** Count of the imports running per instance (spec 016, US4-8). */
describe('beginTarget', () => {
  beforeEach(() => activeTargets.clear());

  it('ending the same import twice never releases another import of the instance', () => {
    const end = beginTarget('inst-a');
    beginTarget('inst-a');
    end();
    end();
    expect(activeTargets.get('inst-a')).toBe(1);
  });

  it('ending an import whose counter was already cleared leaves no entry', () => {
    const end = beginTarget('inst-a');
    activeTargets.clear();
    end();
    expect(activeTargets.has('inst-a')).toBe(false);
  });
});
