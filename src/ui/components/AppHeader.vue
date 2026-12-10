<script setup lang="ts">
import logo from '@/assets/logo.svg';
import { t } from '@/ui/i18n';

defineProps<{ subtitle?: string }>();
</script>

<template>
  <header class="app-header">
    <div class="brand">
      <img :src="logo" alt="" width="28" height="28" />
      <div>
        <span class="name">{{ t('header.brand') }} <span class="clipper">{{ t('header.clipper') }}</span></span>
        <span v-if="subtitle" class="subtitle">{{ subtitle }}</span>
      </div>
    </div>
    <div class="actions">
      <slot />
    </div>
  </header>
</template>

<style scoped>
/* Dark top bar, like HomeBox's. */
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: var(--color-surface);
  color: var(--color-text);
  padding: 8px 12px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 8px;
}
.name {
  display: block;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--color-text);
}
.clipper {
  font-weight: 500;
  color: var(--color-text);
}
.subtitle {
  display: block;
  font-size: 11px;
  opacity: 0.8;
}
.actions {
  display: flex;
  gap: 4px;
}
.actions :deep(.header-icon) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--color-accent);
  border: none;
  color: var(--color-on-accent);
  padding: 6px;
  border-radius: var(--radius-md);
}
.actions :deep(.header-icon:hover) {
  background: color-mix(in srgb, var(--color-accent) 85%, var(--color-text));
}
</style>
