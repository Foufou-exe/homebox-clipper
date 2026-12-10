<script setup lang="ts">
import { t } from '@/ui/i18n';

defineProps<{ subtitle?: string }>();
</script>

<template>
  <header class="app-header hb-header">
    <span class="hb-logo brand">
      <svg class="hb-logo__mark" width="30" height="30" viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <mask id="hb-logo-mask">
            <rect width="64" height="64" fill="white" />
            <circle cx="50" cy="50" r="13.8" fill="black" />
          </mask>
        </defs>
        <g mask="url(#hb-logo-mask)">
          <polygon points="6,18 29,29.5 29,55.5 6,44" style="fill: var(--logo-face-left)" />
          <polygon points="29,29.5 52,18 52,44 29,55.5" style="fill: var(--logo-face-right)" />
          <polygon points="6,18 29,6.5 29,14.9 14.4,22.2" style="fill: var(--logo-wall-left)" />
          <polygon points="29,6.5 52,18 43.6,22.2 29,14.9" style="fill: var(--logo-wall-right)" />
          <polygon points="14.4,22.2 29,14.9 43.6,22.2 29,29.5" style="fill: var(--logo-floor)" />
        </g>
        <circle cx="50" cy="50" r="11.2" style="fill: var(--logo-badge)" />
        <path d="M50 44.624v10.752M44.624 50h10.752" style="stroke: var(--logo-badge-plus)" stroke-width="2.8" stroke-linecap="round" fill="none" />
      </svg>
      <span>
        <span class="hb-logo__word name"><b>{{ t('header.brand') }}</b> <span class="clipper">{{ t('header.clipper') }}</span></span>
        <span v-if="subtitle" class="subtitle">{{ subtitle }}</span>
      </span>
    </span>
    <div class="hb-header__spacer" />
    <div class="actions hb-header__nav">
      <slot />
    </div>
  </header>
</template>

<style scoped>
.app-header {
  flex: none;
  color: var(--color-text);
}
.name {
  display: flex;
}
.subtitle {
  display: block;
  font-size: 11px;
  color: var(--color-text-muted);
}
.actions {
  align-items: center;
}
/* ThemeToggle (settings) has no hb-icon-btn class: same look, until the settings are redone (#190). */
.actions :deep(.header-icon) {
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-md);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  color: var(--color-text-muted);
}
.actions :deep(.header-icon:hover) {
  background: var(--color-hover);
}
</style>
