<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { ErrorCode } from '@/shared/errors';
import { send } from '@/shared/messages';
import type {
  DocumentRef,
  InstanceView,
  LocationChoice,
  LocationOption,
  ManualFile,
  PendingImport,
} from '@/shared/types';
import DocumentPicker from '@/ui/components/DocumentPicker.vue';
import ErrorBanner from '@/ui/components/ErrorBanner.vue';
import LocationPicker from '@/ui/components/LocationPicker.vue';
import { DOCUMENT_KIND_KEYS } from '@/ui/document-kind-keys';
import { t } from '@/ui/i18n';
import type { PickedDocument } from '@/ui/read-pdf';

/**
 * `instance`: the instance of the import (spec 016), resolved by the caller from `pending.instanceId` (the single
 * instance for a state written before `instanceId` existed; null when unknown: no link, no location list).
 * `named`: several instances are configured; the resume is titled with the name of its instance and its errors are
 * prefixed with it (US6-3). A resume never offers another instance.
 */
const props = withDefaults(
  defineProps<{ pending: PendingImport; instance: InstanceView | null; named?: boolean }>(),
  {
    named: false,
  },
);
const emit = defineEmits<{ updated: [pending: PendingImport]; abandoned: [id: string] }>();
/** Name prefixing the errors with several instances; none with a single one (same rendering as before). */
const errorPrefix = computed(() => (props.named ? props.instance?.name : undefined));

const busy = ref(false);
const error = ref<ErrorCode | null>(null);
const files = ref(new Map<string, ManualFile>());
/** Resume refused for a probable duplicate: a new attempt would give the same refusal, so it is no longer offered. */
const duplicateBlocked = ref(false);

/** Location disappeared (FR-018): no object was created, a new choice or an import without location is offered. */
const locationGone = computed(
  () => props.pending.error === 'LOCATION_NOT_FOUND' && !props.pending.entityId,
);
const locations = ref<LocationOption[]>([]);
const locationsError = ref<ErrorCode | null>(null);
const newLocation = ref<LocationChoice | null>(null);

async function loadLocations() {
  locationsError.value = null;
  // The locations of the instance of origin of the import (FR-018), never the one proposed in the summary.
  const instanceId = props.pending.instanceId ?? props.instance?.id;
  if (!instanceId) {
    locationsError.value = 'NOT_CONFIGURED';
    return;
  }
  try {
    const res = await send({ type: 'location/list', instanceId });
    if (res.ok && Array.isArray(res.value?.locations)) locations.value = res.value.locations;
    else locationsError.value = res.ok ? 'LOCATIONS_UNAVAILABLE' : res.error;
  } catch {
    locationsError.value = 'LOCATIONS_UNAVAILABLE';
  }
}
// On every new LOCATION_NOT_FOUND (new import state received), not only the first time.
watch(
  () => (locationGone.value ? props.pending : null),
  (current) => {
    if (!current) return;
    newLocation.value = null;
    void loadLocations();
  },
  { immediate: true },
);

/** Spec 023: the chosen item type disappeared and nothing was created: a retry would fail again, only abandon is offered. */
const typeGone = computed(
  () => props.pending.error === 'ENTITY_TYPE_NOT_FOUND' && !props.pending.entityId,
);

