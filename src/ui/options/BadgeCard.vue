<script setup lang="ts">
import { onMounted, reactive } from 'vue';
import { MERCHANT_CATALOG } from '@/content/merchants/catalog';
import { hasOrigin, removeOrigin, requestOrigin } from '@/platform';
import { t } from '@/ui/i18n';

/**
 * "Number on the icon" card: one box per shop. The permission for the site of the shop is the setting itself, so it
 * stays true when the access is taken back from the browser, and nothing is stored.
 */
const allowed = reactive<Record<string, boolean>>({});

/** A box that cannot be read stays unchecked. */
async function isAllowed(origin: string): Promise<boolean> {
  try {
    return await hasOrigin(origin);
  } catch {
    return false;
  }
}

onMounted(async () => {
  for (const { origin } of MERCHANT_CATALOG) allowed[origin] = await isAllowed(origin);
});

async function onChange(origin: string, event: Event) {
  const box = event.target as HTMLInputElement;
  // First thing of the handler: the browser only asks on a user gesture.
  const change = box.checked ? requestOrigin(origin) : removeOrigin(origin);
  await change.catch(() => undefined);
  // Set on the box itself: a refusal leaves the value unchanged, so Vue would not redraw it.
  box.checked = allowed[origin] = await isAllowed(origin);
}
</script>

<template>
  <section class="card hb-card">
    <div>
      <h2 class="hb-card__title">{{ t('badge.title') }}</h2>
      <p class="intro hb-card__desc">{{ t('badge.intro') }}</p>
    </div>
    <fieldset class="shops">
      <legend>{{ t('badge.legend') }}</legend>
      <label v-for="shop in MERCHANT_CATALOG" :key="shop.origin" class="hb-switch">
        <input
          type="checkbox"
          role="switch"
          class="hb-switch__input"
          :checked="allowed[shop.origin]"
          @change="onChange(shop.origin, $event)"
        />
        <span class="hb-switch__text hb-switch__label">{{ shop.displayName }}</span>
      </label>
    </fieldset>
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
legend {
  color: var(--color-text);
  font-size: 14px;
  font-weight: 600;
  padding: 0;
  margin-bottom: 8px;
}
.shops {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
  gap: 0.75rem 1rem;
  margin: 0;
  padding: 0;
  border: 0;
}
</style>
