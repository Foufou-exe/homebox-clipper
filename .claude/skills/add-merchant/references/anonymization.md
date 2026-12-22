# Anonymization

Method: an **allow list**. The tool keeps the structure that selectors need (`class`, `id` without digits,
`data-*` listed in the configuration with a safe value, `role`, `type`) and replaces everything else. It never
reads the capture through the assistant: you run it, and read only its counters.

## What is anonymized

| Data | Where | Treatment |
|---|---|---|
| Name, delivery and billing address, e-mail, phone | text, `value`, `data-*`, `title`, `aria-label`, `alt` | components removed (`removeSelectors`); any undeclared text replaced |
| Order number, parcel ids | text, URLs, `id`, `data-*` | `orderNumber` pattern -> `999-0000000-{n:7}` |
| Card last digits, IBAN | text | payment components removed |
| Product names and references | text, URLs | `Produit fictif N`; same product, same fictional value |
| Prices and dates | text | fictional value of the same **format** (separator, currency, order) so parsing is really tested |
| Invoice and document URLs | `href` | fictional path of the same shape, no signed parameter |
| CSRF tokens, nonces, session ids, cookies, scripts, meta, forms, hidden inputs | elements, attributes | removed |
| Images | `src` | host kept only if listed in `imageHosts`; fictional path |
| IP addresses, third-party hosts | URLs | `192.0.2.10`, `example.com` |

Fictional values of the project: `999-0000000-0000001`, `Jean Exemple`, `192.0.2.10`, `example.com`,
`Produit fictif N`, `Vendeur Fictif`, `Texte fictif`.

## Fill the configuration from the skeleton

Start from `templates/anonymize.config.json.tmpl`. All values come from `skeleton.txt`:

1. `root`: the container of the order details (id or class seen in the skeleton).
2. `removeSelectors`: every component with address, payment, buyer, contact, gifts, ads, actions.
3. `keepLabels`: interface labels you need as anchors for parsing (exact text); every other text is replaced.
4. `orderNumber.pattern`: the **shape** of the number as seen (`99-9999999-9999999` shape -> `\d{3}-\d{7}-\d{7}`).
   Each order of the page gets its own fictional number; the text around it stays only if it is in `keepLabels` (`N°`).
5. `kinds`: selector -> `product | price | date | quantity | seller | orderNumber | filler`. A `date` needs a
   `sample` in the page's format (from the shape, e.g. `99 aaaa 9999`), never the real date.
6. `links`: path pattern of product and invoice links -> fictional template (`{n:K}` is a counter on K digits).
7. `imageHosts`, `dataAttributes` (only those your selectors use), `expectLabels` (labels that must appear in
   a correct capture: they detect a page that was not rendered).

Configuration keys are validated; an unknown key is refused. The file holds no personal value and may be committed.

## Check

```bash
bun scripts/fixtures/check-fixture.ts --allow-host <imageHosts> tests/fixtures/<folder>
```

Rules: `CHK-EMAIL`, `CHK-PHONE`, `CHK-IBAN`, `CHK-CARD`, `CHK-ORDERNO`, `CHK-POSTAL`, `CHK-TOKEN`, `CHK-COOKIE`,
`CHK-SIGURL`, `CHK-IP`, `CHK-ELEMENT`, `CHK-HOST`, `CHK-DENY`, `CHK-SIZE`. The output gives file, line, column and
length, never the value. For names and street words, which no pattern can guess, keep a private list of
forbidden values **outside the repository** (one per line) and pass `--denylist <file>`.

## Human review checklist (gate 3)

The contributor opens the fixture in an editor and searches by hand for: first and last name, street, city,
postal code, e-mail, phone, last four card digits, the real order number, the seller of a private sale,
product names. 0 result expected. Only after this, `git add` is allowed.

## Deleting the capture (gate 4)

After review, with explicit agreement: `rm -r "$CAP"`, close the browser (and the debugging-port one), remove
the dedicated profile folder, and keep the optional denylist outside the repository.
