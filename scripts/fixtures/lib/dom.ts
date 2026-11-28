/** DOM helpers shared by the page-skeleton and anonymize-page tools. */

const NON_VISIBLE = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);

/**
 * Unwraps declarative shadow roots (`<template shadowrootmode>`, as written by `getHTML({serializableShadowRoots})`)
 * so that their content takes part in the page like the rest.
 */
export function flattenShadowTemplates(doc: Document): number {
  let flattened = 0;
  let templates = Array.from(doc.querySelectorAll('template[shadowrootmode]'));
  while (templates.length > 0) {
    for (const template of templates) {
      const parent = template.parentNode;
      if (!parent) continue;
      for (const node of Array.from((template as HTMLTemplateElement).content.childNodes)) {
        parent.insertBefore(node, template);
      }
      template.remove();
      flattened += 1;
    }
    templates = Array.from(doc.querySelectorAll('template[shadowrootmode]'));
  }
  return flattened;
}

/** Text a reader sees: script, style, noscript and template contents excluded. */
export function visibleText(doc: Document): string {
  const parts: string[] = [];
  const walker = doc.createTreeWalker(doc.body, 4 /* NodeFilter.SHOW_TEXT */);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const parent = n.parentElement;
    if (parent && !NON_VISIBLE.has(parent.tagName) && !parent.closest('script, style, noscript, template')) {
      parts.push((n as Text).data);
    }
  }
  return parts.join(' ');
}
