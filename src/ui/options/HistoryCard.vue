<script setup lang="ts">
import { nextTick, ref, useId } from 'vue';
import { send } from '@/shared/messages';
import type { HistoryListView, InstanceView } from '@/shared/types';
import HistoryList from '@/ui/components/HistoryList.vue';
import { t } from '@/ui/i18n';

/**
 * "Import history" card of the options page (012, contracts/ui.md): the on/off checkbox, the inline
 * confirmation before turning it off (which erases everything, FR-007), and the list.
 */
defineProps<{ instances: InstanceView[] }>();
const list = ref<InstanceType<typeof HistoryList> | null>(null);
const view = ref<HistoryListView | null>(null);
const confirming = ref(false);
const announce = ref('');
const checkbox = ref<HTMLInputElement | null>(null);
const keepButton = ref<HTMLButtonElement | null>(null);
const ids = {
  box: `history-enable-${useId()}`,
  help: `history-help-${useId()}`,
  confirm: `history-off-${useId()}`,
};

async function reload(): Promise<void> {
  await list.value?.reload();
}
defineExpose({ reload });

/** Possible entries: unknown while locked or unavailable, so the confirmation is asked then too. */
const mayHaveEntries = () => !(view.value?.state === 'ready' && view.value.entries.length === 0);

async function setEnabled(enabled: boolean): Promise<void> {
  const res = await send({ type: 'history/set-enabled', enabled });
  if (!res?.ok) return;
  if (!enabled) announce.value = t('options.historyDisabled');
  await reload();
}

async function onToggle(event: Event): Promise<void> {
  const box = event.target as HTMLInputElement;
  if (box.checked) {
    announce.value = '';
    await setEnabled(true);
    return;
  }
  if (!mayHaveEntries()) {
    await setEnabled(false);
    return;
  }
  // The checkbox stays checked until the confirmation.
  box.checked = true;
  confirming.value = true;
  await nextTick();
  keepButton.value?.focus();
}

async function keep(): Promise<void> {
  confirming.value = false;
  await nextTick();
  checkbox.value?.focus();
}

async function turnOff(): Promise<void> {
  confirming.value = false;
  await setEnabled(false);
}
</script>

<template>
  <section class="card history-card hb-card">
    <h2 class="hb-card__title" tabindex="-1">{{ t('options.historyTitle') }}</h2>
    <label v-if="view" class="toggle hb-switch" :for="ids.box">
      <input
        :id="ids.box"
        ref="checkbox"
        type="checkbox"
        role="switch"
        class="hb-switch__input"
        :checked="view.enabled"
        :aria-describedby="ids.help"
        @change="onToggle"
      />
      <span class="hb-switch__text hb-switch__label">{{ t('options.historyEnable') }}</span>
    </label>
    <p :id="ids.help" class="help">{{ t('options.historyHelp') }}</p>
    <div
      v-if="confirming"
      class="confirm-box"
      role="group"
      :aria-labelledby="ids.confirm"
      @keydown.esc.stop="keep"
    >
      <p :id="ids.confirm">{{ t('options.historyDisableConfirm') }}</p>
      <button class="confirm" type="button" @click="turnOff">
        {{ t('options.historyDisableYes') }}
      </button>
      <button ref="keepButton" class="keep" type="button" @click="keep">
        {{ t('options.historyKeep') }}
      </button>
    </div>
    <p class="card-announce" role="status">{{ announce }}</p>
    <HistoryList ref="list" :instances="instances" variant="options" @loaded="view = $event" />
  </section>
</template>

<style scoped>
h2:focus {
  outline: none;
}
.toggle {
  margin: 0;
}
.hb-switch__input:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}
.help {
  color: var(--color-text-muted);
  font-size: 13px;
  margin: -12px 0 0;
}
.confirm-box {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  padding: 8px 10px;
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.confirm-box p {
  flex-basis: 100%;
  margin: 0;
  font-size: 13px;
}
.card-announce:empty {
  padding: 0;
  margin: 0;
  position: absolute;
}
.card-announce {
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
  border-radius: var(--radius-lg);
  padding: 6px 8px;
  margin: 0;
  font-size: 13px;
}
</style>
