<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, useId } from 'vue';
import { ok, type ErrorCode } from '@/shared/errors';
import { send, type DetectedOrder } from '@/shared/messages';
import type {
  CompletionChoice,
  ConfigView,
  DetectedProduct,
  DetectedPurchase,
  DocumentRef,
  ImportDraft,
  LocationChoice,
  LocationOption,
  ManualFile,
  TagOption,
  TemplateCheck,
  DefaultTemplateRef,
  TemplateDetail,
  TemplateOption,
} from '@/shared/types';
import CompletionDialog, { type CompletionItem } from '@/ui/components/CompletionDialog.vue';
import DuplicateDialog, { type DuplicateGroup } from '@/ui/components/DuplicateDialog.vue';
import DocumentPicker from '@/ui/components/DocumentPicker.vue';
import EntityTypePicker from '@/ui/components/EntityTypePicker.vue';
import ErrorBanner from '@/ui/components/ErrorBanner.vue';
import FieldEditor from '@/ui/components/FieldEditor.vue';
import InstanceBadge from '@/ui/components/InstanceBadge.vue';
import Icon from '@/ui/components/Icon.vue';
import InstancePicker from '@/ui/components/InstancePicker.vue';
import { defaultInstance } from '@/ui/instances';
import { displayedCollection } from '@/shared/collections';
import { shownCurrency } from '@/shared/currency';
import LocationPicker from '@/ui/components/LocationPicker.vue';
import OrderFieldsSection from '@/ui/components/OrderFieldsSection.vue';
import TagPicker from '@/ui/components/TagPicker.vue';
import TemplatePicker from '@/ui/components/TemplatePicker.vue';
import TemplateSection from '@/ui/components/TemplateSection.vue';
import WarrantyField from '@/ui/components/WarrantyField.vue';
import OrderLocationField from './OrderLocationField.vue';
import { useEntityTypes } from './entity-types';
import { choiceIn, completedDraft, previewItem, type LineChoice } from './completion';
import {
  buildDraft,
  effectiveLocation as locationOf,
  identifierKeysOf,
  linkUrlOf,
  mergedNamesOf,
  orderRowsOf,
  type Line,
} from './build-draft';
import { createTargetLoader } from './target-loader';
import { DOCUMENT_KIND_KEYS, DOCUMENT_KIND_OPTIONS } from '@/ui/document-kind-keys';
import { errorMessage, t } from '@/ui/i18n';
import type { PickedDocument } from '@/ui/read-pdf';
import {
  applyTemplate,
  draftErrors,
  draftFrom,
  emptyDraft,
  emptyLineTemplate,
  formatSize,
  isTemplateDetail,
  mergeChangedDetail,
  missingFields,
  suggestedFields,
  proposalFor,
  removeTemplate,
  tagLinesFor,
  templateBlocks,
} from './drafts';
import { initialOrderFields, orderFieldsBlock, type OrderFieldRow } from './order-fields';
import { isOrderFieldSettings, type OrderFieldSettings } from '@/shared/order-fields';
import { loadOrderLinkEnabled } from '@/ui/order-link-settings';
import OrderLinkField from '@/ui/components/OrderLinkField.vue';
import IdentifiersSection from '@/ui/components/IdentifiersSection.vue';
import { lineIdentifiersFor, prefillTemplateValues, tooLongKeys } from './identifiers';
import { loadWarrantySettings } from '@/ui/warranty-settings';
import { loadTagSettings } from '@/ui/tag-settings';
import { findExisting, normalizeTagName, tagKey, tagNameError } from '@/shared/tags';
import {
  DEFAULT_WARRANTY_SETTINGS,
  manualWarrantyMonths,
  type WarrantySettings,
} from '@/shared/warranty';
import { MERCHANT_CATALOG } from '@/content/merchants/catalog';
import { hasOrigin, requestOrigin } from '@/platform';
import { PHOTO_PERMISSION_HOSTS } from '@/shared/image';

/** Stores where the import works, in the order of the table; "(testing)" after a testing store (FR-012, FR-016). */
const supportedStores = MERCHANT_CATALOG.map((e) =>
  e.status === 'testing' ? t('summary.storeTesting', [e.displayName]) : e.displayName,
).join(', ');

const props = defineProps<{
  tabId: number;
  config: ConfigView;
  /** Order chosen in the list of the page (issue #227): shown as is, without a new detection. */
  detected?: DetectedOrder;
  /** Instance to start with; the default one if absent or gone. */
  initialInstance?: string | null;
}>();
const emit = defineEmits<{
  /** The page lists several orders: nothing is shown until one is chosen (issue #227). */
  orders: [orders: DetectedOrder[]];
  /** Back to the list of orders, with the current target instance. */
  back: [instanceId: string | null];
  submit: [
    payload: {
      /** Target instance chosen in the summary (spec 016): every request of the import goes to it only. */
      instanceId: string;
      drafts: ImportDraft[];
      manualFiles: ManualFile[];
      orderLocationId: string | null;
      /** Spec 023: the item type list was read (selector shown): only then may a default-type import erase the memory. */
      entityTypesRead: boolean;
      duplicateCheckFailed: boolean;
    },
  ];
}>();

/**
 * Target instance (spec 016, US3, research R7): the default one (last successful import, else the first). With
 * several instances a native select lets the user change it before confirming; with one, nothing changes on screen.
 * Changing it reloads the locations and tags of the new target, by generation: a late answer for a former target is
 * ignored (US3-8).
 */
const instances = computed(() => props.config.instances ?? []);
const target = ref<string | null>(
  (instances.value.find((i) => i.id === props.initialInstance) ?? defaultInstance(props.config))
    ?.id ?? null,
);
const targetInstance = computed(() => instances.value.find((i) => i.id === target.value) ?? null);
const several = computed(() => instances.value.length > 1);
/** Spec 024 (FR-008): collection of the target, from the view (no request); null under the default rule. */
const targetCollection = computed(() => displayedCollection(targetInstance.value?.collection));
/** Name shown before an error concerning the target, only when several instances exist. */
const errorInstance = computed(() => (several.value ? targetInstance.value?.name : undefined));
const pickerModel = computed({
  // Unreachable: the '' fallback; the picker only exists with several instances, so a target is always set.
  /* v8 ignore next -- @preserve */
  get: () => target.value ?? '',
  set: (id: string) => changeTarget(id),
});
const announce = ref('');
/** Currency of the target collection; null while unread or unreadable (#249). */
const ownCurrency = ref<string | null>(null);
/** Incremented at each change of target: an answer of an older generation is ignored. */
let generation = 0;
/** Error of the confirmation itself (e.g. the target was deleted meanwhile, FR-020): nothing is sent. */
const confirmError = ref<ErrorCode | null>(null);

/** Reads bound to the current target: an answer for a former generation is ignored. */
const loadForTarget = createTargetLoader(
  () => target.value,
  () => generation,
);

const loading = ref(true);
const detectError = ref<ErrorCode | null>(null);
const warnings = ref<ErrorCode[]>([]);
const purchase = ref<DetectedPurchase | null>(null);
const lines = ref<Line[]>([]);
/** Warranty setting, read when the popup opens (spec 011). */
const warrantySettings = ref<WarrantySettings>(DEFAULT_WARRANTY_SETTINGS);
const uid = useId();
const documents = ref<{ doc: DocumentRef; selected: boolean }[]>([]);
const manualFiles = reactive(new Map<string, ManualFile>());
/** Rows whose image could not be displayed: the photo is then not sent. */
const photoErrors = reactive(new Set<string>());
/** Image server of the shop while its permission is missing: no photo of the order can be downloaded. */
const photoHost = ref<string | null>(null);

