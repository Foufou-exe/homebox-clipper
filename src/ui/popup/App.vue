<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { browser } from '@/platform';
import type { ErrorCode } from '@/shared/errors';
import { isMessage, send } from '@/shared/messages';
import type {
  ConfigView,
  ImportDraft,
  InstanceView,
  ManualFile,
  PendingImport,
} from '@/shared/types';
import AppHeader from '@/ui/components/AppHeader.vue';
import Tooltip from '@/ui/components/Tooltip.vue';
import ProjectLinks from '@/ui/components/ProjectLinks.vue';
import ErrorBanner from '@/ui/components/ErrorBanner.vue';
import Icon from '@/ui/components/Icon.vue';
import UpdateBanner from '@/ui/components/UpdateBanner.vue';
import { t } from '@/ui/i18n';
import InstanceBadge from '@/ui/components/InstanceBadge.vue';
import { defaultInstance, instanceById } from '@/ui/instances';
import ResultView from './ResultView.vue';
import OrderFlow from './OrderFlow.vue';
import HistoryView from './HistoryView.vue';
import UnlockView from './UnlockView.vue';

type Screen = 'loading' | 'setup' | 'locked' | 'summary' | 'result';

const screen = ref<Screen>('loading');
const view = ref<ConfigView>({ configured: false });
// Spec 016: each interrupted import is resumed with ITS instance (ResultView resolves it from `pending.instanceId`;
// the single instance for a state written before `instanceId` existed), never the one proposed in the summary.
const instances = computed<InstanceView[]>(() => view.value.instances ?? []);
/** Target of the import just confirmed (spec 016): the result screen shows this instance, never another one. */
const submittedTarget = ref<string | null>(null);
/** Instance of the result screen: the one of the shown imports, else the one just chosen, else the default one. */
const resultInstance = computed(() => {
  const id = pendings.value[0]?.instanceId ?? submittedTarget.value;
  return id ? instanceById(instances.value, id) : defaultInstance(view.value);
});
const tabId = ref<number | null>(null);
const pendings = ref<PendingImport[]>([]);
const running = ref(false);
const error = ref<ErrorCode | null>(null);
/** History view (012): shown next to the current screen, which stays mounted (`v-show`) and keeps its drafts. */
const showHistory = ref(false);
const historyButton = ref<HTMLButtonElement | null>(null);
/** The duplicate check failed for at least one product (spec 015, FR-013): shown on the result screen. Never stored. */
const duplicateCheckFailed = ref(false);
// Reset as soon as the result screen is left (back to the summary, lock…): a later import starts clean.
watch(screen, (s) => {
  if (s !== 'result') duplicateCheckFailed.value = false;
});

function upsert(p: PendingImport) {
  const i = pendings.value.findIndex((x) => x.id === p.id);
  if (i >= 0) pendings.value[i] = p;
  else pendings.value.push(p);
}

const onProgress = (raw: unknown) => {
  if (isMessage(raw) && raw.type === 'import/progress' && raw.pending.tabId === tabId.value) {
    upsert(raw.pending);
  }
};

onMounted(async () => {
  browser.runtime.onMessage.addListener(onProgress);
  // 013: an opening (R3, "every open" lock), then the same view as config/get.
  view.value = await send({ type: 'session/open' });
  openPresencePort();
  await route();
});

/** Presence port (013, R3.2): lets the service worker see this page close. Best effort, carries nothing. */
function openPresencePort() {
  try {
    browser.runtime.connect({ name: 'ui-presence' });
  } catch {
    // not available: the lock at the next opening stays the guarantee
  }
}

