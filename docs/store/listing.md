# Chrome Web Store: listing texts

Firefox: see [amo-listing.md](./amo-listing.md)

Copy-paste material for the first manual submission. English is the default language; French follows
in the same sections. Source of truth for data handling: [PRIVACY.md](../../PRIVACY.md).

Developer Dashboard map: **Store listing** tab (name, descriptions, category, language, images, URLs),
**Privacy practices** tab (single purpose, permissions, remote code, data usage, privacy policy URL).

## 1. Basics

| Field | Value |
|-------|-------|
| Name (EN and FR) | `HomeBox Clipper` (same as the manifest `extName`) |
| Default language | English |
| Additional language | French (provide the French texts below) |
| Suggested category | Productivity (alternative: Shopping) |
| Homepage URL | `https://github.com/Foufou-exe/homebox-clipper` |
| Support URL | `https://github.com/Foufou-exe/homebox-clipper/issues` |
| Privacy policy URL | `https://github.com/Foufou-exe/homebox-clipper/blob/main/PRIVACY.md` |

Note: the manifest `description` (`extDescription`) is a separate field with a 132-character limit.
Its current value is below; the store summary can reuse it or the shorter text in section 2.

- EN manifest: `Import your online purchases into your HomeBox inventory, with their invoices, after your confirmation.` (103 characters)
- FR manifest: `Importez vos achats en ligne dans votre inventaire HomeBox, avec leurs factures, après votre confirmation.` (106 caractères)

## 2. Short description (summary, 132 characters maximum)

EN (120 characters):

```
Import your Amazon purchases and invoices into your self-hosted HomeBox inventory in one click, after your confirmation.
```

FR (120 caractères) :

```
Importez vos achats Amazon et leurs factures dans votre inventaire HomeBox auto-hébergé, en un clic, après confirmation.
```

## 3. Detailed description

EN:

```
HomeBox Clipper turns an Amazon purchase (Amazon.fr, .de, .es, .it, .com.be, .nl, .co.uk, .com) into an item of your self-hosted HomeBox inventory, invoice included, in one click.

HomeBox is an open-source home inventory application that you host yourself. You need your own HomeBox instance and an API key to use this extension.

HOW IT WORKS
1. Open the order details page on your Amazon store.
2. Click the extension icon: the product, price, date, order number, seller, quantity, PDF invoice and photo are detected.
3. Review and edit the summary, choose the HomeBox location.
4. Click "Add to HomeBox": the item, its invoice and its photo are created in your instance.

FEATURES
- Editable summary before anything is sent; undetected fields are flagged.
- Multi-item orders, manual PDF attachment, duplicate detection and completing the existing item instead.
- Recovery after an error without creating a duplicate.
- Product photo attached as the item's main image (can be unticked).
- Optional link to the order page (off by default): the link to the order page is added to the item as an external link and is stored in HomeBox; it points to the merchant's website.
- Number on the icon (optional, one switch): on the order pages of the supported shops, the icon shows how many products the order lists and a card on the page proposes to add them, without opening the extension.
- Manufacturer and model number read on the Amazon product page of each product (one request to the same store, without cookies, no API key or HomeBox data) and pre-filled; serial number typed by you; all editable, and a value already on the item is never replaced.
- Location picker with search.
- Suggested HomeBox tags (the store brand and your own local rules such as "the name contains SSD → Computers"), editable in the summary before you confirm.
- Light, dark or automatic theme; English and French interface.

PRIVACY AND SECURITY
- No server, no account, no analytics, no telemetry. Your data goes only to your own HomeBox instance.
- Nothing is imported without your confirmation.
- Tags are created and applied in your HomeBox instance only after your confirmation: no new recipient, the tag rules stay in your browser.
- Your API key is stored encrypted with your passphrase (AES-GCM, PBKDF2 with 600,000 iterations), is never sent to Amazon or to any intermediary server, and is never written to logs.
- A short import history (200 entries, 12 months) is kept only in your browser, encrypted with the same passphrase. You can clear it or turn it off at any time.
- You choose when the extension locks again: when the browser closes (default), after 15 minutes, 1 hour or 4 hours of inactivity, or every time it is opened. There is no "never" option, so that the decrypted key is never left readable. No network request is made to check for updates.
- No broad permission: the extension has no access to any website at install. It reads the current tab when you open it, and asks access to the exact address of each of your HomeBox instances only (1 to 10 HomeBox instances, one passphrase, each key sent only to its own instance). The sites of the supported shops are asked only if you turn on the number on the icon.
- HTTPS is required, except for local network addresses (with a warning).
- Open source (MIT license): https://github.com/Foufou-exe/homebox-clipper

SUPPORTED STORES
Amazon.fr today; Amazon.de, Amazon.es, Amazon.it, Amazon.com.be, Amazon.nl, Amazon.co.uk and Amazon.com in testing (checked on test pages, report any wrong detection). On another shop's order page (https), the extension suggests the order number, the date and the invoice, for you to check. Prices in pounds or dollars are kept as is, without currency conversion. More merchants are planned; request yours on GitHub.

HomeBox Clipper is an independent project, not affiliated with Amazon or the HomeBox team. Use of data complies with the Chrome Web Store User Data Policy, including the Limited Use requirements. Privacy policy: https://github.com/Foufou-exe/homebox-clipper/blob/main/PRIVACY.md
```

