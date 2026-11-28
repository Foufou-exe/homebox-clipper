/**
 * Seeds the disposable HomeBox instance through its API (spec 029, US1, FR-003, data-model.md).
 * Usage: bun e2e/seed.ts            base seed (refused when e2e/.state/reference.json already exists)
 *        bun e2e/seed.ts --add o1   adds O1 (precondition of S04), idempotent
 * Talks to http://localhost:3101 only. Never prints a secret.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fail } from './lib/proc';
import { E2E_API_BASE } from './lib/readonly-client';
import {
  ACCOUNT,
  API_KEY_LIFETIME_MS,
  API_KEY_NAME,
  BASE_ITEMS,
  COLLECTION_B,
  ENTITY_TYPE,
  LOCATIONS,
  OPTIONAL_ITEMS,
  TAGS,
  type ReferenceItem,
  type ReferenceState,
} from './lib/reference-data';
import { REFERENCE_FILE, readCredentials, writeCredentials, writePrivate } from './lib/state-files';

interface CallOptions {
  token?: string;
  tenant?: string;
  body?: unknown;
}

/** One API call on the test instance; the error message never contains the body sent (passwords, keys). */
async function call<T>(
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  options: CallOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.tenant) headers['X-Tenant'] = options.tenant;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(`${E2E_API_BASE}${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    fail(`HomeBox is unreachable on ${E2E_API_BASE} (run \`bun run e2e:up\`).`);
  }
  if (!res.ok) fail(`${method} ${path} failed: HTTP ${res.status}`);
  const text = await res.text();
  return (text === '' ? undefined : JSON.parse(text)) as T;
}

interface Named {
  id: string;
  name: string;
}
interface EntityType extends Named {
  isLocation: boolean;
}
interface EntityOut extends Named {
  description: string;
  quantity: number;
  entityType?: { id: string };
  parent?: { id: string } | null;
  tags?: Named[];
}

async function createItem(apiKey: string, item: ReferenceItem, tenant: string): Promise<string> {
  const created = await call<EntityOut>('POST', '/entities', {
    token: apiKey,
    tenant,
    body: { name: item.name },
  });
  if (item.manufacturer || item.fields) {
    // Custom fields and manufacturer are not accepted at creation (specs/homebox-api-audit.md §2.3): full update.
    const current = await call<EntityOut>('GET', `/entities/${created.id}`, {
      token: apiKey,
      tenant,
    });
    await call('PUT', `/entities/${created.id}`, {
      token: apiKey,
      tenant,
      body: {
        id: current.id,
        name: current.name,
        description: current.description,
        quantity: current.quantity,
        entityTypeId: current.entityType?.id,
        parentId: current.parent?.id ?? null,
        tagIds: (current.tags ?? []).map((t) => t.id),
        manufacturer: item.manufacturer ?? '',
        fields: (item.fields ?? []).map((f) => ({
          type: 'text',
          name: f.name,
          textValue: f.textValue,
        })),
      },
    });
  }
  return created.id;
}

function readReference(): ReferenceState | undefined {
  return existsSync(REFERENCE_FILE)
    ? (JSON.parse(readFileSync(REFERENCE_FILE, 'utf8')) as ReferenceState)
    : undefined;
}

function writeReference(reference: ReferenceState): void {
  writePrivate(REFERENCE_FILE, `${JSON.stringify(reference, null, 2)}\n`);
}

async function addOptional(key: string): Promise<void> {
  const item = OPTIONAL_ITEMS.find((i) => i.key === key);
  if (!item)
    fail(
      `Unknown optional item "${key}" (available: ${OPTIONAL_ITEMS.map((i) => i.key).join(', ')})`,
      2,
    );
  const reference = readReference();
  const { apiKey } = readCredentials();
  if (!reference || !apiKey) fail('The instance is not seeded: run `bun run e2e:seed` first.');
  const tenant = reference.collections[item.collection];
  const existing = reference.items[item.key];
  if (existing) {
    const found = await fetch(`${E2E_API_BASE}/entities/${existing}`, {
      headers: { Authorization: `Bearer ${apiKey}`, 'X-Tenant': tenant },
    });
    if (found.ok) {
      console.log(`${item.key.toUpperCase()} « ${item.name} » already exists: nothing to do.`);
      return;
    }
  }
  reference.items[item.key] = await createItem(apiKey, item, tenant);
  writeReference(reference);
  console.log(
    `${item.key.toUpperCase()} « ${item.name} » created in collection ${item.collection}.`,
  );
}

