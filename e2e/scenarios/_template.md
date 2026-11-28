---
id: S99 # unique, = préfixe du nom de fichier (S<NN>-<slug>.md)
title: Titre court du scénario
priority: P2 # P1 | P2 | P3
story: US3 # US1..US5 de specs/029 (spec.md)
specs: ['001'] # specs fonctionnelles couvertes
depends_on: [S01] # scénarios à réussir avant ; sinon SKIPPED
restores_environment: false # true si la section « Remise en état » n'est pas « Aucune. »
---

# S99 — Titre court du scénario

Modèle : copier ce fichier en `e2e/scenarios/S<NN>-<slug>.md`, remplacer chaque section, puis vérifier le format avec
`bunx vitest run tests/unit/e2e-scenarios-lint.test.ts`. Le skill `e2e-agent-browser` découvre le scénario sans autre
modification. Valeurs uniquement fictives ; un secret se désigne par `--from-state <clé>`
(`bun e2e/tools/browser.ts fill …` pour une page, `bun e2e/tools/popup.ts fill …` pour le popup), jamais en clair
ni en argument d'agent-browser.

## Objectif

Une phrase : ce que le scénario prouve.

## Préconditions

- Instance seedée (`bun run e2e:status` tout « OK »), navigateur lancé (`bun e2e/tools/browser.ts launch`).
- S01 réussi dans cette exécution (extension configurée sur `http://localhost:3101`).

## Routes

| Motif d'URL                                            | Fichier                                           |
| ------------------------------------------------------ | ------------------------------------------------- |
| `https://www.amazon.fr/gp/your-account/order-details*` | `tests/fixtures/amazon-fr/real-order-single.html` |

## Étapes

1. `bun e2e/tools/routes.ts S99` (routes de ce scénario).
2. Action utilisateur, en nommant le contrôle par son libellé visible (« Add to HomeBox »). 📸 nom-de-capture
3. Fermer le popup s'il a été ouvert : `bun e2e/tools/popup.ts close`.

## Résultat attendu

- A1 : assertion observable dans l'interface.

## Vérifications HomeBox

- H1 : `bun e2e/tools/hb.ts /entities --count` → valeur attendue.

## Remise en état

Aucune.
