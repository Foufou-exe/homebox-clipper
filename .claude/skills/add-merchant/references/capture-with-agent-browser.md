# Capture an order page with agent-browser

Variables: `S` = agent-browser session name, `CAP` = temporary capture folder **outside the repository**
(`CAP="$(mktemp -d)"; chmod 700 "$CAP"`). Check with `agent-browser --version` (0.45 or later) and
`agent-browser doctor`. Install: `npm i -g agent-browser && agent-browser install`.

## Session

```bash
S="$(agent-browser session id --scope worktree --prefix add-merchant)"
```

Pass `--session "$S"` on every command: the default session is shared with other agents.

## Mode 1 (default): dedicated visible profile

```bash
agent-browser --session "$S" --profile "$HOME/.cache/hbc-capture-profile" --headed open "<merchant home page>" > /dev/null
```

The contributor logs in alone in the window (2FA, captcha), then opens the order page. The profile keeps the
login between runs and is deleted at the end with the contributor's agreement (phase 5). `--allowed-domains` is
rejected with `--profile`: stay on the merchant site yourself.

## Mode 2: attach to a browser started by the contributor

The contributor starts Chrome with a **dedicated** profile and a debugging port:

```bash
google-chrome --remote-debugging-port=9222 --user-data-dir="$HOME/.cache/hbc-capture-profile"
agent-browser --session "$S" connect 9222
```

Recent Chrome ignores `--remote-debugging-port` for the default profile (a distinct `--user-data-dir` is
needed), so the everyday session cannot be driven: the contributor logs in once in this profile. A debugging
port gives full control of the browser to any local process: **close that Chrome after the capture** and run
`agent-browser close`. Verified with agent-browser 0.45.0 and a Chrome started with a dedicated
`--user-data-dir`: `connect 9222` attaches, `open`, `wait --text` and `get html html` work on that browser, and
`agent-browser close` only detaches (the debugging port stays open until the contributor quits that Chrome).
`--auto-connect` discovers a running instance instead of a port.

## Capture

```bash
agent-browser --session "$S" wait --text "<expected interface label>"
agent-browser --session "$S" get html html > "$CAP/order.html"
agent-browser --session "$S" eval "document.documentElement.lang"
```

- Send the output of every command that may print page data to `/dev/null` or to a file: `open` prints the page **title** and URL, which can hold a name or an order number (`... open "<url>" > /dev/null`). Only `wait`, `eval` of a harmless expression and the project scripts are safe to read.
- Never `networkidle` as a wait (single-page sites keep connections open): wait for a label.
- The output goes to a **file**, never to the conversation. Do not `cat` or read `$CAP/order.html`.
- `get html html` returns the rendered content of `<html>` without the doctype and the `<html>` attributes, hence
  the separate `lang` query.
- Dynamic states (invoice menu, shipments list): `snapshot -i` is not needed to click if the contributor opens the
  menu; otherwise `click @eN`, `wait --text "<label>"`, then a second capture in another file
  (`$CAP/invoice-popover.html`). Each state becomes its own fixture.
- Shadow DOM and iframes are not serialized by `get html`: see `troubleshooting.md`.

## Check that a document downloads (without showing it)

Run in the contributor's tab (same origin as the page), printing only a verdict:

```bash
cat <<'EOF' | agent-browser --session "$S" eval --stdin
(async () => {
  const link = document.querySelector('<<selector of the invoice link>>');
  const res = await fetch(link.href, { credentials: 'include' });
  const head = new Uint8Array((await res.arrayBuffer()).slice(0, 5));
  return { status: res.status, type: res.headers.get('content-type'), pdf: new TextDecoder().decode(head) === '%PDF-' };
})()
EOF
```

The URL is never printed.

## Restricted use

- `agent-browser network requests --filter <word>` lists tracked requests with signed URLs: use it only to spot the kind of request (path, method, status), with the contributor's agreement, and copy no parameter.
- `network har` only as a last resort (invoice loaded by XHR), with agreement, into `$CAP`, never read by the assistant, deleted with the capture.
- Reading real page text with `snapshot -s "<selector>"` needs the contributor's explicit agreement.

## Forbidden commands

`agent-browser auth save`, `auth login`, `state save`, `--state`, `cookies set`, `fill` on a password field,
`--cdp-headers` carrying a secret. These write session secrets in clear text or type credentials.

## Manual mode (no agent-browser, or no agreement)

The contributor opens the order page, then in the developer tools (Elements): right-click `<html>` > Copy >
Copy outerHTML (or `copy(document.documentElement.outerHTML)` in the console) and pastes into a file in `CAP`.
Then the contributor runs the project scripts alone (`page-skeleton.ts`, `anonymize-page.ts`,
`check-fixture.ts`) and pastes only the skeleton and counters to the assistant.
