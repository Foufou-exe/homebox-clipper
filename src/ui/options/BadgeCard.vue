<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { MERCHANT_CATALOG } from '@/content/merchants/catalog';
import { hasOrigin, removeOrigin, requestOrigin } from '@/platform';
import { t } from '@/ui/i18n';

/**
 * "Number on the icon" card: one switch for every shop. The permission for their sites is the setting itself, asked in
 * one prompt, so it stays true when the access is taken back from the browser, and nothing is stored.
 */
// shortcut: a shop added by a later version is counted once the switch is turned off and on again. Offer it on the
// card when shops are added often.
const SHOPS = MERCHANT_CATALOG.map((shop) => shop.origin);

const on = ref(false);

/** On as soon as one shop is allowed: the switch never says "off" while a page is still read. */
async function isOn(): Promise<boolean> {
  try {
    return (await Promise.all(SHOPS.map(hasOrigin))).includes(true);
  } catch {
    return false;
  }
}

onMounted(async () => {
  on.value = await isOn();
});

async function onChange(event: Event) {
  const box = event.target as HTMLInputElement;
  // First statement: the browser only asks on a user gesture.
  const change = box.checked ? requestOrigin(...SHOPS) : removeOrigin(...SHOPS);
  await change.catch(() => undefined);
  box.checked = on.value = await isOn();
}
</script>

<template>
  <section class="card hb-card">
    <div>
      <h2 class="hb-card__title">{{ t('badge.title') }}</h2>
      <p class="intro hb-card__desc">{{ t('badge.intro') }}</p>
    </div>
    <label class="hb-switch">
      <input
        type="checkbox"
        role="switch"
        class="hb-switch__input"
        :checked="on"
        @change="onChange"
      />
      <span class="hb-switch__text hb-switch__label">{{ t('badge.enable') }}</span>
    </label>
    <p class="help">{{ t('badge.help') }}</p>
  </section>
</template>

<style scoped>
.intro,
.help {
  color: var(--color-text-muted);
}
.help {
  font-size: 13px;
  margin: 0;
}
</style>
