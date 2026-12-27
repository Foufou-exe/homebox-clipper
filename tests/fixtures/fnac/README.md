# Fixtures: Fnac

Anonymized pages used to test the extractor. They come from a real captured page: the structure (tags,
classes, safe `data-*`) is real, every content is fictional (`999-0000000-0000001`, `Produit fictif N`).

| File | What it is | Captured on |
|---|---|---|
| `real-order-details.html` | One order details page, three products, wide layout | 2026-12-26 |
| `real-order-details-narrow.html` | The same order in a narrow window: another layout | 2026-12-26 |

## What the fixtures do not hold

The product links and the image addresses are removed (on the real page: `https://static.fnac-static.com/multimedia/…`), and the delivery, payment, tracking and review blocks are
removed. The page showed no price and no quantity per product, and no seller.

## Anonymization method

Generated with `scripts/fixtures/anonymize-page.ts` and the configuration `anonymize.config.json` (allow
list, no value of the page), then checked by `bun run fixtures:check`. Both pages were also reviewed by
hand. The raw capture never left the contributor's machine.
