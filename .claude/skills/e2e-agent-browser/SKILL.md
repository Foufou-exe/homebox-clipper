---
name: e2e-agent-browser
description: Run the end-to-end scenarios of homebox-clipper (e2e/scenarios/S*.md) with agent-browser against the disposable HomeBox instance in Docker, on the production build in Chrome for Testing, and write a PASS/FAIL report with screenshots. Use when asked to "run the e2e tests", "run the P1 scenarios", "run S02", "exécute les tests e2e", or to check the import flow end to end in a real browser.
---

# AI-driven end-to-end tests (spec 029)

You run Markdown scenarios (`e2e/scenarios/S<NN>-*.md`) the way a user would: Chrome for Testing with the **built**
extension (`.output/chrome-mv3`), a **disposable** HomeBox instance on `http://localhost:3101`, **fictitious** Amazon
pages served on their real URLs. You judge each scenario PASS/FAIL/BLOCKED/SKIPPED and write a report. You never fix
anything during a run.

The scenarios themselves are written in French (project specs); the controls they name are the English labels of the
extension, as shown by Chrome for Testing.

## User instructions (quoted verbatim)

- « L'API key ne doit jamais être : envoyée à Amazon ; envoyée à un serveur intermédiaire ; écrite dans les logs ; incluse directement dans le code source. »
- « Ne pas envoyer les données vers un backend tiers. Limiter les permissions du navigateur. Ne pas utiliser de permissions générales inutiles. Éviter d'enregistrer les données personnelles dans les logs. (repecter du RGPD) »
- « L'import ne doit pas être automatique sans confirmation de l'utilisateur. »
- « Tu ne fais aucune action destructive ou irréversible (suppression, envoi, publication, push) sans accord explicite de l'utilisateur. »

## Security rules (non-negotiable)

- Secrets: never display, copy or write the API key, the account password, the passphrase or the pepper. Type them
  only with `--from-state <key>`: `bun e2e/tools/browser.ts fill --tab-url <text> --label "<field>" --from-state <key>`
  for a page (options page), `bun e2e/tools/popup.ts fill @pN --from-state <key>` for the popup. Both read the value
  from `e2e/.state/` and type it through CDP into a password field only. **Never** pass a secret as an argument to
  agent-browser (no `agent-browser fill … "$(…)"`): it would show in the process list, its logs and recorded flows.
  Never run `bun e2e/tools/state.ts get` and never read `e2e/.state/credentials.json`.
- Never read or use `homebox/` (repository root), `hbox.pepper`, `.env`, a `raw/` folder, or any instance other than
  `http://localhost:3101` (the development instance on port 3100 and any personal instance are out of scope).
- Fictitious data only (`hb_xxxxxxxx`, `https://homebox.example.com`, `999-0000000-0000001`, `192.0.2.10`).
- No JavaScript evaluation: do not use `agent-browser eval`, nor `popup.ts` outside its commands. Never read the
  extension storage.
- The browser only resolves `localhost` (`--host-resolver-rules`): add no route to a site other than the Amazon stores
  of the scenarios, never remove that flag. A request to a literal IP address in a request log is a FAIL.
- Docker: only the `homebox-clipper-e2e` project (`e2e:*` scripts, or `docker compose -p homebox-clipper-e2e …` when a
  scenario asks for it). Never touch any other container, image or volume.
- No commit, push, publication or sending of the report. No GitHub Actions workflow.
- Never modify `src/`, `wxt.config.ts`, the manifest, the scenarios, the fixtures or the tools during a run (FR-015):
  a deviation is a FAIL (product) or BLOCKED (environment), never a silent fix.
- Never `bun run dev` nor the WXT dev server: production build only (`bun run build`).
- graphify rule: if you need to understand source code (`graphify-out/graph.json` exists), run
  `graphify query "<question>"` first and read only the lines it locates.

## 1. Pre-flight

```bash
bun run e2e:status
```

Every line must be « OK ». Otherwise conclude BLOCKED and give the command shown:

| MISSING line | Command |
|---|---|
| Docker | start the Docker daemon |
| Container / HomeBox | `bun run e2e:up` |
| Seed | `bun run e2e:seed` |
| agent-browser | install agent-browser >= 0.45 |
| Chrome for Testing | `agent-browser install` (branded Chrome ignores `--load-extension`) |
| Extension build | `bun run build` (you may run it yourself) |

