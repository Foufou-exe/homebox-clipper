<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';

/**
 * Tooltip of an icon button (issue #264), instead of the browser's `title`: in the theme, and also shown to the
 * keyboard. The button keeps its own `aria-label`; this text is for the eyes only.
 */
defineProps<{ text: string }>();

const root = ref<HTMLElement>();
const label = ref<HTMLElement>();
const dismissed = ref(false);

// Escape closes it without moving the pointer or the keyboard (WCAG 1.4.13). Prevented, or the browser would close the
// whole popup: only for a label on screen, not one still waiting to show.
function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape' || dismissed.value || !label.value) return;
  if (getComputedStyle(label.value).visibility !== 'visible') return;
  event.preventDefault();
  dismissed.value = true;
}
// Closed by Escape or a press of the pointer, it comes back only once both the pointer and the keyboard are gone.
function onPointerLeave() {
  if (!root.value?.querySelector(':focus-visible')) dismissed.value = false;
}
function onFocusOut() {
  if (!root.value?.matches(':hover')) dismissed.value = false;
}
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <span
    ref="root"
    class="tip"
    :class="{ dismissed }"
    @pointerdown="dismissed = true"
    @pointerleave="onPointerLeave"
    @focusout="onFocusOut"
  >
    <slot />
    <span ref="label" class="text" aria-hidden="true">{{ text }}</span>
  </span>
</template>

<style scoped>
.tip {
  position: relative;
  display: inline-flex;
}
/* Right-aligned on its button: never past the edge of the popup. No gap, so the pointer can reach it. */
.text {
  position: absolute;
  top: 100%;
  right: 0;
  z-index: 10;
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  background: var(--color-text);
  color: var(--color-bg);
  font-size: var(--text-xs);
  white-space: nowrap;
  visibility: hidden;
}
/* A short wait under the pointer, none for the keyboard. */
.tip:hover > .text {
  visibility: visible;
  transition: visibility 0s 0.4s;
}
.tip:has(:focus-visible) > .text {
  visibility: visible;
  transition: none;
}
/* One at a time: the button under the pointer wins over the one that holds the keyboard. */
.tip:hover:not(.dismissed) ~ .tip > .text,
.tip:has(~ .tip:hover:not(.dismissed)) > .text {
  visibility: hidden;
  transition: none;
}
.tip.dismissed > .text {
  visibility: hidden;
  transition: none;
}
</style>
