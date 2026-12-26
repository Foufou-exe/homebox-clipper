import type { CompletionKey, CompletionPreview, ImportDraft } from '@/shared/types';
import { changeLabel, choiceFor, formatAmount, keyName, keyNames } from '@/ui/popup/completion';
import { draft } from '../contract/orchestrator-harness';
import { loadCatalog, setTestLanguage } from './i18n-harness';

// Fallbacks of the labels of the completion dialog (spec 021): a key the draft cannot explain never breaks the display.
const base = (over: Partial<ImportDraft> = {}): ImportDraft => draft({ documents: [], ...over });

describe('formatAmount', () => {
  it('formats in the currency of the draft, by interface language', () => {
    setTestLanguage('en');
    expect(formatAmount(12.5, 'EUR')).toBe('€12.50');
  });

  it('an unknown currency code falls back to the bare number', () => {
    expect(formatAmount(12.5, 'not-a-currency')).toBe('12.5');
    expect(formatAmount(12.5, '$')).toBe('12.5');
  });
});

describe('changeLabel / keyName: keys the draft no longer carries', () => {
  it('a document key without a matching document shows its identifier', () => {
    expect(changeLabel({ key: 'doc:gone', category: 'attachments' }, base())).toBe('gone');
    expect(keyName('doc:gone', base())).toBe('gone');
  });

  it('a field key without a matching order field shows its role', () => {
    expect(changeLabel({ key: 'field:orderNumber', category: 'order' }, base())).toBe(
      'orderNumber',
    );
    expect(keyName('field:orderNumber', base())).toContain('orderNumber');
  });

  it('a tag key without a matching tag shows the key, a known tag shows its own name', () => {
    expect(changeLabel({ key: 'tag:unknown', category: 'tags' }, base())).toContain('unknown');
    const withTag = base({ tags: [{ name: 'Amazon' }] });
    expect(changeLabel({ key: 'tag:amazon', category: 'tags' }, withTag)).toContain('Amazon');
  });

  it('missing optional draft values do not produce "undefined" or NaN', () => {
    const empty = base({ purchasePrice: null, purchaseDate: null });
    for (const key of [
      'purchasePrice',
      'purchaseDate',
      'warrantyExpires',
      'warrantyDetails',
    ] as CompletionKey[]) {
      const label = changeLabel({ key, category: 'purchase' }, empty);
      expect(label).not.toMatch(/undefined|NaN/);
    }
  });

  it('keyNames joins the names of several keys on one line', () => {
    const out = keyNames(['doc:a', 'doc:b'], base());
    expect(out).toContain('a');
    expect(out).toContain('b');
    expect(out.length).toBeGreaterThan(3);
  });
});

describe('changeLabel: values written, per key', () => {
  it('the seller is shown trimmed', () => {
    const d = base({ purchaseFrom: '  Amazon.fr  ' });
    expect(changeLabel({ key: 'purchaseFrom', category: 'purchase' }, d)).toContain('Amazon.fr');
    expect(changeLabel({ key: 'purchaseFrom', category: 'purchase' }, d)).not.toContain(
      '  Amazon.fr',
    );
  });

  it('a photo that becomes primary is labelled differently from an additional one', () => {
    const primary = changeLabel({ key: 'photo', category: 'attachments', primary: true }, base());
    const extra = changeLabel({ key: 'photo', category: 'attachments' }, base());
    expect(primary).not.toBe(extra);
  });

  it('lifetime warranty has its own label without any value', () => {
    expect(changeLabel({ key: 'lifetimeWarranty', category: 'purchase' }, base())).toBe(
      loadCatalog('fr')['completion.change.lifetimeWarranty'],
    );
  });
});

describe('choiceFor', () => {
  const preview = (itemName: string): CompletionPreview => ({
    entityId: 'e1',
    itemName,
    quantity: 1,
    changes: [],
    filled: [],
  });

  it('a blank item name falls back to the product name, and names are cut at 255 characters', () => {
    expect(choiceFor(preview('  '), new Set(), false, base({ name: 'Clavier' })).itemName).toBe(
      'Clavier',
    );
    expect(choiceFor(preview('x'.repeat(300)), new Set(), false, base()).itemName).toHaveLength(
      255,
    );
  });

  it('keeps only the keys of the checked categories, and the quantity only when asked', () => {
    const p: CompletionPreview = {
      ...preview('Clavier'),
      changes: [
        { key: 'purchasePrice', category: 'purchase' },
        { key: 'tag:amazon', category: 'tags' },
      ],
    };
    const d = base({ quantity: 4 });
    expect(choiceFor(p, new Set(['tags']), false, d)).toEqual({
      entityId: 'e1',
      itemName: 'Clavier',
      keys: ['tag:amazon'],
    });
    expect(choiceFor(p, new Set(['purchase']), true, d)).toMatchObject({
      keys: ['purchasePrice'],
      quantityIncrease: 4,
    });
  });
});

describe('changeLabel / keyName: notes and tags', () => {
  const fr = loadCatalog('fr');

  it('a notes change without order number shows an empty line, never "null"', () => {
    const label = changeLabel({ key: 'notes', category: 'order' }, base({ orderNumber: null }));
    expect(label).toBe(fr['completion.change.notes']!.replace('$1', ''));
  });

  it('a tag already set is named as the draft spells it', () => {
    const d = base({ tags: [{ name: 'Électroménager' }] });
    expect(keyName('tag:electromenager', d)).toBe(
      fr['completion.name.tag']!.replace('$1', 'Électroménager'),
    );
  });

  it('a document identifier keeps its own colons', () => {
    expect(keyName('doc:a:b', base())).toBe('a:b');
  });
});
