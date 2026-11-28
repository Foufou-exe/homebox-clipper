# End-to-end tests (spec 029)

AI-driven end-to-end scenarios: an agent (Claude Code, project skill `.claude/skills/e2e-agent-browser/`) runs the
Markdown scenarios of `scenarios/` with agent-browser, on the production build `.output/chrome-mv3` in Chrome for
Testing, against a disposable HomeBox 0.27.1 in Docker on `http://localhost:3101`. Local only: never run by the
GitHub CI, not part of `bun run ci` (only the unit tests of the pure tools, `tests/unit/e2e-*.test.ts`, are).

## Quick start

```bash
agent-browser install                 # Chrome for Testing (branded Chrome ignores --load-extension)
bun run build                         # production build, never `bun run dev`
bun run e2e:up && bun run e2e:seed    # disposable instance + fictitious reference data
bun run e2e:status                    # pre-flight: every line must be OK
```

Then ask Claude Code: « Exécute les tests e2e P1 ». First run on a new test profile: click **Allow** once in the
Chrome permission box (permission of `http://localhost:3101`, kept in `e2e/.state/chrome-profile`).

`bun run e2e:reset` gives a fresh instance (the profile is kept); `bun run e2e:down` removes the container, its data
volume and the generated credentials; `bun run e2e:down --all` also deletes the Chrome test profile.

## Layout

| Path                                  | Role                                                                                                |
| ------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `compose.yaml`                        | HomeBox 0.27.1 pinned by digest, `127.0.0.1:3101`, named data volume, project `homebox-clipper-e2e` |
| `up.ts`, `seed.ts`, `down.ts`         | instance lifecycle (`bun run e2e:up                                                                 | seed | down`) |
| `tools/browser.ts`                    | launches the agent-browser session `hbc-e2e` (profile, extension, DNS cut off except localhost)     |
| `tools/popup.ts`                      | drives the real popup over CDP (`Extensions.triggerAction`), user actions only                      |
| `tools/routes.ts`, `tools/fixture.ts` | serve the fixtures of a scenario on the real Amazon URLs                                            |
| `tools/hb.ts`                         | read-only HomeBox client (GET, test instance only)                                                  |
| `tools/state.ts`                      | `status` (pre-flight), `scan` (secrets in a report), `get`/`ref`                                    |
| `lib/`                                | pure logic, unit-tested                                                                             |
| `scenarios/`                          | `S<NN>-*.md` scenarios and `_template.md`                                                           |
| `fixtures/`                           | entirely fictitious e2e fixtures (see its README)                                                   |
| `.state/`, `.reports/`                | generated credentials, Chrome profile, reports and screenshots: git-ignored                         |

## Prototype results (2026-11-28, agent-browser 0.45.0, Chrome for Testing 153.0.8010.12, HomeBox 0.27.1)

- **Launch (T009)**: `--profile`, `--extension` and both `--args` values are accepted together; the values are passed
  newline-separated because the host resolver rule contains a comma. The extension id read from the CDP targets equals
  the id computed from the build path. Chrome for Testing also runs component extensions with a `background.js`
  service worker: the tools always check the computed id rather than taking the first worker.
- **Routes (T010)**: the order page, served by `network route --body`, is decoded as UTF-8 once a
  `<head><meta charset="utf-8"></head>` is inserted (a bare leading `<meta>` made Chrome sniff the page as
  `text/plain`). A `fetch` from the page to a routed URL with a query string (`/your-orders/invoice/popover?…`) gets the
  fixture; an unrouted `fetch` to `https://www.amazon.fr/other` fails (`Failed to fetch`): nothing reaches Amazon.
- **Popup (T012)**: `Extensions.triggerAction` on the `tab` target opens the real popup; snapshot, screenshot and
  focused-element reading work on the popup target.
- **Permission (T011)**: « Test and save » on a new profile opens Chrome's native permission box; while it is open,
  the page cannot be captured (`Page.captureScreenshot` times out). It needs one human click on **Allow**; its
  persistence across relaunches of the same profile remains to be confirmed after that click.
- **Passphrase**: the extension locks when the browser closes (default). The passphrase is therefore bound to the
  Chrome test profile (`.state/profile-passphrase`) and survives `e2e:down` / `e2e:reset`; it is deleted with the
  profile (`e2e:down --all`).
- **DNS cut-off and literal IP addresses**: `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost` stops every
  host name from resolving, but a URL with a literal IP address (`https://192.0.2.10/…`) needs no resolution and is not
  blocked by it. The risk is low: the routed fixtures are anonymized pages whose links are rebuilt relative to the
  Amazon store (no literal IP), the extension only contacts the merchant tab, its background photo fetch (Amazon CDN
  host name) and the configured instance (`localhost:3101`), and the scenarios check the merchant tab requests
  (`network requests`, FR-018). A literal IP in a request log is a FAIL to report.
- **Secrets in the browser**: the API key and the passphrase are never passed as command-line arguments to
  agent-browser (they would show in `ps`, its logs or recorded flows). `browser.ts fill --from-state` (pages) and
  `popup.ts fill --from-state` (popup) read them from `.state/` and type them through CDP input events, only into
  `type="password"` fields (the « API key » field of the options page is one, `src/ui/options/InstanceForm.vue`).
