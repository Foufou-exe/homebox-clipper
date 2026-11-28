# End-to-end fixtures

Files served to the test browser by the end-to-end scenarios (`e2e/scenarios/`, spec 029), in addition to the
anonymized merchant pages of `tests/fixtures/`.

## Provenance: entirely fictitious

| File                     | Content                                                                                        | Origin                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `invoice-fictitious.pdf` | One-page PDF « Facture fictive », order `999-0000000-0000021`, « Produit fictif 1 », 11,11 EUR | Written by hand on 2026-11-28: no real document, no real value |

No file of this folder comes from a real page, order or invoice (constitution, principle VII).

## Constraints

- **ASCII only**: a route serves its body as a command-line argument (`agent-browser network route --body`), so the
  PDF is a text file starting with `%PDF-` (the extension checks this signature before attaching it).
- **Under 120 KiB**: Linux limits one command-line argument to 128 KiB (`e2e/lib/fixture-body.ts`).
- Fictitious values only: `999-…` order numbers, `example.com` addresses, `Produit fictif N` names.
