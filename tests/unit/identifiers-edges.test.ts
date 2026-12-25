import { prefillTemplateValues } from '@/ui/popup/identifiers';

/** Spec 027 (D3): a template keeps its own manufacturer and model. Fictitious values only. */
describe('prefillTemplateValues', () => {
  const ids = {
    manufacturer: 'Fabricant Fictif',
    modelNumber: ' MOD-0001 ',
    serialNumber: 'SN-FICTIF-01',
    notFound: false,
  };

  it('fills only the empty values with the cleaned values of the line', () => {
    expect(prefillTemplateValues({ manufacturer: '', modelNumber: '' }, ids)).toEqual({
      manufacturer: 'Fabricant Fictif',
      modelNumber: 'MOD-0001',
    });
    expect(prefillTemplateValues({ manufacturer: 'Modèle', modelNumber: 'TPL-1' }, ids)).toEqual({
      manufacturer: 'Modèle',
      modelNumber: 'TPL-1',
    });
  });
});