FR :

```
HomeBox Clipper transforme un achat Amazon (Amazon.fr, .de, .es, .it, .com.be, .nl, .co.uk, .com) en objet de votre inventaire HomeBox auto-hébergé, facture comprise, en un clic.

HomeBox est une application d'inventaire domestique open source que vous hébergez vous-même. Pour utiliser cette extension, il faut votre propre instance HomeBox et une clé API.

FONCTIONNEMENT
1. Ouvrez la page de détails d'une commande sur votre boutique Amazon.
2. Cliquez sur l'icône de l'extension : le produit, le prix, la date, le numéro de commande, le vendeur, la quantité, la facture PDF et la photo sont détectés.
3. Relisez et modifiez le récapitulatif, choisissez l'emplacement HomeBox.
4. Cliquez sur « Ajouter à HomeBox » : l'objet, sa facture et sa photo sont créés dans votre instance.

FONCTIONNALITÉS
- Récapitulatif modifiable avant tout envoi ; les champs non détectés sont signalés.
- Commandes de plusieurs produits, ajout manuel d'un PDF, détection des doublons et complément de l'objet existant.
- Reprise après une erreur sans créer de doublon.
- Photo du produit jointe comme image principale de l'objet (décochable).
- Lien facultatif vers la page de commande (désactivé par défaut) : le lien vers la page de commande est ajouté à l'objet comme lien externe et est enregistré dans HomeBox ; il pointe vers le site du marchand.
- Numéro sur l'icône (facultatif, un seul interrupteur) : sur les pages de commande des boutiques prises en charge, l'icône indique combien de produits contient la commande et une carte dans la page propose de les ajouter, sans ouvrir l'extension.
- Fabricant et numéro de modèle lus sur la page produit Amazon de chaque produit (une requête vers la même boutique, sans cookie, sans clé API ni donnée HomeBox) et pré-remplis ; numéro de série saisi par vous ; modifiables, jamais une valeur déjà présente remplacée.
- Choix de l'emplacement avec recherche.
- Tags HomeBox proposés (l'enseigne de la boutique et vos propres règles locales, par exemple « le nom contient SSD → Informatique »), modifiables dans le récapitulatif avant la confirmation.
- Thème clair, sombre ou automatique ; interface en français et en anglais.

CONFIDENTIALITÉ ET SÉCURITÉ
- Aucun serveur, aucun compte, aucune statistique, aucune télémétrie. Vos données vont uniquement vers votre propre instance HomeBox.
- Rien n'est importé sans votre confirmation.
- Les tags sont créés et appliqués dans votre instance HomeBox uniquement après votre confirmation : aucun nouveau destinataire, les règles de tags restent dans votre navigateur.
- Votre clé API est stockée chiffrée avec votre phrase de passe (AES-GCM, PBKDF2 avec 600 000 itérations), n'est jamais envoyée à Amazon ni à un serveur intermédiaire, et n'est jamais écrite dans les journaux.
- Un court historique des imports (200 entrées, 12 mois) est conservé uniquement dans votre navigateur, chiffré avec la même phrase de passe. Vous pouvez l'effacer ou le désactiver à tout moment.
- Vous choisissez quand l'extension se verrouille : à la fermeture du navigateur (par défaut), après 15 minutes, 1 heure ou 4 heures d'inactivité, ou à chaque ouverture. Il n'y a pas d'option « jamais », pour que la clé déchiffrée ne reste jamais lisible. Aucun appel réseau n'est fait pour vérifier les mises à jour.
- Aucune permission large : l'extension n'a accès à aucun site à l'installation. Elle lit l'onglet courant quand vous l'ouvrez, et demande l'accès à l'adresse exacte de chacune de vos instances HomeBox (1 à 10 instances HomeBox, une seule phrase de passe, chaque clé n'est envoyée qu'à sa propre instance). Les sites des boutiques prises en charge ne sont demandés que si vous activez le numéro sur l'icône.
- HTTPS obligatoire, sauf pour les adresses du réseau local (avec un avertissement).
- Open source (licence MIT) : https://github.com/Foufou-exe/homebox-clipper

MARCHANDS PRIS EN CHARGE
Amazon.fr aujourd'hui ; Amazon.de, Amazon.es, Amazon.it, Amazon.com.be, Amazon.nl, Amazon.co.uk et Amazon.com en test (vérifiées sur des pages de test, signalez toute détection erronée). Sur la page de commande d'une autre boutique (https), l'extension suggère le numéro, la date et la facture, à vérifier. Un prix en livres ou en dollars est gardé tel quel, sans conversion de devise. D'autres marchands sont prévus ; demandez le vôtre sur GitHub.

HomeBox Clipper est un projet indépendant, non affilié à Amazon ni à l'équipe HomeBox. L'utilisation des données respecte la Chrome Web Store User Data Policy, y compris les exigences de Limited Use. Politique de confidentialité : https://github.com/Foufou-exe/homebox-clipper/blob/main/PRIVACY.fr.md
```