async function seed(): Promise<void> {
  if (readReference()) {
    fail(
      'The instance is already seeded (e2e/.state/reference.json exists): nothing done. Use `bun run e2e:reset` for a fresh instance.',
    );
  }
  const credentials = readCredentials();
  const status = await call<{ build?: { version?: string } }>('GET', '/status');
  const version = status.build?.version ?? '';

  await call('POST', '/users/register', {
    body: { email: ACCOUNT.email, name: ACCOUNT.name, password: credentials.password },
  });
  const login = await call<{ token: string }>('POST', '/users/login', {
    body: { username: ACCOUNT.email, password: credentials.password, stayLoggedIn: false },
  });
  const sessionToken = login.token.replace(/^Bearer\s+/i, '');
  const expiresAt = new Date(Date.now() + API_KEY_LIFETIME_MS).toISOString();
  const key = await call<{ token: string }>('POST', '/users/self/api-keys', {
    token: sessionToken,
    body: { name: API_KEY_NAME, expiresAt },
  });
  if (!/^hb_/.test(key.token)) fail('Unexpected API key format returned by HomeBox.');
  const apiKey = key.token;
  writeCredentials({ ...credentials, apiKey, apiKeyExpiresAt: expiresAt });

  const groupA = await call<Named>('GET', '/groups', { token: apiKey });
  const groupB = await call<Named>('POST', '/groups', {
    token: apiKey,
    body: { name: COLLECTION_B },
  });
  const all = await call<Named[]>('GET', '/groups/all', { token: apiKey });
  if (!all.some((g) => g.id === groupB.id))
    fail('The second collection is not reachable with the test key.');

  const types = await call<EntityType[]>('GET', '/entity-types', {
    token: apiKey,
    tenant: groupA.id,
  });
  const locationType = types.find((t) => t.isLocation);
  if (!locationType) fail('HomeBox created no location type for the new collection.');
  const entityType = await call<Named>('POST', '/entity-types', {
    token: apiKey,
    tenant: groupA.id,
    body: { name: ENTITY_TYPE.name, isLocation: ENTITY_TYPE.isLocation },
  });

  const locations: Record<string, string> = {};
  for (const name of LOCATIONS) {
    const loc = await call<Named>('POST', '/entities', {
      token: apiKey,
      tenant: groupA.id,
      body: { name, entityTypeId: locationType.id },
    });
    locations[name] = loc.id;
  }
  const tags: Record<string, string> = {};
  for (const name of TAGS) {
    tags[name] = (
      await call<Named>('POST', '/tags', { token: apiKey, tenant: groupA.id, body: { name } })
    ).id;
  }

  const collections = { A: groupA.id, B: groupB.id };
  const items: ReferenceState['items'] = {};
  for (const item of BASE_ITEMS)
    items[item.key] = await createItem(apiKey, item, collections[item.collection]);

  writeReference({
    homeboxVersion: version,
    seededAt: new Date().toISOString(),
    collections,
    locationTypeId: locationType.id,
    locations,
    tags,
    entityTypeId: entityType.id,
    items,
  });
  console.log(
    `Seeded HomeBox ${version}: account ${ACCOUNT.email}, API key « ${API_KEY_NAME} » (expires ${expiresAt}),`,
  );
  console.log(
    `collections A and « ${COLLECTION_B} », ${LOCATIONS.length} locations, ${TAGS.length} tags, type « ${ENTITY_TYPE.name} », items O2 and O3.`,
  );
  console.log(
    'Identifiers: e2e/.state/reference.json. Secrets: e2e/.state/credentials.json (never printed).',
  );
}

const args = process.argv.slice(2);
if (args.length === 0) await seed();
else if (args[0] === '--add' && args[1] && args.length === 2) await addOptional(args[1]);
else fail('Usage: bun e2e/seed.ts [--add o1]', 2);