/** Locations: loaded in parallel with detection, never blocking the summary (FR-017). */
const locState = ref<'loading' | 'ready' | 'unavailable'>('loading');
const locError = ref<ErrorCode>('LOCATIONS_UNAVAILABLE');
const locations = ref<LocationOption[]>([]);
const orderLocation = ref<LocationChoice | null>(null);
/** True as soon as the user acts on the order choice: the preselection no longer overwrites it. */
let orderTouched = false;
const orderModel = computed({
  get: () => orderLocation.value,
  set: (v: LocationChoice | null) => {
    orderTouched = true;
    orderLocation.value = v;
  },
});
/** HomeBox tags: loaded in parallel with detection, never blocking the summary (spec 014, FR-011). */
const tagState = ref<'loading' | 'ready' | 'unavailable'>('loading');
const tagOptions = ref<TagOption[]>([]);

/**
 * HomeBox item templates (spec 018, contracts/ui.md §1): loaded in parallel with the locations and tags, by
 * generation (an answer for a former target is ignored), never blocking the summary nor an import without template.
 * Details read are kept in memory for the current generation only; nothing is logged nor persisted.
 */
const templateState = ref<'loading' | 'ready' | 'empty' | 'unavailable'>('loading');
const templateOptions = ref<TemplateOption[]>([]);
const templateError = ref<ErrorCode>('TEMPLATES_UNAVAILABLE');
const defaultTpl = ref<{
  ref: DefaultTemplateRef | null;
  state: 'none' | 'ok' | 'missing' | 'unavailable';
}>({ ref: null, state: 'none' });
const details = new Map<string, TemplateDetail>();
const templateAnnounce = ref('');
/** Template whose detail could not be read, per product: shown with « Try again » (US5-5). */
const loadFailed = reactive(new Map<string, { id: string; name: string; code: ErrorCode }>());
/** Messages of the last re-check of the templates at confirmation (US6). */
const templateNotices = ref<string[]>([]);
let linesReady = false;
let defaultApplied = false;

const templateName = (id: string) => templateOptions.value.find((o) => o.id === id)?.name ?? id;

type DetailResult = { detail: TemplateDetail } | { code: ErrorCode };
/** Reads in flight, by template: the default template applied to several products is read once (SC-005). */
const inflight = new Map<string, Promise<DetailResult>>();

/** Detail of a template: from the memory of this generation, otherwise `template/get` on the target instance. */
function fetchDetail(id: string): Promise<DetailResult> {
  const cached = details.get(id);
  if (cached) return Promise.resolve({ detail: cached });
  let pending = inflight.get(id);
  if (!pending) {
    pending = readDetail(id).finally(() => inflight.delete(id));
    inflight.set(id, pending);
  }
  return pending;
}

async function readDetail(id: string): Promise<DetailResult> {
  const instanceId = target.value;
  const gen = generation;
  // Unreachable: the picker, the retry button and the default only exist once the list of a target arrived.
  /* v8 ignore next -- @preserve */
  if (!instanceId) return { code: 'NOT_CONFIGURED' };
  try {
    const res = await send({ type: 'template/get', instanceId, templateId: id });
    if (!res.ok) return { code: res.error };
    if (!isTemplateDetail(res.value?.template)) return { code: 'TEMPLATES_UNAVAILABLE' };
    // An answer for a former target never enters the memory of the new one (US5-2).
    if (gen === generation) details.set(id, res.value.template);
    return { detail: res.value.template };
  } catch {
    return { code: 'TEMPLATES_UNAVAILABLE' };
  }
}

/** Applies a detail on a line (§1.3) and places the proposed location (order field or product). */
function applyOn(line: Line, detail: TemplateDetail) {
  const res = applyTemplate(
    { draft: line.draft, tags: line.tags, template: line.template },
    detail,
    {
      manual: line.product === null,
      tagState: tagState.value,
      tagOptions: tagOptions.value,
      locations: locState.value === 'ready' ? locations.value : [],
      currentLocation: effectiveLocation(line),
    },
  );
  line.draft = res.line.draft;
  line.tags = res.line.tags;
  // Spec 027 (D3): the template's empty manufacturer and model take the line's values.
  line.template = {
    ...res.line.template,
    values: prefillTemplateValues(res.line.template.values, line.identifiers),
  };
  if (res.location) {
    if (multi.value) line.location = res.location;
    else if (orderTouched) line.template.applied.location = false;
    else orderLocation.value = res.location;
  }
  templateAnnounce.value = t('templates.applied', [detail.name, String(detail.fields.length)]);
}

/** Removes the template of a line and what it set, keeping what the user changed (FR-003). */
function dropTemplate(line: Line) {
  const proposed = line.template.detail?.locationId ?? null;
  const res = removeTemplate({ draft: line.draft, tags: line.tags, template: line.template });
  line.draft = res.line.draft;
  line.tags = res.line.tags;
  line.template = res.line.template;
  if (!res.removeLocation || !proposed) return;
  if (multi.value) {
    if (line.location !== 'inherit' && line.location?.id === proposed) line.location = 'inherit';
  } else if (!orderTouched && orderLocation.value?.id === proposed) {
    orderLocation.value = null;
  }
}

/** Choice of the picker: `null` = « None ». A late answer (other choice, other target) is ignored. */
async function chooseTemplate(line: Line, id: string | null) {
  loadFailed.delete(line.key);
  templateNotices.value = [];
  if (line.template.id !== null) dropTemplate(line);
  if (id === null) {
    templateAnnounce.value = t('templates.removed');
    return;
  }
  line.template = { ...emptyLineTemplate(), id, state: 'loading' };
  const gen = generation;
  const res = await fetchDetail(id);
  if (gen !== generation || line.template.id !== id || line.template.state !== 'loading') return;
  if ('code' in res) {
    line.template = emptyLineTemplate();
    loadFailed.set(line.key, { id, name: templateName(id), code: res.code });
    return;
  }
  applyOn(line, res.detail);
}

/** Default template of the instance (FR-002): preselected on each product selected when the list arrives. */
function applyDefault() {
  if (
    defaultApplied ||
    !linesReady ||
    templateState.value !== 'ready' ||
    defaultTpl.value.state !== 'ok'
  )
    return;
  const ref = defaultTpl.value.ref;
  defaultApplied = true;
  if (!ref || !templateOptions.value.some((o) => o.id === ref.id)) return;
  for (const line of lines.value)
    if (line.selected && line.template.id === null) void chooseTemplate(line, ref.id);
}

/** Without a template list, a remembered default is only read to say it was not applied (US5-4). No network. */
async function loadDefaultRef(instanceId: string, gen: number) {
  try {
    const res = await send({ type: 'template/get-default', instanceId });
    if (gen !== generation || !res.ok || !res.value?.defaultTemplate) return;
    defaultTpl.value = { ref: res.value.defaultTemplate, state: 'unavailable' };
  } catch {
    // nothing to say
  }
}

