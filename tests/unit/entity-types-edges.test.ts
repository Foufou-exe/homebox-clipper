import { offeredTypes } from '@/background/entity-types/normalize';

/** Entity types offered to the interface (spec 023). Fictitious values only. */
describe('offeredTypes', () => {
  it('two types with the same name are ordered by identifier, whatever the answer order', () => {
    const list = [
      { id: 'b', name: 'Objet', isLocation: false },
      { id: 'c', name: 'Autre', isLocation: false },
      { id: 'a', name: 'Objet', isLocation: false },
    ];
    expect(offeredTypes(list).map((t) => t.id)).toEqual(['c', 'a', 'b']);
  });
});
