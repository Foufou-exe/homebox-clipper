---
name: add-merchant
description: Guide a contributor from "open my order page" to "anonymized real fixture checked by the project tools" when adding a merchant or a store, or fixing a selector, in homebox-clipper. Use when asked to add a merchant, add an Amazon store, capture an order page, anonymize a fixture, or fix an extractor selector.
---

# Add a merchant (capture, anonymize, check)

This skill drives the contributor through the steps below with agent-browser and the project scripts in
`scripts/fixtures/`. If your assistant does not load skills, read this file as an ordinary step-by-step guide
and run the commands yourself.

Scope of this version: phases 0 to 5 (capture and anonymization) and the rules of phases 6 to 8. Writing the
extractor, the integration and the documentation edits are described only at the level of the rules below.
**For Track B (a merchant that is not a store of an existing family such as Amazon), this skill stops after the
fixture: say so to the contributor, and point to `docs/site/src/content/docs/contributing/adding-a-merchant.md`,
which explains how to describe the shop in a JSON file or, if that is not enough, write a merchant module.** Track A is a new store of an existing family (for example another Amazon domain).

## Privacy model (read first)

- The raw capture is the contributor's personal data (name, address, order numbers, session identifiers). It
  stays in a temporary folder **outside the repository** (`CAP`), is never printed, never committed, never sent
  to a third-party service, and is deleted after anonymization **with the contributor's agreement**.
- The assistant **never reads the raw capture**. It reads only (1) the masked skeleton produced by
  `page-skeleton.ts` (shapes of texts, no value) and then (2) the anonymized fixture.
- The scripts print counters and rule identifiers, never a value found in a page.
- A human review of the fixture is mandatory before any `git add`.

## Never (applies to every phase)

- Never read, print or `cat` the raw capture, a HAR file or a session state. Never paste a page value in a message, a log, a commit message or a report.
- Never type, store or ask for credentials: the contributor logs in alone, in a visible window. Never use `auth save`, `state save` or `cookies set`; never `fill` a password field.
- Never send a capture or a fixture to a third-party service. Never contact an origin other than the order page being captured.
- Never invent or deduce a selector (see "Selectors come from a real page").
- Never add a browser permission or host permission, never edit `CHANGELOG.md`, never regenerate a snapshot, never change the expectation of an existing test.
- Never use `--no-verify`.
- Never delete, commit, push or publish without the contributor's explicit agreement.
- Never use the repository's `homebox/` folder, `.env`, `*.pepper`, a `raw/` folder (except through the scripts) or the contributor's personal HomeBox instance. Use only fictional values: `999-0000000-0000001`, `Jean Exemple`, `192.0.2.10`, `example.com`.

## Phase 0 - Consent and preflight (gate 1)

1. Ask for explicit agreement, in plain words: what the assistant will see (skeleton, then fixture), where the capture lives (`CAP`), and that deletion will be proposed at the end. **Without agreement: manual mode** (see `references/capture-with-agent-browser.md`).
2. Check the tools: `agent-browser --version` (0.45 or later), `agent-browser doctor`, `bun --version`. If one is missing, give the install instructions and stop.
3. Run `bun run ci` once as a baseline and note the result.
4. Choose the track: A (new store of an existing family) or B (new family: stop after the fixture, see above). Rediscover the integration points with `graphify query "merchant registry"` or `grep -rn "AMAZON_SCRIPT\|amazon/extract\|MerchantId" src`.
5. Create the capture folder outside the repository: `CAP="$(mktemp -d)"; chmod 700 "$CAP"`. Never inside the repository.

## Phase 1 - Session and login (gate 2)

```bash
S="$(agent-browser session id --scope worktree --prefix add-merchant)"
agent-browser --session "$S" --profile "$HOME/.cache/hbc-capture-profile" --headed open "<merchant home page>" > /dev/null
```

The **contributor** logs in (2FA and captcha included) in the visible window and opens the order page. The
assistant never writes an identifier: if asked to, stop. Alternative: `connect 9222` to a browser started by
the contributor with a dedicated profile (see the reference).

## Phase 2 - Capture the rendered page

```bash
agent-browser --session "$S" wait --text "<expected interface label>"
agent-browser --session "$S" get html html > "$CAP/order.html"
agent-browser --session "$S" eval "document.documentElement.lang"
```

Always redirect to a file under `CAP`, and send the output of other commands (`open` prints the page title) to `/dev/null`. Dynamic states (invoice menu, shipments list) are captured one by one
into separate files. Stop if the label is not found in the capture (page not rendered, shadow DOM): see
`references/troubleshooting.md`.

## Phase 3 - Locate the fields on the masked skeleton

```bash
bun scripts/fixtures/page-skeleton.ts "$CAP/order.html" > "$CAP/skeleton.txt"
```

Read only `skeleton.txt`. List the fields: order number, date, products (name, quantity, price, product link,
photo), seller, invoices or documents. Ambiguous shapes (price or quantity?) are settled by asking the
contributor, who sees the real page. Reading real text (`snapshot -s`) is an exception that needs the
contributor's explicit agreement, noted in the conversation.

## Phase 4 - Anonymize, check, human review (gate 3)

1. Fill `templates/anonymize.config.json.tmpl` into a config file (recommended place: `tests/fixtures/<folder>/anonymize.config.json`, which holds no value). See `references/anonymization.md`.
2. `bun scripts/fixtures/anonymize-page.ts --config <config> --in "$CAP/order.html" --out tests/fixtures/<folder>/real-<name>.html`
3. `bun scripts/fixtures/check-fixture.ts --allow-host <imageHosts> [--denylist <private file outside the repository>] tests/fixtures/<folder>` must exit 0.
4. If `leaks>0` or a finding appears: add the component to `removeSelectors` or the text type to `kinds`; never fix a fixture by hand.
5. **Human review**: the contributor opens the fixture and searches by hand for name, address, e-mail, phone, card digits and real order number (checklist in `references/anonymization.md`). **Without the contributor's confirmation, no `git add`.**

## Phase 5 - Delete the capture (gate 4)

Propose, and run only after explicit agreement: `rm -r "$CAP"`, `agent-browser --session "$S" close` (and close the debugging-port browser if used), delete the dedicated profile folder.

## Phases 6 to 8 - Rules (extractor, integration, final checks)

### Selectors come from a real page

**A selector MUST come from a real captured page (the anonymized `real-*` fixture). Never invent one, never deduce one from knowledge of the site, another extension or a scraper.** A field not found in any fixture is declared absent. Record the provenance next to each selector (`// seen: <fixture>` or `// fallback, not seen on a real page`), or once in the `seenIn` field of a JSON file.

### Integration and final checks

- Adding a merchant must not change the confirmation flow, the HomeBox client or the manifest: no new permission. If another origin or a permission seems necessary, stop and write the justification for the maintainer.
- Documents: verify a download with the `%PDF-` signature and the MIME type, without printing the content.
- Final checklist: `bun run ci` green, `bun run fixtures:check` exits 0, `git status` shows no capture, `CHANGELOG.md` untouched, no snapshot regenerated. PR title: `feat: support the order pages of <shop>`. Commit, push and PR belong to the contributor.
- Optional: the end-to-end scenarios of `e2e/scenarios/`, run with the `e2e-agent-browser` skill.

## References

- `references/capture-with-agent-browser.md`: exact capture commands, modes, forbidden commands.
- `references/anonymization.md`: what to anonymize, configuration, review checklist.
- `references/troubleshooting.md`: dynamic pages, shadow DOM, captcha, refused leaks.
- Templates: `templates/anonymize.config.json.tmpl`, `templates/fixture-readme.md.tmpl`.
