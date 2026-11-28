# Troubleshooting

| Symptom | Cause and action |
|---|---|
| `anonymize-page`: "expected content missing from the capture" | The capture is not the rendered DOM (page not loaded, content in a shadow DOM or an iframe). Re-capture after `wait --text "<label>"`; see shadow DOM below. |
| `anonymize-page`: `leaks>0` (nothing written) | A value of the capture survives the allow list. Add its component to `removeSelectors` or its text type to `kinds`. Never copy or edit the fixture by hand. |
| `check-fixture`: `CHK-HOST` on an image | Add the merchant's public image host to `imageHosts` **and** to `--allow-host`. |
| `check-fixture`: `CHK-ELEMENT` | An active element or a value attribute remains: remove the component, do not keep inputs. |
| `check-fixture`: `CHK-ORDERNO` / `CHK-TOKEN` | A real identifier is still there: extend `orderNumber.pattern` or remove the component. |
| `wait --text` times out | Wrong label, or the contributor has not opened the order page yet. Ask them; do not read the page. |
| Captcha or 2FA | Only the contributor handles it in the visible window. Never script it. |
| Invoice menu empty | The menu loads on click: the contributor opens it, then capture a second state in another file. |
| `connect 9222` fails | Start Chrome with `--remote-debugging-port=9222 --user-data-dir=<dedicated profile>`; the default profile cannot be driven. |

## Page rendered on the client, shadow DOM, iframes

`get html` serializes the light DOM only, and `wait --text` does not see text inside a shadow root (it times
out). Verified on a local dummy page: `anonymize-page` then stops with "expected content missing from the
capture" if you use the plain capture. Serialize explicitly from the page, decode the JSON string, and write
the result to a file (never to the conversation):

```bash
cat <<'EOF' | agent-browser --session "$S" eval --stdin \
  | bun -e 'process.stdout.write(JSON.parse(await Bun.stdin.text()))' > "$CAP/order.html"
document.documentElement.getHTML({ serializableShadowRoots: true })
EOF
```

`getHTML` writes the shadow roots that were created as serializable as `<template shadowrootmode>`; the
project tools (`page-skeleton.ts`, `anonymize-page.ts`) unwrap them, so their content is skeletonized and
anonymized like the rest. A shadow root created as non-serializable (`serializable: false`, the default) or a
closed one is not written: if the expected labels are still missing, stop. The page needs a dedicated approach
decided with the maintainer. Do not invent selectors. Iframes are not serialized either: capture the frame
document separately if it holds the order.
