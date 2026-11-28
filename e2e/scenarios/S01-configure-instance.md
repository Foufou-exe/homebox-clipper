---
id: S01
title: Configuration de l'instance de test dans la page d'options
priority: P1
story: US2
specs: ['016', '005', '024']
depends_on: []
restores_environment: false
---

# S01 — Configuration de l'instance de test

## Objectif

Prouver que l'extension construite se configure sur l'instance jetable `http://localhost:3101` avec la clé de test, et
que le popup affiche ensuite le badge de cette instance et sa version.

## Préconditions

- `bun run e2e:status` : toutes les lignes « OK » (instance 0.27.x seedée, Chrome for Testing, build présent).
- Navigateur lancé par `bun e2e/tools/browser.ts launch` (session `hbc-e2e`, profil dédié `e2e/.state/chrome-profile`).
- Première exécution sur un profil neuf : la boîte native de permission « Allow » devra être cliquée par le
  contributeur (voir le skill) ; elle ne réapparaît plus ensuite pour `http://localhost:3101`.

## Routes

Aucune.

## Étapes

1. `bun e2e/tools/hb.ts /users/self --fields item.email` : la clé de test est valide avant toute action (H1).
2. Lire l'identifiant de l'extension : `bun e2e/tools/browser.ts ext-id`, puis ouvrir la page d'options :
   `agent-browser --session hbc-e2e open chrome-extension://<id>/options.html` et `agent-browser --session hbc-e2e snapshot -i`.
3. Si **aucune instance** n'est configurée (formulaire « HomeBox instance » vide) :
   remplir « HomeBox instance address » = `http://localhost:3101` (`agent-browser --session hbc-e2e fill @eN …`, valeur
   non secrète), puis les secrets **uniquement** par l'outil CDP, jamais en argument d'agent-browser :
   `bun e2e/tools/browser.ts fill --tab-url options.html --label "API key" --from-state apiKey`,
   `bun e2e/tools/browser.ts fill --tab-url options.html --label "Passphrase (new)" --from-state passphrase`,
   `bun e2e/tools/browser.ts fill --tab-url options.html --label "Confirm passphrase" --from-state passphrase`.
4. Si l'instance `localhost:3101` **existe déjà** (profil réutilisé, par exemple après `bun run e2e:reset` qui
   génère une nouvelle clé) :
   a. Au lancement du navigateur, l'extension est **verrouillée** (verrouillage à la fermeture du navigateur) : la page
      d'options affiche « Locked ». Ne rien saisir dans cet état : une nouvelle clé saisie verrouillé ferait demander
      « Passphrase (new) » avec l'alerte « The extension is locked: setting a new passphrase now erases the encrypted
      import history… » (l'historique serait effacé). Déverrouiller d'abord par le popup :
      `bun e2e/tools/popup.ts open --tab-url options.html`, `bun e2e/tools/popup.ts snapshot`,
      `bun e2e/tools/popup.ts fill @pN --from-state passphrase` (champ « Passphrase »), `click` sur « Unlock »,
      `bun e2e/tools/popup.ts close`, puis recharger la page d'options
      (`agent-browser --session hbc-e2e open chrome-extension://<id>/options.html`) : elle affiche « Unlocked ».
   b. Une seule instance : le formulaire de l'instance est directement sur la page, en mode modification (avec
      plusieurs instances, cliquer d'abord « Change the address or key » sur la carte `localhost:3101`). Avant toute
      saisie, le champ de phrase de passe s'intitule « Current passphrase ».
      Saisir la clé : `bun e2e/tools/browser.ts fill --tab-url options.html --label "API key" --from-state apiKey`.
   c. `agent-browser --session hbc-e2e snapshot -i`, puis remplir les champs **effectivement présents** : avec une
      nouvelle clé sur une instance unique, le même champ devient « Passphrase (new) » et « Confirm passphrase »
      apparaît (sans alerte si l'extension est déverrouillée) ; remplir les deux avec
      `bun e2e/tools/browser.ts fill --tab-url options.html --label "<libellé lu>" --from-state passphrase`. Si le
      champ s'intitule encore « Current passphrase », le remplir de la même façon. Si l'alerte d'effacement de
      l'historique apparaît, s'arrêter (l'extension est verrouillée : revenir en 4a) : c'est BLOCKED, pas une raison de
      continuer.
   Ne **jamais** cliquer « Delete this instance » ni « Delete settings » (la suppression retirerait la permission
   d'hôte accordée au profil et effacerait l'historique).
5. Vérifier que l'onglet est toujours sur la page d'options (`agent-browser --session hbc-e2e get url`) ; s'il est
   revenu à `about:blank`, rouvrir la page d'options et refaire les étapes 3 ou 4 (le remplissage est perdu).
   Cliquer « Test and save » **une seule fois**. Si la boîte native « "HomeBox Clipper" has requested additional
   permissions » apparaît (profil neuf), demander au contributeur de cliquer **Allow** dans la fenêtre Chrome, puis
   attendre. Ne jamais recliquer « Test and save » : après l'enregistrement, le formulaire passe en mode modification
   et exige « Current passphrase ».
6. Attendre l'état stable de l'instance enregistrée : `agent-browser --session hbc-e2e wait --text "Unlocked"`, puis
   `agent-browser --session hbc-e2e snapshot` (badge « HomeBox: » `http://localhost:3101` `v0.27.1`, puce « Unlocked »,
   aucune alerte d'erreur). Le message de succès « Connected to HomeBox. API key encrypted and saved. » peut s'afficher
   mais n'est pas exigé. 📸 options-saved
   (`agent-browser --session hbc-e2e screenshot e2e/.reports/<run>/captures/S01-options-saved.png`)
7. Ouvrir le popup sur l'onglet des options : `bun e2e/tools/popup.ts open --tab-url options.html`.
   Si le popup demande la phrase de passe (« Passphrase », bouton « Unlock ») :
   `bun e2e/tools/popup.ts fill @pN --from-state passphrase` puis `click` sur « Unlock ».
8. `bun e2e/tools/popup.ts snapshot` : lire le badge de l'instance. 📸 badge
   (`bun e2e/tools/popup.ts screenshot e2e/.reports/<run>/captures/S01-badge.png`)
9. Fermer le popup : `bun e2e/tools/popup.ts close` (il ne doit pas rester ouvert sur l'onglet des options pour S02).

## Résultat attendu

- A1 : la page d'options montre l'instance enregistrée de façon stable : badge « HomeBox: » avec `http://localhost:3101`
  et `v0.27.1` (version `0.27.x`), puce « Unlocked », et aucune alerte d'erreur (aucun élément `alert`).
- A2 : le popup affiche le badge de l'instance `localhost:3101` et la version de HomeBox `0.27.x`.
- A3 : aucune clé ni phrase de passe n'apparaît en clair dans les instantanés ni dans les captures (champs masqués).

## Vérifications HomeBox

- H1 : `bun e2e/tools/hb.ts /users/self --fields item.email` → `{"item":{"email":"e2e@example.com"}}` (code 0).
- H2 : `bun e2e/tools/hb.ts /status --fields build.version` → version commençant par `v0.27.`.

## Remise en état

Aucune.
