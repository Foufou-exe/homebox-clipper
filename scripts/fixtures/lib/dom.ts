/** DOM helpers shared by the page-skeleton and anonymize-page tools. */
import { Window } from 'happy-dom';

const NON_VISIBLE = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']);

/**
 * Parses a capture, declarative shadow roots included. Scripts and styles are dropped first: happy-dom loses
 * the rest of the page after a `<style>` or a `<script>` nested in an `<svg>`.
 */
export function parseCapture(html: string): Document {
  let kept = html;
  let before: string;
  // Repeated: removing one block can bring the two halves of another tag together.
  do {
    before = kept;
    kept = before.replace(/<(script|style)\b(?:[^>]*[^/>])?>[\s\S]*?<\/\1\s*>/gi, '');
  } while (kept !== before);
  const window = new Window();
  window.document.write(kept);
  const doc = window.document as unknown as Document;
  flattenShadowTemplates(doc);
  return doc;
}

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
        template.before(node);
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
    if (
      parent &&
      !NON_VISIBLE.has(parent.tagName) &&
      !parent.closest('script, style, noscript, template')
    ) {
      parts.push((n as Text).data);
    }
  }
  return parts.join(' ');
}
