---
title: "Supported merchants"
description: "The online shops HomeBox Clipper can read, and how to ask for a new one."
---

**Who this page is for**: users who want to know on which shops the extension works, and how to ask for a
new one.

HomeBox Clipper aims at online shops in general. This page summarizes the current state; the full list,
kept up to date with every merchant addition, is in
[MERCHANTS.md](https://github.com/Foufou-exe/homebox-clipper/blob/main/MERCHANTS.md).

## At a glance

Every Amazon store detects the same fields: name, price, currency, date, order number, seller, quantity,
image and PDF invoice(s), on the "Order Details" page only.

| Merchant | Domain | Country | Currency | Page languages | Status |
|----------|--------|---------|----------|----------------|--------|
| Amazon France | `www.amazon.fr` | FR | EUR | French | ✅ supported |
| Amazon Germany | `www.amazon.de` | DE | EUR | German, English | 🟡 testing |
| Amazon Spain | `www.amazon.es` | ES | EUR | Spanish, English | 🟡 testing |
| Amazon Italy | `www.amazon.it` | IT | EUR | Italian, English | 🟡 testing |
| Amazon Belgium | `www.amazon.com.be` | BE | EUR | French, Dutch, English | 🟡 testing |
| Amazon Netherlands | `www.amazon.nl` | NL | EUR | Dutch, English | 🟡 testing |
| Amazon United Kingdom | `www.amazon.co.uk` | GB | GBP | English | 🟡 testing |
| Amazon United States | `www.amazon.com` | US | USD | English | 🟡 testing |
| Boulanger | `www.boulanger.com` | FR | EUR | French | 🟡 testing |
| Cdiscount | `clients.cdiscount.com` | FR | EUR | French | 🟡 testing |
| Fnac | `secure.fnac.com` | FR | EUR | French | 🟡 testing |

**Boulanger** is read on the page that lists your purchases ("Mes achats"): when it shows several orders, the
extension asks which one to import. It reads the name, price, date, order number, total and photo. The page gives no
quantity (1 is proposed) and no seller, and the invoice is behind a button the extension cannot follow:
download the PDF yourself and add it in the summary.

**Cdiscount** is read on the details page of one order, and on "Mes commandes" for the order chosen in its menu:
after choosing another one, open the extension again. An order may offer only a proof of purchase there, which the
extension does not take for an invoice. It reads the name, price,
date, order number, quantity, photo and PDF invoice. The photo needs one permission: click **Allow photos** under
it, once, and accept the browser's prompt (the shop's image server, `i2.cdscdn.com`, refuses the download
otherwise). Do it before editing the summary: the browser may close the window, and your changes would be lost. It reads neither the seller nor the order total, and leaves "Seller" for you to fill in. The page itself
cuts long product names (at 50 characters on the page seen): complete them in the summary. Only orders of one unit
per product have been seen so far: check the quantity and the price when you bought several.

**Fnac** is read on the details page of one order (not on the list of your orders). It reads the product names,
date, order number, order total, photo and PDF invoice. The page shows no price per product: type each price in the
summary. It gives no quantity (1 is proposed) and no seller, and leaves "Seller" for you to fill in. The photo needs one permission, as for Cdiscount: click **Allow photos**
under it (image server `static.fnac-static.com`). It is the small picture of the order page (150 pixels wide).

**Testing** means the store has been checked on few pages: for Amazon, test pages reconstructed from the
Amazon.fr pages; for Boulanger and Cdiscount, a single real anonymized page each; for Fnac, one real order. Please report any wrong detection. A page in
another language (Turkish on Amazon.de, for example) is read without guessing: the date and the seller are
left for manual entry. Prices in pounds or dollars are kept as is, with a warning before confirmation:
HomeBox stores the amount without conversion. On Amazon.com the invoice is often a printable HTML summary
only: the import then goes on without an attachment.

Other merchants (Amazon Canada, eBay, Darty, Leroy Merlin...) are on the roadmap, with
no date. The status of each is in
[MERCHANTS.md](https://github.com/Foufou-exe/homebox-clipper/blob/main/MERCHANTS.md).

## How the extension picks a merchant

Each merchant is an independent extraction module that declares its domains. When you click the icon, the
service worker looks, in the merchant registry (`src/content/merchants/registry.ts`, which exports
`MERCHANTS`), for the first extractor whose `matchesUrl` is true for the active tab, then injects only
its script. If no merchant matches, the extension offers manual entry (see [Usage](/homebox-clipper/usage/)).

## Your shop is missing?

- **Request it**: open an issue with the repository's "merchant" template
  ([issues](https://github.com/Foufou-exe/homebox-clipper/issues)).
- **Add it yourself**: see [Adding-a-merchant](/homebox-clipper/contributing/adding-a-merchant/). Neither the HomeBox client, nor the
  import orchestrator, nor the interface has to change.
- **A badly detected Amazon page?** Report it with the Support link of the extension, without attaching
  the raw page (it contains your personal data): state the store, the language of the page, the order type
  (Amazon or third-party seller, several items...) and the field concerned.
