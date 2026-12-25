<script setup lang="ts">
import { computed, ref } from 'vue';
import type { DuplicateMatch } from '@/shared/types';
import ErrorBanner from '@/ui/components/ErrorBanner.vue';
import { t } from '@/ui/i18n';
import { choiceIn, primaryLabel, type LineChoice } from '@/ui/popup/completion';

/** Products concerned by the duplicate check (spec 015): a group only exists with at least one item. */
export interface DuplicateGroup {
  key: string;
  /** Name of the draft at confirmation time. */
  product: string;
  /** Certain duplicates (same order number and same name). */
  matches: DuplicateMatch[];
  /** Similar items (close name, at most 5). */
  similar: DuplicateMatch[];
  moreSimilar: boolean;
}

/**
 * Duplicate dialog (spec 015) with the choice of each product (spec 021, contracts/ui-completion.md §1): create a new
 * item or complete one of the items listed. Nothing is sent from here: the summary acts on the events.
 */
const props = defineProps<{
  groups: DuplicateGroup[];
  /** Names of the products that could not be checked. */
  unchecked: string[];
  /** Choice of each product, by line key; `create` when absent (FR-001). */
  choices: ReadonlyMap<string, LineChoice>;
  /** Previews in flight: the choices and the buttons are disabled. */
  previewing: boolean;
  submitting: boolean;
  /** Prefix of the identifiers (unique in the page). */
  idPrefix: string;
}>();
const emit = defineEmits<{ choose: [key: string, choice: LineChoice]; cancel: []; primary: [] }>();

const cancelButton = ref<HTMLButtonElement | null>(null);

const chosenValue = (key: string): string => {
  const choice = choiceIn(props.choices, key);
  return choice.kind === 'complete' ? choice.entityId : 'create';
};
function setChoice(key: string, match: DuplicateMatch | null) {
  emit(
    'choose',
    key,
    match
      ? { kind: 'complete', entityId: match.id, itemName: match.name, url: match.url }
      : { kind: 'create' },
  );
}
/** Identifier of the radio of one item of one group (the same item may be listed under several products). */
const radioId = (group: number, list: 'm' | 's', index: number) =>
  `${props.idPrefix}-complete-${group}-${list}-${index}`;
const duplicatesLabel = (groups: DuplicateGroup[]) =>
  primaryLabel(groups.map((g) => choiceIn(props.choices, g.key)));
/** Creating a certain duplicate is possible, never the highlighted action. */
const createsDuplicate = computed(
  () =>
    props.groups.some((g) => g.matches.length > 0) &&
    props.groups.every((g) => choiceIn(props.choices, g.key).kind === 'create'),
);

/** FR-020: the focus goes to the action without effect when the dialog opens. */
defineExpose({ focus: () => cancelButton.value?.focus({ preventScroll: true }) });
</script>