function loadTemplates(): Promise<void> {
  return loadForTarget({
    none: () => {
      templateError.value = 'NOT_CONFIGURED';
      templateState.value = 'unavailable';
    },
    read: (instanceId) => {
      templateState.value = 'loading';
      return send({ type: 'template/list', instanceId });
    },
    apply: async (res, instanceId, gen) => {
      if (!res.ok || !Array.isArray(res.value?.templates)) {
        templateError.value = res.ok ? 'TEMPLATES_UNAVAILABLE' : res.error;
        templateState.value = 'unavailable';
        await loadDefaultRef(instanceId, gen);
        return;
      }
      templateOptions.value = res.value.templates;
      templateState.value = res.value.templates.length ? 'ready' : 'empty';
      defaultTpl.value = {
        ref: res.value.defaultTemplate ?? null,
        state: res.value.defaultState ?? 'none',
      };
      applyDefault();
    },
    failed: () => {
      templateError.value = 'TEMPLATES_UNAVAILABLE';
      templateState.value = 'unavailable';
    },
  });
}

/**
 * Entity type of each product (spec 023, contracts/ui.md §1): read in parallel with the locations and tags, by
 * generation (an answer for a former target is ignored). No selector and no banner when the instance has no types or a
 * single one, or when the read fails: the screen and the import are then exactly those of before.
 */
const entityTypes = useEntityTypes();
const entityTypeView = entityTypes.view;

function loadEntityTypes(): Promise<void> {
  const instanceId = target.value;
  const gen = generation;
  if (!instanceId) return Promise.resolve();
  return entityTypes.load(
    () => send({ type: 'entity-type/list', instanceId }),
    () => gen === generation,
  );
}

/**
 * Order-fields setting of the target instance (spec 019, contracts/ui.md §2.1): a local read, no HomeBox request
 * (FR-014). Absent, failed, thrown or malformed answer ⇒ `null`: no section, the option is considered off.
 */
const orderSettings = ref<OrderFieldSettings | null>(null);
/** On with at least one named field: without any name nothing is created, so nothing is shown. */
const orderOn = computed(
  () =>
    orderSettings.value?.enabled === true && Object.values(orderSettings.value.names).some(Boolean),
);

function loadOrderSettings(): Promise<void> {
  const off = () => {
    orderSettings.value = null;
  };
  return loadForTarget({
    none: off,
    read: (instanceId) => send({ type: 'order-fields/get', instanceId }),
    apply: (res) => {
      orderSettings.value =
        res?.ok && isOrderFieldSettings(res.value?.settings) ? res.value.settings : null;
    },
    failed: off,
  });
}

/**
 * Order-page link setting of the target instance (spec 025, contracts/ui.md §2): a local storage read (no message, no HomeBox request).
 * Absent, failed, thrown or malformed entry ⇒ `false`: no box, the option is considered off.
 */
const orderLinkOn = ref(false);

function loadOrderLinkSettings(): Promise<void> {
  const off = () => {
    orderLinkOn.value = false;
  };
  return loadForTarget({
    none: off,
    read: loadOrderLinkEnabled,
    apply: (enabled) => {
      orderLinkOn.value = enabled;
    },
    failed: off,
  });
}

function linkNotice(before: boolean): string {
  if (orderLinkOn.value === before) return '';
  return orderLinkOn.value ? t('orderLink.shown') : t('orderLink.hidden');
}

/** Rows of the order fields of a line, with the settings of the target (only called with the option on). */
const rowsOf = (line: Line): OrderFieldRow[] => orderRowsOf(line, orderSettings.value);
/** What the section shows (hidden, or the names it creates): a change at a change of target is announced (FR-037). */
const orderShape = () =>
  orderOn.value && orderSettings.value ? JSON.stringify(orderSettings.value.names) : null;
function orderNotice(before: string | null): string {
  const after = orderShape();
  if (after === before) return '';
  return after === null ? t('orderFields.hidden') : t('orderFields.shown');
}

/** Template fields merged with an order field (FR-016), option on only; `undefined`: the behavior of spec 018. */
const mergedOf = (line: Line): string[] | undefined => mergedNamesOf(line, orderSettings.value);

/** Existing tags take the HomeBox name and identifier (FR-004, US1-5); also when the list arrives late. */
function reconcileTags(target: Line[]) {
  if (tagState.value !== 'ready') return;
  for (const line of target) {
    for (const tag of line.tags) {
      const found = findExisting(
        tag.id ? { name: tag.name, id: tag.id } : { name: tag.name },
        tagOptions.value,
      );
      if (found) {
        // The HomeBox spelling, normalised (spaces, NFC) so that the import message stays valid; an invalid
        // HomeBox name keeps ours. The identifier is enough to match the tag.
        const name = normalizeTagName(found.name);
        if (tagNameError(name) === null) {
          tag.name = name;
          tag.key = tagKey(name);
        }
        tag.id = found.id;
      }
    }
  }
}

function loadTags(): Promise<void> {
  const unavailable = () => {
    tagState.value = 'unavailable';
  };
  return loadForTarget({
    none: unavailable,
    read: (instanceId) => send({ type: 'tag/list', instanceId }),
    apply: (res) => {
      if (!res.ok || !Array.isArray(res.value?.tags)) {
        unavailable();
        return;
      }
      tagOptions.value = res.value.tags;
      tagState.value = 'ready';
      reconcileTags(lines.value);
    },
    failed: unavailable,
  });
}

/** Rows whose location picker is open. */
const editingLines = reactive(new Set<string>());

function loadCurrency(): Promise<void> {
  const unread = () => {
    ownCurrency.value = null;
  };
  return loadForTarget({
    none: unread,
    read: (instanceId) => send({ type: 'instance/currency', instanceId }),
    apply: (res) => {
      ownCurrency.value = res.ok ? (res.value?.currency ?? null) : null;
    },
    failed: unread,
  });
}

function loadLocations(): Promise<void> {
  // Spec 016: the target instance; without one, nothing is sent (no fallback).
  return loadForTarget({
    none: () => {
      locError.value = 'NOT_CONFIGURED';
      locState.value = 'unavailable';
    },
    read: (instanceId) => send({ type: 'location/list', instanceId }),
    apply: (res) => {
      if (!res.ok || !Array.isArray(res.value?.locations)) {
        locError.value = res.ok ? 'LOCATIONS_UNAVAILABLE' : res.error;
        locState.value = 'unavailable';
        return;
      }
      locations.value = res.value.locations;
      locState.value = 'ready';
      // Last location used (FR-020): preselected if it is in the list, without overwriting a choice already made.
      const last = res.value.lastUsedId
        ? locations.value.find((l) => l.id === res.value.lastUsedId)
        : undefined;
      if (last && !orderTouched) orderLocation.value = { id: last.id, path: [...last.path] };
    },
    failed: () => {
      locError.value = 'LOCATIONS_UNAVAILABLE';
      locState.value = 'unavailable';
    },
  });
}

/**
 * New target (R7): locations and per-product choices reset, then the last location of the new instance; tag
 * identifiers dropped (they belong to one instance) and « new » recomputed against the new list; fields, selection,
 * documents, photo and warranty kept. The target never changes by itself (no automatic switch after an error).
 */
