import { resolve } from 'node:path';
import { runCheck } from '../../scripts/fixtures/check-fixture';
import { AMAZON_STORES } from '@/content/merchants/amazon/stores';

describe('versioned fixtures are anonymized (spec 030)', () => {
  it('the checker reports 0 finding on every .html of tests/fixtures (raw/ excluded)', () => {
    const hosts = [...new Set(AMAZON_STORES.flatMap((s) => s.imageHosts))];
    const r = runCheck(
      [...hosts.flatMap((h) => ['--allow-host', h]), 'tests/fixtures'],
      resolve(__dirname, '../..'),
    );
    expect(r.stdout.filter((l) => !l.startsWith('summary:'))).toEqual([]);
    expect(r.code).toBe(0);
    expect(r.stdout.at(-1)).toMatch(/^summary: files=\d+ findings=0$/);
  });
});
