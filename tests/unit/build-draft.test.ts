import { EXAMPLE_ORDER_FIELD_NAMES, type OrderFieldSettings } from '@/shared/order-fields';
import type { DocumentRef, TemplateDetail, TemplateFieldView, WarrantyDraft } from '@/shared/types';
import {
  buildDraft,
  identifierKeysOf,
  mergedNamesOf,
  orderRowsOf,
  type DraftContext,
  type Line,
} from '@/ui/popup/build-draft';
import { emptyDraft, emptyLineTemplate, fieldInputFor, type LineTemplate } from '@/ui/popup/drafts';
import { lineIdentifiersFor } from '@/ui/popup/identifiers';
import { initialOrderFields } from '@/ui/popup/order-fields';

/** Draft of one summary line as the import sends it (issue #151: extracted from SummaryView, unchanged). */

const NUMBER = '999-0000000-0000001';
const PAGE = 'https://www.amazon.fr/gp/your-account/order-details?orderID=999-0000000-0000001';

const invoice: DocumentRef = {
  id: 'detected-0',
  origin: 'detected',
  kind: 'invoice',
  label: 'Facture fictive.pdf',
};

function line(over: Partial<Line> = {}): Line {
  const draft = { ...emptyDraft(), name: 'Produit fictif 1', orderNumber: NUMBER, pageUrl: PAGE };
  return {
    key: 'B00FAKE001',
    product: null,
    selected: true,
    draft,
    location: 'inherit',
    warrantyReason: null,
    tags: [],
    template: emptyLineTemplate(),
    orderFields: initialOrderFields(draft),
    orderLink: true,
    identifiers: lineIdentifiersFor(null),
    ...over,
  };
}

const ctx = (over: Partial<DraftContext> = {}): DraftContext => ({
  documents: [invoice],
  photoErrors: new Set(),
  orderLocation: null,
  orderSettings: null,
  orderLinkOn: false,
  entityTypeFor: () => ({}),
  ...over,
});

const ON: OrderFieldSettings = { enabled: true, names: { ...EXAMPLE_ORDER_FIELD_NAMES } };

const field = (name: string, textValue = ''): TemplateFieldView => ({
  type: 'text',
  kind: 'text',
  name,
  textValue,
  numberValue: 0,
  booleanValue: false,
});

function readyTemplate(fields: TemplateFieldView[] = []): LineTemplate {
  const detail: TemplateDetail = {
    id: 'tpl-1',
    name: 'Modèle fictif',
    fingerprint: 'f'.repeat(64),
    description: '',
    quantity: null,
    insured: false,
    manufacturer: '',
    modelNumber: '',
    lifetimeWarranty: false,
    warrantyDetails: '',
    locationId: null,
    tags: [],
    fields,
  };
  return {
    ...emptyLineTemplate(),
    id: detail.id,
    state: 'ready',
    detail,
    values: {
      manufacturer: 'Fabricant',
      modelNumber: 'M-1',
      insured: false,
      fields: fields.map(fieldInputFor),
    },
  };
}