/** Spec 021: a completion of an existing item (never "created"); `itemGone`: the item was deleted, only abandon. */
const completion = computed(() => props.pending.draft.complete ?? null);
const itemGone = computed(
  () => completion.value !== null && props.pending.error === 'ITEM_NOT_FOUND',
);
const link = computed(() =>
  props.pending.entityId && props.instance
    ? `${props.instance.baseUrl}/item/${props.pending.entityId}`
    : null,
);
const failedDocs = computed(() =>
  props.pending.draft.documents.filter((d) => props.pending.steps.attachments[d.id] !== 'done'),
);
/** Local files to reselect: their bytes are never kept (R11). */
const manualToReselect = computed(() =>
  failedDocs.value.filter((d) => d.origin === 'manual' && !files.value.has(d.id)),
);
/** Photo still to do: `pending` (interrupted resume), `sending` (unknown outcome) or `failed`. */
const photoRemaining = computed(() =>
  ['pending', 'sending', 'failed'].includes(props.pending.steps.photo ?? 'not_requested'),
);
/** Photo error, displayed separately unless it is already the main error. */
const photoError = computed(() =>
  props.pending.photoError !== props.pending.error ? props.pending.photoError : null,
);
/** Spec 019: the order fields are the only step left (no other field, tag, document or photo to redo). */
const onlyOrderFieldsRemain = computed(() => {
  const { steps } = props.pending;
  const otherFieldStep =
    steps.tags === 'failed' || steps.templateFields === 'failed' || steps.orderLink === 'failed';
  return (
    steps.orderFields === 'failed' &&
    !otherFieldStep &&
    failedDocs.value.length === 0 &&
    !photoRemaining.value
  );
});
/** Spec 025: the order page link is the only step left (no field, tag, document or photo to redo). */
const onlyOrderLinkRemains = computed(() => {
  const { steps } = props.pending;
  const otherStep =
    steps.tags === 'failed' || steps.templateFields === 'failed' || steps.orderFields === 'failed';
  return (
    steps.orderLink === 'failed' &&
    !otherStep &&
    failedDocs.value.length === 0 &&
    !photoRemaining.value
  );
});
const retryLabel = computed(() => {
  if (!props.pending.entityId) return t('recovery.retryImport');
  const updateRemaining = props.pending.steps.update !== 'done';
  const docsRemaining = failedDocs.value.length > 0;
  if (photoRemaining.value && !updateRemaining && !docsRemaining) return t('recovery.retryPhoto');
  if (docsRemaining && !updateRemaining && !photoRemaining.value) return t('recovery.retryInvoice');
  if (!updateRemaining && onlyOrderFieldsRemain.value) return t('recovery.retryOrderFields');
  if (!updateRemaining && onlyOrderLinkRemains.value) return t('recovery.retryOrderLink');
  return t('recovery.retry');
});

const STEP_LABELS = {
  pending: 'result.stepPending',
  done: 'result.stepDone',
  failed: 'result.stepFailed',
} as const;
const kindKeys = (d: DocumentRef) =>
  DOCUMENT_KIND_KEYS[d.kind] ?? DOCUMENT_KIND_KEYS.order_document;
const stepOf = (d: DocumentRef) => props.pending.steps.attachments[d.id] ?? 'pending';
/** Documents attached as a plain attachment after a 422 (the user is always told, never silent). */
const fallbackNotes = computed(() =>
  (props.pending.attachmentFallbacks ?? []).flatMap((id) => {
    const d = props.pending.draft.documents.find((x) => x.id === id);
    return d ? [t('documents.storedAsAttachment', [d.label, t(kindKeys(d).label)])] : [];
  }),
);

function onPicked({ doc, file }: PickedDocument) {
  files.value.set(doc.id, file);
}

/** `location` absent: choice unchanged; `null`: no location; otherwise a new choice. */
async function retry(location?: LocationChoice | null) {
  busy.value = true;
  error.value = null;
  try {
    const res = await send({
      type: 'import/retry',
      pendingId: props.pending.id,
      manualFiles: [...files.value.values()],
      ...(location === undefined ? {} : { location }),
    });
    newLocation.value = null;
    if (res.ok) emit('updated', res.value);
    else {
      error.value = res.error;
      duplicateBlocked.value = res.error === 'DUPLICATE_SUSPECTED';
    }
  } finally {
    busy.value = false;
  }
}

async function abandon() {
  await send({ type: 'import/abandon', pendingId: props.pending.id });
  emit('abandoned', props.pending.id);
}
</script>