## 4. Privacy practices tab

### Single purpose

EN:

```
Import a purchase into the user's own self-hosted HomeBox inventory, after the user reviews and confirms it: full details from a supported Amazon store (name, price, date, order number, seller, quantity, invoice and photo), or, on another shop's order page, a suggested order number, date and invoice for the user to check.
```

FR :

```
Importer un achat dans l'inventaire HomeBox auto-hébergé de l'utilisateur, après relecture et confirmation de sa part : tous les détails depuis une boutique Amazon prise en charge (nom, prix, date, numéro de commande, vendeur, quantité, facture et photo), ou, sur la page de commande d'une autre boutique, une suggestion de numéro, de date et de facture à vérifier.
```

### Permission justifications

The manifest declares `storage`, `activeTab`, `scripting` and the optional host permissions
`https://*/*` and `http://*/*`. There is no static `host_permissions` and no static content script.

**storage**

EN:

```
Stores the addresses of the user's HomeBox instances (1 to 10 HomeBox instances), each API key encrypted separately with the user's single passphrase, the theme, the last location used for each instance, a short local import history (product name, store, order number, dates, result and item link; at most 200 entries and 12 months, encrypted with the user's passphrase, can be cleared or turned off), the automatic lock setting (a choice, no secret), the automatic-tag setting (store-name option and the user's tag rules, plain text, no secret), the default HomeBox item template of each instance (identifier and name only, erased with the instance), the link setting of each instance (the option only, erased with the instance), the order-fields setting of each instance (the option and the three custom field names, no value, erased with the instance), the last item type used for each instance (an identifier only, erased with the instance), the version number of the last update notice, and (in session memory only) the data of an import in progress so it can be resumed after an error, the time of the last use of the extension and the version ready to install. Updates are detected from the browser's own signal: no network request is made for them. Nothing is synced or sent anywhere.
```

FR :

