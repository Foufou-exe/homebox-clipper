import { describe, expect, it, vi } from 'vitest';
import {
  countOf,
  E2E_API_BASE,
  filterFields,
  findByName,
  formatOutput,
  readHeaders,
  readOnlyGet,
  ReadOnlyClientError,
  readUrl,
} from '../../e2e/lib/readonly-client';

const KEY = 'hb_xxxxxxxx-fictive-test-key';

describe('e2e/lib/readonly-client', () => {
  it('fige la base sur http://localhost:3101/api/v1', () => {
    expect(E2E_API_BASE).toBe('http://localhost:3101/api/v1');
    expect(readUrl('/entities?q=Produit%20fictif%201')).toBe(
      'http://localhost:3101/api/v1/entities?q=Produit%20fictif%201',
    );
  });

  it.each([
    'entities',
    'https://homebox.example.com/api/v1/entities',
    '/x?u=http://192.0.2.10',
    '//homebox.example.com/x',
    '/../status',
    '/a b',
    '/x@homebox.example.com',
  ])('refuse le chemin %s', (path) => {
    expect(() => readUrl(path)).toThrow(ReadOnlyClientError);
  });

  it('n’envoie que des GET, avec la clé en Bearer et X-Tenant seulement si demandé', async () => {
    const fetchImpl = vi.fn(async () => ({ status: 200, text: async () => '{"items":[]}' }));
    await readOnlyGet(fetchImpl, '/entities', KEY);
    await readOnlyGet(fetchImpl, '/entities', KEY, '00000000-0000-0000-0000-00000000000b');
    expect(fetchImpl).toHaveBeenNthCalledWith(1, 'http://localhost:3101/api/v1/entities', {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${KEY}` },
    });
    expect(fetchImpl.mock.calls[1]).toEqual([
      'http://localhost:3101/api/v1/entities',
      {
        method: 'GET',
        headers: { ...readHeaders(KEY), 'X-Tenant': '00000000-0000-0000-0000-00000000000b' },
      },
    ]);
  });

  it('refuse un chemin interdit avant tout appel réseau', async () => {
    const fetchImpl = vi.fn();
    await expect(readOnlyGet(fetchImpl, 'https://homebox.example.com/', KEY)).rejects.toThrow(
      ReadOnlyClientError,
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('filtre les champs (--fields), y compris imbriqués et dans les listes paginées', () => {
    const body = {
      items: [
        {
          id: '1',
          name: 'Produit fictif 1',
          purchasePrice: 11.11,
          attachments: [{ type: 'receipt', id: 'a' }],
        },
      ],
      total: 1,
    };
    expect(filterFields(body, ['name', 'purchasePrice', 'attachments.type'])).toEqual([
      { name: 'Produit fictif 1', purchasePrice: 11.11, attachments: { type: ['receipt'] } },
    ]);
    expect(filterFields({ name: 'Amazon', id: 'x' }, ['name'])).toEqual({ name: 'Amazon' });
    expect(filterFields([{ name: 'Fictif', id: 'y' }], ['name'])).toEqual([{ name: 'Fictif' }]);
  });

  it('compte (--count) et cherche par nom exact (--find-name)', () => {
    expect(countOf({ items: [{}, {}], total: 2 })).toBe(2);
    expect(countOf([{}])).toBe(1);
    expect(() => countOf({ id: 'x' })).toThrow(ReadOnlyClientError);
    expect(findByName({ items: [{ name: 'A' }, { name: 'B' }] }, 'B')).toEqual([{ name: 'B' }]);
  });

  it('ne fait jamais apparaître la clé dans la sortie', () => {
    const out = formatOutput({ note: `echo ${KEY}` }, [KEY]);
    expect(out).not.toContain(KEY);
    expect(out).toContain('[secret masqué]');
  });
});
