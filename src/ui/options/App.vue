<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { originOf } from '@/background/config/url-policy';
import { browser, requestOrigin } from '@/platform';
import type { ErrorCode } from '@/shared/errors';
import { send } from '@/shared/messages';
import type { ConfigView } from '@/shared/types';
import AppHeader from '@/ui/components/AppHeader.vue';
import ErrorBanner from '@/ui/components/ErrorBanner.vue';
import HistoryCard from './HistoryCard.vue';
import BadgeCard from './BadgeCard.vue';
import LockCard from './LockCard.vue';
import WarrantyCard from './WarrantyCard.vue';
import TagsCard from './TagsCard.vue';
import InstanceBadge from '@/ui/components/InstanceBadge.vue';
import { defaultInstance } from '@/ui/instances';
import { readTargetCollection } from '@/ui/collections';
import CollectionField from './CollectionField.vue';
import DefaultTemplateField from './DefaultTemplateField.vue';
import OrderFieldsSettings from './OrderFieldsSettings.vue';
import OrderLinkSettings from './OrderLinkSettings.vue';
import InstanceForm from './InstanceForm.vue';
import InstancesCard from './InstancesCard.vue';
import PassphraseCard from './PassphraseCard.vue';
import ProjectLinks from '@/ui/components/ProjectLinks.vue';
import UpdateBanner from '@/ui/components/UpdateBanner.vue';
import { t } from '@/ui/i18n';
import { THEME_VALUES, saveTheme, themeLabel, themePreference as theme } from '@/ui/theme';

const view = ref<ConfigView>({ configured: false });
const busy = ref(false);
const error = ref<ErrorCode | null>(null);
const success = ref<string | null>(null);
/** Spec 024 (FR-007): the collection named after a successful test, or why it could not be read. */
const collectionNote = ref<string | null>(null);
/** Side navigation: plain anchors to the cards; the entry last used is the current one (no scroll-spy). */
// Opened on an anchor (#sec-tags…): that entry is the current one.
const activeSection = ref(location.hash.slice(1) || 'sec-instance');
const sections = computed(() => [
  { id: 'sec-instance', label: multi.value ? t('options.instancesTitle') : t('options.title') },
  { id: 'sec-lock', label: t('lock.settings.title') },
  { id: 'sec-history', label: t('options.historyTitle') },
  { id: 'sec-warranty', label: t('warranty.settings.title') },
  { id: 'sec-tags', label: t('tags.settings.title') },
  { id: 'sec-badge', label: t('badge.title') },
  { id: 'sec-appearance', label: t('options.appearance') },
  { id: 'sec-help', label: t('options.helpTitle') },
]);
const historyCard = ref<InstanceType<typeof HistoryCard> | null>(null);
/**
 * Spec 016: from two instances on, one card per instance (InstancesCard). With a single instance, the page keeps
 * its former form (address, key, passphrase), which changes this instance (`instance/update`), with its name.
 */
const multi = computed(() => (view.value.instances?.length ?? 0) > 1);
const current = computed(() => defaultInstance(view.value));

async function refresh() {
  view.value = await send({ type: 'config/get' });
}

/** 013: the first load is an opening (R3, "every open" lock); the following refreshes stay config/get. */
onMounted(async () => {
  view.value = await send({ type: 'session/open' });
  try {
    browser.runtime.connect({ name: 'ui-presence' });
  } catch {
    // not available: the lock at the next opening stays the guarantee
  }
  document.addEventListener('visibilitychange', onVisibility);
});

onUnmounted(() => document.removeEventListener('visibilitychange', onVisibility));

/**
 * Back to a hidden tab: the displayed state follows an automatic lock that happened meanwhile. Only the view is
 * reloaded; the form keeps what is being typed.
 */
async function onVisibility() {
  if (document.visibilityState !== 'visible') return;
  view.value = await send({ type: 'config/get' });
}

async function onTheme() {
  await saveTheme(theme.value);
}

/** First installation (`instance/add`, new passphrase): same messages as the former form. */
async function onFirstInstance({ error: code }: { name: string; error: ErrorCode | null }) {
  error.value = code;
  success.value = code ? null : t('options.savedAndConnected');
  await refresh();
}

/** Single instance changed (`instance/update`): the form shows its own messages; the view is reloaded. */
async function onSaved() {
  error.value = null;
  success.value = null;
  await refresh();
}

async function onChanged(history?: boolean) {
  await refresh();
  if (history) await historyCard.value?.reload();
}

/** Single instance: the session's test button (`instance/test`). */
async function test() {
  const instance = current.value;
  if (!instance) return;
  error.value = null;
  success.value = null;
  collectionNote.value = null;
  busy.value = true;
  try {
    const result = await send({ type: 'instance/test', instanceId: instance.id });
    if (result.ok) {
      success.value = t('options.connected');
      collectionNote.value = noteOf(await readTargetCollection(instance.id));
    } else error.value = result.error;
  } finally {
    busy.value = false;
    await refresh();
  }
}