async function changeTarget(id: string) {
  if (
    submitting.value ||
    dialog.value.kind !== 'none' ||
    id === target.value ||
    !instances.value.some((i) => i.id === id)
  )
    return;
  // Spec 018 (US5-1): the template of each product and what it set are removed; templates belong to one instance.
  for (const line of lines.value) if (line.template.id !== null) dropTemplate(line);
  // Spec 019: the section follows the settings of the new target; the values typed are kept (FR-015).
  const orderBefore = orderShape();
  const linkBefore = orderLinkOn.value;
  orderSettings.value = null;
  orderLinkOn.value = false;
  target.value = id;
  const gen = ++generation;
  details.clear();
  inflight.clear();
  loadFailed.clear();
  templateNotices.value = [];
  templateOptions.value = [];
  templateState.value = 'loading';
  defaultTpl.value = { ref: null, state: 'none' };
  defaultApplied = false;
  announce.value = '';
  confirmError.value = null;
  orderLocation.value = null;
  orderTouched = false;
  locations.value = [];
  locState.value = 'loading';
  editingLines.clear();
  tagOptions.value = [];
  tagState.value = 'loading';
  ownCurrency.value = null;
  // Spec 023: a type belongs to one instance; the choices are reset and the types of the new target are read.
  entityTypes.reset();
  for (const line of lines.value) {
    line.location = 'inherit';
    for (const tag of line.tags) tag.id = null;
  }
  await Promise.all([
    loadCurrency(),
    loadLocations(),
    loadTags(),
    loadTemplates(),
    loadEntityTypes(),
    loadOrderSettings(),
    loadOrderLinkSettings(),
  ]);
  if (gen === generation && targetInstance.value) {
    announce.value = [
      t('summary.instanceLoaded', [targetInstance.value.name]),
      orderNotice(orderBefore),
      linkNotice(linkBefore),
    ]
      .filter(Boolean)
      .join(' ');
  }
}

const linkTextOf = (line: Line): string => linkUrlOf(line) ?? '';
const effectiveLocation = (line: Line): LocationChoice | null =>
  locationOf(line, orderLocation.value);
const locationText = (loc: LocationChoice | null) =>
  loc ? loc.path.join(t('location.pathSeparator')) : t('location.none');
function setLineLocation(line: Line, v: LocationChoice | null) {
  line.location = v;
  editingLines.delete(line.key);
}
/** Back to inheritance: the product follows the order choice again (the object still has only one parent). */
function useOrderLocation(line: Line) {
  line.location = 'inherit';
  editingLines.delete(line.key);
}
function toggleEdit(line: Line) {
  if (!editingLines.delete(line.key)) editingLines.add(line.key);
}

/** Called by the click itself: the browser only prompts inside a user gesture. */
async function allowPhotos(host: string) {
  if (!(await requestOrigin(`https://${host}`).catch(() => false))) return;
  photoHost.value = null;
  for (const line of lines.value)
    if (line.draft.photo) line.draft.photo.include = !photoErrors.has(line.key);
}

function onPhotoError(line: Line) {
  photoErrors.add(line.key);
  // Unreachable: the image that fails to load is only shown while the line has a photo.
  /* v8 ignore else -- @preserve */
  if (line.draft.photo) line.draft.photo.include = false;
}

type Dialog =
  | { kind: 'none' }
  | { kind: 'no-invoice' }
  | { kind: 'checking' }
  | { kind: 'duplicates'; groups: DuplicateGroup[]; unchecked: string[] }
  // Spec 021: confirmation of the completions; keeps the duplicate dialog to go back to it, choices intact.
  | { kind: 'completion'; groups: DuplicateGroup[]; unchecked: string[]; items: CompletionItem[] };
const dialog = ref<Dialog>({ kind: 'none' });
/** Set at the first `submit()`: the screen is replaced by the result, a second click must emit nothing. */
const submitting = ref(false);
const duplicateCheckFailed = ref(false);
const duplicateDialog = ref<InstanceType<typeof DuplicateDialog> | null>(null);

/**
 * Spec 021 (contracts/ui-completion.md §1): choice of each product of the duplicate dialog, by line key; `create` when
 * absent (FR-001). Reset at each duplicate check; kept when coming back from the confirmation (FR-006).
 */
const lineChoices = reactive(new Map<string, LineChoice>());
const choiceOf = (key: string): LineChoice => choiceIn(lineChoices, key);
/** Previews in flight: the primary button is disabled, a second click does nothing. */
const previewing = ref(false);
const addButton = ref<HTMLButtonElement | null>(null);
const noInvoiceBack = ref<HTMLButtonElement | null>(null);

const root = ref<HTMLElement | null>(null);
const isQuestion = (kind: Dialog['kind']) => kind !== 'none' && kind !== 'checking';
let formScroll = 0;
/** A question is read from its top; the form comes back where it was. */
watch(
  () => dialog.value.kind,
  async (kind, before) => {
    const content = root.value?.closest('.content');
    if (!content) return;
    // Window lower than the popup: .content no longer scrolls, the page does (App.vue).
    const scroller =
      getComputedStyle(content).overflowY === 'visible' ? document.documentElement : content;
    if (!isQuestion(before)) formScroll = scroller.scrollTop;
    await nextTick();
    if (root.value) scroller.scrollTop = isQuestion(kind) ? 0 : formScroll;
  },
);
const backButton = ref<HTMLButtonElement | null>(null);

onMounted(async () => {
  void loadCurrency();
  void loadLocations();
  void loadTags();
  void loadTemplates();
  void loadEntityTypes();
  void loadOrderSettings();
  void loadOrderLinkSettings();
  // Read at each opening (never cached); an unreadable storage gives the defaults, never a blocked popup.
  const [res, settings, tagSettings] = await Promise.all([
    props.detected ? ok(props.detected) : send({ type: 'detect/run', tabId: props.tabId }),
    loadWarrantySettings(),
    loadTagSettings(),
  ]);
  warrantySettings.value = settings;
  // Several orders: the parent shows the list instead of this screen.
  loading.value = res.ok && 'orders' in res.value;
  if (!res.ok) {
    detectError.value = res.error;
    // Manual entry: no store and no detected name, so no tag is proposed (E3).
    lines.value = [
      {
        key: 'manual',
        product: null,
        selected: true,
        draft: emptyDraft(),
        location: 'inherit',
        warrantyReason: null,
        tags: [],
        template: emptyLineTemplate(),
        orderFields: initialOrderFields(emptyDraft()),
        orderLink: true,
        identifiers: lineIdentifiersFor(null),
      },
    ];
    linesReady = true;
    applyDefault();
    return;
  }
  const found = res.value;
  if ('orders' in found) {
    emit('orders', found.orders);
    return;
  }
  const store = MERCHANT_CATALOG.find((e) => e.id === found.purchase.source);
  purchase.value = found.purchase;
  warnings.value = found.warnings;
  const products = found.purchase.products.filter((p) => p.name.value !== null);
  const lineFor = (key: string, p: DetectedProduct | null): Line => {
    const ctx = { settings: warrantySettings.value };
    const draft = draftFrom(found.purchase, p, ctx);
    return {
      key,
      product: p,
      selected: true,
      draft,
      location: 'inherit',
      warrantyReason: proposalFor(found.purchase, p, ctx).reason,
      // Evaluated once, on the detected name (E3): editing the name does not recompute them.
      tags: tagLinesFor(store?.tagName ?? null, p?.name.value ?? null, tagSettings),
      template: emptyLineTemplate(),
      orderFields: initialOrderFields(draft),
      orderLink: true,
      identifiers: lineIdentifiersFor(p),
    };
  };
  const built = products.length
    ? products.map((p) => lineFor(p.key, p))
    : [lineFor('manual', null)];
  const imageHost = PHOTO_PERMISSION_HOSTS[found.purchase.source];
  // Before `reconcileTags`: nothing may run between the tags and the lines they are set on.
  if (imageHost && !(await hasOrigin(`https://${imageHost}`))) {
    photoHost.value = imageHost;
    for (const line of built) if (line.draft.photo) line.draft.photo.include = false;
  }
  reconcileTags(built);
  lines.value = built;
  // Copied: the type of a document can be edited, the list of orders must keep the detected one (#227).
  // Generic detection (issue #184): a PDF of unknown nature is suggested unchecked; only an invoice link is checked.
  const generic = found.purchase.source === 'generic';
  documents.value = found.purchase.documents.map((doc) => ({
    doc: { ...doc },
    selected: !generic || doc.kind === 'invoice',
  }));
  linesReady = true;
  applyDefault();
  await nextTick();
  backButton.value?.focus();
});

