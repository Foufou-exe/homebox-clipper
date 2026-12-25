<script setup lang="ts">
import { computed } from 'vue';
import type { ErrorCode } from '@/shared/errors';
import { errorMessage, t } from '@/ui/i18n';
import { completionErrorMessage } from '@/ui/popup/completion';

/**
 * `instance`: name of the instance concerned (spec 016); the message is then prefixed with it (`common.instanceError`).
 * `completion` (spec 021): the error of an existing item being completed, never "the item was created".
 */
const props = defineProps<{
  code: ErrorCode;
  tone?: 'error' | 'warning';
  instance?: string;
  completion?: boolean;
}>();
const message = computed(() =>
  props.completion ? completionErrorMessage(props.code) : errorMessage(props.code),
);
</script>

<template>
  <div
    class="banner hb-banner"
    :class="[tone ?? 'error', `hb-banner--${tone ?? 'error'}`]"
    role="alert"
  >
    <p>{{ instance ? t('common.instanceError', [instance, message]) : message }}</p>
    <div v-if="$slots.default" class="actions">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.banner {
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  padding: 12px 14px;
  margin: 8px 0;
  font-size: var(--text-md);
  font-weight: 600;
  border-color: transparent;
}
.banner p {
  margin: 0;
}
.error {
  background: var(--color-danger-bg);
  color: var(--color-danger);
}
.warning {
  background: var(--color-warning-bg);
  color: var(--color-warning-text);
}
.actions {
  display: flex;
  gap: 6px;
  font-weight: 500;
  flex-wrap: wrap;
}
</style>