/** Text of the target collection after a test: its name, or the message of the error that prevented reading it. */
function noteOf(target: Awaited<ReturnType<typeof readTargetCollection>>): string | null {
  if (!target) return null;
  return 'name' in target ? t('collections.testTarget', [target.name]) : t(`error.${target.error}`);
}

/** The origin permission was withdrawn from the browser settings: asked again in the click (user gesture). */
async function requestAccess() {
  const instance = current.value;
  if (!instance) return;
  const granted = await requestOrigin(originOf(instance.baseUrl)).catch(() => false);
  if (granted) error.value = null;
}

async function lock() {
  view.value = await send({ type: 'session/lock' });
  success.value = null;
}

/** Global deletion (every instance), with its own wording from two instances on (US4-9). */
async function remove() {
  if (!window.confirm(multi.value ? t('options.confirmDeleteAll') : t('options.confirmDelete')))
    return;
  await send({ type: 'config/delete' });
  success.value = null;
  error.value = null;
  await refresh();
  // The history was erased with the configuration (FR-009).
  await historyCard.value?.reload();
}
</script>

<template>
  <AppHeader :subtitle="t('options.subtitle')" />
  <div class="options">
    <nav class="side-nav" :aria-label="t('options.navLabel')">
      <a
        v-for="section in sections"
        :key="section.id"
        :href="`#${section.id}`"
        :aria-current="activeSection === section.id ? 'true' : undefined"
        @click="activeSection = section.id"
      >
        {{ section.label }}
      </a>
    </nav>
    <main class="sections">
      <UpdateBanner />
      <section id="sec-instance" class="card hb-card">
        <div>
          <h1 class="hb-card__title">
            {{ multi ? t('options.instancesTitle') : t('options.title') }}
          </h1>
          <p class="intro hb-card__desc">
            {{ t('options.intro') }}
          </p>
        </div>

        <InstanceBadge v-if="view.configured && !multi && current" :instance="current" />

        <p v-if="view.needsPassphrase" class="notice" role="alert">
          {{ t('options.legacyKeyNotice') }}
        </p>

        <div v-if="view.configured && !view.needsPassphrase" class="session">
          <span v-if="view.locked" class="chip">{{ t('options.locked') }}</span>
          <span v-if="view.locked">{{ t('options.lockedHint') }}</span>
          <template v-else>
            <span class="chip">{{ t('options.unlocked') }}</span>
            <span class="session-hint">{{ t('options.unlockedHint') }}</span>
            <button
              v-if="!multi"
              type="button"
              class="hb-btn hb-btn--secondary"
              :disabled="busy"
              @click="test"
            >
              {{ t('options.test') }}
            </button>
            <button type="button" class="hb-btn hb-btn--secondary" :disabled="busy" @click="lock">
              {{ t('options.lock') }}
            </button>
          </template>
        </div>

        <PassphraseCard
          v-if="view.configured && !view.needsPassphrase"
          :view="view"
          @changed="refresh"
        />

        <ErrorBanner v-if="error" :code="error">
          <button
            v-if="error === 'PERMISSION_DENIED' && view.configured"
            type="button"
            class="hb-btn hb-btn--secondary"
            @click="requestAccess"
          >
            {{ t('instances.requestAccess') }}
          </button>
        </ErrorBanner>
        <p v-if="success" class="success" role="status">{{ success }}</p>
        <p v-if="success && collectionNote" class="collection-note">{{ collectionNote }}</p>

        <InstanceForm v-if="!view.configured" :view="view" @done="onFirstInstance" />

        <InstanceForm
          v-else-if="!multi && current"
          :view="view"
          mode="edit"
          :instance="current"
          plain-ids
          @done="onSaved"
        >
          <template #actions="{ busy: saving }">
            <button
              type="button"
              class="hb-btn hb-btn--danger"
              :disabled="saving || busy"
              @click="remove"
            >
              {{ t('options.deleteConfig') }}
            </button>
          </template>
        </InstanceForm>
        <!-- Spec 024: target collection of the single instance (FR-001). -->
        <CollectionField
          v-if="view.configured && !multi && current"
          :instance="current"
          :locked="view.locked !== false || view.needsPassphrase === true"
          @changed="refresh"
        />
        <!-- Spec 018: default template of the single instance (FR-024). -->
        <DefaultTemplateField
          v-if="view.configured && !multi && current"
          :instance="current"
          :locked="view.locked !== false || view.needsPassphrase === true"
        />
        <!-- Spec 019: order fields setting of the single instance (FR-001). -->
        <OrderFieldsSettings
          v-if="view.configured && !multi && current"
          :instance="current"
          :locked="view.locked !== false || view.needsPassphrase === true"
        />

        <!-- Spec 025: link to the order page, setting of the single instance (FR-001). -->
        <OrderLinkSettings
          v-if="view.configured && !multi && current"
          :instance="current"
          :locked="view.locked !== false || view.needsPassphrase === true"
        />

        <InstancesCard v-if="view.configured" :view="view" @changed="onChanged" />

        <div v-if="multi" class="actions">
          <button type="button" class="hb-btn hb-btn--danger" :disabled="busy" @click="remove">
            {{ t('options.deleteAll') }}
          </button>
        </div>
      </section>

      <LockCard id="sec-lock" />

      <HistoryCard id="sec-history" ref="historyCard" :instances="view.instances ?? []" />

      <WarrantyCard id="sec-warranty" />

      <TagsCard id="sec-tags" />

      <BadgeCard id="sec-badge" />

      <section id="sec-appearance" class="card hb-card">
        <h2 class="hb-card__title">{{ t('options.appearance') }}</h2>
        <fieldset class="hb-segmented">
          <legend class="hb-sr-only">{{ t('theme.legend') }}</legend>
          <label v-for="value in THEME_VALUES" :key="value" class="hb-segmented__option">
            <input v-model="theme" type="radio" name="theme" :value="value" @change="onTheme" />
            {{ themeLabel(value) }}
          </label>
        </fieldset>
      </section>

      <section id="sec-help" class="card hb-card">
        <div>
          <h2 class="hb-card__title">{{ t('options.helpTitle') }}</h2>
          <p class="intro hb-card__desc">{{ t('options.helpIntro') }}</p>
        </div>
        <ProjectLinks variant="buttons" />
      </section>
    </main>
  </div>
