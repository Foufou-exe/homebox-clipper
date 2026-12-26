<script setup lang="ts">
import { computed, useId } from 'vue';
import { shownCurrency, UNKNOWN_DOLLAR } from '@/shared/currency';
import type { ImportDraft } from '@/shared/types';
import { t } from '@/ui/i18n';
import { fieldErrors, type DraftField } from '@/ui/popup/drafts';

const draft = defineModel<ImportDraft>({ required: true });
const props = defineProps<{
  missing?: string[];
  suggested?: string[];
  /** Currency of the target HomeBox collection; null while unread (#249). */
  ownCurrency?: string | null;
}>();
const currency = computed(() => shownCurrency(draft.value.currency, props.ownCurrency ?? null));
// Compared with the collection's currency; with the euro while it is unread.
const otherCurrency = computed(() => currency.value !== (props.ownCurrency ?? 'EUR'));
// The page gave a bare `$`: which dollar it is comes from the collection, so it is said.
const guessed = computed(
  () => draft.value.currency === UNKNOWN_DOLLAR && currency.value !== UNKNOWN_DOLLAR,
);

const id = useId();
const today = new Date().toISOString().slice(0, 10);
const errors = computed(() => fieldErrors(draft.value, today));
const errorId = (field: DraftField) => `${id}-${field}-error`;
const errorAttrs = (field: DraftField) =>
  errors.value[field]
    ? { 'aria-invalid': 'true' as const, 'aria-describedby': errorId(field) }
    : {};
const isSuggested = (field: string) => props.suggested?.includes(field) ?? false;
const isMissing = (field: string) => props.missing?.includes(field) ?? false;

const price = computed({
  get: () => (draft.value.purchasePrice === null ? '' : String(draft.value.purchasePrice)),
  set: (v: string) => {
    const n = Number(v.replace(',', '.'));
    draft.value.purchasePrice = v.trim() === '' || Number.isNaN(n) ? null : n;
  },
});
const date = computed({
  get: () => draft.value.purchaseDate ?? '',
  set: (v: string) => (draft.value.purchaseDate = v === '' ? null : v),
});
const orderNumber = computed({
  get: () => draft.value.orderNumber ?? '',
  set: (v: string) => (draft.value.orderNumber = v.trim() === '' ? null : v.trim()),
});
</script>