/** A single product: a single "Location" field. Several: an order field, then one mention per product. */
const multi = computed(() => lines.value.length > 1);
const productName = (line: Line) => line.draft.name || t('summary.unnamedProduct');
/** Duration proposed by "Add a warranty": the setting, else the legal duration of the store's country. */
const manualMonths = computed(() =>
  manualWarrantyMonths(
    warrantySettings.value,
    MERCHANT_CATALOG.find((e) => e.id === purchase.value?.source)?.country ?? null,
  ),
);

const selectedLines = computed(() => lines.value.filter((l) => l.selected));
const selectedDocs = computed(() => documents.value.filter((d) => d.selected).map((d) => d.doc));
/** Spec 018 (FR-005): a product with a template needs an effective location. */
const needsLocation = (line: Line) =>
  line.selected && line.template.id !== null && effectiveLocation(line) === null;
const locationRequiredMessage = computed(() =>
  locState.value === 'unavailable'
    ? t('templates.locationRequiredUnavailable')
    : t('templates.locationRequired'),
);
const canSubmit = computed(
  () =>
    selectedLines.value.length > 0 &&
    selectedLines.value.every((l) => draftErrors(l.draft).length === 0) &&
    // Spec 018: template loaded, fields valid, location chosen (contracts/ui.md §1.6).
    selectedLines.value.every(
      (l) => !templateBlocks(l.template, mergedOf(l)) && !needsLocation(l),
    ) &&
    // Spec 019 (FR-013): an order field to create with an invalid value blocks; an empty one never does.
    selectedLines.value.every((l) => !orderOn.value || !orderFieldsBlock(rowsOf(l))) &&
    // Spec 027: an identifier over 255 bytes blocks; an empty one never does.
    selectedLines.value.every(
      (l) => tooLongKeys(l.identifiers, identifierKeysOf(l)).length === 0,
    ) &&
    dialog.value.kind === 'none',
);

function onPicked({ doc, file, replaceDetected }: PickedDocument) {
  if (replaceDetected) {
    for (const d of documents.value) if (d.doc.origin === 'detected') d.selected = false;
  }
  documents.value.push({ doc, selected: true });
  manualFiles.set(doc.id, file);
}

function removeManual(id: string) {
  documents.value = documents.value.filter((d) => d.doc.id !== id);
  manualFiles.delete(id);
}

function cancel() {
  // Cancel: nothing is sent, the detected data is forgotten.
  purchase.value = null;
  lines.value = [];
  documents.value = [];
  manualFiles.clear();
  window.close();
}

async function onAdd() {
  if (!canSubmit.value) return;
  if (selectedDocs.value.length === 0) {
    dialog.value = { kind: 'no-invoice' };
    await nextTick();
    noInvoiceBack.value?.focus();
    return;
  }
  await checkDuplicates();
}

/**
 * Spec 015: every checked product is checked, one after the other (certain duplicates and similar items). A failure,
 * total or partial, never blocks the import and stays visible (FR-013); nothing is created without a choice (FR-012).
 */
async function checkDuplicates() {
  dialog.value = { kind: 'checking' };
  duplicateCheckFailed.value = false;
  confirmError.value = null;
  lineChoices.clear();
  const groups: DuplicateGroup[] = [];
  const unchecked: string[] = [];
  for (const line of selectedLines.value) {
    let res;
    const instanceId = target.value;
    try {
      // Without an order number (manual entry, not detected): checked by close name only (FR-003). Without a target
      // instance nothing is sent and the product stays "not checked".
      res = instanceId
        ? await send({
            type: 'duplicate/check',
            instanceId,
            orderNumber: line.draft.orderNumber ?? '',
            name: line.draft.name,
          })
        : null;
    } catch {
      res = null; // unexpected rejection = not checked, never silent
    }
    // The target no longer exists (deleted meanwhile, FR-020): shown, nothing is sent.
    if (res && !res.ok && res.error === 'INSTANCE_NOT_FOUND') {
      confirmError.value = 'INSTANCE_NOT_FOUND';
      dialog.value = { kind: 'none' };
      return;
    }
    if (!res || !res.ok || res.value.incomplete) unchecked.push(productName(line));
    if (res?.ok && (res.value.matches.length || res.value.similar.length)) {
      groups.push({
        key: line.key,
        product: productName(line),
        matches: res.value.matches,
        similar: res.value.similar,
        moreSimilar: res.value.moreSimilar,
      });
    }
  }
  duplicateCheckFailed.value = unchecked.length > 0;
  if (groups.length) {
    // Stable sort: the groups with a certain duplicate first, then the others, each in summary order (US3-1).
    groups.sort((a, b) => Number(b.matches.length > 0) - Number(a.matches.length > 0));
    dialog.value = { kind: 'duplicates', groups, unchecked };
    await nextTick();
    duplicateDialog.value?.focus(); // FR-020: focus on the action without effect
    return;
  }
  await submit();
}

/** "Cancel" or "Back": the summary again, every choice intact (US1-3). */
async function closeDialog() {
  if (previewing.value) return; // spec 021: the previews in flight would reopen a dialog
  dialog.value = { kind: 'none' };
  await nextTick();
  addButton.value?.focus();
}

/** Primary button of the duplicate dialog: "Create anyway", or the preview of the completions (spec 021, FR-003). */
async function onDuplicatesPrimary() {
  if (dialog.value.kind !== 'duplicates') return;
  if (dialog.value.groups.some((g) => choiceOf(g.key).kind === 'complete'))
    await previewCompletions();
  else await submit();
}

/** "Review the changes": reads each chosen item again, then opens the confirmation (spec 021, US1-2). */
async function previewCompletions() {
  const current = dialog.value;
  if (submitting.value || previewing.value || current.kind !== 'duplicates') return;
  const instanceId = target.value;
  // Unreachable: a duplicate to complete was found on a target, and the target never goes back to none.
  /* v8 ignore if -- @preserve */
  if (!instanceId) {
    confirmError.value = 'NOT_CONFIGURED';
    dialog.value = { kind: 'none' };
    return;
  }
  previewing.value = true;
  const docs = selectedDocs.value;
  const items: CompletionItem[] = [];
  for (const line of selectedLines.value) {
    const choice = choiceOf(line.key);
    if (choice.kind !== 'complete') continue;
    const request = {
      key: line.key,
      product: productName(line),
      choice,
      base: draftOf(line, docs),
      hasTemplate: line.template.id !== null,
      hasLocation: effectiveLocation(line) !== null,
    };
    const read = (draft: ImportDraft) =>
      send({ type: 'import/complete-preview', instanceId, entityId: choice.entityId, draft });
    items.push(await previewItem(request, read)); // NOSONAR: sequential on purpose (one instance)
  }
  previewing.value = false;
  // The dialog changed meanwhile (closed, target changed): the answers are dropped, nothing is opened.
  if (dialog.value !== current) return;
  dialog.value = {
    kind: 'completion',
    groups: current.groups,
    unchecked: current.unchecked,
    items,
  };
}

