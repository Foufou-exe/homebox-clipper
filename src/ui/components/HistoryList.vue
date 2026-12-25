<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId } from 'vue';
import { itemUrl } from '@/background/homebox/client';
import { groupByOrder } from '@/background/history/entry';
import { MERCHANT_CATALOG } from '@/content/merchants/catalog';
import { send } from '@/shared/messages';
import type { HistoryEntryView, HistoryListView, InstanceView } from '@/shared/types';
import type { ErrorCode } from '@/shared/errors';
import Icon from '@/ui/components/Icon.vue';
import { errorMessage, formatDate, formatDateTime, t, type MessageKey } from '@/ui/i18n';
import { completionErrorMessage } from '@/ui/popup/completion';

/**
 * Local import history (spec 012, contracts/ui.md). Read-only towards HomeBox: no request, no re-import.
 * The service worker returns no entry while locked: nothing is kept here between two openings.
 */
const props = withDefaults(
  defineProps<{ instances: InstanceView[]; variant?: 'popup' | 'options' }>(),
  { variant: 'popup' },
);
const emit = defineEmits<{ changed: []; unlock: []; loaded: [view: HistoryListView] }>();

const loading = ref(true);
const loadError = ref(false);
const view = ref<HistoryListView | null>(null);

const root = ref<HTMLElement | null>(null);
const announce = ref('');
const confirming = ref(false);
const clearButton = ref<HTMLButtonElement | null>(null);
const cancelButton = ref<HTMLButtonElement | null>(null);
const confirmId = `history-clear-${useId()}`;

const entries = computed<HistoryEntryView[]>(() =>
  view.value?.state === 'ready' ? view.value.entries : [],
);
const groups = computed(() => groupByOrder(entries.value));

async function reload(): Promise<void> {
  loading.value = true;
  loadError.value = false;
  try {
    const res = await send({ type: 'history/list' });
    if (res?.ok) {
      view.value = res.value;
      emit('loaded', res.value);
    } else {
      view.value = null;
      loadError.value = true;
    }
  } catch {
    view.value = null;
    loadError.value = true;
  } finally {
    loading.value = false;
  }
}

onMounted(reload);
defineExpose({ reload });

/** The title of the surface (popup view or options card): focus target once the list is empty. */
function focusTitle(): void {
  root.value?.closest('section')?.querySelector<HTMLElement>('h2')?.focus();
}

const deleteButtons = () => [
  ...(root.value?.querySelectorAll<HTMLButtonElement>('button.delete') ?? []),
];

/** No confirmation for a single entry (R5.1); the focus moves to the next "Delete", else the previous one. */
async function remove(entry: HistoryEntryView): Promise<void> {
  const index = deleteButtons().findIndex((b) => b.dataset.id === entry.id);
  const res = await send({ type: 'history/delete', id: entry.id });
  if (!res?.ok || view.value?.state !== 'ready') {
    loadError.value = !res?.ok;
    return;
  }
  view.value = { ...view.value, entries: view.value.entries.filter((e) => e.id !== entry.id) };
  announce.value = t('history.deleted');
  emit('changed');
  await nextTick();
  const buttons = deleteButtons();
  const next = buttons[index] ?? buttons[index - 1];
  if (next) next.focus();
  else focusTitle();
}

async function askClear(): Promise<void> {
  confirming.value = true;
  await nextTick();
  // Safe choice first (contracts/ui.md).
  cancelButton.value?.focus();
}

async function cancelClear(): Promise<void> {
  confirming.value = false;
  await nextTick();
  clearButton.value?.focus();
}

async function confirmClear(): Promise<void> {
  const res = await send({ type: 'history/clear' });
  confirming.value = false;
  if (!res?.ok) {
    loadError.value = true;
    return;
  }
  if (view.value?.state === 'ready') view.value = { ...view.value, entries: [] };
  announce.value = t('history.cleared');
  emit('changed');
  await nextTick();
  focusTitle();
}

function storeName(entry: HistoryEntryView): string {
  if (!entry.merchantId) return t('history.manualStore');
  return MERCHANT_CATALOG.find((m) => m.id === entry.merchantId)?.displayName ?? entry.merchantId;
}

/** Spec 021: the reason of a completed item never says "the item was created". */
const reasonText = (code: ErrorCode, completed: boolean): string =>
  completed ? completionErrorMessage(code) : errorMessage(code);