<template>
  <div
    class="dialog hb-card"
    role="alertdialog"
    aria-labelledby="dup"
    aria-describedby="dup-help"
    @keydown.esc.prevent.stop="emit('cancel')"
  >
    <ErrorBanner id="dup" code="DUPLICATE_SUSPECTED" tone="warning" />
    <p id="dup-help">{{ t('duplicates.help') }}</p>
    <section v-for="(g, gi) in groups" :key="g.key" class="dup-group">
      <h3>{{ g.product }}</h3>
      <!-- Spec 021: native radios, « Create a new item » checked by default; no link nor button added. -->
      <fieldset class="dup-choice">
        <legend>{{ t('completion.choiceLegend', [g.product]) }}</legend>
        <label class="pick">
          <input
            type="radio"
            :name="`${idPrefix}-choice-${gi}`"
            value="create"
            :checked="chosenValue(g.key) === 'create'"
            :disabled="previewing"
            @change="setChoice(g.key, null)"
          />
          <span>{{ t('completion.createNew') }}</span>
        </label>
        <template v-if="g.matches.length">
          <h4>{{ t('duplicates.safeTitle') }}</h4>
          <p class="muted">{{ t('duplicates.safeHelp') }}</p>
          <ul>
            <li v-for="(m, mi) in g.matches" :key="m.id">
              <input
                :id="radioId(gi, 'm', mi)"
                type="radio"
                :name="`${idPrefix}-choice-${gi}`"
                :value="m.id"
                :checked="chosenValue(g.key) === m.id"
                :disabled="previewing"
                :aria-labelledby="`${radioId(gi, 'm', mi)}-txt ${radioId(gi, 'm', mi)}-link`"
                @change="setChoice(g.key, m)"
              />
              <span :id="`${radioId(gi, 'm', mi)}-txt`" class="complete-text">{{
                t('completion.completeItem')
              }}</span>
              <a
                :id="`${radioId(gi, 'm', mi)}-link`"
                :href="m.url"
                target="_blank"
                rel="noopener"
                >{{ m.name }}</a
              >
            </li>
          </ul>
        </template>
        <template v-if="g.similar.length">
          <h4>{{ t('duplicates.similarTitle') }}</h4>
          <p class="muted">{{ t('duplicates.similarHelp') }}</p>
          <ul>
            <li v-for="(m, mi) in g.similar" :key="m.id">
              <input
                :id="radioId(gi, 's', mi)"
                type="radio"
                :name="`${idPrefix}-choice-${gi}`"
                :value="m.id"
                :checked="chosenValue(g.key) === m.id"
                :disabled="previewing"
                :aria-labelledby="`${radioId(gi, 's', mi)}-txt ${radioId(gi, 's', mi)}-link`"
                @change="setChoice(g.key, m)"
              />
              <span :id="`${radioId(gi, 's', mi)}-txt`" class="complete-text">{{
                t('completion.completeItem')
              }}</span>
              <a
                :id="`${radioId(gi, 's', mi)}-link`"
                :href="m.url"
                target="_blank"
                rel="noopener"
                >{{ m.name }}</a
              >
            </li>
          </ul>
          <p v-if="g.moreSimilar" class="muted">{{ t('duplicates.moreSimilar') }}</p>
        </template>
      </fieldset>
    </section>
    <template v-if="unchecked.length">
      <p>{{ t('duplicates.unchecked') }}</p>
      <ul>
        <li v-for="(name, i) in unchecked" :key="i">{{ name }}</li>
      </ul>
    </template>
    <div class="actions">
      <button
        ref="cancelButton"
        class="hb-btn hb-btn--secondary"
        type="button"
        :disabled="previewing"
        @click="emit('cancel')"
      >
        {{ t('summary.cancel') }}
      </button>
      <button
        class="hb-btn"
        :class="createsDuplicate ? 'hb-btn--secondary' : 'primary'"
        type="button"
        :disabled="submitting || previewing"
        @click="emit('primary')"
      >
        {{ duplicatesLabel(groups) }}
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Same look as the dialogs of the summary (`.dialog` there): scoped styles do not reach inside this component. */
.dialog {
  background: var(--color-surface);
  border: 1px solid var(--color-accent);
  border-radius: var(--radius-lg);
  padding: 16px;
  gap: 12px;
  margin: 0;
}
.dialog p {
  margin: 0;
}
.muted {
  color: var(--color-text-muted);
}
.pick {
  display: flex;
  align-items: center;
  min-height: 24px;
  gap: 6px;
  color: var(--color-text);
  font-size: 13px;
}
.pick input {
  width: auto;
}
li a {
  display: inline-block;
  padding: 4px 0;
}
.dup-group {
  margin: 8px 0;
}
.dup-group h3,
.dup-group h4 {
  margin: 6px 0 4px;
  font-size: 13px;
}
.dup-group ul {
  margin: 0 0 6px;
}
.dup-choice {
  border: none;
  margin: 0;
  padding: 0;
}
.dup-choice legend {
  padding: 0;
  font-size: 13px;
}
.dup-choice li input {
  width: auto;
  margin: 0 4px 0 0;
}
.complete-text {
  margin-right: 4px;
}
/* Always in view: the button that takes the focus never scrolls the title away. */
.actions {
  position: sticky;
  bottom: var(--sticky-bottom, -16px); /* past the padding of .content (App.vue) */
  margin: 0 -16px -16px;
  padding: 12px 16px 16px;
  border-radius: 0 0 var(--radius-lg) var(--radius-lg);
  background: var(--color-surface);
  display: flex;
  gap: 8px;
}
.actions .hb-btn {
  flex: 1;
  padding: 0 12px;
  white-space: normal;
}
</style>
