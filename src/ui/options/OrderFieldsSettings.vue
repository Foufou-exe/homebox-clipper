<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, useId, watch } from 'vue';
import type { ErrorCode } from '@/shared/errors';
import { send } from '@/shared/messages';
import {
  DEFAULT_ORDER_FIELD_SETTINGS,
  EXAMPLE_ORDER_FIELD_NAMES,
  ORDER_FIELD_ROLES,
  caseVariantOf,
  fieldNameError,
  isOrderFieldSettings,
  type FieldNameError,
  type OrderFieldRole,
  type OrderFieldSettings,
} from '@/shared/order-fields';
import type { InstanceView } from '@/shared/types';
import ErrorBanner from '@/ui/components/ErrorBanner.vue';
import FieldNameCombobox from '@/ui/components/FieldNameCombobox.vue';
import { t } from '@/ui/i18n';

/*
 * Order fields as HomeBox custom fields, setting of one instance (spec 019, FR-001 to FR-008, contracts/ui.md §1.1).
 * The option and the names hold no secret: readable and writable while locked (`order-fields/get|set`, no network).
 * Only the suggestions need the extension unlocked: the names (never the values) of THIS instance, read at the first
 * focus, kept in memory while the page is open, forgotten when locked, never stored. Nothing is logged.
 */
const props = defineProps<{ instance: InstanceView; locked: boolean }>();

const uid = useId();
const root = ref<HTMLElement | null>(null);
const boxId = `${uid}-enabled`;
const helpId = `${uid}-help`;
const errorId = (role: OrderFieldRole) => `${uid}-${role}-err`;
const failureId = `${uid}-suggestions-err`;
const LABEL_KEYS = {
  orderNumber: 'orderFields.nameOrderNumber',
  merchant: 'orderFields.nameMerchant',
  orderUrl: 'orderFields.nameOrderUrl',
} as const;
const ERROR_KEYS = {
  tooLong: 'orderFields.errors.tooLong',
  duplicate: 'orderFields.errors.duplicate',
  forbiddenChar: 'orderFields.errors.forbiddenChar',
} as const;
const byRole = <T,>(value: T): Record<OrderFieldRole, T> => ({
  orderNumber: value,
  merchant: value,
  orderUrl: value,
});

const enabled = ref(false);
/** Names in the inputs; those read (empty at first use, with an example as placeholder) until the user changes them. */
const names = reactive<Record<OrderFieldRole, string>>({ ...DEFAULT_ORDER_FIELD_SETTINGS.names });
/** An empty name is not an error: this field is not created. */
const nameErrors = reactive(byRole<Exclude<FieldNameError, 'empty'> | null>(null));
/** Existing name differing only by case (FR-005), shown after leaving the input. */
const caseHints = reactive(byRole<string | null>(null));
const error = ref<ErrorCode | null>(null);
const busy = ref(false);
const announce = ref('');

/** Suggestions (FR-004): memory of this page only (FR-034). */
const suggestions = ref<string[]>([]);
const suggestionState = ref<'idle' | 'loading' | 'ready' | 'error'>('idle');
const suggestionError = ref<ErrorCode>('FIELD_NAMES_UNAVAILABLE');
/** Input under which a failure of the suggestions is shown. */
const suggestionRole = ref<OrderFieldRole>('orderNumber');
const comboState = computed(() => (props.locked ? 'locked' : suggestionState.value));
const hasNameError = computed(() => ORDER_FIELD_ROLES.some((r) => nameErrors[r] !== null));

/** Settings as stored, apart from the names being typed and a switch being saved. */
let stored: OrderFieldSettings = DEFAULT_ORDER_FIELD_SETTINGS;
let queue: Promise<unknown> = Promise.resolve();
let pending = 0;
/** The last save of the names was refused: a switch must not hide it, only a new save of the names does. */
let namesRefused = false;

function apply(s: OrderFieldSettings) {
  stored = s;
  // A change made meanwhile stays shown while it waits for its write.
  if (pending === 0) enabled.value = s.enabled;
  Object.assign(names, s.names);
}

