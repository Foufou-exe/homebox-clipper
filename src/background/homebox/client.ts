import { isCollectionRef, refOf, type CollectionRef } from '@/shared/collections';
import { fail, ok, type ErrorCode, type Result } from '@/shared/errors';
import { log } from '@/shared/logger';
import type {
  AttachmentUpload,
  EntityCreate,
  ExternalLink,
  EntityField,
  EntityOut,
  EntitySummary,
  EntityTypeSummaryOut,
  EntityUpdate,
  StatusOut,
  TagCreate,
  TagSummary,
  TemplateCreateItem,
  TemplateOut,
  TemplateSummary,
  TreeItem,
} from './types';

export const REQUEST_TIMEOUT_MS = 15_000;

export interface HomeBoxClientOptions {
  baseUrl: string;
  apiKey: string;
  /**
   * Collection chosen for this instance (spec 024): sent as `X-Tenant` on every authenticated request. Absent: the
   * default collection of the key, no header (requests identical to before, FR-002).
   */
  tenant?: string;
  fetchImpl?: typeof fetch;
}

interface RequestOptions {
  auth: boolean;
  /** Template logged in place of the real URL. */
  endpoint: string;
  /** Code returned for a non-2xx HTTP status other than 401/403. */
  onHttpError: ErrorCode;
  json?: unknown;
  form?: FormData;
  /** `false`: never sends `X-Tenant` (collection discovery reads, spec 024 D1). */
  tenant?: false;
}

export type HomeBoxClient = ReturnType<typeof createHomeBoxClient>;

export function itemUrl(baseUrl: string, id: string): string {
  return `${baseUrl}/item/${encodeURIComponent(id)}`;
}

async function readJson<T>(res: Result<Response>, onInvalid: ErrorCode): Promise<Result<T>> {
  if (!res.ok) return res;
  try {
    return ok((await res.value.json()) as T);
  } catch {
    return fail(onInvalid, res.value.status);
  }
}

/** Entry of a tag list or created tag with a textual `id` and `name`, reduced to these two fields; otherwise `null`. */
function toTagSummary(x: unknown): TagSummary | null {
  if (typeof x !== 'object' || x === null) return null;
  const { id, name } = x as Record<string, unknown>;
  return typeof id === 'string' && typeof name === 'string' ? { id, name } : null;
}

/** Entry of a template list with a textual `id` and `name` (spec 018); other fields kept only if textual. */
function toTemplateSummary(x: unknown): TemplateSummary | null {
  if (typeof x !== 'object' || x === null) return null;
  const { id, name, description, updatedAt } = x as Record<string, unknown>;
  if (typeof id !== 'string' || typeof name !== 'string') return null;
  return {
    id,
    name,
    ...(typeof description === 'string' ? { description } : {}),
    ...(typeof updatedAt === 'string' ? { updatedAt } : {}),
  };
}

const MAX_ENTITY_TYPES = 200;

/** Entry of an entity type list (spec 023) with a textual `id` and a `name` of 1 to 255 characters; otherwise `null`. */
function toEntityTypeSummary(x: unknown): EntityTypeSummaryOut | null {
  if (typeof x !== 'object' || x === null) return null;
  const { id, name, isLocation, createdAt } = x as Record<string, unknown>;
  if (typeof id !== 'string' || typeof name !== 'string' || name.length < 1 || name.length > 255)
    return null;
  return {
    id,
    name,
    isLocation: isLocation === true,
    ...(typeof createdAt === 'string' ? { createdAt } : {}),
  };
}

/** A non-2xx HTTP status that `request` mapped to a generic code: 404 gets its own code (same technique as 422). */
function on404<T>(res: Result<T>, code: ErrorCode): Result<T> {
  return !res.ok && res.httpStatus === 404 ? fail(code, 404) : res;
}

