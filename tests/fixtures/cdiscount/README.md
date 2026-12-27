# Fixtures: Cdiscount

Anonymized pages used to test the extractor. They come from real captured pages: the structure (tags,
classes, ids, safe `data-*`) is real, every content is fictional (`999-0000000-0000001`, `Jean Exemple`,
`192.0.2.10`, `example.com`).

| File | What it is | Captured on |
|---|---|---|
| `real-order-details.html` | One order details page, two products | 2026-12-26 |
| `real-order-tracking.html` | « Mes commandes », the order chosen in its menu: one product, no invoice | 2026-12-27 |

## What the fixture does not hold

The anonymizer removes the `on*` attributes and the image addresses, and writes the reference in one group. On the
real page, each thumbnail is `https://www.cdiscount.com/pdt2/…/115x115/<file>.jpg`, the print button calls `window.open('/Order/OrderTracking/PrintBill.aspx?OrderId=…')` and the reference reads
"Référence : <9 digits> - <order number>": the tests write them back with fictional values.

## Anonymization method

Generated with `scripts/fixtures/anonymize-page.ts` and the configurations `anonymize.config.json` and
`anonymize-tracking.config.json` (allow list, no value of the page), then checked by `bun run fixtures:check`. Both pages
were also reviewed by hand. The raw capture never left the contributor's machine.