async function route() {
  // Migrated key lost or to be encrypted: the configuration must be completed in the options.
  if (!view.value.configured || (view.value.needsPassphrase && view.value.locked)) {
    screen.value = 'setup';
    return;
  }
  if (view.value.locked) {
    screen.value = 'locked';
    return;
  }
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  tabId.value = tab?.id ?? null;
  if (tabId.value === null) {
    screen.value = 'summary';
    return;
  }
  // US4-3: an incomplete import on this page is offered for resume.
  const tabUrl = tab?.url ?? '';
  let unfinished = (await send({ type: 'import/pending', tabId: tabId.value })).filter(
    (p) => p.status !== 'success' && (p.pageUrl === null || tabUrl.startsWith(p.pageUrl)),
  );
  // Several orders can share this address: offer only the imports of an order the page shows. Not while one runs:
  // its progress would arrive during the reading, then be overwritten by this older list.
  if (
    unfinished.some((p) => p.draft.detectedOrderNumber) &&
    !unfinished.some((p) => p.status === 'running')
  ) {
    screen.value = 'loading';
    const shown = await orderNumbersShown(tabId.value);
    // Locked while the page was read: the lock screen stays.
    if (view.value.locked) return;
    if (shown) {
      unfinished = unfinished.filter(
        (p) => !p.draft.detectedOrderNumber || shown.includes(p.draft.detectedOrderNumber),
      );
    }
  }
  if (unfinished.length) {
    pendings.value = unfinished;
    screen.value = 'result';
  } else {
    screen.value = 'summary';
  }
}

/** The shop requests of the page have no time limit of their own: past this, the resume is offered anyway. */
const PAGE_READING_LIMIT_MS = 10_000;

/** Order numbers the tab shows; `null` when in doubt (page not read in time, or an order without number). */
async function orderNumbersShown(id: number): Promise<string[] | null> {
  const res = await Promise.race([
    send({ type: 'detect/run', tabId: id }),
    new Promise<null>((resolve) => setTimeout(resolve, PAGE_READING_LIMIT_MS, null)),
  ]);
  if (!res?.ok) return null;
  const orders = 'orders' in res.value ? res.value.orders : [res.value];
  const numbers = orders.map((o) => o.purchase.orderNumber.value);
  return numbers.every((n) => n !== null) ? numbers : null;
}

async function onUnlocked(next: ConfigView) {
  view.value = next;
  await route();
}

async function lock() {
  view.value = await send({ type: 'session/lock' });
  pendings.value = [];
  screen.value = 'locked';
}

onUnmounted(() => browser.runtime.onMessage.removeListener(onProgress));

async function onSubmit({
  instanceId,
  drafts,
  manualFiles,
  orderLocationId,
  entityTypesRead,
  duplicateCheckFailed: failed,
}: {
  instanceId: string;
  drafts: ImportDraft[];
  manualFiles: ManualFile[];
  orderLocationId: string | null;
  entityTypesRead?: boolean;
  duplicateCheckFailed?: boolean;
}) {
  // Unreachable: the summary that submits is only rendered with a tab.
  /* v8 ignore next -- @preserve */
  if (tabId.value === null) return;
  duplicateCheckFailed.value = failed === true;
  screen.value = 'result';
  running.value = true;
  error.value = null;
  submittedTarget.value = instanceId;
  try {
    // No target known: nothing is sent (no fallback to another instance).
    if (!instanceId) {
      error.value = 'NOT_CONFIGURED';
      return;
    }
    const res = await send({
      type: 'import/start',
      instanceId,
      tabId: tabId.value,
      drafts,
      manualFiles,
      orderLocationId,
      ...(entityTypesRead ? { entityTypesRead } : {}),
    });
    if (res.ok) res.value.forEach(upsert);
    else error.value = res.error;
  } finally {
    running.value = false;
  }
}

function onAbandoned(id: string) {
  pendings.value = pendings.value.filter((p) => p.id !== id);
  if (pendings.value.length === 0) screen.value = 'summary';
}

function openHistory() {
  showHistory.value = true;
}

async function closeHistory() {
  showHistory.value = false;
  await nextTick();
  historyButton.value?.focus();
}

/** "Unlock" from the locked history: back to the existing unlock screen. */
function unlockFromHistory() {
  showHistory.value = false;
  screen.value = 'locked';
}

function openOptions() {
  void browser.runtime.openOptionsPage();
}
</script>