```
Conserve les adresses des instances HomeBox de l'utilisateur (1 à 10 instances HomeBox), chaque clé API chiffrée séparément avec sa seule phrase de passe, le thème, le dernier emplacement utilisé pour chaque instance, un court historique des imports local (nom du produit, boutique, numéro de commande, dates, résultat et lien vers l'objet ; au plus 200 entrées et 12 mois, chiffré avec la phrase de passe de l'utilisateur, effaçable et désactivable) le réglage de verrouillage automatique (un choix, sans secret), le réglage des tags automatiques (option du nom de la boutique et règles de tags de l'utilisateur, texte simple, sans secret), le modèle d'objet HomeBox par défaut de chaque instance (identifiant et nom uniquement, effacé avec l'instance), le réglage du lien de commande de chaque instance (l'option seule, effacé avec l'instance), le réglage des champs de commande de chaque instance (l'option et les trois noms de champs personnalisés, aucune valeur, effacé avec l'instance), le dernier type d'objet utilisé pour chaque instance (un identifiant seul, effacé avec l'instance), le numéro de version de la dernière annonce de mise à jour, et (en mémoire de session uniquement) les données d'un import en cours pour le reprendre après une erreur, l'heure de la dernière utilisation de l'extension et la version prête à être installée. Les mises à jour sont détectées par le signal du navigateur lui-même : aucun appel réseau n'est fait pour elles. Rien n'est synchronisé ni envoyé ailleurs.
```

**activeTab**

EN:

```
Grants temporary access to the current tab only when the user clicks the extension icon. On a supported Amazon order page, the purchase is read and the invoice downloaded from that page, and the product page of each ordered product is read on the same store (without cookies) to propose its manufacturer and model. On an https page of another site, the page is read locally to suggest the order number, the order date and the invoice links of that same site, which the user checks before anything is sent. With activeTab, nothing is read in the background or on other tabs. The only reading without a click is for the optional number on the icon and its in-page card, on the order pages of the supported shops, once the user turned it on (host permissions of their own).
```

FR :

```
Donne un accès temporaire à l'onglet courant uniquement quand l'utilisateur clique sur l'icône de l'extension. Sur une page de commande Amazon prise en charge, l'achat est lu et la facture téléchargée depuis cette page, et la page produit de chaque produit commandé est lue sur la même boutique (sans cookie) pour proposer son fabricant et son modèle. Sur une page https d'un autre site, la page est lue localement pour suggérer le numéro et la date de commande et les liens de facture de ce même site, que l'utilisateur vérifie avant tout envoi. Avec activeTab, rien n'est lu en arrière-plan ni dans les autres onglets. La seule lecture sans clic sert au numéro facultatif sur l'icône et à sa carte dans la page, sur les pages de commande des boutiques prises en charge, une fois activé par l'utilisateur (permissions d'hôte distinctes).
```

**scripting**

EN:

```
Used with activeTab to inject the extension's own bundled detection script (scripting.executeScript with a packaged file) into the current tab at the moment the user opens the extension: an Amazon order page, or an https page of another site for the generic detection. Once the user turned on the number on the icon, it is also injected, with the host permissions of the supported shops, into their order pages when they load, and adds there a card with their number. No remote or dynamically built code is injected.
```

FR :

```
Utilisée avec activeTab pour injecter le script de détection fourni dans l'extension (scripting.executeScript avec un fichier packagé) dans l'onglet courant au moment où l'utilisateur ouvre l'extension : une page de commande Amazon, ou une page https d'un autre site pour la détection générique. Une fois le numéro sur l'icône activé, il l'est aussi, avec les permissions d'hôte des boutiques prises en charge, dans leurs pages de commande à leur chargement, et y affiche une carte avec leur nombre. Aucun code distant ni construit dynamiquement n'est injecté.
```

**Host permissions (optional: `https://*/*` and `http://*/*`)**

