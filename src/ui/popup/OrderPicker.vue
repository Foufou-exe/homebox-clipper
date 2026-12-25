<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue';
import type { DetectedOrder } from '@/shared/messages';
import { formatDate, t } from '@/ui/i18n';
import { formatAmount } from './completion';

/** Choice of the order to import on a page that lists several (issue #227). One order at a time. */
const props = defineProps<{
  orders: readonly DetectedOrder[];
  /** Order to focus when coming back to the list. */ focused: number;
}>();
const emit = defineEmits<{ pick: [index: number] }>();

const names = ({ purchase }: DetectedOrder) =>
  purchase.products.flatMap((p) => (p.name.value === null ? [] : [p.name.value]));

function title({ purchase }: DetectedOrder): string {
  return purchase.orderNumber.value === null
    ? t('orders.noNumber')
    : t('orders.number', [purchase.orderNumber.value]);
}

function facts({ purchase }: DetectedOrder): string {
  const total = purchase.total?.value;
  return [
    purchase.orderDate.value === null ? '' : formatDate(purchase.orderDate.value),
    total ? formatAmount(total.amount, total.currency) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

function products(order: DetectedOrder): string {
  const [first, ...others] = names(order);
  if (first === undefined) return '';
  return others.length ? t('orders.moreProducts', [first, String(others.length)]) : first;
}

const unreadable = (order: DetectedOrder) =>
  order.purchase.orderNumber.value === null &&
  order.purchase.orderDate.value === null &&
  names(order).length === 0;

const buttons = useTemplateRef<HTMLButtonElement[]>('buttons');
onMounted(() => buttons.value?.[props.focused]?.focus());
</script>

<template>
  <section class="orders" aria-labelledby="orders-title">
    <h2 id="orders-title" class="section-title">{{ t('orders.title') }}</h2>
    <p class="muted">{{ t('orders.help') }}</p>
    <ul>
      <!-- By index: a number can be missing or repeated. -->
      <li v-for="(order, i) in orders" :key="i">
        <button ref="buttons" class="order" type="button" @click="emit('pick', i)">
          <strong>{{ title(order) }}</strong>
          <span v-if="facts(order)">{{ facts(order) }}</span>
          <span v-if="products(order)" class="muted">{{ products(order) }}</span>
          <span v-if="unreadable(order)" class="muted">{{ t('orders.unreadable') }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.orders ul {
  list-style: none;
  padding: 0;
  margin: 12px 0 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.order {
  width: 100%;
  height: auto;
  min-height: 44px;
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  text-align: left;
  overflow-wrap: anywhere;
  background: var(--color-surface);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  cursor: pointer;
}
.order:hover {
  background: var(--color-hover);
}
.order:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}
.order strong {
  font-weight: 600;
}
.order span {
  font-weight: 400;
}
.muted {
  color: var(--color-text-muted);
  margin: 0;
}
</style>
