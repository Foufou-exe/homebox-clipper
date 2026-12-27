[English](README.md) | **Français**

<div align="center">

<img src="docs/brand/banner.fr.svg" alt="HomeBox Clipper" width="100%">

**Transformez un achat en ligne en objet d'inventaire [HomeBox](https://github.com/sysadminsmedia/homebox), facture comprise, en un clic.**

[![CI](https://github.com/Foufou-exe/homebox-clipper/actions/workflows/ci.yml/badge.svg)](https://github.com/Foufou-exe/homebox-clipper/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Foufou-exe/homebox-clipper)](https://github.com/Foufou-exe/homebox-clipper/releases)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/hkhmendcbagphbjhjkblgaeneaafnmid?logo=googlechrome&logoColor=white&label=Chrome%20Web%20Store)](https://chromewebstore.google.com/detail/homebox-clipper/hkhmendcbagphbjhjkblgaeneaafnmid)
[![Firefox Add-ons](https://img.shields.io/amo/v/homebox-clipper?logo=firefoxbrowser&logoColor=white&label=Firefox%20Add-ons)](https://addons.mozilla.org/firefox/addon/homebox-clipper/)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=Foufou-exe_homebox-clipper&metric=coverage)](https://sonarcloud.io/summary/new_code?id=Foufou-exe_homebox-clipper)
[![Documentation](https://img.shields.io/badge/docs-website-2ea44f)](https://foufou-exe.github.io/homebox-clipper/fr/)
![Statut : bêta](https://img.shields.io/badge/statut-b%C3%AAta-orange)

| [🎬 Démo](#-démo) | [📦 Installation](#-installation) | [⚡ Configuration rapide](#-configuration-rapide) | [✨ Fonctionnalités](#-fonctionnalités) | [📚 Documentation](#-documentation) | [☕ Soutien](#-soutenir-le-projet) |
| :---: | :---: | :---: | :---: | :---: | :---: |

</div>

**homebox-clipper** est une extension de navigateur : depuis la page de commande d'un site marchand, elle détecte le produit, le prix, la date, le numéro de commande, le vendeur et la facture PDF, puis crée l'objet dans votre instance HomeBox. Vous vérifiez, vous confirmez, c'est rangé.

**Boutiques :** Amazon.fr (prise en charge) ; Amazon.de, .es, .it, .com.be, .nl, .co.uk et .com (en test : vérifiées sur des pages de test reconstituées, pas encore sur une vraie page de commande) ; Boulanger (en test : page de la liste des commandes, sans la facture) ; Cdiscount (en test : page de détail d'une commande et « Mes commandes » ; la photo demande une autorisation donnée depuis le résumé) ; Fnac (en test : page de détail d'une commande ; pas de prix par article ; la photo demande une autorisation donnée depuis le résumé). Sur la page de commande d'un autre site (https), une détection générique propose le numéro de commande, la date et les liens de facture, à vérifier. La liste complète et la façon de demander une boutique : [MERCHANTS.fr.md](MERCHANTS.fr.md).

> [!NOTE]
> Rien n'est écrit dans HomeBox sans votre confirmation, et les données importées ne vont que vers **votre** instance HomeBox. L'extension contacte aussi la boutique et son serveur d'images pour lire la commande et afficher la photo, en partie dès que vous l'ouvrez : le détail des requêtes et de leur moment est dans la [politique de confidentialité](PRIVACY.fr.md).

## 🎬 Démo

Ceci est une **démo** : une vraie commande Amazon.fr importée de bout en bout dans HomeBox, capturée automatiquement avec la vraie extension. Les données personnelles (nom, adresse, numéro de commande, moyen de paiement) sont masquées.

<p align="center"><img src="docs/demo/homebox-clipper-demo.fr.gif" alt="Démo : import d'une vraie commande Amazon.fr dans HomeBox avec l'extension, avec sa photo et sa facture" width="800"></p>

## 📸 Captures d'écran

**Détection et résumé**

<img src="docs/screenshots/fr/1-detection.png" alt="Page de commande Amazon.fr avec la fenêtre de l'extension montrant le produit, le prix, la date, le numéro de commande, le vendeur et la photo détectés" width="640">

Sur la page de détail de la commande, la fenêtre de l'extension détecte le produit, le prix, la date, le numéro de commande, le vendeur et la photo. Le résumé est modifiable avant tout envoi.

**Résultat de l'import**

<img src="docs/screenshots/fr/2-import-result.png" alt="Fenêtre de l'extension après l'import : objet ajouté à HomeBox avec sa facture et sa photo, emplacement Maison > Bureau, lien pour l'ouvrir dans HomeBox" width="640">

Après l'import, la fenêtre confirme que l'objet a été ajouté à HomeBox avec sa facture et sa photo, dans l'emplacement choisi (Maison › Bureau), avec un lien pour l'ouvrir dans HomeBox.

**Objet dans HomeBox**

<img src="docs/screenshots/fr/3-homebox-item.png" alt="L'objet créé dans HomeBox, avec son nom, son tag Amazon, sa date d'achat, son numéro de modèle, une note contenant le numéro de commande et la photo du produit (la facture est aussi jointe)" width="640">

La fiche telle que créée dans HomeBox : nom, tag Amazon, date d'achat, numéro de modèle, note avec le numéro de commande et photo du produit. La facture est aussi jointe à l'objet.

**Détection des doublons**

<img src="docs/screenshots/fr/4-duplicate.png" alt="Fenêtre de l'extension signalant qu'un objet similaire existe déjà dans HomeBox, avec le choix entre créer un nouvel objet ou compléter l'existant" width="640">

Rouverte sur la même commande, la fenêtre signale qu'un objet similaire existe déjà dans HomeBox (même numéro de commande et même nom). Vous choisissez entre créer un nouvel objet ou compléter l'existant ; rien n'est créé avant votre choix.

**Historique des imports**

<img src="docs/screenshots/fr/5-history.png" alt="Historique des imports : derniers imports avec leur résultat et un lien vers chaque objet" width="640">

Les derniers imports avec leur résultat et un lien vers l'objet, conservés uniquement dans votre navigateur.

**Thème sombre**

<img src="docs/screenshots/fr/6-dark.png" alt="Le résumé de l'import dans le thème sombre" width="640">

Le même résumé dans le thème sombre (le thème peut être clair, sombre ou automatique).

## 💡 Pourquoi homebox-clipper

- Il remplace la saisie manuelle de chaque achat dans HomeBox : produit, prix, date, numéro de commande, facture et photo sont remplis pour vous.
- Aucun serveur intermédiaire et aucune permission générale : l'extension ne communique qu'avec votre instance, avec la boutique dont vous avez ouvert la page de commande et, pour la photo du produit, avec le serveur d'images de cette boutique. L'accès à votre instance est demandé pour son adresse exacte.
- Ce qu'il ne fait pas : aucune conversion de devise (un prix dans une autre devise que celle de votre collection HomeBox est gardé tel quel, avec un avertissement), et il fonctionne depuis la page de détail d'une commande uniquement. Sur les autres sites, le produit et le prix sont à saisir.

## ✨ Fonctionnalités

**🔍 Détection**
- Détection automatique d'une commande Amazon sur sa page de détail, dans la langue de la page.
- Détection générique sur la page de commande d'un autre site (https) : numéro de commande, date et liens de facture seulement, à vérifier.
- **Numéro sur l'icône** (facultatif, désactivé au départ) : un seul interrupteur dans la configuration, et sur les pages de commande des boutiques prises en charge l'icône indique combien de produits elles contiennent et une carte dans la page propose de les ajouter, avant d'ouvrir l'extension.
- **Fabricant, modèle et numéro de série** : fabricant et modèle sont lus sur la page produit Amazon (une requête sans cookie par produit vers la même boutique, sans clé API ni donnée HomeBox) ; le numéro de série est saisi par vous.

**📥 Import**
- Résumé modifiable avant tout envoi, avec les champs non détectés signalés.
- Import en 3 étapes (objet, facture PDF, photo) ; commandes multi-articles et ajout manuel d'un PDF.
- Détection des doublons, y compris les noms proches, avec la possibilité de compléter l'objet existant (pièces jointes, tags manquants, champs vides uniquement, après une confirmation listant les changements).
- Reprise sur erreur : si un document n'a pas pu être envoyé, réessayez sans créer de doublon.
- Types de documents : manuel, garantie, bon de livraison, facture ou bon de commande, rangés dans la bonne rubrique de HomeBox.
- Garantie (date d'expiration, à vie, détails) proposée au récapitulatif : la garantie légale quand sa durée est vérifiée et que la boutique vend elle-même l'objet, ou la garantie indiquée sur la page de commande. Valeur indicative, sans valeur juridique.
- Photo du produit jointe comme image principale (décochable par produit).
- Lien vers la page de commande, facultatif (désactivé par défaut), enregistré dans l'objet dans HomeBox.

**🗂️ Organisation**
- Plusieurs instances HomeBox (jusqu'à 10, une seule phrase de passe), chacune avec sa propre clé chiffrée et sa permission d'origine exacte.
- Collection cible par instance (par défaut, celle de la clé) et choix de l'emplacement avec recherche ; le dernier utilisé est proposé.
- Tags proposés : l'enseigne de la boutique et les tags de vos propres règles locales, modifiables ; les tags absents ne sont créés qu'après votre confirmation, et les tags existants ne sont jamais retirés.
- Historique des imports : derniers imports avec leur résultat et un lien vers l'objet (200 entrées, 12 mois), conservés uniquement dans votre navigateur et chiffrés avec votre phrase de passe ; effaçable ou désactivable.

**🔒 Confidentialité et sécurité**
- La clé API est toujours chiffrée par votre phrase de passe (obligatoire, 10 caractères au moins) et n'est utilisée que par le service worker.
- HTTP n'est accepté que sur le réseau local ; l'accès à votre instance est demandé pour son adresse exacte uniquement.
- Verrouillage automatique : choisissez quand la phrase de passe est redemandée (à la fermeture du navigateur par défaut, après 15 minutes, 1 heure ou 4 heures d'inactivité, ou à chaque ouverture ; pas d'option « jamais »).

**🎨 Interface**
- Interface aux couleurs de HomeBox, en thème clair, sombre ou automatique, en anglais ou en français selon la langue du navigateur.
- Courte annonce après chaque mise à jour, bouton « Mettre à jour maintenant » quand le navigateur en a une prête, et numéro de version affiché ; aucune requête n'est faite pour vérifier les mises à jour.
- Liens **Support** et **GitHub** dans la fenêtre de l'extension et la page des réglages.

Détail de chaque option : [Utilisation](https://foufou-exe.github.io/homebox-clipper/fr/usage/).

## 📦 Installation

- 🌐 **Chrome et navigateurs Chromium :** [Chrome Web Store](https://chromewebstore.google.com/detail/homebox-clipper/hkhmendcbagphbjhjkblgaeneaafnmid).
- 🦊 **Firefox 140 ou ultérieur, ordinateur uniquement (pas Firefox pour Android) :** [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/homebox-clipper/).

<details>
<summary><b>Depuis une release (sans compilation)</b></summary>

1. Téléchargez `homebox-clipper-<version>-chrome.zip` (ou `homebox-clipper-<version>-firefox.zip`) depuis la [dernière release](https://github.com/Foufou-exe/homebox-clipper/releases/latest). Le fichier `.sha256` voisin permet de vérifier le téléchargement avec `sha256sum -c`.
2. **Chrome :** décompressez-le dans un dossier que vous conserverez, puis dans `chrome://extensions` activez le **Mode développeur**, cliquez sur **Charger l'extension non empaquetée** et sélectionnez ce dossier.
3. **Firefox :** ouvrez `about:debugging#/runtime/this-firefox`, cliquez sur **Charger un module complémentaire temporaire…** (*Load Temporary Add-on…* en anglais) et sélectionnez le fichier `.zip` (ou le `manifest.json` du dossier décompressé). L'archive n'est **pas signée par Mozilla** : Firefox la retire au redémarrage ; pour une installation durable, passez par Firefox Add-ons.

</details>

<details>
<summary><b>Depuis les sources</b></summary>

Prérequis : Chrome ou Chromium (ou Firefox 140+), [Bun](https://bun.sh) et [Node.js](https://nodejs.org) LTS, et une instance [HomeBox](https://github.com/sysadminsmedia/homebox) (testé avec **v0.27.0**).

```bash
git clone https://github.com/Foufou-exe/homebox-clipper.git
cd homebox-clipper
bun install
bun run build      # → .output/chrome-mv3/ et .output/firefox-mv3/
```

Chargez ensuite `.output/chrome-mv3/` (ou `.output/firefox-mv3/`) de la même façon que ci-dessus (`bun run dev:firefox` lance un Firefox de développement). Guide complet : [Installation](https://foufou-exe.github.io/homebox-clipper/fr/getting-started/installation/).

</details>

## ⚡ Configuration rapide

1. Dans HomeBox : **Profil** → **Clés API** → créez une clé (de préférence dédiée, avec une date d'expiration).
2. Dans l'extension (⚙ / *Options*) : saisissez l'adresse de votre instance, la clé API et une **phrase de passe** (10 caractères au moins, impossible à récupérer en cas d'oubli), puis **Tester et enregistrer**.
3. Ouvrez la page de détail d'une commande chez un marchand pris en charge (ou, pour des suggestions à vérifier, sur un autre site https), puis l'extension.

HTTPS est exigé, sauf pour une adresse du réseau local (HTTP accepté avec un avertissement), par exemple `https://homebox.example.com` ou `http://localhost:3100`. Détails : [Configuration](https://foufou-exe.github.io/homebox-clipper/fr/configuration/) et [Utilisation](https://foufou-exe.github.io/homebox-clipper/fr/usage/).

## 📚 Documentation

Le **[site de documentation](https://foufou-exe.github.io/homebox-clipper/fr/)** couvre [Installation](https://foufou-exe.github.io/homebox-clipper/fr/getting-started/installation/), [Configuration](https://foufou-exe.github.io/homebox-clipper/fr/configuration/), [Utilisation](https://foufou-exe.github.io/homebox-clipper/fr/usage/), [Sécurité et confidentialité](https://foufou-exe.github.io/homebox-clipper/fr/security-and-privacy/), [Dépannage et FAQ](https://foufou-exe.github.io/homebox-clipper/fr/troubleshooting-and-faq/) et [Architecture](https://foufou-exe.github.io/homebox-clipper/fr/contributing/architecture/).

## ☕ Soutenir le projet

homebox-clipper est gratuit et open source. S'il vous fait gagner du temps, vous pouvez m'offrir un café :

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/thibautmaue)

Une question, une idée ou une installation à montrer : rejoignez les [Discussions](https://github.com/Foufou-exe/homebox-clipper/discussions). [SUPPORT.md](SUPPORT.md) (en anglais) indique où poser quelle question.

## 🤝 Contribuer

Les contributions sont bienvenues : pages mal détectées, nouveaux marchands, corrections.

```bash
bun run setup        # dépendances, .env de l'instance HomeBox locale, hook pre-push (au choix)
bun run homebox:up   # HomeBox sur http://localhost:3100
bun run dev
```

Lancez `bun run ci` avant chaque push. Règles et façon de travailler : [CONTRIBUTING.md](CONTRIBUTING.md) (en anglais), [Installer le projet](https://foufou-exe.github.io/homebox-clipper/fr/contributing/development-setup/). Merci de lire le [code de conduite](CODE_OF_CONDUCT.md) (en anglais). Pour signaler une vulnérabilité, suivez [SECURITY.md](SECURITY.md) (pas d'issue publique). Voir aussi : [CHANGELOG.md](CHANGELOG.md), [politique de confidentialité](PRIVACY.fr.md).

## 📜 Crédits et licence

Code publié sous **[licence MIT](LICENSE)**. Le logo, dérivé de la boîte de [HomeBox](https://github.com/sysadminsmedia/homebox) (© contributeurs HomeBox, AGPL-3.0) et redessiné avec une pastille « + » (`src/ui/components/AppHeader.vue`, `public/icon/`), reste sous AGPL-3.0. Polices : [Inter](https://github.com/rsms/inter) et [Space Grotesk](https://github.com/floriankarsten/space-grotesk), licence SIL Open Font License 1.1 (`src/ui/fonts/`). L'icône de fermeture vient de [Feather Icons](https://feathericons.com) (MIT).

## ⭐ Évolution des étoiles

<a href="https://www.star-history.com/#Foufou-exe/homebox-clipper&type=date&legend=top-left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=Foufou-exe/homebox-clipper&type=date&legend=top-left&theme=dark">
    <img alt="Évolution des étoiles GitHub de homebox-clipper" src="https://api.star-history.com/svg?repos=Foufou-exe/homebox-clipper&type=date&legend=top-left">
  </picture>
</a>

---

<sub>homebox-clipper est un projet indépendant, sans lien avec Amazon ni avec l'équipe HomeBox.</sub>

<sub>Dernière synchronisation avec README.md : 2026-12-21</sub>
