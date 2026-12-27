---
title: "Configuration"
description: "Connect the extension to your HomeBox instances: address, API key, passphrase, collection and options."
---

**Who this page is for**: users who have [installed](/homebox-clipper/getting-started/installation/) the
extension and want to connect it to their HomeBox instance. Steps 1 and 2 are enough to start; the other
sections are options you can set later.

Before the first import, the extension needs the address of your HomeBox instance and an API key.
Everything is done in the settings page (click the extension icon then ⚙, or right-click then *Options*).

## Before you start

- The address of your HomeBox instance, for example `https://homebox.example.com` (or
  `http://192.0.2.10:7745` on your local network).
- A HomeBox account on that instance.

## 1. Create an API key in HomeBox

1. Sign in to HomeBox.
2. Open **Profile** then **API Keys**.
3. Create a key and copy it (it starts with `hb_`). It is shown only once: paste it somewhere safe until
   step 2.

:::tip
Create a key **dedicated to the extension, with an expiration date**: HomeBox shows its last use and
lets you revoke it without touching your other keys.
:::

## 2. Fill in the extension

1. **HomeBox instance address**, for example `https://homebox.example.com`. There is no need to add
   `/api`: the extension normalizes the address (it removes the trailing `/` and any `/api` or `/api/v1`).
2. **API key**: paste the `hb_...` key.
3. **Passphrase** (at least **10 characters**, entered twice): it encrypts the API key on disk. Remember
   it: it cannot be recovered.
4. Click **Test and save**.
5. The browser asks for permission to access **this address only**: accept.

The extension checks that the address answers like a HomeBox instance (`GET /api/v1/status`) and that the
key is accepted (`GET /api/v1/users/self`), then shows the connected instance and its version. The result
of the last test is kept with the settings.

**Expected result**: the settings page shows the connected instance and its HomeBox version. You can now
[import a purchase](/homebox-clipper/usage/).

**If it does not work**: the page shows a message in plain words. The most common ones:

