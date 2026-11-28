/**
 * Accessibility snapshot of the extension popup (spec 029, R4, FR-011): pure formatting of `Accessibility.getFullAXTree`
 * nodes into `@pN [role] "name" [states]` lines. Tested by tests/unit/e2e-popup-ax.test.ts.
 */

export interface AXValue {
  type?: string;
  value?: unknown;
}

export interface AXNode {
  nodeId: string;
  ignored?: boolean;
  role?: AXValue;
  name?: AXValue;
  value?: AXValue;
  properties?: { name: string; value: AXValue }[];
  parentId?: string;
  childIds?: string[];
  backendDOMNodeId?: number;
}

/** Roles a user acts on: they get a `@pN` reference. */
export const INTERACTIVE_ROLES = new Set([
  'button',
  'link',
  'textbox',
  'searchbox',
  'combobox',
  'listbox',
  'option',
  'checkbox',
  'radio',
  'switch',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'tab',
  'spinbutton',
  'slider',
]);

/** Roles shown for reading only (no reference). */
const READ_ROLES = new Set([
  'heading',
  'StaticText',
  'dialog',
  'alertdialog',
  'alert',
  'status',
  'img',
  'image',
  'group',
  'list',
  'listitem',
  'table',
  'row',
  'cell',
  'columnheader',
  'rowheader',
]);

const STATE_PROPERTIES = [
  'focused',
  'disabled',
  'checked',
  'selected',
  'expanded',
  'required',
  'invalid',
  'pressed',
  'readonly',
  'modal',
];

export interface SnapshotLine {
  ref?: string;
  backendNodeId?: number;
  text: string;
}

function str(v: AXValue | undefined): string {
  return v?.value === undefined || v.value === null ? '' : String(v.value);
}

function states(node: AXNode): string[] {
  const out: string[] = [];
  for (const p of node.properties ?? []) {
    if (!STATE_PROPERTIES.includes(p.name)) continue;
    const v = p.value.value;
    if (v === true || v === 'true') out.push(p.name);
    else if (p.name === 'checked' && v === 'mixed') out.push('checked=mixed');
    else if (p.name === 'invalid' && typeof v === 'string' && v !== 'false') out.push('invalid');
  }
  return out;
}

/** Whether the node is focused (`focused` property of the AX tree). */
export function isFocused(node: AXNode): boolean {
  return (node.properties ?? []).some(
    (p) => p.name === 'focused' && (p.value.value === true || p.value.value === 'true'),
  );
}

/** `role "name"` of a node, as printed by `popup.ts focused`. */
export function describeNode(node: AXNode): string {
  return `${str(node.role)} "${str(node.name).replace(/\s+/g, ' ').trim()}"`;
}

/**
 * Snapshot lines in document order. Interactive nodes get `@p1`, `@p2`…; the static text inside an interactive node is
 * not repeated. `isSecret(node)` masks the value of a field (password inputs): « ••• ».
 */
export function snapshotLines(
  nodes: AXNode[],
  isSecret: (node: AXNode) => boolean,
): SnapshotLine[] {
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const root = nodes.find((n) => !n.parentId) ?? nodes[0];
  const lines: SnapshotLine[] = [];
  let counter = 0;

  const visit = (node: AXNode, depth: number, insideInteractive: boolean): void => {
    const role = str(node.role);
    const name = str(node.name).replace(/\s+/g, ' ').trim();
    let nextInside = insideInteractive;
    let nextDepth = depth;
    if (!node.ignored) {
      const indent = '  '.repeat(depth);
      if (INTERACTIVE_ROLES.has(role)) {
        counter += 1;
        const ref = `@p${counter}`;
        const parts = [`${indent}${ref} [${role}] "${name}"`];
        const value = str(node.value);
        if (value !== '' && value !== name) parts.push(`value="${isSecret(node) ? '•••' : value}"`);
        const st = states(node);
        if (st.length > 0) parts.push(`[${st.join(', ')}]`);
        lines.push({ ref, backendNodeId: node.backendDOMNodeId, text: parts.join(' ') });
        nextInside = true;
        nextDepth = depth + 1;
      } else if (READ_ROLES.has(role) && !(role === 'StaticText' && insideInteractive)) {
        if (role === 'StaticText' || name !== '') {
          const st = states(node);
          const label =
            role === 'StaticText'
              ? `"${name}"`
              : `[${role}] "${name}"${st.length ? ` [${st.join(', ')}]` : ''}`;
          if (name !== '' || role !== 'StaticText') lines.push({ text: `${indent}${label}` });
          if (role !== 'StaticText') nextDepth = depth + 1;
        }
      }
    }
    for (const childId of node.childIds ?? []) {
      const child = byId.get(childId);
      if (child) visit(child, nextDepth, nextInside);
    }
  };
  if (root) visit(root, 0, false);
  return lines;
}

/** Visible text of the tree (names and static texts), for `wait-text`. */
export function visibleTexts(nodes: AXNode[]): string[] {
  return nodes
    .filter((n) => !n.ignored)
    .map((n) => str(n.name))
    .filter((t) => t !== '');
}

/**
 * The single text field whose accessible name is exactly `label` (`browser.ts fill --label`). Undefined when absent or
 * ambiguous (two visible fields with the same name): the caller then refuses to type a secret.
 */
export function findField(nodes: AXNode[], label: string): AXNode | undefined {
  const matches = nodes.filter(
    (n) =>
      !n.ignored &&
      ['textbox', 'searchbox'].includes(str(n.role)) &&
      str(n.name).replace(/\s+/g, ' ').trim() === label &&
      n.backendDOMNodeId !== undefined,
  );
  return matches.length === 1 ? matches[0] : undefined;
}
