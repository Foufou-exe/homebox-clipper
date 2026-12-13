# Chrome Web Store screenshots

Ten PNG files, 1280x800, full bleed. Scenes: 1 summary, 2 imported item, 3 settings, 4 location picker with
a two-product order, 5 dark theme. Each exists in English (`-en`) and French (`-fr`).

## French set (`-fr`): real use case

Taken on real amazon.fr orders of the maintainer and a real HomeBox instance, with the production build in
a throwaway Chrome for Testing profile. **Personal data is masked before the capture**, in the page itself:
each value is first replaced by a fictitious one, then blurred, so nothing real stays under the blur. Masked
values:

- Amazon page: account name, delivery location and address, payment card, order number.
- Popup: order number field.
- HomeBox page: user name, collection name, order number and order link in the notes.
- Settings page: end of the API key, collection name.

Product names, prices, dates, sellers and photos are real and left readable. Every image is checked with OCR
(`tesseract`) before commit: no order number pattern (`\d{3}-\d{7}-\d{7}`), name, address, card digits or
key may be readable. Never commit an unmasked capture, and never keep the throwaway profile (it holds the
Amazon and HomeBox sessions): delete it after the capture.

## English set (`-en`): fictitious data

Made from fictitious data only (order `000-0000000-0000000`, seller `Example Seller`, price `19,99 €`,
instance `https://homebox.example.com`), from the real extension build and a throwaway HomeBox container.
The generator script is local and ignored by git, in the main checkout:
`specs/003-photo-and-location/qa-harness/store-shots.mjs` (it reuses `lib.mjs` from the same folder).

To regenerate (Docker, Chromium at `/usr/bin/chromium`, and `bun` are required):

```sh
bun install --frozen-lockfile --ignore-scripts && bunx wxt prepare && bun run build
QA_REPO="$PWD" node <main-checkout>/specs/003-photo-and-location/qa-harness/store-shots.mjs "$PWD/docs/store/screenshots"
```

The script creates a disposable HomeBox container (`qa-store-homebox` and its volume), runs the English
then the French pass, and removes the container and volume at the end. It never uses the personal
instance or the `homebox/` folder. It also overwrites the French files: keep only its `-en` output.
