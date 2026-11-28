---
id: S02
title: Import simple avec confirmation explicite
priority: P1
story: US2
specs: ['001', '012']
depends_on: [S01]
restores_environment: false
---

# S02 — Import simple avec confirmation explicite

## Objectif

Prouver qu'une commande Amazon d'un seul produit (fixture anonymisée servie sur l'URL réelle) est importée dans HomeBox
seulement après le clic explicite sur « Add to HomeBox », avec son nom, son prix, sa date d'achat et sa facture, sans
qu'aucune requête ne quitte l'origine Amazon servie.

## Préconditions

- S01 réussi dans cette exécution (extension configurée et déverrouillée sur `http://localhost:3101`).
- Aucun objet « Produit fictif 1 » dans la collection par défaut (instance neuve : `bun run e2e:reset` si besoin).

## Routes

| Motif d'URL                                            | Fichier                                                       |
| ------------------------------------------------------ | ------------------------------------------------------------- |
| `https://www.amazon.fr/gp/your-account/order-details*` | `tests/fixtures/amazon-fr/real-order-single.html`             |
| `https://www.amazon.fr/your-orders/invoice/popover*`   | `tests/fixtures/amazon-fr/real-invoice-popover-single.html`   |
| `https://www.amazon.fr/documents/download/*`           | `e2e/fixtures/invoice-fictitious.pdf`                         |
| `https://www.amazon.fr/dp/B00FAKE001*`                 | `tests/fixtures/product-pages-amazon/product-no-details.html` |

## Étapes

1. `bun e2e/tools/routes.ts S02`, puis `agent-browser --session hbc-e2e network requests --clear`.
2. Compter les objets : `bun e2e/tools/hb.ts /entities --count` → noter **N0**.
3. Ouvrir la commande : `agent-browser --session hbc-e2e open "https://www.amazon.fr/gp/your-account/order-details?orderID=999-0000000-0000021"`.
   📸 order-page (`agent-browser --session hbc-e2e screenshot e2e/.reports/<run>/captures/S02-order-page.png`)
4. Ouvrir le popup comme un clic sur l'icône : `bun e2e/tools/popup.ts open --tab-url order-details` (si un popup est
   encore ouvert sur un autre onglet, l'outil le signale : `bun e2e/tools/popup.ts close`, puis `open` à nouveau). Si la phrase de
   passe est demandée : `fill @pN --from-state passphrase`, puis « Unlock ».
5. `bun e2e/tools/popup.ts wait-text "Produit fictif 1" --timeout 20000`, puis `bun e2e/tools/popup.ts snapshot`.
   📸 summary (`bun e2e/tools/popup.ts screenshot e2e/.reports/<run>/captures/S02-summary.png`)
6. Si la fenêtre des doublons s'ouvre avec seulement des objets **similaires**, choisir l'action qui crée un nouvel
   objet et le noter ; un **doublon certain** est un FAIL.
7. Juste avant de confirmer : `bun e2e/tools/hb.ts /entities --count` → doit valoir **N0** (rien n'est écrit avant la
   confirmation).
8. Cliquer « Add to HomeBox » (`bun e2e/tools/popup.ts click @pN`), puis
   `bun e2e/tools/popup.ts wait-text "Item added to HomeBox." --timeout 30000`. 📸 imported
   (`bun e2e/tools/popup.ts screenshot e2e/.reports/<run>/captures/S02-imported.png`)
9. Vérifications HomeBox H1 à H4 ci-dessous.
10. `agent-browser --session hbc-e2e network requests` : lister les requêtes de l'onglet marchand (FR-018).
11. Fermer le popup : `bun e2e/tools/popup.ts close`.

## Résultat attendu

- A1 : le récapitulatif affiche « Produit fictif 1 », le prix 11,11 € (ou 11.11), le numéro de commande
  `999-0000000-0000021` et l'instance ciblée `localhost:3101`.
- A2 : après le clic, le popup affiche « Item added to HomeBox. » (suivi du nom du produit) sans message d'erreur.
- A3 : dans l'onglet marchand, le document et les requêtes de l'extension (Fetch/XHR : menu « Facture », facture PDF,
  page produit) visent `https://www.amazon.fr` et sont servis par les routes. Les sous-ressources propres à la page
  (images, favicon) vers un hôte d'images Amazon connu (`m.media-amazon.com`) sont tolérées si elles restent sans
  réponse (bloquées par la règle DNS ; elles ne sont pas routées). FAIL : toute requête vers `localhost:3101`, vers
  une adresse IP littérale, vers un autre hôte, ou portant un en-tête `Authorization` (les appels HomeBox partent de
  l'arrière-plan de l'extension, jamais de l'onglet).

## Vérifications HomeBox

- H1 : compte d'objets à l'étape 7 = **N0** (aucune écriture avant confirmation).
- H2 : `bun e2e/tools/hb.ts /entities --count` après l'import = **N0 + 1**.
- H3 : `bun e2e/tools/hb.ts /entities --q "Produit fictif 1" --find-name "Produit fictif 1" --fields id,name` → un
  seul objet ; puis `bun e2e/tools/hb.ts /entities/<id> --fields name,purchasePrice,purchaseFrom,purchaseDate`
  → `name` = « Produit fictif 1 », `purchasePrice` = 11.11, `purchaseFrom` non vide, `purchaseDate` au 15 mars 2024.
- H4 : `bun e2e/tools/hb.ts /entities/<id> --fields attachments.type,attachments.title` → au moins une pièce jointe de
  type `receipt` (la facture fictive).

## Remise en état

Aucune.
