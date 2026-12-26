---
title: "Adding a merchant"
description: "Step-by-step guide to support a new online shop."
---

**Who this page is for**: contributors who want the extension to read the order pages of a new online
shop. At the end, the popup detects a purchase on that shop and `bun run ci` passes.

A merchant is either a JSON file that describes its order page, or an independent module: a folder, its catalog
entry and a line in the registry.
Neither the HomeBox client, nor the import orchestrator, nor the interface has to change.

## Before you start

- The project is [set up](/homebox-clipper/contributing/development-setup/) and `bun run ci` passes.
- A [local HomeBox instance](/homebox-clipper/contributing/local-homebox-instance/) runs, to try things end to end.
- You have an account on the shop, with at least one past order whose details page you can open.
- Optional but recommended: a [merchant request](https://github.com/Foufou-exe/homebox-clipper/issues/new?template=merchant-request.yml)
  issue, so nobody else works on the same shop.

Read [Architecture](/homebox-clipper/contributing/architecture/) first if you do not know the code yet.

## Without code: describe the shop in a file

Try this first. If each field of the order page has its own element, a JSON file is enough: no module to write,
and you can skip steps 1 to 4.

1. Capture and anonymize a real order page: see [Fixtures and tests](#5-fixtures-and-tests). Every selector must come
   from that page, never from a guess.
2. Create `src/content/merchants/declared/<shop>.json`. This is the complete file of Boulanger:

```json
{
  "id": "boulanger.com",
  "displayName": "Boulanger",
  "origin": "https://www.boulanger.com",
  "status": "testing",
  "defaultCurrency": "EUR",
  "country": "FR",
  "ownSellers": ["Boulanger"],
  "tagName": "Boulanger",
  "seenIn": "tests/fixtures/boulanger/real-orders-list.html",
  "seenAt": "https://www.boulanger.com/account/my-orders/finished/",
  "orderPaths": ["/account/my-orders"],
  "language": "fr",
  "orderNumberLabel": "N°",
  "imageHosts": ["boulanger.scene7.com"],
  "imageQuery": "wid=1000&hei=1000&fit=constrain,0&fmt=jpeg",
  "selectors": {
    "order": ".ordersList article.order",
    "orderNumber": [".orderHeader .orderId", ".orderId"],
    "orderDate": [".orderMetaRow time", ".orderHeader time"],
    "total": [".orderMetaRow strong", ".orderHeader strong"],
    "product": ".productSection",
    "productName": [".productSheetLink", ".productLabel"],
    "productPrice": [".productPrice", ".productInfo p"],
    "productImage": [".thumbnailWrapper img", "img.thumbnail"]
  }
}
```

3. Add two short lines of code, copied from the Boulanger ones: the import and the name in the list of
   `src/content/merchants/declared/index.ts`, and the identifier in `MerchantId` (`src/shared/merchant-ids.ts`).
4. Continue with [step 6](#6-update-merchantsmd).

| Field | Content |
|-------|---------|
| `id` | Domain of the shop, without `www`. Never renamed later. |
| `displayName`, `tagName` | Name shown in the interface and written into HomeBox, and tag proposed. `tagName`: letters only. |
| `origin` | `https://` and the exact host, without a final `/`. |
| `status` | `testing`, then `supported` once checked on real orders. |
| `defaultCurrency` | `EUR`, `GBP` or `USD`: proposed when no price is read. |
| `country`, `ownSellers` | See [Warranty](#warranty-optional). A file does not read the seller, so the legal warranty is proposed only with `"ownSellers": "any"` (shop without marketplace). In a file, `country: "US"` also reads `03/04/2026` as March 4. |
| `seenIn` | Anonymized page where you saw the selectors. |
| `seenAt` | Address of that page, copied from the browser. Leave out what follows the `?`, and replace an order number with `999-0000000-0000001`. |
| `orderPaths` | Paths of the order pages, without a final `/`. The pages below them are included. |
| `language` | Language of the page: `fr`, `en`, `de`, `es`, `it` or `nl`. Used for month names and prices. |
| `orderNumberLabel` | Optional. Text before the number in the same element, such as `N°`. The number itself has 5 to 40 capital letters, digits or hyphens. |
| `imageHosts` | Exact hosts of the product photos, `[]` for no photo. |
| `imageQuery` | Optional. Replaces what follows the `?` in the photo address, to ask for a larger photo. |

In `selectors`, `order` is the block of one order and `product` the block of one product inside it: one CSS selector
each. The other fields are lists, tried in order: `orderNumber`, `orderDate`, `total` and the optional `invoiceLink`
are searched inside the order, `productName`, `productPrice` and the optional `productImage` inside the product.
`invoiceLink` finds the links that open the invoice PDF, on the same host as the page.

`tests/unit/declared-merchants.test.ts` checks every file: it names a missing, unknown or invalid field, then reads the
page of `seenIn` and fails if the number, date, total, product name or price is not found. To run it alone:

```bash
bunx vitest run tests/unit/declared-merchants.test.ts
```

**Write a module instead** (steps 1 to 4) if the shop needs one of these, which a file cannot describe:

- a quantity (a file always gives 1) or the name of the seller (the popup proposes the name of the shop);
- an invoice behind a menu or a button without an address;
- a value that has to be cut out of a longer text, or an order number in lower case;
- the warranty written on the page, or details read from the product page.

## 1. The `MerchantExtractor` contract

Defined in `src/content/merchants/types.ts`:

| Member | Role |
|--------|------|
| `id` | Merchant identifier, of type `MerchantId` (`src/content/merchants/catalog.ts`), today one per Amazon store (`'amazon.fr'`, `'amazon.de'`...). Never renamed: it is persisted in `DraftPhoto.merchantId`. |
| `displayName` | Name shown in the interface and written into HomeBox ("Amazon.de"). |
| `domains: readonly string[]` | The merchant's domains (for example `['www.amazon.de']`). Source of the check that keeps `MERCHANTS.md` up to date. |
| `imageHosts: readonly string[]` | **Required.** **Exact** hosts allowed for the product photo (no suffix or wildcard). An empty list means "no photo for this merchant". |
| `matchesUrl(url)` | True if the URL belongs to this merchant; tested **before any injection**. |
| `isOrderPage(doc, pageUrl)` | True if the document is an order details page (DOM marker, or known path and readable order number). |
| `extract(doc, pageUrl)` | **Pure** extraction: no network, no side effect, never throws. Returns a `DetectedPurchase`. |
| `resolveDocuments(doc, pageUrl, fetchSameOrigin)` | Resolves the real PDF URLs ("Invoice" menu, etc.), same origin only. |
| `extractOrders(doc, pageUrl)` | **Optional**: all the orders of a page that lists several (see below). |

Each extracted field is a `Field<T>`: either a value, or explicitly absent (with a reason). The core of the
extension depends only on this contract, never on the DOM.

For the photo, `extract` applies `isAllowedImageUrl(src, imageHosts)` (`src/shared/image.ts`) then, if
needed, a pure resolution rewrite (`toPhotoUrl` for Amazon), and puts the result in `imageUrl`. The service
worker rechecks the URL before the `fetch`. **CORS question**: the photo is retrieved by an anonymous
`fetch` from the service worker, with no added permission; the merchant's CDN must therefore answer with a
suitable `Access-Control-Allow-Origin` header. Otherwise the photo fails cleanly (`PHOTO_UNAVAILABLE`) and
a decision specific to that merchant is needed before adding any access. When the maintainer accepts one, list the
image host in `PHOTO_PERMISSION_HOSTS` (`src/shared/image.ts`): the summary then shows an **Allow photos** button
that asks for this optional permission (Cdiscount).

### A page that lists several orders

If the shop shows several orders on one page, add the optional `extractOrders(doc, pageUrl)`. Pure like
`extract`, it returns one `DetectedPurchase` per order, in page order. With two orders or more, the popup asks
which one to import, then opens the usual summary; with one or none, `extract` is used as usual.

- Search each field **inside the block of its order**, never in the whole page: otherwise an invoice or a date
  ends up on the wrong order.
- Never drop an order that you cannot read: return it with `not_found` fields. The list flags it.
- `isOrderPage` must accept this page.
- `documents` must be complete: with several orders, `resolveDocuments` and `resolveProductIdentifiers` are not
  called.
- Set `total` if the page shows it: the list displays it.

Test that the products and invoices of two orders never mix; `tests/unit/several-orders.test.ts` is an example.

## 2. Create the module

In `src/content/merchants/<merchant>/`, modeled on `amazon/` (one module for several stores of the same
merchant, parameterized by a table: `amazon/stores.ts`; page-language texts in `amazon/page-locales.ts`):

| File | Content |
|------|---------|
| `selectors.ts` | The **only** file containing selectors. For each field, an ordered list from the most specific to the most general. |
| `parse.ts` | Pure parsing functions (price, dates, order number, quantity). |
| `extractor.ts` | The object implementing `MerchantExtractor`, with the fallback-selector helper. |

Rules: a selector that fails falls through to the next; no DOM dependency outside this folder.

## 3. Injected script: nothing to create

All merchants share one script, `src/entrypoints/amazon.content.ts` (the name is historical). The service
worker injects it on demand: when the popup opens, thanks to `activeTab`, and, for a shop turned on for the number on
the icon, when one of its order pages loads (if your `matchesUrl` takes the whole site, give `matchesOrderUrl` too).
`injectExtractor` in
`src/background/detect.ts` always loads this file, for detection and for the invoice download. The script
then picks the extractor in `MERCHANTS` whose `matchesUrl` is true for the page, so the declaration of
step 4 is enough. Do not create a `<merchant>.content.ts`: nothing would inject it. Leave the `matches` of the
script as they are too: they play no part in this injection.

Invoices go through the shared `downloadDocument` (`src/content/merchants/amazon/download.ts`): it runs in the
page context (first-party cookies), refuses any origin other than the page's, and checks the PDF and its
size. If your shop needs something else (invoices on another domain, for example), describe it in the issue
or the pull request before writing code: the shared script has to change.

No host permission must be added to the manifest: if your merchant seems to require one, say so and
justify it in the pull request.

## 4. Declare the merchant in the registry

`src/content/merchants/registry.ts` exports `MERCHANTS`, the list of extractors. Add yours: the service
worker keeps the first extractor whose `matchesUrl` is true for the active tab.

Also add its identifier to `MerchantId` (`src/shared/merchant-ids.ts`) and its entry to `MERCHANT_CATALOG`
(`src/content/merchants/catalog.ts`), which the interface reads. Both lists hold the
Amazon stores (built from `AMAZON_STORES`), then the other shops: append yours. A shop described
by a JSON file gets both from its file.

### Warranty (optional)

The warranty proposed in the summary needs two entries in the catalog (`CatalogEntry`): `country` (ISO code of
the store) and `ownSellers` (the names under which the store itself sells, or `'any'` for a merchant without
marketplace). The default legal warranty is proposed only for a country of the table in
`src/shared/warranty.ts` (France, Germany, Italy, Belgium, Spain) and only when the seller read on the product
row equals one of `ownSellers`; a new country needs a sourced line (official text read) first. Reading a
warranty from the order page is opt-in: declare your own `warranty…` selectors in your `selectors.ts` (with
fallbacks) and set `DetectedProduct.pageWarranty` with `parseWarrantyText` from
`src/content/merchants/warranty-text.ts`; without it, the property stays absent.

## 5. Fixtures and tests

- Capture a real order page in `tests/fixtures/<merchant>/raw/` (ignored by git), anonymize it and copy it
  to `tests/fixtures/<merchant>/`: procedure in [Testing-and-fixtures](/homebox-clipper/contributing/testing-and-fixtures/).
- Write the extractor and parser tests on these fixtures (simple page, several items, no invoice,
  third-party seller, page that is not an order...).
- **Never commit** a raw page, an API key or a real instance address.

## 6. Update `MERCHANTS.md`

Add a line in the "Supported" (or "Partial") section of
[MERCHANTS.md](https://github.com/Foufou-exe/homebox-clipper/blob/main/MERCHANTS.md): merchant, domains,
country, detected fields, version, limits. A test fails if a registry extractor is not listed there (one
of its domains must appear in a line of the Supported or Partial sections). The status identifiers
(`Supported`, `Partial`, `In progress`, `Planned`, `Requested`) are fixed. Do the same in
[MERCHANTS.fr.md](https://github.com/Foufou-exe/homebox-clipper/blob/main/MERCHANTS.fr.md).

Do not edit `CHANGELOG.md`: it is generated at release time from the title of your pull request. Use a
`feat:` title, for example `feat: support the order pages of <shop>` (see
[Submit a change](/homebox-clipper/contributing/submitting-changes/)).

## 7. Translation keys

Visible texts come from `src/locales/en.yml` and `src/locales/fr.yml`: any text you add goes in **both**
files in the same contribution (rule FR-004c, see [Translations](/homebox-clipper/contributing/translations/)). If your merchant writes
text into HomeBox, the note "<store> order: ..." already
takes the store name from `MERCHANT_CATALOG` (`displayName`): add the merchant to the catalog rather than new
keys. Any other text uses dedicated keys with `$1`, `$2` substitutions, never concatenation in the code.

## 8. Verify

1. Run all the checks:

   ```bash
   bun run ci     # typecheck, lint, format, unused code, tests, build, manifest
   ```

   **Expected result**: no error.
2. Start `bun run dev`, sign in to the shop in the development browser, open the details page of one of
   your orders, then click the extension icon.
   **Expected result**: the popup shows the product, the price, the date and the order number.
3. Click **Add to HomeBox** and check the item in your test instance.

## If it does not work

| Symptom | Fix |
|---------|-----|
| "No purchase detected on this page." | `matchesUrl` or `isOrderPage` returns false: check the domain list and the DOM marker of the order page. |
| A field shows "not detected" | Its selectors do not match: add a fallback selector in `selectors.ts` and a test on your fixture. |
| The test on `MERCHANTS.md` fails | One of the merchant domains must appear in a line of the Supported or Partial section. |
| The photo is missing (`PHOTO_UNAVAILABLE`) | The image host is not in `imageHosts`, or the shop's CDN does not allow the anonymous request (see the CORS question in section 1). |

Then open a pull request: [Submit a change](/homebox-clipper/contributing/submitting-changes/).