There is no fixed host permission. The two patterns are declared as `optional_host_permissions` only
because the address of a self-hosted HomeBox instance is unknown in advance (any domain, IP or local
name). They are never granted wholesale: in the settings, when the user clicks "Test and save", the
extension calls `permissions.request` for the **exact origin** of the address typed by the user (for
example `https://homebox.example.com/*`); Chrome shows its own prompt. The permission is removed with
`permissions.remove` when the user deletes the settings. `http://` is accepted only for local-network
addresses (checked in code, `src/background/config/url-policy.ts`).

The same optional patterns cover two more exact hosts, `i2.cdscdn.com` and `static.fnac-static.com` (the image
servers of Cdiscount and Fnac, which send no CORS header): asked by the **Allow photos** button under a product
photo of that shop, never at install. Refused, the import goes on without the photo.

They also cover the sites of the supported shops: asked in one prompt when the user turns on the number on
the icon, never at install. Their order pages are then read to count the products (icon and in-page card);
nothing is kept or sent. The access asked by this switch is removed when the user turns it off. Access to all
sites, if the user granted it in the browser's settings, is taken back there.

EN:

```
Optional host permissions are needed because the user's HomeBox instances are self-hosted at addresses unknown in advance (domain, IP or local name). Nothing is granted at install. When the user adds an instance or changes its address, the extension requests access to the exact origin of each HomeBox instance only (permissions.request, Chrome's prompt) and removes it as soon as no instance uses that origin any more. It is used solely to send the user-confirmed import (item, invoice, photo) and read the chosen instance's locations; each API key is sent only to its own instance. HTTP: local network only. Also asked on a click: i2.cdscdn.com, static.fnac-static.com (shop photos, "Allow photos") and, in one prompt when the user turns on the number on the icon, the sites of the supported shops: their order pages are then read to count the products (icon and in-page card), nothing is kept or sent, and turning it off removes these permissions. No fixed host permission.
```

FR :

```
Les permissions d'hôte optionnelles sont nécessaires car les instances HomeBox de l'utilisateur sont auto-hébergées à des adresses inconnues à l'avance (domaine, IP ou nom local). Rien n'est accordé à l'installation. À l'ajout d'une instance ou au changement d'adresse, l'extension demande l'accès à l'origine exacte de chaque instance HomeBox (permissions.request) et la retire dès qu'aucune instance n'utilise plus cette origine. Elle sert uniquement à envoyer l'import confirmé (objet, facture, photo) et à lire les emplacements de l'instance choisie ; chaque clé API n'est envoyée qu'à sa propre instance. HTTP : réseau local seulement. Demandés aussi au clic : i2.cdscdn.com, static.fnac-static.com (« Autoriser les photos ») et, en une fenêtre à l'activation du numéro sur l'icône, les sites des boutiques prises en charge : leurs pages de commande sont lues pour compter les produits (icône, carte dans la page), rien n'est gardé ni envoyé ; le désactiver les retire. Aucune permission fixe.
```

### Remote code

Select: **No, I am not using remote code.**

EN justification (if a text box is shown):

```
All code is bundled in the extension package. No remotely hosted script, no eval, no dynamically fetched code. The content security policy forbids eval and remote code.
```

FR :

```
Tout le code est inclus dans le paquet de l'extension. Aucun script hébergé à distance, aucun eval, aucun code récupéré dynamiquement. La politique de sécurité du contenu interdit eval et le code distant.
```

### Data usage: what to tick

Tick only what the extension handles. It never sells or shares data, so every certification can be
ticked.

| Category | Tick? | Justification |
|----------|-------|---------------|
| Personally identifiable information | Yes | The invoice PDF, sent as is to the user's own HomeBox instance, may contain the name or address printed by Amazon. The extension does not read the delivery address from the page. |
| Health information | No | Not handled. |
| Financial and payment information | Yes | Purchase price, order number and invoice (purchase records) are read and sent to the user's own HomeBox instance, and the order number is kept locally, encrypted, in a short import history. No payment method or card data is read. |
| Authentication information | Yes | The user's HomeBox API key is stored encrypted locally and sent only to the user's HomeBox instance. |
| Personal communications | No | Not handled. |
| Location | No | No geographic location. The HomeBox "locations" are storage places in the user's inventory (identifiers only). |
| Web history | No | Only the Amazon order tab opened by the user is read, at the user's click. No browsing history is collected. |
| User activity | No | No clicks, keystrokes or usage tracking. |
| Website content | Yes | Text and image address of the Amazon order page (product, price, date, seller, photo) are read at the user's click and sent to the user's own HomeBox instance after confirmation (the order number and up to 3 words of each checked product name are also searched on that instance at the click on "Add", to flag duplicates; nothing stored or logged); the product name is kept locally, encrypted, in a short import history. |

