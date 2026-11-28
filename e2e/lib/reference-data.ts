/**
 * Reference data set of the disposable HomeBox instance (spec 029, data-model.md). Every value is fictitious.
 * Declarative only: e2e/seed.ts creates it through the HomeBox API. Tested by tests/unit/e2e-reference-data.test.ts.
 */

export const ACCOUNT = { name: 'E2E Fictif', email: 'e2e@example.com' } as const;

export const API_KEY_NAME = 'homebox-clipper-e2e';
/** Short-lived test key (FR-003). */
export const API_KEY_LIFETIME_MS = 24 * 60 * 60 * 1000;

export const COLLECTION_B = 'Collection fictive B';

/** Locations of collection A (entities whose type has `isLocation: true`). */
export const LOCATIONS = ['Bureau fictif', 'Garage fictif'] as const;

/** Tags of collection A (automatic tags, spec 014). */
export const TAGS = ['Amazon', 'Fictif'] as const;

/** Item type of collection A (S07). */
export const ENTITY_TYPE = { name: 'Électronique fictive', isLocation: false } as const;

export interface ReferenceItem {
  key: 'o1' | 'o2' | 'o3';
  name: string;
  collection: 'A' | 'B';
  manufacturer?: string;
  /** Text custom fields, set by `PUT /entities/{id}` (not accepted at creation). */
  fields?: { name: string; textValue: string }[];
}

/** Items of the base seed (`bun run e2e:seed`). */
export const BASE_ITEMS: readonly ReferenceItem[] = [
  { key: 'o2', name: 'Clavier sans fil Exemple', collection: 'A' },
  { key: 'o3', name: 'Objet de la collection B', collection: 'B' },
];

/**
 * O1, added on request only (`bun e2e/seed.ts --add o1`, precondition of S04): in the base seed it would turn S02 (same
 * fictitious order, same name) into a duplicate case.
 */
export const OPTIONAL_ITEMS: readonly ReferenceItem[] = [
  {
    key: 'o1',
    name: 'Produit fictif 1',
    collection: 'A',
    manufacturer: 'Fabricant existant',
    // « Order number » is the default field name of the extension (src/shared/order-fields.ts).
    fields: [{ name: 'Order number', textValue: '999-0000000-0000021' }],
  },
];

/** Content of e2e/.state/reference.json (identifiers only, no secret). */
export interface ReferenceState {
  homeboxVersion: string;
  seededAt: string;
  collections: { A: string; B: string };
  locationTypeId: string;
  locations: Record<string, string>;
  tags: Record<string, string>;
  entityTypeId: string;
  items: Partial<Record<ReferenceItem['key'], string>>;
}
