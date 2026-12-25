<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import type { DetectedOrder } from '@/shared/messages';
import type { ConfigView } from '@/shared/types';
import OrderPicker from './OrderPicker.vue';
import SummaryView from './SummaryView.vue';

/**
 * Summary of the order of the page; a page that lists several first asks which one (issue #227). The summary is
 * mounted anew for each order: nothing entered for one can reach another.
 */
defineProps<{ tabId: number; config: ConfigView }>();
type Submit = InstanceType<typeof SummaryView>['$props']['onSubmit'];
const emit = defineEmits<{ submit: Parameters<NonNullable<Submit>> }>();

/** Shallow: the summary gets the plain objects of the message, as with a single order, never Vue proxies. */
const orders = shallowRef<readonly DetectedOrder[] | null>(null);
const picked = ref<number | null>(null);
const last = ref(0);
/** Instance chosen for the previous order: kept, so the next one does not go back to the default silently. */
const instanceId = ref<string | null>(null);

function pick(index: number) {
  last.value = index;
  picked.value = index;
}
function back(target: string | null) {
  instanceId.value = target;
  picked.value = null;
}
</script>

<template>
  <SummaryView
    v-if="!orders"
    :tab-id="tabId"
    :config="config"
    @orders="orders = $event"
    @submit="emit('submit', $event)"
  />
  <OrderPicker v-else-if="picked === null" :orders="orders" :focused="last" @pick="pick" />
  <SummaryView
    v-else
    :tab-id="tabId"
    :config="config"
    :detected="orders[picked]"
    :initial-instance="instanceId"
    @back="back"
    @submit="emit('submit', $event)"
  />
</template>
