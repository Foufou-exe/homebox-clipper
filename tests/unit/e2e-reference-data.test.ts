import { describe, expect, it } from 'vitest';
import * as data from '../../e2e/lib/reference-data';

/** Every text of the reference data set, flattened. */
function texts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(texts);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(texts);
  return [];
}

describe('e2e/lib/reference-data', () => {
  const all = texts([
    data.ACCOUNT,
    data.API_KEY_NAME,
    data.COLLECTION_B,
    data.LOCATIONS,
    data.TAGS,
    data.ENTITY_TYPE,
    data.BASE_ITEMS,
    data.OPTIONAL_ITEMS,
  ]);

  it('n’utilise que des adresses du domaine réservé example.com', () => {
    const emails = all.filter((t) => t.includes('@'));
    expect(emails).toEqual(['e2e@example.com']);
  });

  it('n’utilise que des numéros de commande fictifs 999-…', () => {
    const orders = all.filter((t) => /\d{3}-\d{7}-\d{7}/.test(t));
    expect(orders.length).toBeGreaterThan(0);
    for (const order of orders) expect(order).toMatch(/^999-0000000-\d{7}$/);
  });

  it('ne contient ni URL, ni clé, ni adresse IP', () => {
    for (const text of all) {
      expect(text).not.toMatch(/https?:\/\//);
      expect(text).not.toMatch(/hb_[A-Za-z0-9]/);
      expect(text).not.toMatch(/\b\d{1,3}(\.\d{1,3}){3}\b/);
    }
  });

  it('O1 n’est pas dans le seed de base (sinon S02 rencontrerait un doublon)', () => {
    expect(data.BASE_ITEMS.map((i) => i.key)).toEqual(['o2', 'o3']);
    expect(data.BASE_ITEMS.some((i) => i.name === 'Produit fictif 1')).toBe(false);
    expect(data.OPTIONAL_ITEMS.map((i) => i.key)).toEqual(['o1']);
  });

  it('crée une clé API de courte durée (24 h)', () => {
    expect(data.API_KEY_LIFETIME_MS).toBe(24 * 60 * 60 * 1000);
  });
});
