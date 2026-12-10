<script setup lang="ts">
import { onMounted, ref } from 'vue';
import type { InstanceView } from '@/shared/types';
import Icon from '@/ui/components/Icon.vue';
import HistoryList from '@/ui/components/HistoryList.vue';
import { t } from '@/ui/i18n';

/** Popup history view (012, contracts/ui.md): "Back" first, then the title, which receives the focus. */
defineProps<{ instances: InstanceView[] }>();
const emit = defineEmits<{ close: []; unlock: [] }>();
const title = ref<HTMLElement | null>(null);

onMounted(() => title.value?.focus());
</script>

<template>
  <section class="history-view" @keydown.esc="emit('close')">
    <div class="bar hb-header hb-header--back">
      <button
        type="button"
        class="back hb-icon-btn"
        :aria-label="t('history.back')"
        :title="t('history.back')"
        @click="emit('close')"
      >
        <Icon name="back" :size="20" />
      </button>
      <h2 ref="title" class="hb-header__title" tabindex="-1">{{ t('history.title') }}</h2>
    </div>
    <p class="intro">{{ t('history.intro') }}</p>
    <HistoryList :instances="instances" variant="popup" @unlock="emit('unlock')" />
  </section>
</template>

<style scoped>
.bar {
  height: 52px;
  padding: 0;
  margin: 0 0 6px;
  border-bottom: 0;
  background: transparent;
}
h2:focus {
  outline: none;
}
.intro {
  color: var(--color-text-muted);
  font-size: var(--text-sm);
  margin: 0 0 12px;
  text-wrap: pretty;
}
</style>
