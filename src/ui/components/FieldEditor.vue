<script setup lang="ts">
import { computed, useId } from 'vue';
import type { ImportDraft } from '@/shared/types';
import { t } from '@/ui/i18n';
import { fieldErrors } from '@/ui/popup/drafts';

const draft = defineModel<ImportDraft>({ required: true });
const props = defineProps<{ missing?: string[]; suggested?: string[] }>();

const id = useId();
const today = new Date().toISOString().slice(0, 10);
const errors = computed(() => fieldErrors(draft.value, today));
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
      <input :id="`${id}-name`" v-model="draft.name" class="hb-input" required maxlength="255" />
    </div>

    <div class="row">
      <div class="hb-field" :class="{ 'hb-field--suffix': draft.currency === 'EUR' }">
        <label class="hb-field__label" :for="`${id}-price`">
          {{ t('fields.price', [draft.currency]) }}
          <span v-if="isMissing('purchasePrice')" class="missing">{{ t('fields.notDetected') }}</span>
          <span v-if="isSuggested('purchasePrice')" class="missing">{{ t('fields.suggested') }}</span>
        </label>
        <div class="hb-field__control">
          <input :id="`${id}-price`" v-model="price" class="hb-input" inputmode="decimal" />
          <span v-if="draft.currency === 'EUR'" class="hb-field__suffix" aria-hidden="true">€</span>
        </div>
      </div>
      <div class="hb-field qty">
        <label class="hb-field__label" :for="`${id}-qty`">{{ t('fields.quantity') }}</label>
        <input :id="`${id}-qty`" v-model.number="draft.quantity" class="hb-input" type="number" min="1" step="1" />
      </div>
    </div>
    <p v-if="draft.currency !== 'EUR'" class="warn" role="note">
      {{ t('fields.currencyWarning', [draft.currency]) }}
    </p>

    <div class="row">
      <div class="hb-field">
        <label class="hb-field__label" :for="`${id}-date`">
          {{ t('fields.date') }}
          <span v-if="isMissing('purchaseDate')" class="missing">{{ t('fields.notDetectedFeminine') }}</span>
        </label>
        <input :id="`${id}-date`" v-model="date" class="hb-input" type="date" :max="today" />
      </div>
      <div class="hb-field">
        <label class="hb-field__label" :for="`${id}-order`">
          {{ t('fields.orderNumber') }}
          <span v-if="isMissing('orderNumber')" class="missing">{{ t('fields.notDetected') }}</span>
        </label>
        <input :id="`${id}-order`" v-model="orderNumber" class="hb-input" />
      </div>
    </div>

    <div class="hb-field">
      <label class="hb-field__label" :for="`${id}-seller`">
        {{ t('fields.seller') }}
        <span v-if="isMissing('purchaseFrom')" class="missing">{{ t('fields.notDetected') }}</span>
        <span v-if="isSuggested('purchaseFrom')" class="missing">{{ t('fields.suggested') }}</span>
      </label>
      <input :id="`${id}-seller`" v-model="draft.purchaseFrom" class="hb-input" maxlength="255" />
    </div>

    <div class="hb-field">
      <label class="hb-field__label" :for="`${id}-desc`">{{ t('fields.description') }}</label>
      <textarea :id="`${id}-desc`" v-model="draft.description" class="hb-input" rows="2" maxlength="1000" />
    </div>

    <ul v-if="errors.length" class="errors" role="alert">
      <li v-for="e in errors" :key="e">{{ e }}</li>
    </ul>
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
.errors {
  color: var(--color-danger);
  font-size: 12px;
  margin: 0;
  padding-left: 16px;
}
</style>