<template>
  <fieldset class="editor hb-card">
    <div class="hb-field">
      <label class="hb-field__label" :for="`${id}-name`">
        {{ t('fields.name') }} <span class="hb-field__required" aria-hidden="true">*</span>
        <span v-if="isMissing('name')" class="missing">{{ t('fields.notDetected') }}</span>
      </label>
      <input
        :id="`${id}-name`"
        v-model="draft.name"
        class="hb-input"
        required
        maxlength="255"
        v-bind="errorAttrs('name')"
      />
      <p v-if="errors.name" :id="errorId('name')" class="hb-field__error" role="alert">
        {{ errors.name }}
      </p>
    </div>

    <div class="row">
      <div class="hb-field" :class="{ 'hb-field--suffix': currency === 'EUR' }">
        <label class="hb-field__label" :for="`${id}-price`">
          {{ t('fields.price', [currency]) }}
          <span v-if="isMissing('purchasePrice')" class="missing">{{
            t('fields.notDetected')
          }}</span>
          <span v-if="isSuggested('purchasePrice')" class="missing">{{
            t('fields.suggested')
          }}</span>
        </label>
        <div class="hb-field__control">
          <input
            :id="`${id}-price`"
            v-model="price"
            class="hb-input"
            inputmode="decimal"
            v-bind="errorAttrs('purchasePrice')"
          />
          <span v-if="currency === 'EUR'" class="hb-field__suffix" aria-hidden="true">€</span>
        </div>
      </div>
      <div class="hb-field qty">
        <label class="hb-field__label" :for="`${id}-qty`">{{ t('fields.quantity') }}</label>
        <input
          :id="`${id}-qty`"
          v-model.number="draft.quantity"
          class="hb-input"
          type="number"
          min="1"
          step="1"
          v-bind="errorAttrs('quantity')"
        />
      </div>
      <p
        v-if="errors.purchasePrice"
        :id="errorId('purchasePrice')"
        class="hb-field__error"
        role="alert"
      >
        {{ errors.purchasePrice }}
      </p>
      <p v-if="errors.quantity" :id="errorId('quantity')" class="hb-field__error" role="alert">
        {{ errors.quantity }}
      </p>
    </div>
    <p v-if="otherCurrency" class="warn" role="note">
      {{
        ownCurrency
          ? t('fields.currencyMismatch', [currency, ownCurrency])
          : t('fields.currencyWarning', [currency])
      }}
    </p>
    <p v-else-if="guessed" class="warn" role="note">
      {{ t('fields.currencyGuessed', [currency]) }}
    </p>

    <div class="hb-field">
      <label class="hb-field__label" :for="`${id}-date`">
        {{ t('fields.date') }}
        <span v-if="isMissing('purchaseDate')" class="missing">{{
          t('fields.notDetectedFeminine')
        }}</span>
      </label>
      <input
        :id="`${id}-date`"
        v-model="date"
        class="hb-input"
        type="date"
        :max="today"
        v-bind="errorAttrs('purchaseDate')"
      />
      <p
        v-if="errors.purchaseDate"
        :id="errorId('purchaseDate')"
        class="hb-field__error"
        role="alert"
      >
        {{ errors.purchaseDate }}
      </p>
    </div>

    <!-- Full width: an Amazon order number does not fit in half a row. -->
    <div class="hb-field">
      <label class="hb-field__label" :for="`${id}-order`">
        {{ t('fields.orderNumber') }}
        <span v-if="isMissing('orderNumber')" class="missing">{{ t('fields.notDetected') }}</span>
      </label>
      <input :id="`${id}-order`" v-model="orderNumber" class="hb-input" />
    </div>

    <div class="hb-field">
      <label class="hb-field__label" :for="`${id}-seller`">
        {{ t('fields.seller') }}
        <span v-if="isMissing('purchaseFrom')" class="missing">{{ t('fields.notDetected') }}</span>
        <span v-if="isSuggested('purchaseFrom')" class="missing">{{ t('fields.suggested') }}</span>
      </label>
      <input
        :id="`${id}-seller`"
        v-model="draft.purchaseFrom"
        class="hb-input"
        maxlength="255"
        v-bind="errorAttrs('purchaseFrom')"
      />
      <p
        v-if="errors.purchaseFrom"
        :id="errorId('purchaseFrom')"
        class="hb-field__error"
        role="alert"
      >
        {{ errors.purchaseFrom }}
      </p>
    </div>

    <div class="hb-field">
      <label class="hb-field__label" :for="`${id}-desc`">{{ t('fields.description') }}</label>
      <textarea
        :id="`${id}-desc`"
        v-model="draft.description"
        class="hb-input"
        :placeholder="t('fields.descriptionExample')"
        rows="2"
        maxlength="1000"
        v-bind="errorAttrs('description')"
      />
      <p
        v-if="errors.description"
        :id="errorId('description')"
        class="hb-field__error"
        role="alert"
      >
        {{ errors.description }}
      </p>
    </div>
  </fieldset>
</template>

<style scoped>
.editor {
  min-width: 0;
  margin: 0;
  gap: 16px;
  padding: 16px;
}
.row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.row > .qty {
  grid-column: 2;
}
.row:has(> .qty) {
  grid-template-columns: minmax(0, 1fr) 96px;
}
.missing {
  background: var(--color-warning-bg);
  color: var(--color-warning-text);
  border-radius: 999px;
  padding: 0 6px;
  margin-left: 4px;
  font-size: 11px;
}
.warn {
  color: var(--color-warning-text);
  font-size: 12px;
  margin: -8px 0 0;
}
.row > .hb-field__error {
  grid-column: 1 / -1;
  margin: 0;
}
</style>
