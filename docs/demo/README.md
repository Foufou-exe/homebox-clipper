# Demo GIF

`homebox-clipper-demo.gif` is the animation shown in the "Demo" section of `README.md` and
`README.fr.md` (about 18 s, 960 px wide, under 2 MB).

Since the 2026 interface (#180) it is the **fully fictitious variant**: order `000-0000000-0000000`, seller
`Example Seller`, generated picture and invoice, throwaway HomeBox instance shown as `https://homebox.example.com`.
No personal data is recorded, so nothing needs masking.

## Regenerate

A real screen recording (as used before #180) has no automatic generator: record the screen, then crop, mask
(every piece of personal data under an opaque box) and convert with
`ffmpeg` (`palettegen` / `paletteuse`), and check every frame of the result before committing it.

A fully fictitious variant (order `000-0000000-0000000`, seller `Example Seller`, generated picture and
invoice, throwaway HomeBox instance exposed as `https://homebox.example.com`) can be regenerated with the
local, git-ignored script `specs/003-photo-and-location/qa-harness/readme-demo.mjs`:

```sh
bun install --frozen-lockfile --ignore-scripts && bunx wxt prepare && bun run build
QA_REPO="$PWD" node specs/003-photo-and-location/qa-harness/readme-demo.mjs
```
