---
title: "Ajouter un marchand"
description: "Guide pas à pas pour prendre en charge une nouvelle boutique en ligne."
---

**Public visé** : les contributeurs qui veulent que l'extension lise les pages de commande d'une nouvelle
boutique en ligne. À la fin, la popup détecte un achat sur cette boutique et `bun run ci` passe.

Un marchand est soit un fichier JSON qui décrit sa page de commande, soit un module indépendant : un dossier, son entrée
dans le catalogue et une ligne dans le registre.
Ni le client HomeBox, ni l'orchestrateur d'import, ni l'interface n'ont à changer.

## Avant de commencer

- Le projet est [installé](/homebox-clipper/fr/contributing/development-setup/) et `bun run ci` passe.
- Une [instance HomeBox locale](/homebox-clipper/fr/contributing/local-homebox-instance/) tourne, pour tester de bout en bout.
- Vous avez un compte sur la boutique, avec au moins une commande passée dont vous pouvez ouvrir la page de détails.
- Facultatif mais recommandé : un ticket de [demande de marchand](https://github.com/Foufou-exe/homebox-clipper/issues/new?template=merchant-request.yml),
  pour que personne d'autre ne travaille sur la même boutique.

Lisez d'abord [Architecture](/homebox-clipper/fr/contributing/architecture/) si vous ne connaissez pas encore le code.

## Sans code : décrire la boutique dans un fichier

Essayez d'abord cette méthode. Si chaque champ de la page de commande a son propre élément, un fichier JSON suffit :
aucun module à écrire, et vous pouvez sauter les étapes 1 à 4.

1. Capturez et anonymisez une vraie page de commande : voir [Fixtures et tests](#5-fixtures-et-tests). Chaque sélecteur
   doit venir de cette page, jamais d'une supposition.
2. Créez `src/content/merchants/declared/<boutique>.json`. Voici le fichier complet de Boulanger :

```json
{
  "id": "boulanger.com",
  "displayName": "Boulanger",
  "origin": "https://www.boulanger.com",
  "status": "testing",
  "defaultCurrency": "EUR",
  "country": "FR",
  "ownSellers": ["Boulanger"],
  "tagName": "Boulanger",
  "seenIn": "tests/fixtures/boulanger/real-orders-list.html",
  "seenAt": "https://www.boulanger.com/account/my-orders/finished/",
  "orderPaths": ["/account/my-orders"],
  "language": "fr",
  "orderNumberLabel": "N°",
  "imageHosts": ["boulanger.scene7.com"],
  "imageQuery": "wid=1000&hei=1000&fit=constrain,0&fmt=jpeg",
  "selectors": {
    "order": ".ordersList article.order",
    "orderNumber": [".orderHeader .orderId", ".orderId"],
    "orderDate": [".orderMetaRow time", ".orderHeader time"],
    "total": [".orderMetaRow strong", ".orderHeader strong"],
    "product": ".productSection",
    "productName": [".productSheetLink", ".productLabel"],
    "productPrice": [".productPrice", ".productInfo p"],
    "productImage": [".thumbnailWrapper img", "img.thumbnail"]
  }
}
```

3. Ajoutez deux courtes lignes de code, copiées sur celles de Boulanger : l'import et le nom dans la liste de
   `src/content/merchants/declared/index.ts`, et l'identifiant dans `MerchantId` (`src/shared/merchant-ids.ts`).
4. Continuez à l'[étape 6](#6-mettre-à-jour-merchantsmd).

| Champ | Contenu |
|-------|---------|
| `id` | Domaine de la boutique, sans `www`. Jamais renommé ensuite. |
| `displayName`, `tagName` | Nom affiché dans l'interface et écrit dans HomeBox, et étiquette proposée. `tagName` : lettres seulement. |
| `origin` | `https://` et l'hôte exact, sans `/` final. |
| `status` | `testing`, puis `supported` après vérification sur de vraies commandes. |
| `defaultCurrency` | `EUR`, `GBP` ou `USD` : proposée quand aucun prix n'est lu. |
| `country`, `ownSellers` | Voir [Garantie](#garantie-facultatif). Un fichier ne lit pas le vendeur : la garantie légale n'est donc proposée qu'avec `"ownSellers": "any"` (boutique sans place de marché). Dans un fichier, `country: "US"` fait aussi lire `03/04/2026` comme le 4 mars. |
| `seenIn` | Page anonymisée où vous avez vu les sélecteurs. |
| `seenAt` | Adresse de cette page, copiée depuis le navigateur. Retirez ce qui suit le `?`, et remplacez un numéro de commande par `999-0000000-0000001`. |
| `orderPaths` | Chemins des pages de commande, sans `/` final. Les pages situées en dessous sont incluses. |
| `language` | Langue de la page : `fr`, `en`, `de`, `es`, `it` ou `nl`. Sert aux noms de mois et aux prix. |
| `orderNumberLabel` | Facultatif. Texte placé avant le numéro dans le même élément, comme `N°`. Le numéro lui-même a de 5 à 40 majuscules, chiffres ou tirets. |
| `imageHosts` | Hôtes exacts des photos de produit, `[]` pour aucune photo. |
| `imageQuery` | Facultatif. Remplace ce qui suit le `?` dans l'adresse de la photo, pour en demander une plus grande. |

Dans `selectors`, `order` est le bloc d'une commande et `product` le bloc d'un produit à l'intérieur : un seul sélecteur
CSS chacun. Les autres champs sont des listes, essayées dans l'ordre : `orderNumber`, `orderDate`, `total` et le
facultatif `invoiceLink` sont cherchés dans la commande, `productName`, `productPrice` et le facultatif `productImage`
dans le produit. `invoiceLink` trouve les liens qui ouvrent le PDF de la facture, sur le même hôte que la page.

`tests/unit/declared-merchants.test.ts` vérifie chaque fichier : il nomme un champ absent, inconnu ou invalide, puis lit
la page de `seenIn` et échoue si le numéro, la date, le total, le nom ou le prix du produit est introuvable. Pour le
lancer seul :

```bash
bunx vitest run tests/unit/declared-merchants.test.ts
```

**Écrivez plutôt un module** (étapes 1 à 4) si la boutique demande l'un de ces points, qu'un fichier ne sait pas décrire :

- une quantité (un fichier donne toujours 1) ou le nom du vendeur (la popup propose le nom de la boutique) ;
- une facture derrière un menu ou un bouton sans adresse ;
- une valeur à extraire d'un texte plus long, ou un numéro de commande en minuscules ;
- la garantie écrite sur la page, ou des détails lus sur la page du produit.

## 1. Le contrat `MerchantExtractor`

Défini dans `src/content/merchants/types.ts` :

| Membre | Rôle |
|--------|------|
| `id` | Identifiant du marchand, de type `MerchantId` (`src/content/merchants/catalog.ts`), aujourd'hui un par boutique Amazon (`'amazon.fr'`, `'amazon.de'`...). Jamais renommé : il est conservé dans `DraftPhoto.merchantId`. |
| `displayName` | Nom affiché dans l'interface et écrit dans HomeBox (« Amazon.de »). |
| `domains: readonly string[]` | Les domaines du marchand (par exemple `['www.amazon.de']`). Source de la vérification qui garde `MERCHANTS.md` à jour. |
| `imageHosts: readonly string[]` | **Obligatoire.** Hôtes **exacts** autorisés pour la photo du produit (pas de suffixe ni de joker). Une liste vide signifie « pas de photo pour ce marchand ». |
| `matchesUrl(url)` | Vrai si l'URL appartient à ce marchand ; testé **avant toute injection**. |
| `isOrderPage(doc, pageUrl)` | Vrai si le document est une page de détails de commande (marqueur du DOM, ou chemin connu et numéro de commande lisible). |
| `extract(doc, pageUrl)` | Extraction **pure** : pas de réseau, pas d'effet de bord, ne lève jamais d'exception. Renvoie un `DetectedPurchase`. |
| `resolveDocuments(doc, pageUrl, fetchSameOrigin)` | Résout les vraies URL des PDF (menu « Facture », etc.), même origine uniquement. |
| `extractOrders(doc, pageUrl)` | **Facultatif** : toutes les commandes d'une page qui en affiche plusieurs (voir plus bas). |

Chaque champ extrait est un `Field<T>` : soit une valeur, soit explicitement absent (avec une raison). Le cœur de
l'extension ne dépend que de ce contrat, jamais du DOM.

Pour la photo, `extract` applique `isAllowedImageUrl(src, imageHosts)` (`src/shared/image.ts`) puis, si
besoin, une réécriture pure de la résolution (`toPhotoUrl` pour Amazon), et place le résultat dans `imageUrl`. Le service
worker revérifie l'URL avant le `fetch`. **Question CORS** : la photo est récupérée par un `fetch`
anonyme depuis le service worker, sans permission supplémentaire ; le CDN du marchand doit donc répondre avec un
en-tête `Access-Control-Allow-Origin` adapté. Sinon la photo échoue proprement (`PHOTO_UNAVAILABLE`) et
une décision propre à ce marchand est nécessaire avant d'ajouter un quelconque accès. Quand le mainteneur en
accepte un, inscrivez l'hôte d'images dans `PHOTO_PERMISSION_HOSTS` (`src/shared/image.ts`) : le résumé affiche
alors un bouton **Autoriser les photos** qui demande cette permission facultative (Cdiscount).

### Une page qui affiche plusieurs commandes

Si la boutique affiche plusieurs commandes sur une même page, ajoutez la méthode facultative
`extractOrders(doc, pageUrl)`. Pure comme `extract`, elle renvoie un `DetectedPurchase` par commande, dans l'ordre
de la page. À partir de deux commandes, la popup demande laquelle importer, puis ouvre le récapitulatif habituel ;
avec une seule ou aucune, `extract` est utilisé comme d'habitude.

- Cherchez chaque champ **dans le bloc de sa commande**, jamais dans toute la page : sinon une facture ou une date
  se retrouve sur la mauvaise commande.
- N'écartez jamais une commande illisible : renvoyez-la avec des champs `not_found`. La liste le signale.
- `isOrderPage` doit accepter cette page.
- `documents` doit être complet : avec plusieurs commandes, `resolveDocuments` et `resolveProductIdentifiers` ne
  sont pas appelés.
- Renseignez `total` si la page l'affiche : la liste le montre.

Vérifiez par un test que les produits et les factures de deux commandes ne se mélangent jamais ;
`tests/unit/several-orders.test.ts` sert d'exemple.

## 2. Créer le module

Dans `src/content/merchants/<merchant>/`, sur le modèle de `amazon/` (un module pour plusieurs boutiques du même
marchand, paramétré par une table : `amazon/stores.ts` ; textes selon la langue de la page dans `amazon/page-locales.ts`) :

| Fichier | Contenu |
|---------|---------|
| `selectors.ts` | Le **seul** fichier contenant des sélecteurs. Pour chaque champ, une liste ordonnée du plus spécifique au plus général. |
| `parse.ts` | Fonctions d'analyse pures (prix, dates, numéro de commande, quantité). |
| `extractor.ts` | L'objet qui implémente `MerchantExtractor`, avec l'utilitaire de sélecteurs de repli. |

Règles : un sélecteur qui échoue passe au suivant ; aucune dépendance au DOM en dehors de ce dossier.

## 3. Script injecté : rien à créer

Tous les marchands partagent un seul script, `src/entrypoints/amazon.content.ts` (le nom est historique). Le
service worker l'injecte à la demande : à l'ouverture de la popup, grâce à `activeTab`, et, pour une boutique activée
pour le numéro sur l'icône, au chargement de ses pages de commande (si votre `matchesUrl` prend tout le site, donnez
aussi `matchesOrderUrl`). `injectExtractor`, dans
`src/background/detect.ts`, charge toujours ce fichier, pour la détection comme pour le téléchargement de la
facture. Le script choisit ensuite dans `MERCHANTS` l'extracteur dont `matchesUrl` est vrai pour la page : la
déclaration de l'étape 4 suffit donc. Ne créez pas de `<merchant>.content.ts` : rien ne l'injecterait.
Laissez aussi les `matches` du script tels quels : ils ne jouent aucun rôle dans cette injection.

Les factures passent par la fonction commune `downloadDocument` (`src/content/merchants/amazon/download.ts`) :
elle s'exécute dans le contexte de la page (cookies first-party), refuse toute origine autre que celle de la
page, et vérifie le PDF et sa taille. Si votre boutique a besoin d'autre chose (des factures sur un autre
domaine, par exemple), décrivez-le dans le ticket ou la pull request avant d'écrire du code : le script commun
devra changer.

Aucune permission d'hôte ne doit être ajoutée au manifeste : si votre marchand semble en exiger une, dites-le et
justifiez-le dans la pull request.

## 4. Déclarer le marchand dans le registre

`src/content/merchants/registry.ts` exporte `MERCHANTS`, la liste des extracteurs. Ajoutez le vôtre : le service
worker retient le premier extracteur dont `matchesUrl` est vrai pour l'onglet actif.

Ajoutez aussi son identifiant à `MerchantId` (`src/shared/merchant-ids.ts`) et son entrée à `MERCHANT_CATALOG`
(`src/content/merchants/catalog.ts`), que lit l'interface. Les deux listes contiennent
les boutiques Amazon (construites à partir de `AMAZON_STORES`), puis les autres : ajoutez la vôtre. Une
boutique décrite par un fichier JSON tire les deux de son fichier.

### Garantie (facultatif)

La garantie proposée dans le récapitulatif nécessite deux entrées dans le catalogue (`CatalogEntry`) : `country` (code ISO de
la boutique) et `ownSellers` (les noms sous lesquels la boutique vend elle-même, ou `'any'` pour un marchand sans
place de marché). La garantie légale par défaut n'est proposée que pour un pays de la table de
`src/shared/warranty.ts` (France, Allemagne, Italie, Belgique, Espagne) et seulement lorsque le vendeur lu sur la ligne
du produit est égal à l'un des `ownSellers` ; un nouveau pays nécessite d'abord une ligne sourcée (texte officiel lu). Lire une
garantie depuis la page de commande est optionnel : déclarez vos propres sélecteurs `warranty…` dans votre `selectors.ts` (avec
des replis) et renseignez `DetectedProduct.pageWarranty` avec `parseWarrantyText` depuis
`src/content/merchants/warranty-text.ts` ; sans cela, la propriété reste absente.

## 5. Fixtures et tests

- Capturez une vraie page de commande dans `tests/fixtures/<merchant>/raw/` (ignoré par git), anonymisez-la et copiez-la
  dans `tests/fixtures/<merchant>/` : procédure dans [Tests et fixtures](/homebox-clipper/fr/contributing/testing-and-fixtures/).
- Écrivez les tests de l'extracteur et de l'analyseur sur ces fixtures (page simple, plusieurs articles, sans facture,
  vendeur tiers, page qui n'est pas une commande...).
- **Ne commitez jamais** une page brute, une clé API ou une vraie adresse d'instance.

## 6. Mettre à jour `MERCHANTS.md`

Ajoutez une ligne dans la section « Supported » (ou « Partial ») de
[MERCHANTS.fr.md](https://github.com/Foufou-exe/homebox-clipper/blob/main/MERCHANTS.fr.md) : marchand, domaines,
pays, champs détectés, version, limites. Un test échoue si un extracteur du registre n'y figure pas (l'un
de ses domaines doit apparaître dans une ligne des sections Supported ou Partial). Les identifiants de statut
(`Supported`, `Partial`, `In progress`, `Planned`, `Requested`) sont fixes. Faites de même dans
[MERCHANTS.md](https://github.com/Foufou-exe/homebox-clipper/blob/main/MERCHANTS.md).

Ne modifiez pas `CHANGELOG.md` : il est généré à la publication d'une version à partir du titre de votre
pull request. Utilisez un titre `feat:`, par exemple `feat: support the order pages of <shop>` (voir
[Proposer une modification](/homebox-clipper/fr/contributing/submitting-changes/)).

## 7. Clés de traduction

Les textes visibles viennent de `src/locales/en.yml` et `src/locales/fr.yml` : tout texte que vous ajoutez va dans **les deux**
fichiers dans la même contribution (règle FR-004c, voir [Traductions](/homebox-clipper/fr/contributing/translations/)). Si votre marchand écrit
du texte dans HomeBox, la note « Commande <boutique> : ... » prend déjà
le nom de la boutique dans `MERCHANT_CATALOG` (`displayName`) : ajoutez le marchand au catalogue plutôt que de nouvelles
clés. Tout autre texte utilise des clés dédiées avec des substitutions `$1`, `$2`, jamais de concaténation dans le code.

## 8. Vérifier

1. Lancez toutes les vérifications :

   ```bash
   bun run ci     # typecheck, lint, format, unused code, tests, build, manifest
   ```

   **Résultat attendu** : aucune erreur.
2. Lancez `bun run dev`, connectez-vous à la boutique dans le navigateur de développement, ouvrez la page de
   détails d'une de vos commandes, puis cliquez sur l'icône de l'extension.
   **Résultat attendu** : la popup affiche le produit, le prix, la date et le numéro de commande.
3. Cliquez sur **Ajouter à HomeBox** et vérifiez l'objet dans votre instance de test.

## Si ça ne marche pas

| Symptôme | Solution |
|----------|----------|
| « Aucun achat détecté sur cette page. » | `matchesUrl` ou `isOrderPage` renvoie false : vérifiez la liste des domaines et le repère DOM de la page de commande. |
| Un champ affiche « non détecté » | Ses sélecteurs ne correspondent pas : ajoutez un sélecteur de repli dans `selectors.ts` et un test sur votre fixture. |
| Le test sur `MERCHANTS.md` échoue | L'un des domaines du marchand doit apparaître dans une ligne de la section Supported ou Partial. |
| La photo est absente (`PHOTO_UNAVAILABLE`) | L'hôte de l'image n'est pas dans `imageHosts`, ou le CDN de la boutique refuse la requête anonyme (voir la question CORS de la section 1). |

Ouvrez ensuite une pull request : [Proposer une modification](/homebox-clipper/fr/contributing/submitting-changes/).