/** "Back": the duplicate dialog again, every choice intact; nothing is sent (FR-006). */
async function backToDuplicates() {
  const current = dialog.value;
  if (current.kind !== 'completion') return;
  dialog.value = { kind: 'duplicates', groups: current.groups, unchecked: current.unchecked };
  await nextTick();
  duplicateDialog.value?.focus();
}

async function confirmCompletions(choices: Record<string, CompletionChoice>) {
  await submit(new Map(Object.entries(choices)));
}

/** Distinct templates (by id) of the lines, with the fingerprint known to the screen. */
function templateRefs(withTemplate: Line[]): { id: string; fingerprint: string }[] {
  const refs: { id: string; fingerprint: string }[] = [];
  for (const l of withTemplate) {
    const d = l.template.detail;
    if (d && !refs.some((r) => r.id === d.id)) refs.push({ id: d.id, fingerprint: d.fingerprint });
  }
  return refs;
}

/** Applies one re-check result to the lines concerned; returns the notice to show, if the template is gone or changed. */
function noticeFor(r: TemplateCheck, withTemplate: Line[]): string | null {
  const concerned = withTemplate.filter((l) => l.template.id === r.id);
  const name = concerned[0]?.template.detail?.name ?? templateName(r.id);
  if (r.state === 'missing') {
    for (const l of concerned) l.template = { ...l.template, state: 'error' };
    return t('templates.goneBeforeImport', [name, concerned.map(productName).join(', ')]);
  }
  if (r.state !== 'changed') return null;
  details.set(r.id, r.template);
  let changes: string[] = [];
  let newDescription = false;
  for (const l of concerned) {
    const before = l.template.detail?.description;
    const merged = mergeChangedDetail(l.template, r.template);
    l.template = merged.template;
    changes = merged.changes;
    // The description follows the template as long as the user did not change what the template set (or left empty).
    const { applied } = l.template;
    const untouched =
      l.draft.description === (applied.description ?? '') &&
      (applied.description !== null || before === '');
    if (untouched && l.draft.description !== r.template.description) {
      l.draft.description = r.template.description;
      applied.description = r.template.description || null;
      newDescription = true;
    }
  }
  if (newDescription) changes = [t('fields.description'), ...changes];
  return t('templates.changedList', [name, changes.length ? changes.join(', ') : '—']);
}

/**
 * Re-check of the chosen templates just before the import (FR-020, contracts/ui.md §1.6): deleted → the choice is
 * kept, marked in error; changed → the new detail replaces the old one, the values entered are kept, the changes are
 * listed. In both cases nothing is sent and a new confirmation is required (FR-021). `true`: every template is the same.
 */
async function checkTemplates(instanceId: string, withTemplate: Line[]): Promise<boolean> {
  const refs = templateRefs(withTemplate);
  let res;
  try {
    res = await send({ type: 'template/check', instanceId, refs });
  } catch {
    res = null;
  }
  if (!res?.ok) {
    confirmError.value = res ? res.error : 'TEMPLATES_UNAVAILABLE';
    return false;
  }
  const notices: string[] = [];
  for (const r of res.value.results) {
    const notice = noticeFor(r, withTemplate);
    if (notice) notices.push(notice);
  }
  templateNotices.value = notices;
  return notices.length === 0;
}

/** Draft of a line as the import sends it (specs 014, 018, 019: unchanged). */
function draftOf(l: Line, docs: DocumentRef[]): ImportDraft {
  const draft = buildDraft(l, {
    documents: docs,
    photoErrors,
    orderLocation: orderLocation.value,
    orderSettings: orderSettings.value,
    orderLinkOn: orderLinkOn.value,
    entityTypeFor: entityTypes.draftFor,
  });
  // The label the confirmations show; HomeBox receives the number only.
  return { ...draft, currency: shownCurrency(draft.currency, ownCurrency.value) };
}

/**
 * `completions` (spec 021): the confirmed choice of each product completed instead of created, by line key. Without
 * it, or for the other lines, the drafts are exactly those of before (FR-025).
 */
async function submit(completions?: ReadonlyMap<string, CompletionChoice>) {
  if (submitting.value) return; // a second click must not start a second import
  const instanceId = target.value;
  if (!instanceId) {
    // No target known: nothing is sent (no fallback to another instance).
    confirmError.value = 'NOT_CONFIGURED';
    dialog.value = { kind: 'none' };
    return;
  }
  // Spec 021: a completed product never uses its template; it is not checked again.
  const withTemplate = selectedLines.value.filter(
    (l) => l.template.id !== null && !completions?.has(l.key),
  );
  if (withTemplate.length) {
    dialog.value = { kind: 'checking' };
    templateNotices.value = [];
    const same = await checkTemplates(instanceId, withTemplate);
    if (!same) {
      dialog.value = { kind: 'none' };
      return;
    }
  }
  submitting.value = true;
  dialog.value = { kind: 'none' };
  const docs = selectedDocs.value;
  emit('submit', {
    instanceId,
    drafts: selectedLines.value.map((l) => {
      const draft = draftOf(l, docs);
      const choice = completions?.get(l.key);
      return choice ? completedDraft(draft, choice) : draft;
    }),
    manualFiles: docs.flatMap((d) => {
      const f = manualFiles.get(d.id);
      return f ? [f] : [];
    }),
    // Order choice alone: the service worker uses it to remember the last location (R10).
    orderLocationId: orderLocation.value?.id ?? null,
    entityTypesRead: entityTypeView.value !== null,
    duplicateCheckFailed: duplicateCheckFailed.value,
  });
}
</script>