| Message | Fix |
|---------|-----|
| "An HTTPS address is required." | The address is public and starts with `http://`: use its `https://` address (see [Accepted addresses](#accepted-addresses)). |
| "Invalid or expired API key." | Create a new key in HomeBox (step 1) and paste it again. |
| "HomeBox is unreachable. Check the address and your connection." | Open the address in a browser tab: HomeBox must answer. Check for a typo in the address. |

All the messages and their fixes: [Troubleshooting and FAQ](/homebox-clipper/troubleshooting-and-faq/).

## Accepted addresses

| Instance address | Accepted? |
|------------------|-----------|
| `https://...` (any address) | Yes |
| `http://` to the **local network**: `localhost`, `127.0.0.1` (loopback), private IPs (`10.x.x.x`, `172.16.x.x` to `172.31.x.x`, `192.168.x.x`), IPv6 `::1` and `fc...`/`fd...`, names ending in `.lan`, `.local`, `.home.arpa`, `.internal`, `.localhost`, or a short name without a dot (`http://homebox:7745`) | Yes, with the "Unencrypted HTTP" warning |
| `http://` to a **public** address (public domain name, public IP) | No: "An HTTPS address is required." |
| Address containing a username or password (`https://user:pass@...`) or a protocol other than `http`/`https` | No: "The HomeBox address is invalid or does not point to a HomeBox instance." |

:::caution
Over HTTP, your API key travels **in clear text** on the network with every request. This is acceptable
on a trusted local network (homelab), never on the Internet. To go further, put HomeBox behind an HTTPS
reverse proxy (Caddy, Traefik, Nginx Proxy Manager...).
:::

The rule is enforced in `src/background/config/url-policy.ts` and covered by unit tests. For example, a
test instance on another machine of the local network will have an address like
`http://192.0.2.10:3100` (documentation address): see [Local-HomeBox-instance](/homebox-clipper/contributing/local-homebox-instance/).

## Locking and unlocking

- The decrypted key lives only in memory. When it is asked again depends on **Settings → Automatic
  lock**: **when the browser closes** (default), **after 15 minutes**, **1 hour** or **4 hours** of
  inactivity (not using the popup, the settings or an import), or **every time the extension is opened**.
  Changing the setting does not ask for the passphrase. An import in progress is never interrupted: the
  lock applies once it ends.
- There is no "never" option: the decrypted key would then be readable by anyone or any software with
  access to the browser profile. Whatever the choice, the key is forgotten when the browser closes.
- The 🔒 button in the popup (or **Lock** in the settings) clears the key from memory. Imports are then
  impossible until the next unlock.
- A wrong passphrase shows "Incorrect passphrase." without changing anything.

## Several HomeBox instances

You can set up **up to 10 instances** (for example one at home and one for a workshop). With a single
instance, the settings look as before, with a **Display name (optional)** field and an **Add an instance**
button.

- **Add an instance**: name (optional; empty: the host of the address), address, API key and passphrase. The
  passphrase is asked at every add, even when the extension is unlocked: it is your current passphrase (one
  passphrase protects every key). The browser asks for access to **this address only**. The address must not be
  already configured; the button is disabled once 10 instances are set up. The instance is saved even if the
  connection test fails, like the first configuration.
- From two instances on, each instance has its card (name, address, masked key, state of the last test) with:
  - **Test the connection**: only this instance is contacted (the extension must be unlocked);
  - **Rename**: no passphrase needed; 1 to 50 characters, not already used by another instance (case ignored);
  - **Change the address or key**: same rules as below for a single instance; a new origin is asked to the browser,
    the access to the former one is removed once no instance uses it;
  - **Delete this instance** (confirmation naming it): erases its key, its last location, its import history
    entries and its interrupted imports, and removes its access if no other instance uses the same origin. It is
    refused while an import to this instance is running. Deleting the last instance is the same as **Delete
    settings**;
  - **Request access again**, shown when the browser no longer grants access to this instance (permission removed
    from the browser settings, for example in `about:addons` › the extension › **Permissions** in Firefox).
- A key shown as **Key to re-enter** could not be decrypted with the right passphrase (damaged data): change
  the key of that instance; the other instances keep working.
- **Delete all settings** (from two instances on) erases every instance, as **Delete settings** does with one.

## Changing or deleting the settings

- **Change the address or the key**: in the settings. To **keep the current key**, leave the key field
  empty and enter your current passphrase: changing the address of an existing key therefore requires
  knowing the passphrase (see [Security-and-privacy](/homebox-clipper/security-and-privacy/)).
- **Change the passphrase**: **Settings → Change the passphrase** (current passphrase, new one, confirmation)
  re-encrypts every key and the import history key at once; if anything fails, nothing changes and the former
  passphrase stays valid. With a single instance you can also enter the API key again with a new passphrase.
- **Delete settings** (**Delete all settings** with several instances): erases every instance (addresses,
  encrypted keys), the in-progress imports kept for recovery, the import history (its on/off setting is kept),
  and **removes the access permission** granted to each instance.
- **Import history**: the **Import history** card turns the local history on or off (turning it off
  erases it, after a confirmation). See [Usage](/homebox-clipper/usage/#import-history).
- **New passphrase while locked**: if the extension is locked and you enter a new key and a new
  passphrase, the encrypted import history can no longer be read and is erased; a warning says so before
  sending. Unlock first (from the popup) to keep it.
- **Forgotten passphrase**: it cannot be recovered. Delete the settings, then set the extension up again
  with your API key (or a new key).

## Automatic tags

The **Automatic tags** card of the settings chooses the tags suggested in the summary
(see [Usage](/homebox-clipper/usage/#tags)):

- **Suggest the store name as a tag** (on by default): suggests the store brand, for example "Amazon".
- **Rules**: "Product name contains" a text → "Tag" a name. The text is plain: case and accents are
  ignored, there is no regular expression (`.*` is looked for as is). Every matching rule applies. Type the
  text and the tag, then press Enter or **Add the rule**; edit a rule in place, or **Delete** it. An empty
  text or tag is refused with a message; a text is at most 100 characters, a tag name at most 255 bytes.

The setting is stored in the browser (`tagSettings`, `storage.local`), works whether the extension is
configured or locked, and is kept when you delete the settings. A change applies to the next summaries.

## Number on the icon

The card **Number on the icon** has one switch, off at first. Turn it on and allow the access your browser asks for,
once for all the supported shops: on their order pages, the extension icon then shows how many products the order
lists, before you click it, and a card at the bottom of the page proposes to add them. On a page that lists several orders
(Boulanger), it is the total of their products.
Several units of the same product count as one, as in the summary.

Your browser gives the extension access to the whole sites of those shops; the extension reads their order pages
only, and keeps and sends nothing. Turn the switch off to remove the access: **Delete settings** does not remove it.
A shop added by a later version is counted once you turn the switch off and on again. Pin the icon to the toolbar
to see the number.

The card's **Add** button opens the extension; where the browser does not allow it, the card asks you to click the
icon instead. The card closes with its ×, until the page is loaded again. It also shows on an order you have already imported,
and has no switch of its own: the number and the card go together.

## Default item template

Each HomeBox instance can have a **default template**, proposed on every product of the summary (see
[Usage](/homebox-clipper/usage/#homebox-item-templates)). It is shown under the instance (in its card from two instances on):

- while the extension is locked, the name of the default template (or **None**) is shown, but cannot be changed:
  the extension must be **unlocked** to change it;
- **Change** reads the templates of **this instance only**; choose one (or **None**) and click **Save**. The name
  kept is the one HomeBox returns.

Only the identifier and the name of the template are stored (`defaultTemplateByInstance`, `storage.local`). They
are erased with the instance or with **Delete settings**. If the template is renamed in HomeBox, the name is
updated at the next summary; if it is deleted, the summary says so and the products stay on **None**.

## Link to the order page

Each HomeBox instance has an option **Add a link to the order page**, off by default (also for the instances
configured before this version). When it is on, each imported item also gets an **external link** pointing to the
order page of the merchant, one click away in HomeBox (see [Usage](/homebox-clipper/usage/#link-to-the-order-page)). The link points
to the merchant's website and is stored in HomeBox: the option help says so. The notes stay the same.

- The option is saved as soon as you change it. It can be read and changed while the extension is locked (no key,
  no network).
- Only the option is stored (`orderLinkByInstance`, `storage.local`). It is erased with the instance or with
  **Delete settings**.
- The instance needs the external attachments of HomeBox (present since 0.26.0, the minimum version of the
  extension). Otherwise the import ends partial with a message that names the cause.

## Order fields as custom fields

Each HomeBox instance has an option **Save the order as custom fields**, off by default (also for the instances
configured before this version). When it is on, each imported item also gets up to three HomeBox text custom fields:
the order number, the merchant and the order page address (see [Usage](/homebox-clipper/usage/#order-fields-homebox-custom-fields)).
The notes stay the same.

- The option is saved as soon as you change it. Under it, the three field names can be edited, then saved with
  **Save**. They are empty at first: only the fields you name are added, and an empty name skips that field.
  The inputs show `Order number`, `Merchant` and `Order URL` as examples; **Use the example names** fills them in.
  Names saved before this version are kept.
- While the extension is unlocked, each name input suggests the names of the custom fields already used in **this
  instance only** (names only, never their values; they are not kept). While it is locked, the option and the
  names can still be read and changed: the suggestions appear after unlocking. If the names cannot be read, a
  message offers **Try again**, and you can still type a name.
- A name is refused if it is longer than 255 bytes, the same as one of the two others (case ignored), or
  contains `=` or a control character. A name that differs from an existing field only by case shows a warning with
  a button to use the existing name.

Only the option and the three field names are stored (`orderFieldsByInstance`, `storage.local`). They are erased
with the instance or with **Delete settings**. Items imported before are never changed.

## Target collection

HomeBox stores the inventory in **collections**. An API key acts for its user and, by default, goes to the
**default collection of that account**, which may not be the collection open in your browser: the import then works,
but **Open in HomeBox** fails until you open that collection in HomeBox.

- After a successful **Test the connection**, the settings show **Target collection: <name>**.
- Each instance has a **Target collection** setting, **Default collection of the key** by default (also for the
  instances configured before this version): nothing changes for them. **Change the collection** (unlocked) reads the
  collections your key can reach on **this instance only** and lets you choose one. With a single collection, there
  is nothing to choose.
- With a chosen collection, every request to this instance names it (`X-Tenant` header): locations, tags, templates,
  duplicates and the created item are those of that collection. The summary and the result name the collection.
- If the chosen collection can no longer be reached (you left it, it was deleted), the extension shows **The HomeBox
  collection chosen for this instance can no longer be reached** and never imports elsewhere: choose another
  collection, or the default one.
- Changing the address of the instance puts the setting back to the default; changing only the key keeps it.
- An import keeps the collection it started in: a retry goes there even if you changed the setting meanwhile.
- If the stored setting cannot be read, the instance refuses imports with the same message until you choose a
  collection again.

Only the identifier and the name of the chosen collection and of the last read one are stored
(`collectionByInstance`, `storage.local`); they are erased with the instance or with **Delete settings**.

## Appearance

The theme (**Automatic (system)**, **Light** or **Dark**) is chosen in the *Appearance* section of the
settings.

## Upgrading from a version that stored the key in clear text

An earlier version saved the API key in clear text. At startup, the extension removes it from disk and
keeps it in memory until you set a passphrase in the settings; otherwise it is lost when the browser
closes.

A question or an error? See [Troubleshooting-and-FAQ](/homebox-clipper/troubleshooting-and-faq/).
