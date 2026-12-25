<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { ErrorCode } from '@/shared/errors';
import { send } from '@/shared/messages';
import type { ConfigView } from '@/shared/types';
import ErrorBanner from '@/ui/components/ErrorBanner.vue';
import Icon from '@/ui/components/Icon.vue';
import InstanceBadge from '@/ui/components/InstanceBadge.vue';
import { t } from '@/ui/i18n';
import { defaultInstance } from '@/ui/instances';

const props = defineProps<{ config: ConfigView }>();
const instance = computed(() => defaultInstance(props.config));
/** Spec 016 (US5-1): one passphrase unlocks every instance; from two on, their number replaces the badge of one. */
const count = computed(() => props.config.instances?.length ?? 0);
const emit = defineEmits<{ unlocked: [view: ConfigView] }>();

const passphrase = ref('');
const busy = ref(false);
const error = ref<ErrorCode | null>(null);
const field = ref<HTMLInputElement | null>(null);

onMounted(() => field.value?.focus());

async function unlock() {
  busy.value = true;
  error.value = null;
  try {
    const res = await send({ type: 'session/unlock', passphrase: passphrase.value });
    if (res.ok) emit('unlocked', res.value);
    else error.value = res.error;
  } finally {
    passphrase.value = '';
    busy.value = false;
  }
}
</script>

<template>
  <InstanceBadge v-if="count <= 1 && instance" :instance="instance" />
  <form class="unlock card" @submit.prevent="unlock">
    <div class="intro">
      <span class="lock-tile" aria-hidden="true"><Icon name="lock" :size="30" /></span>
      <p v-if="count > 1" class="all-instances">{{ t('unlock.allInstances', [String(count)]) }}</p>
      <p class="description">{{ t('unlock.description') }}</p>
    </div>
    <div class="hb-field">
      <label class="hb-field__label" for="unlock-passphrase">{{ t('unlock.passphrase') }}</label>
      <input
        id="unlock-passphrase"
        ref="field"
        v-model="passphrase"
        class="hb-input"
        type="password"
        autocomplete="current-password"
        required
      />
    </div>
    <ErrorBanner v-if="error" :code="error" />
    <div class="actions">
      <button
        class="primary hb-btn hb-btn--lg hb-btn--block"
        type="submit"
        :disabled="busy || passphrase === ''"
      >
        {{ busy ? t('unlock.busy') : t('unlock.submit') }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.unlock {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 24px 20px;
  border-radius: var(--radius-xl);
}
.intro {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  text-align: center;
}
.lock-tile {
  width: 68px;
  height: 68px;
  border-radius: 22px;
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
  display: flex;
  align-items: center;
  justify-content: center;
}
.intro p {
  margin: 0;
  font-size: var(--text-md);
  color: var(--color-text-muted);
  text-wrap: pretty;
}
.hb-field {
  text-align: left;
}
.hb-field__label {
  margin: 0 0 6px;
}
.hb-input {
  height: 48px;
}
</style>
