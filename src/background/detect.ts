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

/** Injects the extractor into the active tab (access granted by activeTab) and starts detection. */
export async function detect(tabId: number): Promise<Result<DetectResult>> {
  let url: URL;
  try {
    const tab = await browser.tabs.get(tabId);
    url = new URL(tab.url ?? '');
  } catch {
    return fail('NOT_AN_ORDER_PAGE');
  }
  // Without a merchant module, the same script falls back to the generic extractor (issue #184).
  if (!merchantFor(url)) return fail('NOT_AN_ORDER_PAGE');

  if (!(await injectExtractor(tabId))) return fail('NOT_AN_ORDER_PAGE');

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
}