/** Complete keeps the default (accent) badge; the other statuses pick the warning or danger variant. */
const statusTone = {
  complete: '',
  partial: 'hb-badge--warning',
  running: 'hb-badge--warning',
  failed: 'hb-badge--danger',
} as const;
const statusKey = (entry: HistoryEntryView) => `history.status.${entry.status}` as MessageKey;
/** "Missing: invoice not sent, photo not sent" — only for a partial import (contracts/ui.md, item 4). */
function missingText(entry: HistoryEntryView): string | null {
  if (entry.status !== 'partial' || entry.missing.length === 0) return null;
  const items = entry.missing.map((m) => t(`history.missing.${m}` as MessageKey));
  return t('history.missingPrefix', [items.join(t('history.listSeparator'))]);
}

/**
 * Instance of an entry (spec 016, FR-026): the one of its `instanceId`, with its CURRENT address; an entry not attached
 * yet is matched by its recorded address. Otherwise none: the recorded address is shown, without a link.
 */
function instanceOf(entry: HistoryEntryView): InstanceView | null {
  if (entry.instanceId) return props.instances.find((i) => i.id === entry.instanceId) ?? null;
  return props.instances.find((i) => i.baseUrl === entry.instance) ?? null;
}
const linkTo = (entry: HistoryEntryView): string | null => {
  const instance = instanceOf(entry);
  return entry.entityId !== null && instance ? itemUrl(instance.baseUrl, entry.entityId) : null;
};
/** With several instances, each entry names its instance. */
const instanceName = (entry: HistoryEntryView): string | null =>
  props.instances.length > 1 ? (instanceOf(entry)?.name ?? null) : null;
</script>

<template>
  <div ref="root" class="history">
    <p v-if="loading" class="muted" role="status">{{ t('popup.loading') }}</p>
    <p v-else-if="loadError" class="error" role="alert">{{ t('history.loadError') }}</p>

    <!-- "Clear all": also while locked, it is the way out after a forgotten passphrase (R5.2). -->
    <div v-if="!loading && !loadError && view" class="toolbar">
      <button
        ref="clearButton"
        class="clear-all hb-btn hb-btn--secondary"
        type="button"
        :disabled="view.state === 'ready' && entries.length === 0"
        @click="askClear"
      >
        {{ t('history.clearAll') }}
      </button>
    </div>
    <div
      v-if="confirming"
      class="confirm-box hb-banner"
      role="group"
      :aria-labelledby="confirmId"
      @keydown.esc.stop="cancelClear"
    >
      <p :id="confirmId">{{ t('history.clearConfirm') }}</p>
      <button class="confirm hb-btn hb-btn--danger" type="button" @click="confirmClear">
        {{ t('history.clearConfirmYes') }}
      </button>
      <button
        ref="cancelButton"
        class="cancel hb-btn hb-btn--secondary"
        type="button"
        @click="cancelClear"
      >
        {{ t('history.cancel') }}
      </button>
    </div>

    <template v-else-if="view?.state === 'locked'">
      <p class="state" role="status">{{ t('history.locked') }}</p>
      <p class="muted">{{ t('history.lockedHint') }}</p>
      <button
        v-if="variant === 'popup'"
        class="primary hb-btn"
        type="button"
        @click="emit('unlock')"
      >
        {{ t('history.unlock') }}
      </button>
      <p v-else class="muted">{{ t('history.lockedOptionsHint') }}</p>
    </template>

    <p v-else-if="view?.state === 'unavailable'" class="muted" role="status">
      {{ t('history.unavailable') }}
    </p>

    <template v-else-if="view?.state === 'ready'">
      <p v-if="!view.enabled" class="notice" role="status">{{ t('history.disabledNotice') }}</p>
      <p v-else-if="entries.length === 0" class="muted" role="status">{{ t('history.empty') }}</p>

      <ul v-if="entries.length" class="list">
        <li
          v-for="group in groups"
          :key="group.entries[0]!.id"
          :class="group.orderNumber === null ? 'single' : 'group'"
        >
          <h3 v-if="group.orderNumber !== null">
            {{ t('history.orderGroup', [group.orderNumber, storeName(group.entries[0]!)]) }}
          </h3>
          <ul class="entries">
            <li
              v-for="entry in group.entries"
              :key="entry.id"
              class="entry hb-history-item"
              :data-id="entry.id"
            >
              <div class="head hb-history-item__head">
                <div class="hb-history-item__main">
                  <strong class="name hb-history-item__title">{{ entry.name }}</strong>
                  <p class="meta hb-history-item__meta">
                    <span class="store">{{ storeName(entry) }}</span>
                    <span>{{ t('history.importedOn', [formatDateTime(entry.importedAt)]) }}</span>
                    <span v-if="entry.purchaseDate">{{
                      t('history.purchasedOn', [formatDate(entry.purchaseDate)])
                    }}</span>
                  </p>
                </div>
                <span
                  class="badge hb-badge"
                  :class="[`badge-${entry.status}`, statusTone[entry.status]]"
                >
                  <Icon
                    v-if="entry.status === 'complete'"
                    name="check"
                    :size="13"
                    class="hb-icon"
                  />{{ t(statusKey(entry)) }}
                </span>
              </div>
              <p v-if="instanceName(entry)" class="instance-name">
                {{ t('history.instanceName', [instanceName(entry) ?? '']) }}
              </p>
              <p v-if="missingText(entry)" class="missing">{{ missingText(entry) }}</p>
              <p v-if="entry.reason" class="reason">
                {{ t('history.reason', [reasonText(entry.reason, entry.completed === true)]) }}
              </p>
              <p v-if="entry.completed" class="completed hb-history-item__note">
                <Icon name="info" :size="14" class="hb-icon" />{{
                  t('completion.historyCompleted')
                }}
              </p>
              <p v-if="entry.interrupted" class="interrupted">{{ t('recovery.interrupted') }}</p>
              <p v-if="entry.resumable" class="resumable">{{ t('history.resumable') }}</p>
              <div class="actions hb-history-item__actions">
                <a
                  v-if="linkTo(entry)"
                  :href="linkTo(entry) ?? undefined"
                  target="_blank"
                  rel="noopener"
                  class="hb-link"
                  :aria-label="t('history.openItemAria', [entry.name])"
                  >{{ t('result.openInHomebox') }}<Icon name="ext" :size="15" class="hb-icon"
                /></a>
                <span v-else-if="entry.entityId" class="muted other">{{
                  t('history.otherInstance', [entry.instance])
                }}</span>
                <button
                  class="delete hb-icon-btn"
                  type="button"
                  :data-id="entry.id"
                  :aria-label="t('history.deleteAria', [entry.name])"
                  @click="remove(entry)"
                >
                  <Icon name="trash" :size="19" />
                  <span class="hb-sr-only">{{ t('history.delete') }}</span>
                </button>
              </div>
            </li>
          </ul>
        </li>
      </ul>
    </template>
    <p class="announce" role="status">{{ announce }}</p>
  </div>
