import { downloadDocument } from '@/content/merchants/amazon/download';
import { AMAZON_STORES } from '@/content/merchants/amazon/stores';
import { extractPage, orderNumbers, productCount } from '@/content/merchants/extract-all';
import { GENERIC_EXTRACTOR } from '@/content/merchants/generic';
import { MERCHANTS } from '@/content/merchants/registry';
import { createOrderCard } from '@/content/order-card';
import { browser } from '@/platform';
import { fail, ok } from '@/shared/errors';
import { isMessage, send } from '@/shared/messages';

/**
 * Script injected on demand (scripting.executeScript, R9) in the active tab of an Amazon store, or of any https page
 * without a merchant module (generic extractor, issue #184); also in the order pages of the supported shops when they
 * load, once the number on the icon is turned on.
 * It has no access to storage or to the HomeBox configuration (principle I).
 */
export default defineContentScript({
  // Generated from the table of the stores (no duplicate list). These matches never reach the manifest:
  // the build hook removes the host_permissions WXT derives from them (wxt.config.ts, nothing is static).
  matches: AMAZON_STORES.map((s) => `${s.origin}/*`),
  registration: 'runtime',
  main() {
    const flag = window as unknown as { __homeboxClipper?: boolean };
    if (flag.__homeboxClipper) return;
    flag.__homeboxClipper = true;
    const card = createOrderCard(async () => {
      const res = await send({ type: 'card/open' });
      return res.ok && res.value;
    });

    browser.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
      if (sender.id !== browser.runtime.id || sender.tab !== undefined || !isMessage(raw))
        return false;

      // The store is always the one of the tab (exact origin), never a value read from the message.
      const pageUrl = new URL(location.href);
      // No merchant module: the generic extractor (issue #184), still bound to the exact origin of the tab.
      const merchant =
        MERCHANTS.find((m) => m.matchesUrl(pageUrl)) ??
        (GENERIC_EXTRACTOR.matchesUrl(pageUrl) ? GENERIC_EXTRACTOR : undefined);

      if (raw.type === 'amazon/count') {
        sendResponse(
          ok(
            merchant?.isOrderPage(document, pageUrl)
              ? productCount(merchant, document, pageUrl)
              : 0,
          ),
        );
        return false;
      }

      if (raw.type === 'amazon/numbers') {
        // Refused rather than an empty list off an order page: the popup then keeps offering the resume.
        sendResponse(
          merchant?.isOrderPage(document, pageUrl)
            ? ok(orderNumbers(merchant, document, pageUrl))
            : fail('NOT_AN_ORDER_PAGE'),
        );
        return false;
      }

      if (raw.type === 'amazon/card') {
        // The tab may have moved on while the number was on its way: only the address it was read at gets it.
        if (!raw.count || raw.url === location.href) card.show(raw.count);
        sendResponse(ok(undefined));
        return false;
      }

      if (raw.type === 'amazon/extract') {
        // The extension is open on this page: the card has said what it had to say.
        card.dismiss();
        if (!merchant?.isOrderPage(document, pageUrl)) {
          sendResponse(fail('NOT_AN_ORDER_PAGE'));
          return false;
        }
        // Spec 027: the invoice menus and the product pages are read in parallel; a failure of one never affects the other.
        void extractPage(merchant, document, pageUrl, fetch.bind(window)).then((found) =>
          sendResponse(ok(found)),
        );
        return true;
      }

      if (raw.type === 'amazon/download') {
        if (!merchant) {
          sendResponse(fail('DOWNLOAD_REFUSED'));
          return false;
        }
        // matchesUrl compares the exact origin: pageUrl.origin is the origin of the store (FR-008).
        void downloadDocument(raw.url, pageUrl.origin).then(sendResponse);
        return true;
      }
      return false;
    });
  },
});
