/**
 * Body of a fixture served by `agent-browser network route --body` (spec 029, R5).
 * Pure logic: no file system access, tested by tests/unit/e2e-fixture-body.test.ts.
 */

/** `--body` is one command-line argument: Linux caps one argument at 128 KiB (MAX_ARG_STRLEN). */
export const MAX_FIXTURE_BYTES = 120 * 1024;

const CHARSET_META = '<meta charset="utf-8">';

export class FixtureBodyError extends Error {}

/** Byte length of a UTF-8 string. */
function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/**
 * HTML: inserts `<meta charset="utf-8">` when the page declares no charset (otherwise a routed page, served without a
 * `Content-Type` charset, is decoded as Latin-1: « DÃ©tails »). PDF: returned unchanged, must be ASCII (the body is a
 * text argument). Any other extension, or a body over {@link MAX_FIXTURE_BYTES}, is refused.
 */
export function fixtureBody(fileName: string, content: string): string {
  const lower = fileName.toLowerCase();
  let body: string;
  if (lower.endsWith('.pdf')) {
    if (!content.startsWith('%PDF-'))
      throw new FixtureBodyError(`${fileName}: not a PDF (no %PDF- signature)`);
    // eslint-disable-next-line no-control-regex
    if (/[^\x00-\x7f]/.test(content))
      throw new FixtureBodyError(`${fileName}: the PDF must be ASCII only`);
    body = content;
  } else if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    body = withCharset(content);
  } else {
    throw new FixtureBodyError(`${fileName}: only .html, .htm and .pdf fixtures can be served`);
  }
  const size = byteLength(body);
  if (size > MAX_FIXTURE_BYTES) {
    throw new FixtureBodyError(
      `${fileName}: ${size} bytes, over the ${MAX_FIXTURE_BYTES} bytes limit of --body`,
    );
  }
  return body;
}

/**
 * Adds the charset declaration right after `<head>`; without `<head>`, adds `<head><meta charset="utf-8"></head>` after
 * the `<html>` tag, or before the content. A route answers without `Content-Type`: Chrome sniffs the type from the first
 * tag, and `<meta` alone is not an HTML signature (the page would be shown as text/plain), `<head` is.
 */
export function withCharset(html: string): string {
  if (/<meta\b[^>]*charset\s*=/i.test(html)) return html;
  const head = /<head\b[^>]*>/i.exec(html);
  if (head) {
    const end = head.index + head[0].length;
    return `${html.slice(0, end)}${CHARSET_META}${html.slice(end)}`;
  }
  const block = `<head>${CHARSET_META}</head>`;
  const root = /<html\b[^>]*>/i.exec(html);
  if (root) {
    const end = root.index + root[0].length;
    return `${html.slice(0, end)}${block}${html.slice(end)}`;
  }
  return `${block}${html}`;
}