describe('buildDraft', () => {
  it('without options: the draft of the line with the documents, and no optional key at all', () => {
    const l = line();
    const d = buildDraft(l, ctx());
    expect(d).toEqual({
      ...l.draft,
      documents: [invoice],
      photo: null,
      location: null,
      warranty: null,
    });
    for (const key of [
      'tags',
      'entityTypeId',
      'template',
      'orderFields',
      'orderLink',
      'identifiers',
    ])
      expect(d).not.toHaveProperty(key);
  });

  it('the order number read on the page stays with the draft that is sent (#260)', () => {
    const read = line();
    read.draft.detectedOrderNumber = NUMBER;
    expect(buildDraft(read, ctx()).detectedOrderNumber).toBe(NUMBER);
  });

  it('photo: copied when shown, null when its preview failed', () => {
    const photo = {
      url: 'https://m.media-amazon.com/images/I/fake.jpg',
      merchantId: 'amazon.fr',
      include: true,
    } as const;
    const l = line({ draft: { ...line().draft, photo: { ...photo } } });
    const shown = buildDraft(l, ctx());
    expect(shown.photo).toEqual(photo);
    expect(shown.photo).not.toBe(l.draft.photo);
    expect(buildDraft(l, ctx({ photoErrors: new Set([l.key]) })).photo).toBeNull();
  });

  it('location: the order choice when inherited, its own otherwise, always as a copy', () => {
    const order = { id: 'loc-1', path: ['Maison', 'Bureau'] };
    const inherited = buildDraft(line(), ctx({ orderLocation: order }));
    expect(inherited.location).toEqual(order);
    expect(inherited.location).not.toBe(order);
    expect(inherited.location?.path).not.toBe(order.path);
    const own = { id: 'loc-2', path: ['Garage'] };
    expect(buildDraft(line({ location: own }), ctx({ orderLocation: order })).location).toEqual(
      own,
    );
    expect(buildDraft(line({ location: null }), ctx({ orderLocation: order })).location).toBeNull();
  });

  it('warranty: a lifetime warranty carries no date', () => {
    const warranty: WarrantyDraft = {
      origin: 'user',
      expires: '2030-01-01',
      lifetime: false,
      details: '',
      durationMonths: 24,
      edited: true,
    };
    expect(buildDraft(line({ draft: { ...line().draft, warranty } }), ctx()).warranty).toEqual(
      warranty,
    );
    const lifetime = buildDraft(
      line({ draft: { ...line().draft, warranty: { ...warranty, lifetime: true } } }),
      ctx(),
    );
    expect(lifetime.warranty).toEqual({ ...warranty, lifetime: true, expires: null });
  });

  it('tags: the checked ones only, with their id, a template tag never created', () => {
    const l = line({
      tags: [
        { key: 'amazon', name: 'Amazon', id: 'tag-1', origin: 'merchant', checked: true },
        { key: 'off', name: 'Off', id: null, origin: 'user', checked: false },
        { key: 'tpl', name: 'Tpl', id: null, origin: 'template', checked: true },
      ],
    });
    expect(buildDraft(l, ctx()).tags).toEqual([
      { name: 'Amazon', id: 'tag-1' },
      { name: 'Tpl', noCreate: true },
    ]);
    expect(
      buildDraft(
        line({ tags: [{ key: 'off', name: 'Off', id: null, origin: 'user', checked: false }] }),
        ctx(),
      ),
    ).not.toHaveProperty('tags');
  });

  it('entity type: what the context gives for the key of the line', () => {
    const d = buildDraft(
      line(),
      ctx({ entityTypeFor: (key) => (key === 'B00FAKE001' ? { entityTypeId: 'type-1' } : {}) }),
    );
    expect(d.entityTypeId).toBe('type-1');
  });

  it('order fields: only with the option on', () => {
    expect(
      buildDraft(line(), ctx({ orderSettings: { ...ON, enabled: false } })),
    ).not.toHaveProperty('orderFields');
    const d = buildDraft(line(), ctx({ orderSettings: ON }));
    expect(d.orderFields).toContainEqual({
      role: 'orderNumber',
      name: EXAMPLE_ORDER_FIELD_NAMES.orderNumber,
      value: NUMBER,
    });
    expect(d.orderFields).toContainEqual({
      role: 'orderUrl',
      name: EXAMPLE_ORDER_FIELD_NAMES.orderUrl,
      value: PAGE,
    });
  });

  it('order link: option on, box checked and an address that can be attached', () => {
    expect(buildDraft(line(), ctx({ orderLinkOn: true })).orderLink).toBe(true);
    expect(buildDraft(line(), ctx())).not.toHaveProperty('orderLink');
    expect(buildDraft(line({ orderLink: false }), ctx({ orderLinkOn: true }))).not.toHaveProperty(
      'orderLink',
    );
    const noUrl = line({ draft: { ...line().draft, pageUrl: null } });
    expect(buildDraft(noUrl, ctx({ orderLinkOn: true }))).not.toHaveProperty('orderLink');
  });

  it('template: sent when ready; a field merged with an order field is not sent with the option on', () => {
    const template = readyTemplate([
      field(EXAMPLE_ORDER_FIELD_NAMES.orderNumber),
      field('Couleur', 'Bleu'),
    ]);
    const l = line({ template });
    expect(buildDraft(l, ctx()).template?.fields.map((f) => f.name)).toEqual([
      EXAMPLE_ORDER_FIELD_NAMES.orderNumber,
      'Couleur',
    ]);
    expect(mergedNamesOf(l, ON)).toEqual([EXAMPLE_ORDER_FIELD_NAMES.orderNumber]);
    expect(buildDraft(l, ctx({ orderSettings: ON })).template?.fields.map((f) => f.name)).toEqual([
      'Couleur',
    ]);
    expect(
      buildDraft(line({ template: { ...template, state: 'loading' } }), ctx()),
    ).not.toHaveProperty('template');
  });

  it('identifiers: all three without a template, the serial number only with a ready one', () => {
    const identifiers = {
      manufacturer: 'Fabricant',
      modelNumber: 'M-1',
      serialNumber: 'SN-1',
      notFound: false,
    };
    expect(buildDraft(line({ identifiers }), ctx()).identifiers).toEqual({
      manufacturer: 'Fabricant',
      modelNumber: 'M-1',
      serialNumber: 'SN-1',
    });
    const withTemplate = line({ identifiers, template: readyTemplate() });
    expect([...identifierKeysOf(withTemplate)]).toEqual(['serialNumber']);
    expect(buildDraft(withTemplate, ctx()).identifiers).toEqual({ serialNumber: 'SN-1' });
  });
});

describe('orderRowsOf', () => {
  it('no settings read yet: no order field row', () => {
    expect(orderRowsOf(line(), null)).toEqual([]);
    expect(orderRowsOf(line(), ON).length).toBeGreaterThan(0);
  });
});