Instance already used by a previous run (imported items): suggest `bun run e2e:reset` to the contributor before S02
(a fresh instance gives reproducible verdicts, SC-006). `e2e:reset` generates a new key: S01 must then run again (it
updates the key of the existing instance).

## 2. Browser

```bash
bun e2e/tools/browser.ts launch          # session hbc-e2e, profile e2e/.state/chrome-profile, prints the extension id
```

A Chrome window opens (sessions with an extension are always headed). Every agent-browser command carries
`--session hbc-e2e`; export `AGENT_BROWSER_NO_VERSION_CHECK=1`.

### First run on a new profile: one human « Allow » click

At the first « Test and save » of S01, Chrome shows the native box « "HomeBox Clipper" has requested additional
permissions — Read and change your data on localhost — Deny / Allow ». CDP cannot click it and you must not work around
it (no test permission in the manifest, no keyboard automation). While it is open, the page cannot be captured. Tell
the contributor clearly:

> First run: in the Chrome test window, click **Allow** in the box « HomeBox Clipper has requested additional
> permissions ». It is the permission of `http://localhost:3101`, kept in the dedicated test profile
> (`e2e/.state/chrome-profile`): it will not be asked again.

Then wait for their answer. Denied ⇒ S01 FAIL; no answer ⇒ S01 BLOCKED; every scenario depending on it is SKIPPED.
The profile is only deleted by `bun run e2e:down --all`.

## 3. Choosing and ordering the scenarios

- Discover the scenarios: `ls e2e/scenarios/S*.md` (`_template.md` is ignored). Read the front matter of each
  (`priority`, `depends_on`).
- Requested filter: « P1 » ⇒ priority P1; « P1 and P2 »; « all »; or a list (« S04 »). No filter given: P1. Add the
  dependencies (`depends_on`) of a requested scenario.
- Fixed order: S01, S02, S03, S05, S07, S10, S09, S04, S06, S08, S11, S12, S13, then any other scenario by number.
- A dependency that is not PASS in this run ⇒ SKIPPED (with the reason).

## 4. Running a scenario

For each scenario, in the order of its sections:

1. **Préconditions** (preconditions): check them; run only the preparation commands they name.
2. **Routes**: `bun e2e/tools/routes.ts <id>` (never route a file by hand).
3. **Étapes** (steps): run them one by one, naming the controls by their visible label.
   - Pages (tab, options page): `agent-browser --session hbc-e2e open|snapshot -i|click|fill|wait|screenshot` for
     non-secret values; `bun e2e/tools/browser.ts fill … --from-state <key>` for secrets.
   - Extension popup (agent-browser cannot attach to it): `bun e2e/tools/popup.ts`:
     `open --tab-url <text of the tab URL>` (real click on the icon: real `activeTab`), `snapshot` (`@pN` references,
     take a new one after each screen change), `click @pN`, `fill @pN <text>`, `fill @pN --from-state passphrase`,
     `press <key>`, `focused`, `wait-text <text> [--timeout ms]`, `screenshot <path.png>`, `close`.
   - Close the popup at the end of every scenario (`popup.ts close`, success when already closed), and before opening
     it on another tab. If `open` reports a popup already open on another (or an unknown) tab, run `close`, then
     `open` again.
   - Popup closed (« popup target absent »): reopen it **once** with `open`, then conclude FAIL if it closes again.
   - Options page form: check the tab is still on the options page before « Test and save » (`agent-browser get
     url`); if it went back to `about:blank`, reopen the options page and fill everything again (the first filling is
     lost). Click « Test and save » **once**: never click it again, the saved form switches to edit mode and requires
     « Current passphrase ». Judge the saving on the stable state (instance badge « HomeBox: <url> v<version> »,
     « Unlocked », no error alert), not on the success message.
   - Reused profile, new key (after `e2e:reset`): the extension starts **locked** (« Locked » on the options page).
     Unlock it through the popup first (`popup.ts open --tab-url options.html`, `fill @pN --from-state passphrase`,
     « Unlock », `popup.ts close`), then reload the options page: typing a new key while locked asks for a new
     passphrase and shows an alert saying the encrypted import history will be erased; if you see that alert, stop
     (BLOCKED), never save. Once unlocked, the single-instance form shows « Current passphrase »; after the new
     « API key » is typed, the same field becomes « Passphrase (new) » and « Confirm passphrase » appears: take a
     snapshot after typing the key and fill the fields actually present with `--from-state passphrase`. Never click
     « Delete settings » or « Delete this instance ».
   - Locked extension (by default it locks when the browser closes): the popup asks « Passphrase » / « Unlock »:
     `fill @pN --from-state passphrase`, then `click` on « Unlock ». This is not a deviation.
   - Each `📸 <name>`: mandatory screenshot `e2e/.reports/<run>/captures/<id>-<name>.png` (popup: `popup.ts
     screenshot`, tab: `agent-browser … screenshot`).
