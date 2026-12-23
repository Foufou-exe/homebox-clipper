<script setup lang="ts">
import { onMounted, ref, useId } from 'vue';
import type { ErrorCode } from '@/shared/errors';
import { send } from '@/shared/messages';
import { isOrderLinkSettings } from '@/shared/order-link';
import type { InstanceView } from '@/shared/types';
import ErrorBanner from '@/ui/components/ErrorBanner.vue';
import { t } from '@/ui/i18n';

/*
 * Order page link, setting of one instance (spec 025, FR-001, contracts/ui.md §1). The option holds no secret:
 * readable and writable while locked (`order-link/get|set`, no network). The help tells that the link points to the
 * merchant's website and is stored in HomeBox (principle II, FR-017). Nothing is logged.
 */
const props = defineProps<{ instance: InstanceView; locked: boolean }>();

const uid = useId();
const boxId = `${uid}-enabled`;
const helpId = `${uid}-help`;
const enabled = ref(false);
const error = ref<ErrorCode | null>(null);
const announce = ref('');

async function load() {
  try {
    const res = await send({ type: 'order-link/get', instanceId: props.instance.id });
    if (res?.ok && isOrderLinkSettings(res.value?.settings))
      enabled.value = res.value.settings.enabled;
    else if (res && !res.ok) error.value = res.error;
  } catch {
    // the default (off) stays shown
  }
}

/** Saved at each change, like the other switches; a refused change goes back to what is stored. */
async function onEnabled(event: Event) {
  const wanted = (event.target as HTMLInputElement).checked;
  enabled.value = wanted;
  announce.value = '';
  error.value = null;
  try {
    const res = await send({
      type: 'order-link/set',
      instanceId: props.instance.id,
      settings: { enabled: wanted },
    });
    if (!res?.ok) {
      error.value = res ? res.error : 'BAD_MESSAGE';
      enabled.value = !wanted;
      return;
    }
    announce.value = t('orderLink.saved');
  } catch {
    error.value = 'BAD_MESSAGE';
    enabled.value = !wanted;
  }
}

onMounted(load);
</script>

<template>
  <div class="order-link-settings" :data-locked="locked ? 'true' : undefined">
    <div class="check hb-switch">
      <input
        :id="boxId"
        :checked="enabled"
        class="hb-switch__input"
        type="checkbox"
        role="switch"
        :aria-describedby="helpId"
        @change="onEnabled"
      />
      <div class="hb-switch__text">
        <label class="hb-switch__label" :for="boxId">{{ t('orderLink.optionLabel') }}</label>
        <p :id="helpId" class="muted help hb-switch__desc">{{ t('orderLink.optionHelp') }}</p>
      </div>
    </div>
    <ErrorBanner v-if="error" :code="error" :instance="instance.name" />
    <output class="announce">{{ announce }}</output>
  </div>
</template>

<style scoped>
.order-link-settings {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}
.check,
.names {
  align-self: stretch;
}
.hb-switch__label {
  margin: 0;
  color: var(--color-text);
  font-size: var(--text-md);
  cursor: pointer;
}
.muted {
  color: var(--color-text-muted);
}
.hb-switch__desc {
  margin: 4px 0 0;
}
.announce:empty {
  display: none;
}
</style>
