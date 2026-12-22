# Fixtures: Boulanger

Anonymized page used to test the extractor. It comes from a real captured page: the structure (tags, classes,
`data-testid`) is real, every content is fictional.

| File | What it is | Captured on |
|---|---|---|
| `real-orders-list.html` | "Mes achats terminés" page, two orders with one product each | 2026-12-22 |

Not seen yet, so not covered by a real page: an order with several products, a quantity above 1, a marketplace
seller, a purchase in progress. The shop has no page for a single order, and its invoice button downloads the PDF
without showing an address. The captured page was saved by the browser, which
replaces the image addresses: the images of the fixture have no `src` (the real host is `boulanger.scene7.com`).

## Anonymization method

Generated with `scripts/fixtures/anonymize-page.ts` and the configuration `anonymize.config.json` (allow list, no
value of the page), then checked by `bun run fixtures:check` and reviewed by hand. The order numbers are the fictional ones of the
project; the shop writes one letter, three digits, two letters and five digits.