<template>
  <section ref="root" class="summary">
    <button
      v-if="detected"
      ref="backButton"
      class="link hb-link back"
      type="button"
      :disabled="submitting || dialog.kind !== 'none'"
      @click="emit('back', target)"
    >
      {{ t('orders.back') }}
    </button>
    <!-- Locked from the duplicate check on: the confirmation concerns this target only (US3-7). -->
    <InstancePicker
      v-if="several"
      v-model="pickerModel"
      :instances="instances"
      :submitting="submitting || dialog.kind !== 'none'"
      :announce="announce"
    />
    <InstanceBadge v-else-if="targetInstance" :instance="targetInstance" />
    <p v-if="targetCollection" class="target-collection">
      {{ t('collections.summaryLine', [targetCollection]) }}
    </p>

    <p v-if="loading" class="muted" role="status">{{ t('summary.detecting') }}</p>

    <template v-else>
      <!-- A question replaces the form (issue #238): its title in view, nothing editable behind. The entries are kept.
           Inert during the checks: what is sent is what was checked. -->
      <div v-show="!isQuestion(dialog.kind)" class="form" :inert="dialog.kind === 'checking'">
        <div v-if="detectError === 'NOT_AN_ORDER_PAGE'" role="alert">
          <details class="hb-section not-order">
            <summary class="hb-section__summary">
              <span class="hb-section__label">{{ errorMessage(detectError) }}</span>
              <Icon name="chev" class="hb-section__chev" />
            </summary>
            <div class="hb-section__content">
              <p class="muted">{{ t('summary.supportedStores', [supportedStores]) }}</p>
              <p class="muted">{{ t('summary.reportHint') }}</p>
            </div>
          </details>
        </div>
        <ErrorBanner v-else-if="detectError" :code="detectError" tone="warning" />
        <ErrorBanner v-for="w in warnings" :key="w" :code="w" tone="warning" />
        <template v-if="tagState === 'unavailable'">
          <ErrorBanner code="TAGS_UNAVAILABLE" tone="warning" :instance="errorInstance" />
          <p class="muted">{{ t('tags.unavailableHelp') }}</p>
        </template>
        <!-- Spec 018: a template list that cannot be read never blocks an import without template (US5-3). -->
        <ErrorBanner
          v-if="templateState === 'unavailable'"
          :code="templateError"
          tone="warning"
          :instance="errorInstance"
        >
          <button
            class="hb-btn hb-btn--secondary"
            type="button"
            :disabled="submitting || dialog.kind !== 'none'"
            @click="loadTemplates"
          >
            {{ t('templates.retry') }}
          </button>
        </ErrorBanner>
        <output v-if="defaultTpl.state === 'unavailable'" class="muted">{{
          t('templates.defaultNotApplied')
        }}</output>
        <output v-if="defaultTpl.state === 'missing'" class="muted">{{
          t('templates.defaultMissing')
        }}</output>
        <p class="visually-hidden" aria-live="polite">{{ templateAnnounce }}</p>
        <p v-if="detectError" class="muted">{{ t('summary.manualHint') }}</p>
        <p v-if="purchase?.source === 'generic'" class="muted generic-hint">
          {{ t('summary.genericHint') }}
        </p>

        <OrderLocationField
          v-if="multi"
          v-model="orderModel"
          :state="locState"
          :error="locError"
          :options="locations"
          :multi="true"
          :instance="errorInstance"
          :invalid="lines.some((l) => l.location === 'inherit' && needsLocation(l))"
        />

        <h2 v-if="purchase && multi" class="section-title">{{ t('summary.detectedProducts') }}</h2>
        <div v-for="line in lines" :key="line.key" class="line">
          <label v-if="lines.length > 1" class="pick">
            <input v-model="line.selected" type="checkbox" />
            <span>{{ line.draft.name || t('summary.unnamedProduct') }}</span>
          </label>
          <div v-if="line.selected && line.draft.photo" class="photo">
            <img
              :src="line.draft.photo.url"
              alt=""
              referrerpolicy="no-referrer"
              width="64"
              height="64"
              @error="onPhotoError(line)"
            />
            <div>
              <label class="pick">
                <input
                  v-model="line.draft.photo.include"
                  type="checkbox"
                  :disabled="photoErrors.has(line.key) || photoHost !== null"
                />
                <span>{{ t('summary.photoInclude') }}</span>
              </label>
              <p v-if="photoErrors.has(line.key)" class="muted" role="status">
                {{ t('summary.photoLoadFailed') }}
              </p>
              <template v-else-if="photoHost">
                <p class="muted">{{ t('summary.photoPermission', [photoHost]) }}</p>
                <button
                  type="button"
                  class="hb-btn hb-btn--secondary"
                  @click="allowPhotos(photoHost)"
                >
                  {{ t('summary.photoAllow') }}
                </button>
              </template>
            </div>
          </div>
          <p v-else-if="line.selected && line.product" class="photo muted">
            {{ t('summary.photoNone') }}
          </p>
          <FieldEditor
            v-if="line.selected"
            v-model="line.draft"
            :own-currency="ownCurrency"
            :missing="missingFields(purchase, line.product)"
            :suggested="suggestedFields(purchase, line.product)"
          />
          <EntityTypePicker
            v-if="line.selected && entityTypeView"
            :options="entityTypeView.types"
            :model-value="entityTypes.selectedFor(line.key)"
            :default-id="entityTypeView.defaultId"
            :product-name="productName(line)"
            :disabled="submitting || dialog.kind !== 'none'"
            @update:model-value="entityTypes.choose(line.key, $event)"
          />
          <template v-if="line.selected && templateState === 'ready'">
            <TemplatePicker
              :options="templateOptions"
              :model-value="line.template.id"
              :product-name="productName(line)"
              :disabled="submitting || dialog.kind !== 'none'"
              @update:model-value="chooseTemplate(line, $event)"
            />
            <output v-if="line.template.state === 'loading'" class="muted">{{
              t('templates.loading')
            }}</output>
            <ErrorBanner v-if="line.template.state === 'error'" code="TEMPLATE_NOT_FOUND" />
            <TemplateSection
              v-if="line.template.state === 'ready'"
              v-model="line.template"
              :product-name="productName(line)"
              :merged-names="mergedOf(line)"
            />
          </template>
          <IdentifiersSection
            v-if="line.selected"
            v-model="line.identifiers"
            :keys="identifierKeysOf(line)"
            :id-prefix="`${uid}-${line.key}`"
          />
          <OrderFieldsSection
            v-if="line.selected && orderOn"
            v-model="line.orderFields"
            :rows="rowsOf(line)"
            :id-prefix="`${uid}-${line.key}-orderfields`"
          />
          <OrderLinkField
            v-if="line.selected && orderLinkOn && linkTextOf(line)"
            v-model="line.orderLink"
            :url="linkTextOf(line)"
            :id-prefix="`${uid}-${line.key}`"
          />
          <ErrorBanner
            v-if="line.selected && loadFailed.has(line.key)"
            :code="loadFailed.get(line.key)!.code"
            tone="warning"
          >
            <p class="failed-name">
              {{ t('templates.loadFailed', [loadFailed.get(line.key)!.name]) }}
            </p>
            <button
              class="hb-btn hb-btn--secondary"
              type="button"
              :disabled="submitting || dialog.kind !== 'none'"
              @click="chooseTemplate(line, loadFailed.get(line.key)!.id)"
            >
              {{ t('templates.retry') }}
            </button>
          </ErrorBanner>
          <p v-if="multi && needsLocation(line)" class="required" role="alert">
            {{ locationRequiredMessage }}
          </p>
          <WarrantyField
            v-if="line.selected"
            v-model="line.draft.warranty"
            :reason="line.warrantyReason"
            :purchase-date="line.draft.purchaseDate"
            :multi="multi"
            :product-name="productName(line)"
            :manual-months="manualMonths"
          />
          <TagPicker
            v-if="line.selected"
            v-model:lines="line.tags"
            :options="tagOptions"
            :state="tagState"
            :product-name="productName(line)"
          />
          <div
            v-if="multi && line.selected && locState === 'ready' && locations.length > 0"
            class="product-location"
          >
            <template v-if="line.location === 'inherit'">
              <span class="muted">{{
                effectiveLocation(line)
                  ? t('location.inherited', [effectiveLocation(line)!.path.at(-1) ?? ''])
                  : t('location.none')
              }}</span>
            </template>
            <template v-else>
              <span class="muted">{{ t('location.productLabel') }} :</span>
              <strong>{{ locationText(line.location) }}</strong>
              <button
                class="link hb-link"
                type="button"
                :aria-label="t('location.useOrderFor', [productName(line)])"
                @click="useOrderLocation(line)"
              >
                {{ t('location.useOrder') }}
              </button>
            </template>
            <button
              class="link hb-link"
              type="button"
              :aria-label="t('location.editFor', [productName(line)])"
              :aria-expanded="editingLines.has(line.key) ? 'true' : 'false'"
              @click="toggleEdit(line)"
            >
              {{ t('location.edit') }}
            </button>
            <LocationPicker
              v-if="editingLines.has(line.key)"
              class="line-location"
              :model-value="effectiveLocation(line)"
              :options="locations"
              :label="t('location.productLabelFor', [productName(line)])"
              @update:model-value="setLineLocation(line, $event)"
            />
          </div>
        </div>

        <OrderLocationField
          v-if="!multi"
          v-model="orderModel"
          :state="locState"
          :error="locError"
          :options="locations"
          :multi="false"
          :instance="errorInstance"
          :required-message="
            lines[0] && needsLocation(lines[0]) ? locationRequiredMessage : undefined
          "
        />

        <details class="hb-section" :open="documents.length > 0">
          <summary class="hb-section__summary">
            <span class="hb-section__label">{{ t('summary.documentsTitle') }}</span>
            <Icon name="chev" class="hb-section__chev" />
          </summary>
          <div class="hb-section__content">
            <ul class="docs">
              <li v-for="d in documents" :key="d.doc.id">
                <label class="pick">
                  <input v-model="d.selected" type="checkbox" />
                  <span>
                    {{ d.doc.label }}
                    <small class="muted">
                      {{
                        d.doc.origin === 'detected'
                          ? t('summary.originDetected')
                          : t('summary.originLocal')
                      }}
                      {{ formatSize(d.doc.size) }}
                    </small>
                  </span>
                </label>
                <button
                  v-if="d.doc.origin === 'manual'"
                  class="link hb-link"
                  type="button"
                  @click="removeManual(d.doc.id)"
                >
                  {{ t('summary.remove') }}
                </button>
                <div class="kind-row">
                  <label :for="`${uid}-kind-${d.doc.id}`" class="kind-label">{{
                    t('documents.kindShort')
                  }}</label>
                  <select
                    :id="`${uid}-kind-${d.doc.id}`"
                    v-model="d.doc.kind"
                    class="kind hb-input"
                    :aria-label="t('documents.kindFor', [d.doc.label])"
                  >
                    <option v-for="k in DOCUMENT_KIND_OPTIONS" :key="k" :value="k">
                      {{ t(DOCUMENT_KIND_KEYS[k].label) }}
                    </option>
                  </select>
                </div>
              </li>
              <li v-if="documents.length === 0" class="muted">{{ t('summary.noDocuments') }}</li>
            </ul>
            <DocumentPicker
              :allow-replace="documents.some((d) => d.doc.origin === 'detected')"
              @add="onPicked"
            />
          </div>
        </details>
      </div>

      <div
        v-if="dialog.kind === 'no-invoice'"
        class="dialog hb-card"
        role="alertdialog"
        aria-labelledby="noinv"
        @keydown.esc.prevent.stop="closeDialog"
      >
        <p id="noinv">{{ t('summary.noInvoicePrompt') }}</p>
        <div class="actions">
          <button class="primary hb-btn" type="button" @click="checkDuplicates">
            {{ t('summary.createAnyway') }}
          </button>
          <button
            ref="noInvoiceBack"
            class="hb-btn hb-btn--secondary"
            type="button"
            @click="closeDialog"
          >
            {{ t('summary.back') }}
          </button>
        </div>
      </div>

      <DuplicateDialog
        v-if="dialog.kind === 'duplicates'"
        ref="duplicateDialog"
        :groups="dialog.groups"
        :unchecked="dialog.unchecked"
        :choices="lineChoices"
        :previewing="previewing"
        :submitting="submitting"
        :id-prefix="uid"
        @choose="(key, choice) => lineChoices.set(key, choice)"
        @cancel="closeDialog"
        @primary="onDuplicatesPrimary"
      />
      <CompletionDialog
        v-if="dialog.kind === 'completion'"
        :items="dialog.items"
        :instance-name="errorInstance"
        :busy="submitting"
        @back="backToDuplicates"
        @confirm="confirmCompletions"
      />
      <ErrorBanner v-if="duplicateCheckFailed" code="DUPLICATE_CHECK_FAILED" tone="warning" />
      <p v-for="(notice, i) in templateNotices" :key="i" class="required" role="alert">
        {{ notice }}
      </p>
      <ErrorBanner v-if="confirmError" :code="confirmError" :instance="errorInstance" />

      <div v-show="!isQuestion(dialog.kind)" class="actions footer">
        <button
          ref="addButton"
          class="primary hb-btn hb-btn--lg"
          type="button"
          :disabled="!canSubmit"
          @click="onAdd"
        >
          {{ dialog.kind === 'checking' ? t('summary.checking') : t('summary.add') }}
        </button>
        <button class="hb-btn hb-btn--secondary hb-btn--lg" type="button" @click="cancel">
          {{ t('summary.cancel') }}
        </button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.summary {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.form {
  display: contents;
}
.line {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
/* Where one product of the order ends and the next starts (issue #266). The padding answers the gap above the line. */
.line + .line {
  border-top: 1px solid var(--color-border);
  padding-top: 12px;
}
/* The global label rule (theme.css) must not add a top margin to the mockup labels. */
.summary :deep(.hb-field__label),
.summary :deep(.hb-switch__text) {
  margin-top: 0;
}
.summary :deep(.hb-section),
.summary :deep(.hb-card) {
  margin: 0;
}
.summary :deep(.hb-section + .hb-section) {
  margin: 0;
}
.target-collection {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  margin: -8px 0 0;
  padding: 0 16px;
  overflow-wrap: anywhere;
}
.line :deep(.editor) {
  margin: 0;
}
.muted {
  color: var(--color-text-muted);
  margin: 0;
}
output.muted {
  display: block;
}
.not-order .hb-section__label {
  font-weight: 600;
}
.product-location {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}
.product-location .line-location {
  flex-basis: 100%;
}
.pick {
  display: flex;
  align-items: center;
  min-height: 24px;
  gap: 8px;
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-md);
}
.pick input {
  width: auto;
}
.photo {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
}
.photo img {
  width: 64px;
  height: 64px;
  object-fit: contain;
}
.photo p {
  margin: 0;
  font-size: 12px;
}
.docs {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.docs li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
}
.kind-row {
  flex-basis: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding-left: 22px;
}
.kind-label {
  margin: 0;
  font-size: 12px;
  color: var(--color-text-muted);
}
.kind {
  width: auto;
  max-width: 100%;
}
.link {
  border: none;
  margin-left: 0;
  color: var(--color-accent-text);
}
.back {
  align-self: flex-start;
}
.dialog {
  border-color: var(--color-accent);
  padding: 16px;
  gap: 12px;
  margin: 0;
}
.dialog p {
  margin: 0;
}
.actions {
  display: flex;
  gap: 8px;
}
.dialog .actions .hb-btn {
  flex: 1;
}
/* Pinned to the bottom of the scroll area (App.vue owns .content): it stays visible while the form scrolls. */
.footer {
  position: sticky;
  bottom: var(
    --sticky-bottom,
    -16px
  ); /* flush with the bottom edge of .content, past its 16px padding */
  z-index: 1;
  margin: 0 -16px -16px;
  padding: 12px 16px;
  background: var(--color-bg);
  border-top: 1px solid var(--color-border);
}
.footer .hb-btn {
  flex: 1;
}
.footer .primary {
  flex: 2;
}
.required {
  margin: 0;
  color: var(--color-danger);
  font-size: 13px;
}
.failed-name {
  flex-basis: 100%;
  margin: 0;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
