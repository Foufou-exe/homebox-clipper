<script setup lang="ts">
import { computed } from 'vue';
import type { InstanceView } from '@/shared/types';
import { t } from '@/ui/i18n';
import Icon from './Icon.vue';

/** One HomeBox instance (spec 016): address, state of the last test, version and the unencrypted HTTP warning. */
const props = defineProps<{ instance: InstanceView }>();

const isHttp = computed(() => props.instance.baseUrl.startsWith('http:'));
const status = computed(() => props.instance.lastCheck?.status);
</script>

<template>
  <div class="instance" :aria-label="t('common.instanceAria')">
    <Icon name="pin" :size="14" />
    <span class="dot" :class="status ?? 'unknown'" aria-hidden="true" />
    <span class="label">{{ t('common.instanceLabel') }}</span>
    <strong class="url">{{ instance.baseUrl }}</strong>
    <span v-if="instance.lastCheck?.version" class="version">v{{ instance.lastCheck.version }}</span>
    <span v-if="isHttp" class="http" :title="t('common.httpWarningHint')">
      {{ t('common.httpWarning') }}
    </span>
  </div>
</template>

<style scoped>
.instance {
  background: var(--color-surface);
  border-radius: var(--radius-sm);
  padding: 6px 10px;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--color-text-muted);
  flex-wrap: wrap;
}
.url {
  color: var(--color-text);
  word-break: break-all;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-text-muted);
}
.dot.ok {
  background: var(--color-accent-text);
}
.dot.error {
  background: var(--color-danger);
}
.http {
  background: var(--color-warning-bg);
  color: var(--color-warning-text);
  border-radius: 999px;
  padding: 0 4px;
}
</style>
