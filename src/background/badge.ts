import { MERCHANTS } from '@/content/merchants/registry';
import { browser, hasOrigin } from '@/platform';
import { sendToTab } from '@/shared/messages';
import { injectExtractor } from './detect';

/**
 * Number of products of an order page on the icon, without a click. Only for a shop whose site the user allowed in the
 * options (the permission is the setting), only on its order pages; nothing read is kept or sent.
 */

// shortcut: the page may still be drawing when it is "complete": three looks, then nothing. Watch the page if a shop
// draws its order later than that.
const WAITS_MS = [0, 1000, 3000];

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function productsOn(tabId: number, href: string): Promise<number> {
  const url = new URL(href);
  // The shops alone: the generic detection of other sites never reads without a click.
  const shop = MERCHANTS.some((m) =>
    m.matchesOrderUrl ? m.matchesOrderUrl(url) : m.matchesUrl(url),
  );
  // The address of a tab can be readable without the permission (a click on the icon): it is asked for explicitly.
  if (!shop || !(await hasOrigin(url.origin)) || !(await injectExtractor(tabId))) return 0;
  for (const wait of WAITS_MS) {
    await pause(wait);
    const res = await sendToTab(tabId, { type: 'amazon/count' }).catch(() => undefined);
    if (res?.ok && res.value > 0) return res.value;
  }
  return 0;
}

export async function updateBadge(tabId: number, href: string): Promise<void> {
  const count = await productsOn(tabId, href);
  const tab = await browser.tabs.get(tabId).catch(() => undefined);
  // The tab was closed or moved on while the page was read.
  if (tab?.url !== href) return;
  await browser.action.setBadgeText({ tabId, text: count ? String(count) : '' });
}

/** A shop was allowed or taken back: every open tab is counted again, or cleared. */
async function updateAllBadges(): Promise<void> {
  for (const { id, url } of await browser.tabs.query({})) {
    if (id === undefined) continue;
    if (url) void updateBadge(id, url);
    else void browser.action.setBadgeText({ tabId: id, text: '' });
  }
}

export function registerBadge(): void {
  browser.tabs.onUpdated.addListener((tabId, change, tab) => {
    // The address is only given for the sites the extension has access to.
    const loaded = change.status === 'complete' || (change.url && tab.status === 'complete');
    if (loaded && tab.url) void updateBadge(tabId, tab.url);
  });
  browser.permissions.onAdded.addListener(() => void updateAllBadges());
  browser.permissions.onRemoved.addListener(() => void updateAllBadges());
}