4. **Vérifications HomeBox** (HomeBox checks): only `bun e2e/tools/hb.ts` (GET only, test instance only). Compare with
   the expected values.
5. **Remise en état** (restore): always run, even after a FAIL; record it in the report.
6. **Verdict**:
   - **PASS**: every `A*` and `H*` assertion holds.
   - **FAIL**: the product behaves differently from what is expected (value, message, missing or extra item, request
     outside the origin). Record the step, expected, actual and screenshot.
   - **BLOCKED**: the environment prevents a conclusion (Docker, Chrome, permission not granted, `triggerAction`
     unavailable, missing fixture).
   - **SKIPPED**: unmet dependency or excluded by the filter.

### Judgement rules

- **Confirmation before writing**: every import requires the item count before the popup opens and right before the
  confirmation click (`hb.ts /entities --count`); a difference before the click is a FAIL. Click the import button
  (« Add to HomeBox ») only at the planned step.
- **Duplicates**: in a scenario that does not test duplicates, if the duplicates window opens with **similar** items
  only, choose the action that creates a new item and note it under « Remarques » (not a failure); an unexpected
  **certain** duplicate is a FAIL.
- **Network (FR-018)**: at the end of an import scenario, `agent-browser --session hbc-e2e network requests`:
  - the document and the extension requests (Fetch/XHR) of the merchant tab must target the routed
    `https://www.amazon.<tld>` origin;
  - the page's own sub-resources (images, favicon) towards a known Amazon image host (`imageHosts` of
    `AMAZON_STORES`, today `m.media-amazon.com`) are tolerated when they stay unanswered (blocked by the DNS rule);
    never route them (photos are not tested);
  - FAIL: any request to `localhost:3101`, to a literal IP address or to another host, or carrying an `Authorization`
    header.
- **Photos**: never required (the background download from the CDN is cut off by the DNS rule).
- Never « repair » a scenario: if it is badly written, conclude BLOCKED and tell the contributor.

## 5. Report

Folder `e2e/.reports/<YYYYMMDD-HHMMSS>/` (git-ignored): `report.md` + `captures/`. The report is written in French,
like the scenarios (contracts/run-output.md):

```markdown
# Rapport e2e — <AAAA-MM-JJ HH:MM>

| Élément | Valeur |
|---|---|
| Extension | <version from package.json> (build .output/chrome-mv3 du <date>) |
| HomeBox | <version from /status> (http://localhost:3101, instance jetable) |
| Navigateur | <Chrome for Testing line of e2e:status> |
| agent-browser | <agent-browser --version> |
| Filtre | P1, P1+P2, tous ou liste |
| Durée | <duration> |
| Recherche de secrets | OK (0 occurrence) |

## Résultats

| Scénario | Verdict | Durée | Preuves |
|---|---|---|---|
| S01 configuration | PASS | 1 min 05 | captures/S01-badge.png |

## Détail des écarts

### S02 — H3
- Étape : 9 (vérification HomeBox)
- Attendu : `purchasePrice` = 11.11
- Obtenu : `purchasePrice` = 0
- Preuve : captures/S02-summary.png ; sortie `hb.ts` (valeurs fictives seulement)

## Remarques
- Restores done, similar duplicates met, BLOCKED scenarios and the command that unblocks them.
```

A scenario is PASS only if all its assertions are. The report contains no secret value; the `hb.ts` outputs it quotes
contain fictitious fields only.

## 6. End of the run

```bash
bun e2e/tools/state.ts scan e2e/.reports/<run>     # exit 1 ⇒ « Recherche de secrets : ÉCHEC (<file>) », whole report FAIL
bun e2e/tools/browser.ts close
```

Give the contributor the report path and the verdict table. Run `bun run e2e:down` (instance and credentials erased,
profile kept) only if they ask; `bun run e2e:down --all` also deletes the profile (the « Allow » click will be asked
again). The report is never committed, published or sent.
