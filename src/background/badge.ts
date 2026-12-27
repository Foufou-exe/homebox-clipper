import { MERCHANTS } from '@/content/merchants/registry';
import { browser, hasOrigin } from '@/platform';
import { ok } from '@/shared/errors';
import { sendToTab } from '@/shared/messages';
import { injectExtractor } from './detect';
import { register } from './router';

/**
 * Number of products of an order page on the icon, without a click. Only for a shop whose site the user allowed in the
 * options (the permission is the setting), only on its order pages; nothing read is kept or sent.
 */

// shortcut: the page may still be drawing when it is "complete": three looks over four seconds, rows drawn later are
// not counted. Watch the page if a shop draws its order later than that.
const WAITS_MS = [0, 1000, 3000];

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The card in the page follows the icon (issue #260). A tab without the script has no card either. */
const showCard = (tabId: number, count: number, url?: string) =>
  sendToTab(tabId, { type: 'amazon/card', count, ...(url && { url }) }).catch(() => undefined);

/** The shops alone: the generic detection of other sites never reads without a click. */
const isShopOrder = (url: URL) =>
  MERCHANTS.some((m) => (m.matchesOrderUrl ? m.matchesOrderUrl(url) : m.matchesUrl(url)));

export async function updateBadge(tabId: number, href: string): Promise<void> {
  const url = new URL(href);
  async function show(count: number) {
    const tab = await browser.tabs.get(tabId).catch(() => undefined);
    // The tab was closed or moved on while the page was read.
    if (tab?.url !== href) return;
    // Asked again at each write: the access may have been taken back meanwhile.
    const shown = count && (await hasOrigin(url.origin)) ? count : 0;
    await browser.action.setBadgeText({ tabId, text: shown ? String(shown) : '' });
    await showCard(tabId, shown, href);
  }
  // The address of a tab can be readable without the permission (a click on the icon): it is asked for explicitly.
  if (!isShopOrder(url) || !(await hasOrigin(url.origin)) || !(await injectExtractor(tabId)))
    return show(0);
  // The highest look wins: rows still appearing are caught up, and a look that fails erases nothing.
  let seen = 0;
  for (const wait of WAITS_MS) {
    await pause(wait);
    // Turned off between two looks: the page is not read again.
    if (!(await hasOrigin(url.origin))) return show(0);
    const res = await sendToTab(tabId, { type: 'amazon/count' }).catch(() => undefined);
    if (res?.ok) seen = Math.max(seen, res.value);
    await show(seen);
  }
}

/** A shop was allowed or taken back: every open tab is counted again, or cleared. */
async function updateAllBadges(): Promise<void> {
  for (const { id, url } of await browser.tabs.query({})) {
    if (id === undefined) continue;
    if (url) void updateBadge(id, url);
    else {
      // Access taken back: the address is hidden now, the page may still hold its card.
      void browser.action.setBadgeText({ tabId: id, text: '' });
      void showCard(id, 0);
    }
  }
}

export function registerBadge(): void {
  // The button of the card. Where the browser does not open the popup, the card says where to click.
  register('card/open', async () => {
    try {
      await browser.action.openPopup();
      return ok(true);
    } catch {
      return ok(false);
    }
  });
  browser.tabs.onUpdated.addListener((tabId, change, tab) => {
    // The address is only given for the sites the extension has access to.
    const loaded = change.status === 'complete' || (change.url && tab.status === 'complete');
    if (loaded && tab.url) void updateBadge(tabId, tab.url);
  });
  browser.permissions.onAdded.addListener(() => void updateAllBadges());
  browser.permissions.onRemoved.addListener(() => void updateAllBadges());
}