Certifications (tick all three):

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

Justification to give if asked (EN): `Data stays in the user's browser and goes only to the user's own self-hosted HomeBox instance, after explicit confirmation. No third-party server, no analytics, no telemetry.`
FR : `Les données restent dans le navigateur de l'utilisateur et ne vont que vers sa propre instance HomeBox auto-hébergée, après confirmation explicite. Aucun serveur tiers, aucune statistique, aucune télémétrie.`

Labels above follow the dashboard categories as documented; confirm the exact wording in the dashboard.

## 5. Screenshots (3 to 5, 1280x800 preferred, 640x400 accepted)

Full bleed, square corners, no padding. The French set shows a real use case (real orders, personal data
replaced then blurred before the capture); the masking rules are in
[screenshots/README.md](./screenshots/README.md). The English set and any new fictitious set follow the rules
below. Use a throwaway Chrome profile and fictitious data only: no real
name, address, order number, API key, instance address, invoice or photo of the user. Use a test
HomeBox instance (see `docs/local-homebox.md`) at `http://localhost:3100`, an order page built from
a fixture or an Amazon test account with a harmless product, an invoice PDF made of dummy values, and a
neutral product photo (for example a generic hammer). Order number in the form `000-0000000-0000000`;
seller `Example Seller`; price `19,99 €`.

1. **Summary before import.** Popup open on an Amazon order page with the editable summary: name,
   price, date, fictitious order number, seller, detected invoice, photo checkbox, location field.
   Caption: "Review and edit everything before anything is sent." (FR: "Relisez et modifiez tout avant
   tout envoi.")
2. **Import result.** Success message with "Open in HomeBox", and the item shown in the test HomeBox
   instance with its invoice and photo attached. Caption: "The item, invoice and photo land in your own
   HomeBox." (FR: "L'objet, la facture et la photo arrivent dans votre propre HomeBox.")
3. **Settings page.** Instance address `https://homebox.example.com`, masked key `hb_••••abcd`,
   passphrase fields filled with dots, "Test and save" result. Caption: "Your API key is encrypted with
   your passphrase." (FR: "Votre clé API est chiffrée avec votre phrase de passe.")
4. **Location picker and multi-item order.** Popup with a two-product order and the location search
   open (fictitious locations such as "Home › Garage"). Caption: "Pick the location, import several
   products at once." (FR: "Choisissez l'emplacement, importez plusieurs produits d'un coup.")
5. **Dark theme (optional).** Same summary as screenshot 1 in dark theme, with the French interface to
   show localization. Caption: "Light, dark, English or French."

Provide the French variants of the screenshots (French interface) in the French listing if desired;
captions are optional and are not part of the store fields.

### Small promo tile (optional, 440x280, PNG or JPEG)

Useful because extensions with a tile are listed ahead of those without. Avoid text, keep it readable at
half size, saturated colors, full bleed. Suggestion: the project logo (HomeBox box with "+" badge,
`public/icon/128.png`) on the green tile of the extension icon, with a simple cart-to-box arrow. Marquee (1400x560)
is not needed.

## 6. Submission checklist

- [ ] Icon 128x128 (already in `public/icon/128.png`).
- [ ] Short description (at most 132 characters) and detailed description, EN and FR.
- [ ] 3 to 5 screenshots with fictitious data.
- [ ] Privacy tab: single purpose, one justification per permission, remote code "No", data usage and
      certifications.
- [ ] Privacy policy URL points to a public `PRIVACY.md` on `main` (merge the branch first).
- [ ] The Limited Use statement is on the privacy policy (done in `PRIVACY.md`).
