<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue';
import type { WarrantyDraft } from '@/shared/types';
import { isValidIsoDate, reconcileWarranty, type NoDefaultReason } from '@/shared/warranty';
import { t } from '@/ui/i18n';
import { warrantyErrors } from '@/ui/popup/drafts';
import Icon from '@/ui/components/Icon.vue';

/**
 * Warranty section of one product on the confirmation screen (spec 011): shows exactly what will be sent
 * (principle II), where the value comes from (principle IV) and why the section is empty when it is.
 */
const model = defineModel<WarrantyDraft | null | undefined>({ default: null });
const props = defineProps<{
  /** Why the section is empty (never sent nor persisted); `null` when unknown. */
  reason: NoDefaultReason | null;
  /** Purchase date of the product, `null` when absent. */
  purchaseDate: string | null;
  /** Several products: accessible names carry the product name. */
  multi?: boolean;
  productName?: string;
  /** Duration proposed by "Add a warranty" (`manualWarrantyMonths`). */
  manualMonths: number;
}>();

const id = useId();
/** Today's date in the local time zone (not UTC): a warranty is not "expired" a few hours early or late. */
const now = new Date();
const today = `${String(now.getFullYear()).padStart(4, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
/** True only when the user typed in the details: those are then never replaced. */
const detailsTouched = ref(false);
/** Default details set aside while the neutral lifetime text is shown. */
const savedDetails = ref<string | null>(null);
const announce = ref('');
/** After a removal by the user the reason of the former proposal no longer applies. */
const removed = ref(false);
const addButton = ref<HTMLButtonElement | null>(null);
const dateInput = ref<HTMLInputElement | null>(null);

const errors = computed(() => warrantyErrors(model.value));
const noPurchaseDate = computed(() => !isValidIsoDate(props.purchaseDate));
const expired = computed(
  () =>
    !!model.value && !model.value.lifetime && !!model.value.expires && model.value.expires < today,
);
const showReason = computed(() => !model.value && !removed.value && props.reason !== null);
const name = computed(() => props.productName ?? '');

/** Lifetime box: an untouched default text would contradict "lifetime", so it is swapped for a neutral one and restored on uncheck. */
function toggleLifetime(lifetime: boolean) {
  const current = model.value;
  if (!current) return;
  if (lifetime && !detailsTouched.value && current.origin !== 'user') {
    savedDetails.value = current.details;
    edit({ lifetime, details: t('warranty.lifetimeDetails') });
  } else if (
    !lifetime &&
    savedDetails.value !== null &&
    current.details === t('warranty.lifetimeDetails')
  ) {
    const restored = savedDetails.value;
    savedDetails.value = null;
    edit({ lifetime, details: restored });
  } else {
    edit({ lifetime });
  }
}

function onDetails(details: string) {
  detailsTouched.value = true;
  savedDetails.value = null;
  edit({ details });
}

/** Any input of the user: the warranty is no longer recomputed (R6). */
function edit(patch: Partial<WarrantyDraft>) {
  if (model.value) model.value = { ...model.value, ...patch, edited: true };
}

function remove() {
  model.value = null;
  removed.value = true;
  announce.value = t('warranty.removed');
  void nextTick(() => addButton.value?.focus());
}

function add() {
  model.value = reconcileWarranty(
    {
      origin: 'user',
      expires: null,
      lifetime: false,
      details: '',
      durationMonths: props.manualMonths,
      edited: false,
    },
    props.purchaseDate,
  );
  removed.value = false;
  announce.value = t('warranty.added');
  void nextTick(() => dateInput.value?.focus());
}

// Purchase date changed: recompute as long as the user has not touched the warranty (FR-005).
watch(
  () => props.purchaseDate,
  (date) => {
    const current = model.value;
    if (!current) return;
    const next = reconcileWarranty(current, date);
    if (next !== current) model.value = next;
  },
);
</script>

<template>
  <details class="hb-section" :open="errors.length > 0">
    <summary class="hb-section__summary">
      <span class="hb-section__label">{{ t('warranty.title') }}</span>
      <Icon name="chev" class="hb-section__chev" />
    </summary>
    <fieldset class="warranty hb-section__content">
      <legend class="hb-sr-only">
        <h3>{{ t('warranty.title') }}</h3>
      </legend>

      <template v-if="model">
        <!-- Spec 018: a warranty filled from a HomeBox template is labelled « Template » (no extra catalog key). -->
        <p class="origin">
          {{
            model.origin === 'template'
              ? t('templates.label')
              : t(`warranty.origin.${model.origin}`)
          }}
        </p>

        <div class="hb-field">
          <label class="hb-field__label" :for="`${id}-expires`">{{ t('warranty.expires') }}</label>
          <input
            :id="`${id}-expires`"
            ref="dateInput"
            class="hb-input"
            type="date"
            :value="model.expires ?? ''"
            :disabled="model.lifetime"
            :aria-label="multi ? t('warranty.expiresFor', [name]) : undefined"
            :aria-describedby="`${id}-help${noPurchaseDate ? ` ${id}-nodate` : ''}`"
            @input="edit({ expires: ($event.target as HTMLInputElement).value || null })"
          />
          <p v-if="noPurchaseDate && !model.lifetime" :id="`${id}-nodate`" class="help">
            {{ t('warranty.noPurchaseDate') }}
          </p>
          <p v-if="expired" class="help" role="note">{{ t('warranty.expired') }}</p>
        </div>

        <label class="pick hb-switch">
          <input
            class="hb-switch__input"
            type="checkbox"
            :checked="model.lifetime"
            :aria-label="multi ? t('warranty.lifetimeFor', [name]) : undefined"
            :aria-describedby="`${id}-help`"
            @change="toggleLifetime(($event.target as HTMLInputElement).checked)"
          />
          <span class="hb-switch__text hb-switch__label">{{ t('warranty.lifetime') }}</span>
        </label>

        <div class="hb-field">
          <label class="hb-field__label" :for="`${id}-details`">{{ t('warranty.details') }}</label>
          <textarea
            :id="`${id}-details`"
            class="hb-input"
            :value="model.details"
            rows="2"
            maxlength="1000"
            :aria-label="multi ? t('warranty.detailsFor', [name]) : undefined"
            :aria-describedby="`${id}-help`"
            @input="onDetails(($event.target as HTMLTextAreaElement).value)"
          />
        </div>

        <p :id="`${id}-help`" class="help">{{ t('warranty.help') }}</p>
        <p v-if="model.edited" class="help">{{ t('warranty.edited') }}</p>

        <ul v-if="errors.length" class="errors" role="alert">
          <li v-for="e in errors" :key="e">{{ e }}</li>
        </ul>

        <button
          type="button"
          class="hb-btn hb-btn--secondary"
          :aria-label="multi ? t('warranty.removeFor', [name]) : undefined"
          @click="remove"
        >
          {{ t('warranty.remove') }}
        </button>
      </template>

      <template v-else>
        <p class="none">{{ t('warranty.none') }}</p>
        <p v-if="showReason" :id="`${id}-reason`" class="help reason">
          {{ t(`warranty.reason.${reason!}`) }}
        </p>
        <button
          ref="addButton"
          type="button"
          class="hb-btn hb-btn--secondary"
          :aria-label="multi ? t('warranty.addFor', [name]) : undefined"
          :aria-describedby="showReason ? `${id}-reason` : undefined"
          @click="add"
        >
          {{ t('warranty.add') }}
        </button>
      </template>

      <p class="sr-only" role="status">{{ announce }}</p>
    </fieldset>
  </details>
</template>

<style scoped>
.warranty {
  border: 0;
  margin: 0;
  min-width: 0;
}
h3 {
  margin: 0;
  font-size: inherit;
}
.origin,
.none,
.help {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
.errors {
  color: var(--color-danger);
  font-size: 12px;
  margin: 0;
  padding-left: 16px;
}
.hb-btn {
  align-self: flex-start;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
</style>
