**English** | [Français](README.fr.md)

<div align="center">

<img src="docs/brand/banner.svg" alt="HomeBox Clipper" width="100%">

**Turn an online purchase into a [HomeBox](https://github.com/sysadminsmedia/homebox) inventory item, invoice included, in one click.**

[![CI](https://github.com/Foufou-exe/homebox-clipper/actions/workflows/ci.yml/badge.svg)](https://github.com/Foufou-exe/homebox-clipper/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Foufou-exe/homebox-clipper)](https://github.com/Foufou-exe/homebox-clipper/releases)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/hkhmendcbagphbjhjkblgaeneaafnmid?logo=googlechrome&logoColor=white&label=Chrome%20Web%20Store)](https://chromewebstore.google.com/detail/homebox-clipper/hkhmendcbagphbjhjkblgaeneaafnmid)
[![Firefox Add-ons](https://img.shields.io/amo/v/homebox-clipper?logo=firefoxbrowser&logoColor=white&label=Firefox%20Add-ons)](https://addons.mozilla.org/firefox/addon/homebox-clipper/)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=Foufou-exe_homebox-clipper&metric=coverage)](https://sonarcloud.io/summary/new_code?id=Foufou-exe_homebox-clipper)
[![Documentation](https://img.shields.io/badge/docs-website-2ea44f)](https://foufou-exe.github.io/homebox-clipper/)
![Status: beta](https://img.shields.io/badge/status-beta-orange)

| [🎬 Demo](#-demo) | [📦 Installation](#-installation) | [⚡ Quick setup](#-quick-setup) | [✨ Features](#-features) | [📚 Documentation](#-documentation) | [☕ Support](#-support-the-project) |
| :---: | :---: | :---: | :---: | :---: | :---: |

</div>

**homebox-clipper** is a browser extension: from the order page of an online store, it detects the product, price, date, order number, seller and PDF invoice, then creates the item in your HomeBox instance. You review, you confirm, it is filed away.

**Supported stores:** Amazon.fr (supported); Amazon.de, .es, .it, .com.be, .nl, .co.uk and .com (testing: checked on reconstructed test pages, not yet on a real order page); Boulanger (testing: order list page, without the invoice); Cdiscount (testing: order detail page and "Mes commandes"; the photo needs a permission you give from the summary); Fnac (testing: order detail page; no price per product; the photo needs a permission you give from the summary). On another site's order page (https), a generic detection suggests the order number, the date and the invoice links, to be checked. The full list and how to request a store: [MERCHANTS.md](MERCHANTS.md).

> [!NOTE]
> Nothing is written to HomeBox without your confirmation, and the imported data goes only to **your** HomeBox instance. The extension also contacts the store and its image server to read the order and show the photo, some of it as soon as you open it: what is requested, and when, is in the [privacy policy](PRIVACY.md).

## 🎬 Demo

This is a **demo**: a real Amazon.fr order imported from start to finish into HomeBox, captured automatically with the real extension. Personal data (name, address, order number, payment method) is masked.

<p align="center"><img src="docs/demo/homebox-clipper-demo.gif" alt="Demo: a real Amazon.fr order imported into HomeBox with the extension, with its photo and invoice" width="800"></p>

## 📸 Screenshots

**Detection and summary**

<img src="docs/screenshots/en/1-detection.png" alt="Amazon.fr order page with the extension popup showing the detected product, price, date, order number, seller and photo" width="640">

On the order detail page, the popup detects the product, price, date, order number, seller and photo. The summary can be edited before anything is sent.

**Import result**

<img src="docs/screenshots/en/2-import-result.png" alt="Extension popup after the import: item added to HomeBox with its invoice and photo, location Home > Office, and an Open in HomeBox link" width="640">

After the import, the popup confirms that the item was added to HomeBox with its invoice and photo, in the chosen location (Home > Office), with an "Open in HomeBox" link.

**Item in HomeBox**

<img src="docs/screenshots/en/3-homebox-item.png" alt="The item created in HomeBox, with its name, Amazon tag, purchase date, model number, a note holding the order number, and the product photo (the invoice is attached too)" width="640">

The item as created in HomeBox: name, Amazon tag, purchase date, model number, a note with the order number and the product photo. The invoice is attached to the item too.

**Duplicate detection**

<img src="docs/screenshots/en/4-duplicate.png" alt="Extension popup warning that a similar item already exists in HomeBox, with a choice between creating a new item or completing the existing one" width="640">

Opened again on the same order, the popup warns that "A similar item already exists in HomeBox" (same order number and same name). You choose between creating a new item or completing the existing one; nothing is created before your choice.

**Import history**

<img src="docs/screenshots/en/5-history.png" alt="Import history showing the latest imports with their result and a link to each item" width="640">

The latest imports with their result and a link to the item, kept only in your browser.

**Dark theme**

<img src="docs/screenshots/en/6-dark.png" alt="The import summary in the dark theme" width="640">

The same summary in the dark theme (the theme can be light, dark or automatic).

## 💡 Why homebox-clipper

- It replaces typing each purchase into HomeBox by hand: product, price, date, order number, invoice and photo are filled in for you.
- No intermediary server and no broad permission: the extension talks only to your instance, to the store whose order page you opened and, for the product photo, to that store's image server. Access to your instance is requested for its exact address.
- What it does not do: no currency conversion (a price in another currency than your HomeBox collection's is kept as is, with a warning), and it works from the order detail page only. On other sites, the product and price are typed by you.

## ✨ Features

**🔍 Detection**
- Automatic detection of an Amazon order on its detail page, in the language of the page.
- Generic detection on other https order pages: order number, date and invoice links only, to be checked.
- **Number on the icon** (optional, off by default): one switch in the settings, and on the order pages of the supported shops the icon shows how many products they list, and a card on the page proposes to add them, before you open the extension.
- **Manufacturer, model and serial number**: manufacturer and model are read on the Amazon product page (one cookie-less request per product to the same store, no API key or HomeBox data); the serial number is typed by you.

**📥 Import**
- Editable summary before anything is sent, with undetected fields flagged.
- 3-step import (item, invoice PDF, photo); multi-item orders and manual PDF attachment.
- Duplicate detection, including similar names, with the option of completing the existing item instead (attachments, missing tags, empty fields only, after a confirmation listing the changes).
- Error recovery: if a document could not be sent, retry without creating a duplicate.
- Document types: manual, warranty, delivery note, invoice or order document, filed in the matching section of HomeBox.
- Warranty (expiry date, lifetime, details) proposed in the summary: the legal guarantee where the duration is verified and the store sells the item itself, or the warranty shown on the order page. Indicative value, no legal force.
- Product photo attached as the main image (can be unticked per product).
- Optional link to the order page (off by default), stored in the item in HomeBox.

**🗂️ Organisation**
- Several HomeBox instances (up to 10, one passphrase for all), each with its own encrypted key and exact-origin permission.
- Target collection per instance (by default, the one of the key), and location choice with search; the last one used is suggested.
- Suggested tags: the store brand and the tags of your own local rules, editable; missing tags are created only after your confirmation, and existing tags are never removed.
- Import history: latest imports with their result and a link to the item (200 entries, 12 months), kept only in your browser and encrypted with your passphrase; can be cleared or turned off.

**🔒 Privacy and security**
- The API key is always encrypted with your passphrase (required, at least 10 characters) and only used by the service worker.
- HTTP is accepted only on the local network; access to your instance is requested for its exact address only.
- Automatic lock: choose when the passphrase is asked again (browser close by default, after 15 minutes, 1 hour or 4 hours of inactivity, or at every opening; no "never" option).

**🎨 Interface**
- HomeBox-colored interface, in light, dark or automatic theme, in English or French depending on your browser language.
- Short notice after each update, an "Update now" button when the browser has one ready, and the version shown; no request is made to check for updates.
- **Support** and **GitHub** links in the popup and the settings page.

Details of each option: [Usage](https://foufou-exe.github.io/homebox-clipper/usage/).

## 📦 Installation

- 🌐 **Chrome and Chromium browsers:** [Chrome Web Store](https://chromewebstore.google.com/detail/homebox-clipper/hkhmendcbagphbjhjkblgaeneaafnmid).
- 🦊 **Firefox 140 or later, desktop only (not Firefox for Android):** [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/homebox-clipper/).

<details>
<summary><b>From a release (no build)</b></summary>

1. Download `homebox-clipper-<version>-chrome.zip` (or `homebox-clipper-<version>-firefox.zip`) from the [latest release](https://github.com/Foufou-exe/homebox-clipper/releases/latest). The `.sha256` file next to it lets you check the download with `sha256sum -c`.
2. **Chrome:** unzip it into a folder you will keep, then in `chrome://extensions` enable **Developer mode**, click **Load unpacked** and select that folder.
3. **Firefox:** open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and select the `.zip` file (or the `manifest.json` of the unzipped folder). The archive is **not signed by Mozilla**, so Firefox removes it when it restarts: for a durable installation, use Firefox Add-ons.

</details>

<details>
<summary><b>From source</b></summary>

Prerequisites: Chrome or Chromium (or Firefox 140+), [Bun](https://bun.sh) and [Node.js](https://nodejs.org) LTS, and a [HomeBox](https://github.com/sysadminsmedia/homebox) instance (tested with **v0.27.0**).

```bash
git clone https://github.com/Foufou-exe/homebox-clipper.git
cd homebox-clipper
bun install
bun run build      # → .output/chrome-mv3/ and .output/firefox-mv3/
```

Then load `.output/chrome-mv3/` (or `.output/firefox-mv3/`) the same way as above (`bun run dev:firefox` starts a development Firefox). Full guide: [Installation](https://foufou-exe.github.io/homebox-clipper/getting-started/installation/).

</details>

## ⚡ Quick setup

1. In HomeBox: **Profile** → **API keys** → create a key (preferably a dedicated one, with an expiry date).
2. In the extension (⚙ / *Options*): enter your instance address, the API key and a **passphrase** (at least 10 characters, impossible to recover if forgotten), then **Test and save**.
3. Open the detail page of an order at a supported merchant (or, for suggestions to check, at another https site), then open the extension.

HTTPS is required, except for a local network address (HTTP accepted with a warning), e.g. `https://homebox.example.com` or `http://localhost:3100`. Details: [Configuration](https://foufou-exe.github.io/homebox-clipper/configuration/) and [Usage](https://foufou-exe.github.io/homebox-clipper/usage/).

## 📚 Documentation

The **[documentation website](https://foufou-exe.github.io/homebox-clipper/)** covers [Installation](https://foufou-exe.github.io/homebox-clipper/getting-started/installation/), [Configuration](https://foufou-exe.github.io/homebox-clipper/configuration/), [Usage](https://foufou-exe.github.io/homebox-clipper/usage/), [Security and privacy](https://foufou-exe.github.io/homebox-clipper/security-and-privacy/), [Troubleshooting and FAQ](https://foufou-exe.github.io/homebox-clipper/troubleshooting-and-faq/) and [Architecture](https://foufou-exe.github.io/homebox-clipper/contributing/architecture/).

## ☕ Support the project

homebox-clipper is free and open source. If it saves you time, you can buy me a coffee:

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/thibautmaue)

Questions, ideas or a setup to show: join the [Discussions](https://github.com/Foufou-exe/homebox-clipper/discussions). [SUPPORT.md](SUPPORT.md) tells where to go for what.

## 🤝 Contributing

Contributions are welcome: misdetected pages, new merchants, fixes.

```bash
bun run setup        # dependencies, local HomeBox instance .env, pre-push hook (optional)
bun run homebox:up   # HomeBox on http://localhost:3100
bun run dev
```

Run `bun run ci` before every push. Rules and workflow: [CONTRIBUTING.md](CONTRIBUTING.md), [Set up the project](https://foufou-exe.github.io/homebox-clipper/contributing/development-setup/). Please read the [Code of Conduct](CODE_OF_CONDUCT.md). To report a vulnerability, follow [SECURITY.md](SECURITY.md) (no public issue). Also: [CHANGELOG.md](CHANGELOG.md), [privacy policy](PRIVACY.md).

## 📜 Credits and license

Code released under the **[MIT license](LICENSE)**. The logo, derived from the [HomeBox](https://github.com/sysadminsmedia/homebox) box (© HomeBox contributors, AGPL-3.0) and redrawn with a "+" badge (`src/ui/components/AppHeader.vue`, `public/icon/`), stays under AGPL-3.0. Fonts: [Inter](https://github.com/rsms/inter) and [Space Grotesk](https://github.com/floriankarsten/space-grotesk), SIL Open Font License 1.1 (`src/ui/fonts/`). The close icon comes from [Feather Icons](https://feathericons.com) (MIT).

## ⭐ Star history

<a href="https://www.star-history.com/#Foufou-exe/homebox-clipper&type=date&legend=top-left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=Foufou-exe/homebox-clipper&type=date&legend=top-left&theme=dark">
    <img alt="Evolution of the GitHub stars of homebox-clipper" src="https://api.star-history.com/svg?repos=Foufou-exe/homebox-clipper&type=date&legend=top-left">
  </picture>
</a>

---

<sub>homebox-clipper is an independent project, not affiliated with Amazon or the HomeBox team.</sub>
