# Demo GIFs and screenshots

`homebox-clipper-demo.gif` (English interface) and `homebox-clipper-demo.fr.gif` (French interface) are the
animations shown in the "Demo" section of `README.md` and `README.fr.md` (about 18 s each). The screenshots
of the "Screenshots" section are in `docs/screenshots/en/` and `docs/screenshots/fr/` (1280x800, same names).

They come from a **real Amazon.fr order of the maintainer**, imported with the real extension into a throwaway
HomeBox instance (`bun run e2e:up`, http://localhost:3101). The products, the prices and the dates are real and
readable: this is a deliberate choice of the maintainer, so that the demo is representative of real use.

## Masking

Personal data is masked before each capture: the text is replaced with fictitious values, then blurred
(account name, address, order number replaced by `000-0000000-0000000`, payment method). Captures are taken
over CDP on the page window only, never the address bar. Every image and every GIF frame is checked with OCR
(`tesseract`) before commit. **Never commit an unmasked capture.**

## Regenerate

The generator is local and git-ignored: `specs/readme-capture/capture.mjs`. It needs `bun run build`, Docker
and Chrome for Testing.

```sh
bun run build
node specs/readme-capture/capture.mjs
```

Sign in to Amazon in the test window, then create the signal file the script waits for. The test profile
holds your Amazon session: delete it afterwards.
