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
/** Value in the settings, apart from a change being saved. */
let stored = false;
let queue: Promise<unknown> = Promise.resolve();
let pending = 0;

async function load() {
  try {
    const res = await send({ type: 'order-link/get', instanceId: props.instance.id });
    if (res?.ok && isOrderLinkSettings(res.value?.settings)) {
      stored = res.value.settings.enabled;
      // A change made meanwhile stays shown while it waits for its write.
      if (pending === 0) enabled.value = stored;
    } else if (res && !res.ok) error.value = res.error;
  } catch {
    // the default (off) stays shown
  }
}

/** The feedback is the one of the last write: a success replaces an earlier error, and the other way round. */
async function post(wanted: boolean) {
  announce.value = '';
  try {
    const res = await send({
      type: 'order-link/set',
      instanceId: props.instance.id,
      settings: { enabled: wanted },
    });
    if (!res?.ok) {
      error.value = res ? res.error : 'BAD_MESSAGE';
      return;
    }
    stored = wanted;
    error.value = null;
    announce.value = t('orderLink.saved');
  } catch {
    error.value = 'BAD_MESSAGE';
  }
}

/** Saved at each change, one write at a time; after the last one the switch shows what is stored. */
function onEnabled(event: Event) {
  const wanted = (event.target as HTMLInputElement).checked;
  enabled.value = wanted;
  announce.value = '';
  error.value = null;
  pending++;
  queue = queue
    .then(() => post(wanted))
    .finally(() => {
      if (--pending === 0) enabled.value = stored;
    });
}

onMounted(() => {
  queue = load();
});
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
