<script setup lang="ts">
import { computed } from 'vue';
import type { InstanceView } from '@/shared/types';
import { t } from '@/ui/i18n';

/** One HomeBox instance (spec 016): address, state of the last test, version and the unencrypted HTTP warning. */
const props = defineProps<{ instance: InstanceView }>();

const isHttp = computed(() => props.instance.baseUrl.startsWith('http:'));
const status = computed(() => props.instance.lastCheck?.status);
</script>

<template>
  <div class="instance hb-status" :aria-label="t('common.instanceAria')">
    <span
      class="dot hb-status__dot"
      :class="[status ?? 'unknown', { 'hb-status--down': status === 'error' }]"
      aria-hidden="true"
    />
    <span class="label">{{ t('common.instanceLabel') }}</span>
    <strong class="url hb-status__host">{{ instance.baseUrl }}</strong>
    <span v-if="instance.lastCheck?.version" class="version"
      >v{{ instance.lastCheck.version }}</span
    >
    <span class="hb-status__spacer" />
    <span
      v-if="isHttp"
      class="http hb-badge hb-badge--warning"
      :title="t('common.httpWarningHint')"
    >
      {{ t('common.httpWarning') }}
    </span>
  </div>
</template>

<style scoped>
.instance {
  padding: 0;
  min-height: 36px;
}
.dot.unknown {
  background: var(--color-text-muted);
  box-shadow: none;
}
.dot.error {
  background: var(--color-danger);
  box-shadow: 0 0 0 3px var(--color-danger-bg);
}
</style>