<template>
  <div class="popup">
    <AppHeader>
      <Tooltip v-if="view.configured" :text="t('history.openTitle')">
        <button
          ref="historyButton"
          class="header-icon hb-icon-btn"
          type="button"
          :aria-label="t('history.openAria')"
          :aria-pressed="showHistory"
          @click="openHistory"
        >
          <Icon name="history" :size="20" />
        </button>
      </Tooltip>
      <Tooltip
        v-if="view.configured && !view.locked && !view.needsPassphrase"
        :text="t('popup.lockTitle')"
      >
        <button
          class="header-icon hb-icon-btn"
          type="button"
          :aria-label="t('popup.lockAria')"
          @click="lock"
        >
          <Icon name="lock" :size="20" />
        </button>
      </Tooltip>
      <Tooltip :text="t('popup.optionsLabel')">
        <button
          class="header-icon hb-icon-btn"
          type="button"
          :aria-label="t('popup.optionsLabel')"
          @click="openOptions"
        >
          <Icon name="settings" :size="20" />
        </button>
      </Tooltip>
    </AppHeader>

    <main class="content">
      <UpdateBanner />
      <HistoryView
        v-if="showHistory"
        :instances="instances"
        @close="closeHistory"
        @unlock="unlockFromHistory"
      />
      <div v-show="!showHistory">
        <!-- Outside the v-if chain below: the notice must never hide the summary. -->
        <p
          v-if="view.needsPassphrase && !view.locked && screen !== 'setup'"
          class="notice hb-banner"
          role="alert"
        >
          {{ t('popup.unprotectedPrefix') }}
          <!-- prettier-ignore -->
          <button class="link" type="button" @click="openOptions">
            {{ t('popup.unprotectedLink') }}</button>.
        </p>

        <p v-if="screen === 'loading'" class="muted" role="status">{{ t('popup.loading') }}</p>

        <section v-else-if="screen === 'setup'" class="card hb-card">
          <p v-if="view.needsPassphrase">
            {{ t('popup.setupPassphrase') }}
          </p>
          <p v-else>{{ t('popup.setupConfigure') }}</p>
          <button class="primary" type="button" @click="openOptions">
            {{ t('popup.configureButton') }}
          </button>
        </section>

        <UnlockView v-else-if="screen === 'locked'" :config="view" @unlocked="onUnlocked" />

        <OrderFlow
          v-else-if="screen === 'summary' && tabId !== null"
          :tab-id="tabId"
          :config="view"
          @submit="onSubmit"
        />

        <template v-else-if="screen === 'result'">
          <InstanceBadge v-if="resultInstance" :instance="resultInstance" />
          <ErrorBanner v-if="duplicateCheckFailed" code="DUPLICATE_CHECK_FAILED" tone="warning" />
          <ErrorBanner v-if="error" :code="error">
            <button v-if="error === 'UNAUTHORIZED'" type="button" @click="openOptions">
              {{ t('popup.checkConfiguration') }}
            </button>
            <button v-if="error === 'LOCKED'" type="button" @click="screen = 'locked'">
              {{ t('unlock.submit') }}
            </button>
          </ErrorBanner>
          <ResultView
            :pendings="pendings"
            :instances="instances"
            :running="running"
            :batch-error="error"
            @updated="upsert"
            @abandoned="onAbandoned"
          />
        </template>
      </div>
    </main>
    <footer class="project-footer">
      <ProjectLinks variant="footer" />
    </footer>
  </div>
</template>

<style scoped>
.popup {
  width: 400px;
  max-height: 600px;
  display: flex;
  flex-direction: column;
}
.project-footer {
  flex-shrink: 0;
  background: var(--color-surface);
  border-top: 1px solid var(--color-border);
  padding: 4px 12px;
  font-size: 12px;
  text-align: center;
}
.content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  position: relative; /* the visually hidden texts scroll with it, not with the page */
  padding: 12px 16px 16px;
  scroll-padding-bottom: 96px; /* footer height + margin: a focused field never sits under it */
}
/*
 * Window lower than the popup (page zoom, small screen): the whole page scrolls, so the sticky buttons stay in view.
 * Never a height in vh: the browser sizes the window from the content, the popup would stay stuck at its first size.
 */
@media (max-height: 599px) {
  .popup {
    max-height: none;
  }
  .content {
    overflow-y: visible;
    --sticky-bottom: 0px; /* the buttons now stick to the window, which has no padding to go past */
  }
  :global(html) {
    scroll-padding-bottom: 96px;
  }
}
.card p {
  margin: 0;
}
.card .primary {
  align-self: flex-start;
}
.muted {
  color: var(--color-text-muted);
}
.notice {
  display: block; /* one sentence with a link in it, not three columns */
  margin: 0 0 12px;
  font-size: var(--text-sm);
  background: var(--color-warning-bg);
  color: var(--color-warning-text);
  border-color: transparent;
}
.link {
  border: none;
  padding: 0;
  background: none;
  color: inherit;
  text-decoration: underline;
  font-size: inherit;
}
</style>