<template>
  <div class="recovery hb-banner hb-banner--error">
    <p v-if="named && instance" class="recovery-instance">
      {{ t('recovery.instance', [instance.name]) }}
    </p>
    <p v-if="completion && itemGone">{{ t('completion.recoveryGone', [completion.itemName]) }}</p>
    <p v-else-if="completion">
      {{ t('completion.recoveryPartial', [completion.itemName]) }}
      <a v-if="link" :href="link" target="_blank" rel="noopener">{{ t('recovery.openLink') }}</a>
    </p>
    <!-- prettier-ignore -->
    <p v-else-if="pending.entityId">
      {{ t('recovery.objectPrefix') }} <strong>{{ pending.draft.name }}</strong>
      {{ t('recovery.created') }}
      <a v-if="link" :href="link" target="_blank" rel="noopener">{{ t('recovery.openLink') }}</a
      >{{ t('recovery.incomplete') }}
    </p>
    <p v-else>
      {{ t('recovery.objectPrefix') }} <strong>{{ pending.draft.name }}</strong>
      {{
        pending.createUncertain || (pending.orphaned && pending.createAttempted)
          ? t('recovery.maybeCreated')
          : t('recovery.notCreated')
      }}
    </p>

    <p v-if="pending.orphaned" class="muted">{{ t('recovery.interrupted') }}</p>
    <ErrorBanner
      v-if="pending.error"
      :code="pending.error"
      :instance="errorPrefix"
      :completion="completion !== null"
    />
    <ErrorBanner
      v-if="photoError"
      :code="photoError"
      :instance="errorPrefix"
      :completion="completion !== null"
    />
    <ErrorBanner
      v-if="error"
      :code="error"
      :instance="errorPrefix"
      :completion="completion !== null"
    />
    <p v-if="duplicateBlocked" class="muted">{{ t('recovery.duplicateHint') }}</p>

    <ul v-if="pending.draft.documents.length" class="docs" role="status" aria-live="polite">
      <li v-for="d in pending.draft.documents" :key="d.id">
        {{ t('result.stepDocument', [d.label, t(kindKeys(d).label), t(STEP_LABELS[stepOf(d)])]) }}
        <span v-if="stepOf(d) === 'failed'" class="doc-failed">{{
          t(kindKeys(d).sendFailed)
        }}</span>
      </li>
    </ul>
    <p v-for="note in fallbackNotes" :key="note" class="muted">{{ note }}</p>

    <div v-for="d in manualToReselect" :key="d.id" class="reselect">
      <p class="muted">{{ t('recovery.reselect', [d.label]) }}</p>
      <DocumentPicker :fixed-doc-id="d.id" @add="onPicked" />
    </div>

    <template v-if="locationGone">
      <LocationPicker
        v-if="locations.length > 0"
        v-model="newLocation"
        :options="locations"
        :label="t('location.productLabel')"
      />
      <ErrorBanner
        v-else-if="locationsError"
        :code="locationsError"
        tone="warning"
        :instance="errorPrefix"
      />
    </template>

    <div class="actions">
      <button
        v-if="!duplicateBlocked && !itemGone && !typeGone"
        class="primary hb-btn"
        type="button"
        :disabled="busy || manualToReselect.length > 0 || (locationGone && !newLocation)"
        @click="retry(locationGone ? newLocation : undefined)"
      >
        {{ busy ? t('recovery.retrying') : retryLabel }}
      </button>
      <!-- Spec 018 (FR-005): never « without location » for a product with a template. -->
      <button
        v-if="locationGone && !duplicateBlocked && !pending.draft.template"
        class="hb-btn hb-btn--secondary"
        type="button"
        :disabled="busy"
        @click="retry(null)"
      >
        {{ t('recovery.retryWithoutLocation') }}
      </button>
      <button class="hb-btn hb-btn--secondary" type="button" :disabled="busy" @click="abandon">
        {{ t('recovery.abandon') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.recovery {
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  padding: 12px 14px;
  margin: 8px 0;
  border-left: 3px solid var(--color-danger);
}
.recovery-instance {
  font-weight: 600;
}
.recovery p {
  margin: 0;
}
.muted {
  color: var(--color-text-muted);
  font-size: 12px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.docs {
  margin: 0;
  padding-left: 18px;
  font-size: 12px;
  color: var(--color-text-muted);
}
.doc-failed {
  display: block;
  color: var(--color-danger);
  font-weight: 600;
}
</style>
