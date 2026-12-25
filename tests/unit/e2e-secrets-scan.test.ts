import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isBinary, scanForSecrets, type Secret } from '../../e2e/lib/secrets-scan';

// Random values generated at run time for the test only: never real secrets, and no literal that a secret scanner
// would report in the repository.
const fakeSecret = (prefix: string): string => `${prefix}${randomUUID().replaceAll('-', '')}`;
const SECRETS: Secret[] = [
  { kind: 'apiKey', value: fakeSecret('hb_') },
  { kind: 'password', value: fakeSecret('t') },
  { kind: 'passphrase', value: fakeSecret('t') },
  { kind: 'pepper', value: fakeSecret('t') },
];

describe('e2e/lib/secrets-scan', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'e2e-scan-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it.each(SECRETS)(
    'détecte la valeur $kind dans un fichier texte (sous-dossier compris)',
    (secret) => {
      mkdirSync(join(dir, 'captures'));
      writeFileSync(join(dir, 'report.md'), '# Rapport\nRAS\n');
      writeFileSync(join(dir, 'captures', 'notes.txt'), `sortie: ${secret.value}\n`);
      expect(scanForSecrets(dir, SECRETS)).toEqual([
        { file: join('captures', 'notes.txt'), kind: secret.kind },
      ]);
    },
  );

  it('ignore les fichiers binaires (captures PNG)', () => {
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00]),
      Buffer.from(SECRETS[0]!.value),
    ]);
    writeFileSync(join(dir, 'S01-badge.png'), png);
    expect(isBinary(png)).toBe(true);
    expect(scanForSecrets(dir, SECRETS)).toEqual([]);
  });

  it('aucun faux positif sur les valeurs fictives des scénarios', () => {
    writeFileSync(
      join(dir, 'report.md'),
      'clé hb_xxxxxxxx, https://homebox.example.com, commande 999-0000000-0000001, 192.0.2.10, e2e@example.com\n',
    );
    expect(scanForSecrets(dir, SECRETS)).toEqual([]);
  });

  it('ignore les valeurs trop courtes pour être des secrets générés', () => {
    writeFileSync(join(dir, 'report.md'), 'abc\n');
    expect(scanForSecrets(dir, [{ kind: 'password', value: 'abc' }])).toEqual([]);
  });
});
