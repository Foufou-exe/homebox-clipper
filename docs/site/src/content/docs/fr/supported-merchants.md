---
title: "Marchands pris en charge"
description: "Les boutiques en ligne que HomeBox Clipper sait lire, et comment en demander une nouvelle."
---

**Public visé** : les utilisateurs qui veulent savoir sur quelles boutiques l'extension fonctionne, et
comment en demander une nouvelle.

HomeBox Clipper vise les boutiques en ligne en général. Cette page résume l'état actuel ; la liste
complète, tenue à jour à chaque ajout de marchand, se trouve dans
[MERCHANTS.fr.md](https://github.com/Foufou-exe/homebox-clipper/blob/main/MERCHANTS.fr.md).

## En un coup d'œil

Chaque boutique Amazon détecte les mêmes champs : nom, prix, devise, date, numéro de commande, vendeur,
quantité, image et facture(s) PDF, uniquement sur la page « Détails de la commande ».

| Marchand | Domaine | Pays | Devise | Langues de la page | Statut |
|----------|---------|------|--------|--------------------|--------|
| Amazon France | `www.amazon.fr` | FR | EUR | français | ✅ pris en charge |
| Amazon Allemagne | `www.amazon.de` | DE | EUR | allemand, anglais | 🟡 en test |
| Amazon Espagne | `www.amazon.es` | ES | EUR | espagnol, anglais | 🟡 en test |
| Amazon Italie | `www.amazon.it` | IT | EUR | italien, anglais | 🟡 en test |
| Amazon Belgique | `www.amazon.com.be` | BE | EUR | français, néerlandais, anglais | 🟡 en test |
| Amazon Pays-Bas | `www.amazon.nl` | NL | EUR | néerlandais, anglais | 🟡 en test |
| Amazon Royaume-Uni | `www.amazon.co.uk` | GB | GBP | anglais | 🟡 en test |
| Amazon États-Unis | `www.amazon.com` | US | USD | anglais | 🟡 en test |
| Boulanger | `www.boulanger.com` | FR | EUR | français | 🟡 en test |
| Cdiscount | `clients.cdiscount.com` | FR | EUR | français | 🟡 en test |
| Fnac | `secure.fnac.com` | FR | EUR | français | 🟡 en test |

**Boulanger** est lu sur la page qui liste vos achats (« Mes achats ») : si elle montre plusieurs commandes,
l'extension demande laquelle importer. Elle lit le nom, le prix, la date, le numéro de commande, le total et la photo. La
page ne donne ni la quantité (1 est proposé) ni le vendeur, et la facture est derrière un bouton que l'extension
ne peut pas suivre : téléchargez le PDF vous-même et ajoutez-le dans le résumé.

**Cdiscount** est lu sur la page de détail d'une commande, et sur « Mes commandes » pour la commande choisie dans
son menu : après en avoir choisi une autre, rouvrez l'extension. Une commande peut n'y proposer qu'une preuve
d'achat, que l'extension ne prend pas pour une facture. L'extension lit le
nom, le prix, la date, le numéro de commande, la quantité, la photo et la facture PDF. La photo demande une
autorisation : cliquez une fois sur **Autoriser les photos** sous celle-ci, puis acceptez la demande du navigateur
(sinon le serveur d'images de la boutique, `i2.cdscdn.com`, refuse le téléchargement). Faites-le avant de modifier le
résumé : le navigateur peut fermer la fenêtre, et vos modifications seraient perdues. Elle ne lit ni le vendeur ni
le total de la commande, et vous laisse remplir « Vendeur ». La page elle-même coupe les noms de produit trop longs (à 50 caractères sur la page
vue) : complétez-les dans le résumé. Seules des commandes d'une unité par produit ont été vues pour l'instant :
vérifiez la quantité et le prix si vous en avez acheté plusieurs.

**Fnac** est lu sur la page de détail d'une commande (pas sur la liste de vos commandes). L'extension lit les
noms des produits, la date, le numéro de commande, le total, la photo et la facture PDF. La page n'affiche aucun prix par
article : saisissez chaque prix dans le résumé. Elle ne donne ni la quantité (1 est proposé) ni le vendeur, et vous laisse remplir « Vendeur ». La photo
demande une autorisation, comme pour Cdiscount : cliquez sur **Autoriser les photos** sous celle-ci (serveur d'images
`static.fnac-static.com`). C'est la petite image de la page de commande (150 pixels de large).

**En test** signifie que la boutique a été vérifiée sur peu de pages : pour Amazon, des pages de test
reconstituées à partir de celles d'Amazon.fr ; pour Boulanger et Cdiscount, une seule vraie page anonymisée chacun ; pour Fnac, une seule vraie commande. Signalez toute
détection erronée. Une page dans une autre langue (le turc sur Amazon.de, par exemple) est lue sans
deviner : la date et le vendeur sont laissés à la saisie manuelle. Les prix en livres ou en dollars sont
conservés tels quels, avec un avertissement avant la confirmation : HomeBox enregistre le montant sans
conversion. Sur Amazon.com, la facture est souvent seulement un récapitulatif HTML imprimable : l'import
continue alors sans pièce jointe.

Les autres marchands (Amazon Canada, eBay, Darty, Leroy Merlin...) sont sur la feuille de
route, sans date. Le statut de chacun figure dans
[MERCHANTS.fr.md](https://github.com/Foufou-exe/homebox-clipper/blob/main/MERCHANTS.fr.md).

## Comment l'extension choisit un marchand

Chaque marchand est un module d'extraction indépendant qui déclare ses domaines. Quand vous cliquez sur
l'icône, le service worker cherche, dans le registre des marchands (`src/content/merchants/registry.ts`,
qui exporte `MERCHANTS`), le premier extracteur dont `matchesUrl` est vrai pour l'onglet actif, puis
injecte uniquement son script. Si aucun marchand ne correspond, l'extension propose la saisie manuelle
(voir [Utilisation](/homebox-clipper/fr/usage/)).

## Votre boutique manque ?

- **La demander** : ouvrez une issue avec le modèle « merchant » du dépôt
  ([issues](https://github.com/Foufou-exe/homebox-clipper/issues)).
- **L'ajouter vous-même** : voir [Ajouter un marchand](/homebox-clipper/fr/contributing/adding-a-merchant/).
  Ni le client HomeBox, ni l'orchestrateur d'import, ni l'interface n'ont à changer.
- **Une page Amazon mal détectée ?** Signalez-la avec le lien Support de l'extension, sans joindre la page
  brute (elle contient vos données personnelles) : indiquez la boutique, la langue de la page, le type de
  commande (Amazon ou vendeur tiers, plusieurs articles...) et le champ concerné.
