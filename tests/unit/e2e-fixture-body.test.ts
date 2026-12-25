import { describe, expect, it } from 'vitest';
import {
  fixtureBody,
  FixtureBodyError,
  MAX_FIXTURE_BYTES,
  withCharset,
} from '../../e2e/lib/fixture-body';

describe('e2e/lib/fixture-body', () => {
  it('ajoute <meta charset="utf-8"> juste après <head> quand le charset est absent', () => {
    expect(withCharset('<html><head><title>T</title></head><body>é</body></html>')).toBe(
      '<html><head><meta charset="utf-8"><title>T</title></head><body>é</body></html>',
    );
  });

  it('laisse inchangée une page qui déclare déjà son charset (meta charset ou http-equiv)', () => {
    const a = '<html><head><meta charset="windows-1252"></head><body></body></html>';
    const b =
      '<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head></html>';
    expect(withCharset(a)).toBe(a);
    expect(withCharset(b)).toBe(b);
  });

  it('sans <head>, insère un <head> après <html> (le type reste reconnu comme HTML par Chrome)', () => {
    expect(withCharset('<html lang="fr-fr"><body>€</body></html>')).toBe(
      '<html lang="fr-fr"><head><meta charset="utf-8"></head><body>€</body></html>',
    );
    expect(withCharset('<ul><li>Facture</li></ul>')).toBe(
      '<head><meta charset="utf-8"></head><ul><li>Facture</li></ul>',
    );
  });

  it('sert un PDF ASCII tel quel et refuse un PDF sans signature ou non ASCII', () => {
    const pdf = '%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n';
    expect(fixtureBody('e2e/fixtures/x.pdf', pdf)).toBe(pdf);
    expect(() => fixtureBody('x.pdf', 'not a pdf')).toThrow(FixtureBodyError);
    expect(() => fixtureBody('x.pdf', '%PDF-1.4 é')).toThrow(FixtureBodyError);
  });

  it('refuse un corps de plus de 120 Kio (limite d’un argument de ligne de commande)', () => {
    const big = `<html><head><meta charset="utf-8"></head><body>${'a'.repeat(MAX_FIXTURE_BYTES)}</body></html>`;
    expect(() => fixtureBody('big.html', big)).toThrow(/limit/);
    expect(MAX_FIXTURE_BYTES).toBe(120 * 1024);
  });

  it('refuse une extension autre que .html, .htm ou .pdf', () => {
    expect(() => fixtureBody('page.txt', 'x')).toThrow(FixtureBodyError);
  });
});
