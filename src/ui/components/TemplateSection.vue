<script setup lang="ts">
import { computed, useId } from 'vue';
import { MAX_FIELD_TEXT, fieldError, type FieldInput, type LineTemplate } from '@/ui/popup/drafts';
import { t } from '@/ui/i18n';
import Icon from '@/ui/components/Icon.vue';

/*
 * Values of the template chosen for one product (spec 018, contracts/ui.md §1.4): everything that will be saved is
 * shown and editable (principle II). Text by interpolation only; nothing is logged.
 */
const props = withDefaults(
  defineProps<{
    modelValue: LineTemplate;
    productName: string;
    /** Spec 019: names (trimmed) of the fields merged with an order field, shown in « Order fields » instead. */
    mergedNames?: readonly string[];
  }>(),
  { mergedNames: () => [] },
);
const emit = defineEmits<{ 'update:modelValue': [value: LineTemplate] }>();

const uid = useId();
const fieldId = (i: number) => `${uid}-field-${i}`;
const errorId = (i: number) => `${uid}-field-${i}-err`;
const legend = computed(() => t('templates.sectionLegend', [props.modelValue.detail?.name ?? '']));
const ERROR_TEXT = {
  notInteger: () => t('templates.errors.notInteger'),
  invalidDate: () => t('templates.errors.invalidDate'),
  tooLong: () => t('templates.errors.tooLong', [String(MAX_FIELD_TEXT)]),
} as const;

function update(values: Partial<LineTemplate['values']>) {
  emit('update:modelValue', {
    ...props.modelValue,
    values: { ...props.modelValue.values, ...values },
  });
}
function updateField(index: number, change: Partial<FieldInput>) {
  const fields = props.modelValue.values.fields.map((f, i) => {
    if (i !== index) return f;
    const next = { ...f, ...change };
    return { ...next, error: fieldError(next) };
  });
  update({ fields });
}
const isMerged = (f: FieldInput) => props.mergedNames.includes(f.view.name.trim());
const text = (e: Event) => (e.target as HTMLInputElement).value;
const checked = (e: Event) => (e.target as HTMLInputElement).checked;
</script>

<template>
  <details class="hb-section" open>
    <summary class="hb-section__summary">
      <span class="hb-section__label">{{ legend }}</span>
      <Icon name="chev" class="hb-section__chev" />
    </summary>
    <fieldset class="template-section hb-section__content">
      <legend class="hb-sr-only">{{ legend }}</legend>
      <div class="hb-field">
        <label class="hb-field__label" :for="`${uid}-manufacturer`">{{
          t('templates.manufacturer')
        }}</label>
        <input
          :id="`${uid}-manufacturer`"
          class="hb-input"
          type="text"
          maxlength="255"
          :value="modelValue.values.manufacturer"
          @input="update({ manufacturer: text($event) })"
        />
      </div>
      <div class="hb-field">
        <label class="hb-field__label" :for="`${uid}-model`">{{
          t('templates.modelNumber')
        }}</label>
        <input
          :id="`${uid}-model`"
          class="hb-input"
          type="text"
          maxlength="255"
          :value="modelValue.values.modelNumber"
          @input="update({ modelNumber: text($event) })"
        />
      </div>
      <div class="check hb-switch">
        <input
          :id="`${uid}-insured`"
          class="hb-switch__input"
          type="checkbox"
          :checked="modelValue.values.insured"
          @change="update({ insured: checked($event) })"
        />
        <label class="hb-switch__text hb-switch__label" :for="`${uid}-insured`">{{
          t('templates.insured')
        }}</label>
      </div>

      <div v-if="modelValue.values.fields.length" class="fields">
        <div v-for="(f, i) in modelValue.values.fields" :key="i" class="field hb-field">
          <p v-if="isMerged(f)" class="muted merged">
            {{ t('orderFields.mergedInTemplate', [f.view.name]) }}
          </p>
          <template v-else-if="f.view.kind === 'boolean'">
            <div class="check hb-switch">
              <input
                :id="fieldId(i)"
                class="hb-switch__input"
                type="checkbox"
                :checked="f.checked"
                @change="updateField(i, { checked: checked($event) })"
              />
              <label class="hb-switch__text hb-switch__label" :for="fieldId(i)">{{
                f.view.name
              }}</label>
            </div>
          </template>
          <template v-else>
            <label class="hb-field__label" :for="fieldId(i)">{{ f.view.name }}</label>
            <input
              v-if="f.view.kind === 'unknown'"
              :id="fieldId(i)"
              class="hb-input"
              type="text"
              readonly
              :value="f.view.textValue"
              :aria-describedby="`${fieldId(i)}-help`"
            />
            <input
              v-else-if="f.view.kind === 'number'"
              :id="fieldId(i)"
              class="hb-input"
              type="text"
              inputmode="numeric"
              :value="f.raw"
              :aria-invalid="f.error ? 'true' : undefined"
              :aria-describedby="f.error ? errorId(i) : undefined"
              @input="updateField(i, { raw: text($event) })"
            />
            <input
              v-else-if="f.view.kind === 'time'"
              :id="fieldId(i)"
              class="hb-input"
              type="date"
              min="1900-01-01"
              max="2200-12-31"
              :value="f.raw"
              :aria-invalid="f.error ? 'true' : undefined"
              :aria-describedby="f.error ? errorId(i) : undefined"
              @input="updateField(i, { raw: text($event) })"
            />
            <input
              v-else
              :id="fieldId(i)"
              class="hb-input"
              type="text"
              :maxlength="MAX_FIELD_TEXT"
              :value="f.raw"
              :aria-invalid="f.error ? 'true' : undefined"
              :aria-describedby="f.error ? errorId(i) : undefined"
              @input="updateField(i, { raw: text($event) })"
            />
            <p
              v-if="f.view.kind === 'unknown'"
              :id="`${fieldId(i)}-help`"
              class="muted help hb-field__hint"
            >
              {{ t('templates.readOnlyType') }}
            </p>
            <p v-if="f.error" :id="errorId(i)" class="error hb-field__error" role="alert">
              {{ ERROR_TEXT[f.error]() }}
            </p>
          </template>
        </div>
      </div>
    </fieldset>
  </details>
</template>

<style scoped>
.template-section {
  border: 0;
  margin: 0;
  min-width: 0;
}
.fields {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.muted {
  color: var(--color-text-muted);
}
.help {
  margin: 0;
  font-size: var(--text-sm);
}
.merged {
  margin: 0;
  font-size: var(--text-md);
}
</style>
