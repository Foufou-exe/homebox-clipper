import { merchantFor } from '@/content/merchants/registry';
import { browser } from '@/platform';
import { fail, ok, type ErrorCode, type Result } from '@/shared/errors';
import { sendToTab, type DetectedOrder, type DetectResult } from '@/shared/messages';
import type { DetectedPurchase } from '@/shared/types';
import { register } from './router';

export const AMAZON_SCRIPT = '/content-scripts/amazon.js';

/** Idempotent injection (the script ignores a second run). Requires activeTab access. */
export async function injectExtractor(tabId: number): Promise<boolean> {
  try {
    await browser.scripting.executeScript({ target: { tabId }, files: [AMAZON_SCRIPT] });
    return true;
  } catch {
    return false;
  }
}

function withWarnings(purchase: DetectedPurchase): DetectedOrder {
  const warnings: ErrorCode[] = [];
  // Generic detection: the notice of the popup already says to enter the product (issue #184).
  if (purchase.source !== 'generic' && !purchase.products.some((p) => p.name.value !== null))
    warnings.push('PRODUCT_NOT_FOUND');
  // Only an invoice settles the question: a delivery note alone is not an invoice (spec 007, R2.5).
  if (!purchase.documents.some((d) => d.kind === 'invoice')) warnings.push('INVOICE_MISSING');
  return { purchase, warnings };
}

/** Injects the extractor into the tab (access granted by activeTab) if its address is one the script can read. */
async function injectIntoShop(tabId: number): Promise<boolean> {
  let url: URL;
  try {
    const tab = await browser.tabs.get(tabId);
    url = new URL(tab.url ?? '');
  } catch {
    return false;
  }
  // Without a merchant module, the same script falls back to the generic extractor (issue #184).
  return merchantFor(url) !== undefined && (await injectExtractor(tabId));
}

/** Order numbers of the tab, from the page alone: no request to the shop (#260). */
export async function readOrderNumbers(tabId: number): Promise<Result<(string | null)[]>> {
  if (!(await injectIntoShop(tabId))) return fail('NOT_AN_ORDER_PAGE');
  try {
    return (await sendToTab(tabId, { type: 'amazon/numbers' })) ?? fail('NOT_AN_ORDER_PAGE');
  } catch {
    return fail('NOT_AN_ORDER_PAGE');
  }
}

/** Injects the extractor into the active tab and starts detection. */
export async function detect(tabId: number): Promise<Result<DetectResult>> {
  if (!(await injectIntoShop(tabId))) return fail('NOT_AN_ORDER_PAGE');

  let res: Awaited<ReturnType<typeof sendToTab<'amazon/extract'>>>;
  try {
    res = await sendToTab(tabId, { type: 'amazon/extract' });
  } catch {
    return fail('NOT_AN_ORDER_PAGE');
  }
  if (!res?.ok) return res ?? fail('NOT_AN_ORDER_PAGE');

  return ok(
    Array.isArray(res.value) ? { orders: res.value.map(withWarnings) } : withWarnings(res.value),
  );
}

export function registerDetectHandlers(): void {
  register('detect/run', ({ tabId }) => detect(tabId));
  register('detect/numbers', ({ tabId }) => readOrderNumbers(tabId));
}