</template>

<style scoped>
/* Two columns; below ~720px the wrapped nav stacks above the cards (flex-wrap, no media query). */
.options {
  max-width: 1120px;
  margin: 0 auto;
  padding: 32px 24px 72px;
  display: flex;
  flex-wrap: wrap;
  gap: 32px;
  align-items: flex-start;
}
.side-nav {
  flex: 0 1 220px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  position: sticky;
  top: 16px;
}
.side-nav a {
  min-height: 44px;
  display: flex;
  align-items: center;
  padding: 0 14px;
  border-radius: var(--radius-md);
  text-decoration: none;
  font-size: 14px;
  font-weight: 500;
  color: var(--color-text-muted);
}
.side-nav a:hover {
  background: var(--color-hover);
}
.side-nav a[aria-current='true'] {
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
  font-weight: 600;
}
.side-nav a:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}
.sections {
  flex: 999 1 560px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.sections .card {
  margin: 0;
  padding: 24px;
  scroll-margin-top: 16px;
}
/* The row wraps under ~860px: from there the nav is stacked above the cards and must not stick over them. */
@media (max-width: 900px) {
  .side-nav {
    position: static;
    flex: 0 0 100%;
    min-width: 0;
    flex-direction: row;
    overflow-x: auto;
    scrollbar-width: thin;
  }
  .side-nav a {
    flex: none;
    white-space: nowrap;
  }
  .side-nav a:focus-visible {
    outline-offset: -2px; /* the row that scrolls would cut it */
  }
}
@media (forced-colors: active) {
  .side-nav a[aria-current='true'] {
    forced-color-adjust: none;
    background: Highlight;
    color: HighlightText;
    --color-focus: CanvasText; /* this entry keeps its colours: its ring would keep the app's one */
  }
}
@media (forced-colors: active) and (max-width: 900px) {
  .side-nav a[aria-current='true'] {
    --color-focus: HighlightText; /* the ring is drawn inside the entry, on Highlight */
    outline-offset: -4px; /* at the very edge a light ring would merge with the page around */
  }
}
.intro {
  color: var(--color-text-muted);
}
.actions {
  display: flex;
  gap: 8px;
}
.session {
  display: flex;
  align-items: center;
  gap: 10px 16px;
  flex-wrap: wrap;
  padding: 14px 16px;
  background: var(--color-surface-raised);
  border-radius: var(--radius-lg);
  font-size: 13.5px;
  color: var(--color-text-muted);
}
.session-hint {
  flex: 1;
}
.notice {
  background: var(--color-warning-bg);
  color: var(--color-warning-text);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  font-size: 13px;
  margin: 0;
}
.success {
  background: var(--color-accent-soft);
  color: var(--color-accent-text);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  margin: 0;
}
.collection-note {
  font-size: 13px;
  margin: -12px 0 0;
  overflow-wrap: anywhere;
}
</style>