</template>

<style scoped>
.history {
  font-size: 13px;
}
.list,
.entries {
  list-style: none;
  margin: 0;
  padding: 0;
}
.group,
.single {
  margin: 0 0 10px;
}
h3 {
  font-size: var(--text-sm);
  font-weight: 600;
  margin: 8px 0 6px;
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}
.entry {
  margin: 0 0 8px;
}
.name {
  display: block;
  overflow-wrap: anywhere;
}
.badge {
  flex-shrink: 0;
}
.badge-complete {
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
}
.badge-partial {
  background: var(--color-warning-bg);
  color: var(--color-warning-text);
}
.badge-running {
  background: var(--color-warning-bg);
  color: var(--color-warning-text);
}
.badge-failed {
  background: var(--color-danger-bg);
  color: var(--color-danger);
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
  overflow-wrap: anywhere;
}
.instance-name,
.missing,
.reason,
.completed,
.interrupted,
.resumable {
  margin: 4px 0 0;
  overflow-wrap: anywhere;
}
.actions {
  flex-wrap: wrap;
  overflow-wrap: anywhere;
}
.delete {
  margin-left: auto;
}
.other {
  font-size: var(--text-sm);
}
.clear-all {
  height: 36px;
  padding: 0 14px;
  font-size: var(--text-sm);
}
.toolbar {
  display: flex;
  justify-content: flex-end;
  margin: 0 0 6px;
}
.confirm-box {
  flex-wrap: wrap;
  margin: 0 0 8px;
}
.confirm-box p {
  flex-basis: 100%;
  margin: 0;
}
.announce {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  margin: 0;
}
a {
  color: var(--color-accent-text);
}
a:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 1px;
}
.muted {
  color: var(--color-text-muted);
}
.state {
  font-weight: 600;
  margin: 0 0 4px;
}
.notice {
  background: var(--color-warning-bg);
  color: var(--color-warning-text);
  border-radius: var(--radius-sm);
  padding: 6px 8px;
}
.error {
  color: var(--color-danger);
}
</style>