async function load() {
  try {
    const res = await send({ type: 'order-fields/get', instanceId: props.instance.id });
    if (res?.ok && isOrderFieldSettings(res.value?.settings)) {
      apply(res.value.settings);
      return;
    }
    if (res && !res.ok) error.value = res.error;
  } catch {
    // the default stays shown
  }
}

async function loadSuggestions() {
  suggestionState.value = 'loading';
  try {
    const res = await send({ type: 'order-fields/names', instanceId: props.instance.id });
    if (props.locked) return;
    if (res?.ok && Array.isArray(res.value?.names)) {
      suggestions.value = res.value.names.filter((n): n is string => typeof n === 'string');
      suggestionState.value = 'ready';
      return;
    }
    suggestionError.value = res && !res.ok ? res.error : 'FIELD_NAMES_UNAVAILABLE';
    suggestionState.value = 'error';
  } catch {
    suggestionError.value = 'FIELD_NAMES_UNAVAILABLE';
    suggestionState.value = 'error';
  }
}

/** First focus of one of the three inputs, unlocked only: one read shared by the three inputs. */
function onFocus(role: OrderFieldRole) {
  suggestionRole.value = role;
  if (!props.locked && suggestionState.value === 'idle') void loadSuggestions();
}

function onInput(role: OrderFieldRole, value: string) {
  names[role] = value;
  nameErrors[role] = null;
  caseHints[role] = null;
}

function onBlur(role: OrderFieldRole) {
  caseHints[role] =
    suggestionState.value === 'ready' ? caseVariantOf(names[role], suggestions.value) : null;
}

function useExisting(role: OrderFieldRole) {
  const existing = caseHints[role];
  if (existing !== null) onInput(role, existing);
}

function useExampleNames() {
  for (const role of ORDER_FIELD_ROLES) onInput(role, EXAMPLE_ORDER_FIELD_NAMES[role]);
}

const describedBy = (role: OrderFieldRole) =>
  [
    nameErrors[role] ? errorId(role) : null,
    suggestionState.value === 'error' && !props.locked && suggestionRole.value === role
      ? failureId
      : null,
  ]
    .filter(Boolean)
    .join(' ') || undefined;

/** FR-003: every name checked against the two others of this instance; `true` if all are valid. */
function validate(): boolean {
  for (const role of ORDER_FIELD_ROLES) {
    const others = ORDER_FIELD_ROLES.filter((r) => r !== role).map((r) => names[r]);
    const found = fieldNameError(names[role], others);
    nameErrors[role] = found === 'empty' ? null : found;
  }
  return !hasNameError.value;
}

async function focusFirstError() {
  await nextTick();
  root.value?.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus();
}

/** Sends the settings; `null` when refused (the error is shown). */
async function post(change: Partial<OrderFieldSettings>): Promise<OrderFieldSettings | null> {
  const settings = { ...stored, ...change };
  const refused = (code: ErrorCode) => {
    error.value = code;
    if (change.names) namesRefused = true;
    return null;
  };
  announce.value = '';
  try {
    const res = await send({
      type: 'order-fields/set',
      instanceId: props.instance.id,
      settings,
    });
    if (!res?.ok) return refused(res ? res.error : 'BAD_MESSAGE');
    if (!namesRefused) {
      error.value = null;
      announce.value = t('orderFields.saved');
    }
    stored = isOrderFieldSettings(res.value?.settings) ? res.value.settings : settings;
    return stored;
  } catch {
    return refused('BAD_MESSAGE');
  }
}

/** One write at a time, each on top of what the previous one stored; after the last one the switch shows what is stored. */
function write(change: Partial<OrderFieldSettings>): Promise<OrderFieldSettings | null> {
  announce.value = '';
  if (!namesRefused) error.value = null;
  pending++;
  const run = queue
    .then(() => post(change))
    .finally(() => {
      if (--pending === 0) enabled.value = stored.enabled;
    });
  queue = run;
  return run;
}

/** The switch is saved at once, with the stored names: those being typed wait for their own button. */
function onEnabled(event: Event) {
  enabled.value = (event.target as HTMLInputElement).checked;
  void write({ enabled: enabled.value });
}

