import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  describeNode,
  findField,
  isFocused,
  snapshotLines,
  visibleTexts,
  type AXNode,
} from '../../e2e/lib/ax';

const v = (value: unknown) => ({ type: 'string', value });
// Generated at run time: no secret literal in the repository, even a fictitious one.
const PASSPHRASE_VALUE = randomUUID();

const NODES: AXNode[] = [
  {
    nodeId: '1',
    role: v('RootWebArea'),
    name: v('HomeBox Clipper'),
    childIds: ['2', '3', '5', '7'],
    backendDOMNodeId: 1,
  },
  { nodeId: '2', parentId: '1', role: v('heading'), name: v('Produit fictif 1'), childIds: [] },
  {
    nodeId: '3',
    parentId: '1',
    role: v('button'),
    name: v('Add to HomeBox'),
    childIds: ['4'],
    backendDOMNodeId: 30,
    properties: [{ name: 'focused', value: { type: 'boolean', value: true } }],
  },
  { nodeId: '4', parentId: '3', role: v('StaticText'), name: v('Add to HomeBox'), childIds: [] },
  {
    nodeId: '5',
    parentId: '1',
    role: v('textbox'),
    name: v('Passphrase'),
    value: v(PASSPHRASE_VALUE),
    childIds: [],
    backendDOMNodeId: 50,
  },
  { nodeId: '6', parentId: '1', role: v('generic'), name: v(''), ignored: true, childIds: [] },
  {
    nodeId: '7',
    parentId: '1',
    role: v('textbox'),
    name: v('Serial number'),
    value: v('SN-FICTIF-0001'),
    childIds: [],
    backendDOMNodeId: 70,
    properties: [{ name: 'disabled', value: { type: 'boolean', value: true } }],
  },
];

describe('e2e/lib/ax', () => {
  it('numérote les éléments interactifs et masque les champs secrets', () => {
    const lines = snapshotLines(NODES, (n) => n.nodeId === '5');
    expect(lines.map((l) => l.text)).toEqual([
      '[heading] "Produit fictif 1"',
      '@p1 [button] "Add to HomeBox" [focused]',
      '@p2 [textbox] "Passphrase" value="•••"',
      '@p3 [textbox] "Serial number" value="SN-FICTIF-0001" [disabled]',
    ]);
    expect(lines.filter((l) => l.ref).map((l) => [l.ref, l.backendNodeId])).toEqual([
      ['@p1', 30],
      ['@p2', 50],
      ['@p3', 70],
    ]);
  });

  it('décrit l’élément focalisé et liste les textes visibles', () => {
    const focused = NODES.filter(isFocused);
    expect(focused.map(describeNode)).toEqual(['button "Add to HomeBox"']);
    expect(visibleTexts(NODES)).toContain('Produit fictif 1');
  });

  it('trouve le champ unique portant exactement le libellé (remplissage des secrets)', () => {
    expect(findField(NODES, 'Passphrase')?.backendDOMNodeId).toBe(50);
    expect(findField(NODES, 'Pass')).toBeUndefined();
    expect(findField(NODES, 'Add to HomeBox')).toBeUndefined();
    const twice = [...NODES, { ...NODES[4]!, nodeId: '8', backendDOMNodeId: 80 }];
    expect(findField(twice, 'Passphrase')).toBeUndefined();
  });
});