/** Collection list or default collection: other shapes are `COLLECTIONS_UNAVAILABLE` (spec 024). */
async function readCollections(res: Result<Response>): Promise<Result<CollectionRef[]>> {
  const json = await readJson<unknown>(res, 'COLLECTIONS_UNAVAILABLE');
  if (!json.ok) return json;
  if (!Array.isArray(json.value)) return fail('COLLECTIONS_UNAVAILABLE');
  return ok(json.value.filter(isCollectionRef).map(refOf));
}

export function createHomeBoxClient({ baseUrl, apiKey, tenant, fetchImpl }: HomeBoxClientOptions) {
  const doFetch = fetchImpl ?? globalThis.fetch.bind(globalThis);
  const apiRoot = `${baseUrl}/api/v1`;

  async function request(
    method: string,
    path: string,
    opts: RequestOptions,
  ): Promise<Result<Response>> {
    const url = `${apiRoot}${path}`;
    const headers = new Headers({ Accept: 'application/json' });
    // Principle I: the key is only sent to the configured instance.
    let withTenant = false;
    if (opts.auth && url.startsWith(`${baseUrl}/`)) {
      headers.set('Authorization', `Bearer ${apiKey}`);
      // Spec 024 (FR-005): the chosen collection, as a header only (never in the URL), never logged.
      if (tenant && opts.tenant !== false) {
        headers.set('X-Tenant', tenant);
        withTenant = true;
      }
    }
    let body: BodyInit | undefined;
    if (opts.form) {
      body = opts.form;
    } else if (opts.json !== undefined) {
      headers.set('Content-Type', 'application/json');
      body = JSON.stringify(opts.json);
    }

    const started = Date.now();
    let response: Response;
    try {
      response = await doFetch(url, {
        method,
        headers,
        body,
        credentials: 'omit',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      log('homebox request failed', { endpoint: opts.endpoint, code: 'HOMEBOX_UNREACHABLE' });
      return fail('HOMEBOX_UNREACHABLE');
    }
    log('homebox request', {
      endpoint: opts.endpoint,
      status: response.status,
      ms: Date.now() - started,
    });

    // Spec 024 (FR-010): with a key, a 403 on these routes only comes from the collection check; never retried.
    if (response.status === 403 && withTenant) return fail('COLLECTION_UNAVAILABLE', 403);
    if (response.status === 401 || response.status === 403) {
      return fail('UNAUTHORIZED', response.status);
    }
    if (!response.ok) return fail(opts.onHttpError, response.status);
    return ok(response);
  }

  return {
    baseUrl,

    /** GET /status (public): checks that the URL points to a HomeBox instance. */
    async getStatus(): Promise<Result<{ version: string; title?: string }>> {
      const res = await request('GET', '/status', {
        auth: false,
        endpoint: 'GET /status',
        onHttpError: 'INVALID_URL',
      });
      const json = await readJson<StatusOut>(res, 'INVALID_URL');
      if (!json.ok) return json;
      if (typeof json.value !== 'object' || json.value === null || !('health' in json.value)) {
        return fail('INVALID_URL');
      }
      const version = (json.value.build?.version ?? '').replace(/^v/, '') || 'inconnue';
      return ok({ version, title: json.value.title });
    },

    /** GET /users/self: checks the API key. */
    async checkAuth(): Promise<Result<void>> {
      const res = await request('GET', '/users/self', {
        auth: true,
        endpoint: 'GET /users/self',
        onHttpError: 'INVALID_URL',
      });
      return res.ok ? ok(undefined) : res;
    },

    /**
     * GET /groups/all (spec 024, contracts/homebox-collections.md §1): the collections the key can reach, `{ id, name }`
     * only; never with `X-Tenant` (a lost collection must not prevent choosing another one). No name is logged.
     */
    async listCollections(): Promise<Result<CollectionRef[]>> {
      const res = await request('GET', '/groups/all', {
        auth: true,
        endpoint: 'GET /groups/all',
        onHttpError: 'COLLECTIONS_UNAVAILABLE',
        tenant: false,
      });
      return readCollections(res);
    },

    /** GET /groups without `X-Tenant` (spec 024 §2): the default collection of the key, as HomeBox resolves it. */
    async getDefaultCollection(): Promise<Result<CollectionRef>> {
      const res = await request('GET', '/groups', {
        auth: true,
        endpoint: 'GET /groups',
        onHttpError: 'COLLECTIONS_UNAVAILABLE',
        tenant: false,
      });
      const json = await readJson<unknown>(res, 'COLLECTIONS_UNAVAILABLE');
      if (!json.ok) return json;
      return isCollectionRef(json.value) ? ok(refOf(json.value)) : fail('COLLECTIONS_UNAVAILABLE');
    },

    /** GET /groups on the target collection (with `X-Tenant` when one is chosen): its currency code (#249). */
    async getCurrency(): Promise<Result<string>> {
      const res = await request('GET', '/groups', {
        auth: true,
        endpoint: 'GET /groups',
        onHttpError: 'COLLECTIONS_UNAVAILABLE',
      });
      const json = await readJson<{ currency?: unknown } | null>(res, 'COLLECTIONS_UNAVAILABLE');
      if (!json.ok) return json;
      const code = json.value?.currency;
      return typeof code === 'string' && /^[a-z]{3}$/i.test(code)
        ? ok(code.toUpperCase())
        : fail('COLLECTIONS_UNAVAILABLE');
    },

    async createEntity(data: EntityCreate): Promise<Result<EntityOut>> {
      const res = await request('POST', '/entities', {
        auth: true,
        endpoint: 'POST /entities',
        onHttpError: 'CREATE_FAILED',
        json: data,
      });
      if (!res.ok) return res;
      const json = await readJson<EntityOut>(res, 'CREATE_FAILED');
      if (json.ok && typeof json.value?.id !== 'string')
        return fail('CREATE_FAILED', res.value.status);
      return json;
    },

    /**
     * GET /entity-types (spec 023): read-only. Entries without a textual `id` and a valid `name` are ignored, at most
     * 200 are kept; 404 means an instance without entity types (`ENTITY_TYPES_UNSUPPORTED`). Neither a name nor an
     * identifier is logged.
     */
    async listEntityTypes(): Promise<Result<EntityTypeSummaryOut[]>> {
      const res = on404(
        await request('GET', '/entity-types', {
          auth: true,
          endpoint: 'GET /entity-types',
          onHttpError: 'ENTITY_TYPES_UNAVAILABLE',
        }),
        'ENTITY_TYPES_UNSUPPORTED',
      );
      const json = await readJson<unknown>(res, 'ENTITY_TYPES_UNAVAILABLE');
      if (!json.ok) return json;
      if (!Array.isArray(json.value)) return fail('ENTITY_TYPES_UNAVAILABLE');
      return ok(json.value.flatMap((x) => toEntityTypeSummary(x) ?? []).slice(0, MAX_ENTITY_TYPES));
    },

    /** GET /entities/tree (without `withItems`): location tree. No name is logged. */
    async listLocations(): Promise<Result<TreeItem[]>> {
      const res = await request('GET', '/entities/tree', {
        auth: true,
        endpoint: 'GET /entities/tree',
        onHttpError: 'LOCATIONS_UNAVAILABLE',
      });
      const json = await readJson<unknown>(res, 'LOCATIONS_UNAVAILABLE');
      if (!json.ok) return json;
      return Array.isArray(json.value)
        ? ok(json.value as TreeItem[])
        : fail('LOCATIONS_UNAVAILABLE');
    },

    /** GET /tags (spec 014): malformed entries are ignored; a non-array answer is `TAGS_UNAVAILABLE`. No name is logged. */
    async listTags(): Promise<Result<TagSummary[]>> {
      const res = await request('GET', '/tags', {
        auth: true,
        endpoint: 'GET /tags',
        onHttpError: 'TAGS_UNAVAILABLE',
      });
      const json = await readJson<unknown>(res, 'TAGS_UNAVAILABLE');
      if (!json.ok) return json;
      if (!Array.isArray(json.value)) return fail('TAGS_UNAVAILABLE');
      return ok(json.value.flatMap((x) => toTagSummary(x) ?? []));
    },

    /**
     * POST /tags (spec 014): the body is exactly `{ name }` (no color, icon, description or parent). An answer
     * without textual `id` and `name` is `TAG_FAILED`. No name is logged.
     */
    async createTag(name: string): Promise<Result<TagSummary>> {
      const body: TagCreate = { name };
      const res = await request('POST', '/tags', {
        auth: true,
        endpoint: 'POST /tags',
        onHttpError: 'TAG_FAILED',
        json: body,
      });
      if (!res.ok) return res;
      const json = await readJson<unknown>(res, 'TAG_FAILED');
      if (!json.ok) return json;
      const tag = toTagSummary(json.value);
      return tag ? ok(tag) : fail('TAG_FAILED', res.value.status);
    },

    async getEntity(id: string): Promise<Result<EntityOut>> {
      const res = await request('GET', `/entities/${encodeURIComponent(id)}`, {
        auth: true,
        endpoint: 'GET /entities/{id}',
        onHttpError: 'UPDATE_FAILED',
      });
      return readJson<EntityOut>(res, 'UPDATE_FAILED');
    },

    /** Full PUT: `data` must contain all the fields to keep. */
    async updateEntity(id: string, data: EntityUpdate): Promise<Result<EntityOut>> {
      const res = await request('PUT', `/entities/${encodeURIComponent(id)}`, {
        auth: true,
        endpoint: 'PUT /entities/{id}',
        onHttpError: 'UPDATE_FAILED',
        json: data,
      });
      return readJson<EntityOut>(res, 'UPDATE_FAILED');
    },

    /** `pageSize` 20 by default (certain duplicate, uncertain creation); 50 for the similar-name words (spec 015). */
    async searchEntities(q: string, pageSize = 20): Promise<Result<EntitySummary[]>> {
      const params = new URLSearchParams({ q, pageSize: String(pageSize) });
      const res = await request('GET', `/entities?${params.toString()}`, {
        auth: true,
        endpoint: 'GET /entities?q',
        onHttpError: 'DUPLICATE_CHECK_FAILED',
      });
      const json = await readJson<{ items?: EntitySummary[] }>(res, 'DUPLICATE_CHECK_FAILED');
      if (!json.ok) return json;
      return ok(Array.isArray(json.value.items) ? json.value.items : []);
    },

    /**
     * Exact server-side filter on a custom field (spec 020): `GET /entities?fields=<name>=<value>`. HomeBox matches
     * the name and the text value exactly (case-sensitive). The field name and the value are never logged: only the
     * endpoint template is.
     */
    async searchEntitiesByField(
      name: string,
      value: string,
      pageSize = 20,
    ): Promise<Result<EntitySummary[]>> {
      const params = new URLSearchParams({
        fields: `${name}=${value}`,
        pageSize: String(pageSize),
      });
      const res = await request('GET', `/entities?${params.toString()}`, {
        auth: true,
        endpoint: 'GET /entities?fields',
        onHttpError: 'DUPLICATE_CHECK_FAILED',
      });
      const json = await readJson<{ items?: EntitySummary[] }>(res, 'DUPLICATE_CHECK_FAILED');
      if (!json.ok) return json;
      return ok(Array.isArray(json.value.items) ? json.value.items : []);
    },

    /**
     * GET /templates (spec 018): read-only. Entries without textual `id` and `name` are ignored; 404 means an
     * instance without templates (`TEMPLATES_UNSUPPORTED`). No template name is logged.
     */
    async listTemplates(): Promise<Result<TemplateSummary[]>> {
      const res = on404(
        await request('GET', '/templates', {
          auth: true,
          endpoint: 'GET /templates',
          onHttpError: 'TEMPLATES_UNAVAILABLE',
        }),
        'TEMPLATES_UNSUPPORTED',
      );
      const json = await readJson<unknown>(res, 'TEMPLATES_UNAVAILABLE');
      if (!json.ok) return json;
      if (!Array.isArray(json.value)) return fail('TEMPLATES_UNAVAILABLE');
      return ok(json.value.flatMap((x) => toTemplateSummary(x) ?? []));
    },

    /**
     * GET /entities/fields (spec 019, contracts/homebox-fields.md §1): the custom field names of the instance, for the
     * suggestions; never their values (the route of the values is never called). Non-textual entries are ignored;
     * `null` (Go nil slice) is an empty list; another shape, 404 (version without the route) or another error is
     * `FIELD_NAMES_UNAVAILABLE`. No name is logged.
     */
    async listFieldNames(): Promise<Result<string[]>> {
      const res = await request('GET', '/entities/fields', {
        auth: true,
        endpoint: 'GET /entities/fields',
        onHttpError: 'FIELD_NAMES_UNAVAILABLE',
      });
      if (!res.ok) return res;
      const json = await readJson<unknown>(res, 'FIELD_NAMES_UNAVAILABLE');
      if (!json.ok) return json;
      if (json.value === null) return ok([]);
      if (!Array.isArray(json.value)) return fail('FIELD_NAMES_UNAVAILABLE', res.value.status);
      return ok(json.value.filter((x): x is string => typeof x === 'string'));
    },

    /** GET /templates/{id} (spec 018): read-only; 404 → `TEMPLATE_NOT_FOUND`. The id is never logged. */
    async getTemplate(id: string): Promise<Result<TemplateOut>> {
      const res = on404(
        await request('GET', `/templates/${encodeURIComponent(id)}`, {
          auth: true,
          endpoint: 'GET /templates/{id}',
          onHttpError: 'TEMPLATES_UNAVAILABLE',
        }),
        'TEMPLATE_NOT_FOUND',
      );
      const json = await readJson<TemplateOut>(res, 'TEMPLATES_UNAVAILABLE');
      if (!json.ok) return json;
      const value = json.value as unknown;
      if (
        typeof value !== 'object' ||
        value === null ||
        typeof (value as { id?: unknown }).id !== 'string'
      ) {
        return fail('TEMPLATES_UNAVAILABLE');
      }
      return json;
    },

    /**
     * POST /templates/{id}/create-item (spec 018, research D2): the body is exactly `{ name, description?, quantity,
     * parentId, entityTypeId? }` (never `locationId` or `tagIds`; `entityTypeId` only when the user chose a type, spec 023). Failures as `createEntity`: an unreadable 2xx
     * answer or one without `id` is `CREATE_FAILED` with the 2xx status (uncertain creation).
     */
    async createFromTemplate(id: string, data: TemplateCreateItem): Promise<Result<EntityOut>> {
      const body: TemplateCreateItem = {
        name: data.name,
        ...(data.description ? { description: data.description } : {}),
        quantity: data.quantity,
        parentId: data.parentId,
        ...(data.entityTypeId ? { entityTypeId: data.entityTypeId } : {}),
      };
      const res = await request('POST', `/templates/${encodeURIComponent(id)}/create-item`, {
        auth: true,
        endpoint: 'POST /templates/{id}/create-item',
        onHttpError: 'CREATE_FAILED',
        json: body,
      });
      if (!res.ok) return res;
      const json = await readJson<EntityOut>(res, 'CREATE_FAILED');
      if (json.ok && typeof json.value?.id !== 'string')
        return fail('CREATE_FAILED', res.value.status);
      return json;
    },

    async addAttachment(id: string, file: AttachmentUpload): Promise<Result<void>> {
      const form = new FormData();
      form.append(
        'file',
        new Blob([file.bytes as BlobPart], { type: file.mimeType }),
        file.filename,
      );
      form.append('name', file.filename);
      form.append('type', file.type);
      if (file.primary) form.append('primary', 'true');
      const res = await request('POST', `/entities/${encodeURIComponent(id)}/attachments`, {
        auth: true,
        endpoint: 'POST /entities/{id}/attachments',
        onHttpError: 'ATTACHMENT_FAILED',
        form,
      });
      return res.ok ? ok(undefined) : res;
    },

    /**
     * POST /entities/{id}/attachments/external (spec 025, research R1): an external link attachment. The body is exactly
     * `{ source_type: 'link', external_id, title, attachment_type: 'attachment' }`; HomeBox does not de-duplicate links.
     * A 404 keeps its status: the orchestrator tells an instance without the route from a deleted item. Neither the
     * address nor the title nor the identifier is logged (only the endpoint template).
     */
    async addExternalLink(id: string, link: ExternalLink): Promise<Result<void>> {
      const res = await request(
        'POST',
        `/entities/${encodeURIComponent(id)}/attachments/external`,
        {
          auth: true,
          endpoint: 'POST /entities/{id}/attachments/external',
          onHttpError: 'ORDER_LINK_FAILED',
          json: {
            source_type: 'link',
            external_id: link.url,
            title: link.title,
            attachment_type: 'attachment',
          },
        },
      );
      return res.ok ? ok(undefined) : res;
    },
  };
}

/** Only the properties `EntityUpdate.fields` accepts (Swagger `repo.EntityFieldData`). */
function copyField(f: EntityField): EntityField {
  return {
    id: f.id,
    name: f.name,
    type: f.type,
    textValue: f.textValue,
    numberValue: f.numberValue,
    booleanValue: f.booleanValue,
  };
}

/** Builds a full PUT from the created object, so nothing gets overwritten (R1). */
export function entityOutToUpdate(out: EntityOut, patch: Partial<EntityUpdate>): EntityUpdate {
  const base: EntityUpdate = {
    id: out.id,
    name: out.name,
    description: out.description,
    quantity: out.quantity,
    manufacturer: out.manufacturer,
    modelNumber: out.modelNumber,
    serialNumber: out.serialNumber,
    assetId: out.assetId,
    insured: out.insured,
    lifetimeWarranty: out.lifetimeWarranty,
    archived: out.archived,
    notes: out.notes,
    purchaseFrom: out.purchaseFrom,
    purchasePrice: out.purchasePrice,
    purchaseDate: out.purchaseDate,
    warrantyDetails: out.warrantyDetails,
    warrantyExpires: out.warrantyExpires,
    // `location` is resolved and read-only (inherited from the parent): copying it would pin the location.
    locationId: out.locationId,
    parentId: out.parent?.id,
    entityTypeId: out.entityType?.id,
    tagIds: out.tags?.map((t) => t.id),
    // The PUT replaces the custom fields: send the current ones back, only when there are some.
    fields:
      Array.isArray(out.fields) && out.fields.length > 0 ? out.fields.map(copyField) : undefined,
  };
  const merged = { ...base, ...patch, id: out.id };
  return Object.fromEntries(
    Object.entries(merged).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ) as unknown as EntityUpdate;
}

/**
 * Full PUT of an EXISTING item chosen by the user (spec 021, contracts/homebox-completion.md §3): every property of
 * the item read just before, including the sale details and the location sync that `entityOutToUpdate` (creation
 * path, unchanged) does not copy, plus `patch`. The caller only puts additions in `patch`.
 */
export function preservingUpdate(out: EntityOut, patch: Partial<EntityUpdate>): EntityUpdate {
  return entityOutToUpdate(out, {
    soldDate: out.soldDate,
    soldTo: out.soldTo,
    soldPrice: out.soldPrice,
    soldNotes: out.soldNotes,
    syncChildEntityLocations: out.syncChildEntityLocations,
    ...patch,
  });
}