async function saveNames() {
  announce.value = '';
  error.value = null;
  namesRefused = false;
  if (!validate()) {
    await focusFirstError();
    return;
  }
  busy.value = true;
  const trimmed = byRole('');
  for (const role of ORDER_FIELD_ROLES) trimmed[role] = names[role].trim();
  const written = await write({ names: trimmed });
  if (written) Object.assign(names, written.names);
  busy.value = false;
}

// A change made before the first read ends waits for it: it must not write empty names over the stored ones.
onMounted(() => {
  queue = load();
});
// Locking forgets the suggestions: they are read again, unlocked, at the next focus.
watch(
  () => props.locked,
  (locked) => {
    if (!locked) return;
    suggestions.value = [];
    suggestionState.value = 'idle';
    for (const role of ORDER_FIELD_ROLES) caseHints[role] = null;
  },
);
</script>

<template>
  <div ref="root" class="order-fields-settings">
    <div class="check hb-switch">
      <input
        :id="boxId"
        :checked="enabled"
        class="hb-switch__input"
        type="checkbox"
        role="switch"
        :aria-describedby="helpId"
        @change="onEnabled"
      />
      <div class="hb-switch__text">
        <label class="hb-switch__label" :for="boxId">{{ t('orderFields.optionLabel') }}</label>
        <p :id="helpId" class="muted help hb-switch__desc">{{ t('orderFields.optionHelp') }}</p>
      </div>
    </div>
    <ErrorBanner v-if="error" :code="error" :instance="instance.name" />
    <div v-if="enabled" class="names">
      <p class="muted help">{{ t('orderFields.namesHelp') }}</p>
      <p v-if="locked" class="muted help">{{ t('orderFields.unlockForSuggestions') }}</p>
      <div v-for="role in ORDER_FIELD_ROLES" :key="role" class="name">
        <FieldNameCombobox
          :model-value="names[role]"
          :label="t(LABEL_KEYS[role])"
          :placeholder="t('orderFields.nameExample', [EXAMPLE_ORDER_FIELD_NAMES[role]])"
          :options="suggestions"
          :state="comboState"
          :invalid="nameErrors[role] !== null"
          :described-by="describedBy(role)"
          @update:model-value="onInput(role, $event)"
          @focus="onFocus(role)"
          @blur="onBlur(role)"
        />
        <p v-if="nameErrors[role]" :id="errorId(role)" class="error" role="alert">
          {{ t(ERROR_KEYS[nameErrors[role]!]) }}
        </p>
        <div
          v-if="suggestionState === 'error' && !locked && suggestionRole === role"
          class="failure"
        >
          <p :id="failureId" class="error">{{ t(`error.${suggestionError}`) }}</p>
          <button class="hb-btn hb-btn--secondary" type="button" @click="loadSuggestions">
            {{ t('orderFields.retry') }}
          </button>
        </div>
        <template v-if="caseHints[role]">
          <output class="case-hint">{{ t('orderFields.caseWarning', [caseHints[role]!]) }}</output>
          <button class="hb-btn hb-btn--secondary" type="button" @click="useExisting(role)">
            {{ t('orderFields.useExisting', [caseHints[role]!]) }}
          </button>
        </template>
      </div>
      <button type="button" class="link hb-btn hb-btn--ghost" @click="useExampleNames">
        {{ t('orderFields.useExamples') }}
      </button>
      <button class="hb-btn hb-btn--secondary" type="button" :disabled="busy" @click="saveNames">
        {{ t('orderFields.save') }}
      </button>
    </div>
    <output class="announce">{{ announce }}</output>
  </div>
</template>

<style scoped>
.order-fields-settings {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  border-top: 1px solid var(--color-border);
  padding-top: 20px;
}
.check,
.names {
  align-self: stretch;
}
.hb-switch__label {
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-md);
  cursor: pointer;
}
.muted {
  color: var(--color-text-muted);
}
.hb-switch__desc {
  margin: 4px 0 0;
}
.names,
.name {
  align-self: stretch;
}
.names {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}
.error {
  margin: 2px 0 0;
  color: var(--color-danger);
  font-size: 12px;
}
.case-hint {
  display: block;
  margin: 2px 0 0;
  font-size: 12px;
}
.announce:empty {
  display: none;
}
</style>
