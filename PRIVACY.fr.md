[English](PRIVACY.md) | **Français**

# Politique de confidentialité

**homebox-clipper** (l'« extension », publiée sous le nom « HomeBox Clipper ») · Date d'effet : **27 décembre 2026**

En bref : l'extension n'a **aucun serveur, aucun compte, aucune statistique et aucune télémétrie**. Les
données qu'elle traite vont de votre navigateur vers **votre propre** instance HomeBox, uniquement au
moment où vous cliquez sur « Ajouter à HomeBox », et nulle part ailleurs. L'auteur de l'extension ne
reçoit jamais aucune de vos données.

## Responsable du traitement

L'extension s'exécute entièrement dans votre navigateur. Aucun service n'est exploité par l'auteur. Les
données que vous envoyez à votre instance HomeBox sont conservées par **cette instance, que vous (ou la
personne qui l'héberge pour vous) maîtrisez** : vous êtes responsable de ces données. Page du projet :
<https://github.com/Foufou-exe/homebox-clipper>.

## Données traitées

| Donnée | Origine | Finalité | Destination |
|--------|---------|----------|-------------|
| Détails de l'achat lus sur la page de commande ouverte d'une boutique Amazon prise en charge (Amazon.fr, .de, .es, .it, .com.be, .nl, .co.uk, .com) : nom du produit, prix, quantité, date d'achat, numéro de commande, vendeur, adresse de la page de commande, adresse de la photo du produit | Page « Détails de la commande » de cette boutique Amazon, lue **quand vous ouvrez l'extension** sur cet onglet (et pour le numéro sur l'icône, plus bas) | Préremplir le récapitulatif que vous relisez et modifiez | Affichés dans la fenêtre de l'extension ; envoyés à **votre instance HomeBox** après votre confirmation (hors la recherche de doublons décrite à la ligne suivante) |
| Détails d'achat lus sur la page Boulanger qui liste vos commandes (`www.boulanger.com`) : pour **chaque commande affichée sur la page**, nom et prix des produits, date d'achat, numéro de commande, total, adresse de la page, adresse de la photo du produit | Page « Mes achats », lue **quand vous ouvrez l'extension** sur cet onglet (et pour le numéro sur l'icône, plus bas) | Lister les commandes pour que vous en choisissiez une, puis préremplir le récapitulatif que vous relisez et modifiez | Affichés dans la fenêtre de l'extension ; seule la commande choisie est envoyée à **votre instance HomeBox**, après votre confirmation (hors la recherche de doublons décrite à la ligne suivante) |
| Détails d'achat lus sur la page Cdiscount d'une de vos commandes (`clients.cdiscount.com`) : nom, prix et quantité des produits, date d'achat, numéro de commande, adresse de la page, adresse de la photo du produit | Page de détail de la commande, ou page « Mes commandes » (seulement la commande affichée), lue **quand vous ouvrez l'extension** sur cet onglet (et pour le numéro sur l'icône, plus bas) | Préremplir le récapitulatif que vous relisez et modifiez | Affichés dans la fenêtre de l'extension ; envoyés à **votre instance HomeBox** après votre confirmation (hors la recherche de doublons décrite plus bas) |
| Détails d'achat lus sur la page Fnac d'une de vos commandes (`secure.fnac.com`) : noms des produits, date d'achat, numéro de commande, total de la commande, adresse de la page, adresse de la photo du produit | Page de détail de la commande, lue **quand vous ouvrez l'extension** sur cet onglet (et pour le numéro sur l'icône, plus bas) | Préremplir le récapitulatif que vous relisez et modifiez | Affichés dans la fenêtre de l'extension ; envoyés à **votre instance HomeBox** après votre confirmation (hors la recherche de doublons décrite plus bas) |
| Numéro de commande et jusqu'à 3 mots du nom de chaque produit coché | Le récapitulatif que vous relisez | Signaler les objets déjà présents dans votre inventaire ou au nom proche | Recherchés sur **votre instance HomeBox** dès que vous cliquez sur « Ajouter », avant votre choix dans la fenêtre de doublon et même si vous annulez ensuite ; rien n'est stocké ni journalisé ; aucun autre destinataire. Si l'option des champs de commande est activée, le numéro de commande est aussi envoyé comme filtre de champ à **votre instance HomeBox**, et au plus 5 objets existants de même nom peuvent être relus pour confirmation ; toujours rien de stocké ni journalisé, aucun autre destinataire |
| Nombre de produits d'une page de commande, affiché sur l'icône de l'extension et dans une carte ajoutée à la page. **Désactivé** tant que vous ne l'activez pas dans Paramètres → **Numéro sur l'icône** | Les pages de commande des boutiques prises en charge, lues **sans clic** à leur chargement. L'activer donne à l'extension l'accès à tout le site de ces boutiques ; seules leurs pages de commande sont lues | Afficher combien de produits contient la commande | Nulle part : le nombre est seulement affiché sur l'icône de cet onglet et dans la carte ; rien n'est enregistré ni envoyé, et aucune requête n'est faite. La page de la boutique peut détecter qu'une carte lui a été ajoutée, pas lire ce qu'elle dit |
| Numéro et date de commande, et liens vers des factures PDF du même site, proposés sur une page d'**un autre site** (https uniquement ; détection générique, aucune nouvelle permission) | Texte visible et liens de la page ouverte, lus **uniquement quand vous ouvrez l'extension** sur cet onglet, en local, quand aucun module de boutique ne correspond à la page | Préremplir le numéro et la date de commande et lister les documents comme suggestions à vérifier ; le nom et le prix du produit restent à saisir | Affichés dans la fenêtre de l'extension ; envoyés à **votre instance HomeBox** après votre confirmation. Rien n'est envoyé ailleurs ; le texte de la page n'est pas conservé. Les pages en `http` ne sont pas lues |
| L'objet HomeBox que vous choisissez de compléter au lieu de créer un doublon (son nom, sa quantité, ses notes, ses champs personnalisés, ses tags, les noms de ses pièces jointes, ses valeurs d'achat et de garantie) | **Votre instance HomeBox**, lu seulement après votre choix « Compléter » dans la fenêtre de doublon, puis de nouveau juste avant la mise à jour | Calculer et afficher ce que le complément ajouterait, puis n'écrire que les ajouts que vous avez confirmés, sans jamais écraser une valeur déjà renseignée | Lu puis mis à jour **sur votre instance HomeBox uniquement**, après votre confirmation ; rien de l'objet n'est stocké hors de l'import en cours ni journalisé ; aucun autre destinataire. L'historique des imports note seulement que l'objet a été « complété » |
| Facture PDF | Liens trouvés sur la page de commande et, sur Amazon, dans ses menus de facture, lus sur la même boutique avec votre propre session **quand vous ouvrez l'extension**. Le PDF lui-même est téléchargé uniquement depuis l'origine de la boutique de la commande (par exemple `https://www.amazon.de`) ou, avec la détection générique, de la page ouverte, avec votre propre session sur ce site, ou PDF choisi sur votre ordinateur | La joindre à l'objet HomeBox | Envoyée à votre instance HomeBox après votre confirmation |
| Photo du produit | Serveur d'images de la boutique (`m.media-amazon.com` pour Amazon, `boulanger.scene7.com` pour Boulanger, `i2.cdscdn.com` pour Cdiscount, `static.fnac-static.com` pour Fnac), en deux requêtes distinctes. **Aperçu** : votre navigateur charge l'image que l'import enverrait et l'affiche en petit (pour Cdiscount, la version 700×700, pas la petite de la page) dès que le récapitulatif affiche un produit sélectionné avec une photo, avant votre confirmation et que sa case soit cochée ou non, sans référent ni clé API. **Import** : l'extension télécharge la photo sans cookie, sans référent ni clé API, uniquement après votre confirmation et si sa case est cochée. Pour Cdiscount et Fnac, ce téléchargement demande aussi votre autorisation sur le serveur d'images de la boutique (`i2.cdscdn.com` ou `static.fnac-static.com`), demandée uniquement quand vous cliquez sur **Autoriser les photos** ; sans elle, aucune photo n'est envoyée | Vous montrer la photo ; la joindre comme image principale de l'objet | Envoyée à votre instance HomeBox après votre confirmation ; jamais conservée par l'extension |
| Adresse et nom d'affichage de l'instance HomeBox (1 à 10 instances) | Vous les saisissez dans les paramètres | Savoir où envoyer l'import ; distinguer les instances | Stockés localement dans le navigateur (`homeboxInstances`) |
| Clé API HomeBox, une par instance | Vous la saisissez dans les paramètres | Authentifier les requêtes vers cette instance | Stockée **chiffrée** localement (AES-GCM 256, clé dérivée de votre phrase de passe avec PBKDF2-SHA256, 600 000 itérations, l'adresse de l'instance liée à sa clé) ; envoyée uniquement à **sa propre** instance |
| Phrase de passe | Vous la choisissez | Chiffrer et déverrouiller les clés API : une seule phrase de passe protège les clés de toutes les instances | **Jamais enregistrée** |
| Liste des emplacements HomeBox et dernier emplacement utilisé (identifiants uniquement) | Votre instance HomeBox | Vous laisser choisir où ranger l'objet | Lue depuis votre instance ; identifiants conservés localement |
| Garantie proposée avec chaque objet (date d'expiration, garantie à vie, détails), calculée depuis la date d'achat, et réglage de la garantie par défaut (activée ou non, durée) | L'extension et vous | Remplir les champs garantie de l'objet HomeBox | La garantie est envoyée à votre instance HomeBox après votre confirmation et n'est pas conservée par l'extension une fois l'import terminé ; le réglage est stocké localement (aucune donnée personnelle) |
| Tags HomeBox proposés (l'enseigne de la boutique, par exemple « Amazon », et les tags de vos propres règles) et tags que vous cochez dans le récapitulatif | L'extension, vos règles et vous | Classer l'objet dans HomeBox avec des tags | Lus sur **votre instance HomeBox** et, pour un tag qui n'existe pas encore, créés sur celle-ci (`GET`/`POST /api/v1/tags`) ; les tags sont créés et appliqués uniquement après votre confirmation, et seulement ceux cochés. Conservés seulement avec l'import en cours (`storage.session`), jamais dans l'historique des imports |
| Réglage des tags automatiques (`tagSettings` : proposer ou non le nom de la boutique, et vos règles « le nom du produit contient … → tag … ») | Vous | Proposer des tags dans le récapitulatif | Stocké localement dans `storage.local`, en clair (aucun secret, aucune donnée d'achat), jamais dans `storage.sync` |
| Modèles d'objets HomeBox choisis dans le récapitulatif (modèle, ses valeurs par défaut et les valeurs des champs personnalisés que vous confirmez) et modèle d'objet par défaut de chaque instance (identifiant et nom du modèle, `defaultTemplateByInstance`) | Votre instance HomeBox et vous | Créer l'objet à partir du modèle avec exactement les valeurs affichées | Les modèles et leurs valeurs sont lus uniquement sur l'instance HomeBox choisie et envoyés uniquement à celle-ci, après votre confirmation ; le modèle choisi et ses valeurs ne sont conservés qu'avec l'import en cours (`storage.session`), jamais dans l'historique des imports. Rien d'un modèle n'est conservé après l'import, hors ce modèle par défaut (identifiant et nom, stockés localement, effacé avec l'instance ou les réglages). Aucun nom de modèle, nom de champ ni valeur de champ n'est écrit dans les journaux |
| Type d'objet HomeBox choisi dans le récapitulatif (les types de votre instance, lus en lecture seule) et identifiant du dernier type d'objet utilisé avec chaque instance (`lastEntityTypeByInstance`, un identifiant seul, jamais un nom), effacé avec l'instance ou les réglages | Votre instance HomeBox et vous | Créer chaque objet avec le type choisi, au lieu du type par défaut | Les types sont lus uniquement sur l'instance HomeBox que vous avez choisie (`GET /api/v1/entity-types`) et l'identifiant du type choisi n'est envoyé qu'à elle, après votre confirmation ; un type n'est jamais créé, modifié ni supprimé. L'identifiant du dernier type d'objet utilisé est conservé localement dans `storage.local` ; le type choisi n'est sinon conservé qu'avec l'import en cours (`storage.session`), jamais dans l'historique des imports. Aucun nom ni identifiant de type n'est écrit dans les journaux |
| Détails de la commande enregistrés en champs personnalisés HomeBox (numéro de commande, marchand, adresse de la page de commande) et réglage des champs de commande de chaque instance (l'option et les trois noms de champs, `orderFieldsByInstance`), effacé avec l'instance ou les réglages | La page de commande, vos réglages et vous | Enregistrer la commande en champs personnalisés HomeBox, seulement si vous activez l'option pour cette instance (désactivée par défaut) | Les champs de commande (numéro de commande, marchand, adresse de la page de commande) sont écrits uniquement dans l'instance HomeBox choisie, après votre confirmation ; leurs valeurs ne sont conservées qu'avec l'import en cours (`storage.session`), jamais dans l'historique des imports, et les notes de l'objet ne changent pas. Les noms des champs personnalisés existants de l'instance sont lus pour les suggestions, jamais leurs valeurs, et ne sont jamais conservés. Aucun nom ni valeur de champ n'est écrit dans les journaux |
| Lien vers la page de commande sur l'objet importé (l'adresse de la page de commande du marchand, déjà écrite dans les notes de l'objet) et réglage du lien de chaque instance (l'option, `orderLinkByInstance`), effacé avec l'instance ou les réglages | La page de commande, vos réglages et vous | Ajouter la page de commande en lien externe sur l'objet HomeBox, seulement si vous activez l'option pour cette instance (désactivée par défaut) et laissez la case cochée pour le produit | Le lien pointe vers le site du marchand et est écrit uniquement dans l'instance HomeBox choisie, après votre confirmation (le récapitulatif montre l'adresse) ; il est ensuite **enregistré dans HomeBox**, où vous gérez sa durée de conservation. L'extension ne conserve que l'option, et l'adresse seulement avec l'import en cours (`storage.session`), jamais dans l'historique des imports. Aucune adresse ni aucun titre de lien n'est écrit dans les journaux |
| Fabricant et numéro de modèle de chaque produit, et le numéro de série que vous saisissez | La **page produit** Amazon de chaque produit de la commande (construite à partir du lien produit déjà présent sur la page de commande, sur la même boutique Amazon, par exemple `https://www.amazon.de/dp/…`), lue **seulement quand vous ouvrez l'extension** sur la page de commande, **sans cookie ni référent**, une requête par produit (10 au plus) ; le numéro de série est uniquement ce que vous saisissez, il n'est jamais lu sur une page | Pré-remplir la section « Identification » du récapitulatif, où vous pouvez modifier ou vider chaque valeur | Affichés dans la popup ; envoyés à **votre instance HomeBox** après votre confirmation (`manufacturer`, `modelNumber`, `serialNumber`), sans jamais remplacer une valeur déjà renseignée sur l'objet ; conservés seulement avec l'import en cours (`storage.session`), jamais dans l'historique des imports. La requête vers Amazon ne contient ni clé API ni donnée HomeBox. Aucune valeur ni adresse de page produit n'est écrite dans les journaux |
| Collection HomeBox cible de chaque instance (`collectionByInstance` : identifiant et nom de la collection choisie, et de la dernière collection lue avec l'indication que la clé en voit plusieurs), effacée avec l'instance ou les réglages | Votre instance HomeBox et vous | Envoyer les imports dans la collection choisie, et la nommer dans les réglages, le récapitulatif et le résultat | La liste des collections accessibles à votre clé et sa collection par défaut sont lues uniquement sur cette instance HomeBox, à l'ouverture du réglage ou après un test de connexion (`GET /api/v1/groups/all`, `GET /api/v1/groups`) ; à chaque ouverture du récapitulatif ou changement de cible, la devise de la collection cible est lue sur cette instance (`GET /api/v1/groups`) pour libeller le prix et signaler un écart, et n'est gardée qu'en mémoire ; quand vous choisissez une collection, son identifiant est envoyé uniquement à cette instance, dans l'en-tête `X-Tenant` de ses requêtes. Stockée localement dans `storage.local` (aucun secret, aucune donnée d'achat) ; la collection d'un import en cours est conservée avec lui (`storage.session`) pour qu'une reprise aille dans la même collection. Aucun nom ni identifiant de collection n'est écrit dans les journaux |
| Préférence de thème | Vous | Affichage | Stockée localement |
| Réglage du verrouillage automatique (`lockSettings` : à la fermeture du navigateur, après 15 minutes, 1 heure ou 4 heures d’inactivité, ou à chaque ouverture de l’extension) | Vous | Décider quand la phrase de passe est redemandée | Stocké localement ; un simple choix, sans secret |
| Heure de la dernière utilisation de l'extension déverrouillée (`homeboxActivity`, horodatage technique) | L'extension | Appliquer le verrouillage après inactivité | En mémoire du navigateur uniquement (`storage.session`), jamais sur le disque ; effacée au verrouillage ou à la fermeture du navigateur ; jamais affichée ni journalisée |
| Numéros de version : version annoncée après une mise à jour (`updateNotice`) et la version que le navigateur a prête à installer (`updateReady`) | L'extension et le navigateur | Afficher « Mise à jour vers vX » et le bouton « Mettre à jour maintenant » | `updateNotice` stocké localement ; `updateReady` en mémoire du navigateur uniquement (`storage.session`) |
| Historique des imports : nom du produit, boutique, numéro de commande, dates d'import et d'achat, adresse de l'instance HomeBox, identifiant de l'objet, résultat (complet, partiel, échoué) et ce qui manque (facture, manuel, garantie, bon de livraison, documents, photo, détails d'achat) | Chaque import que vous confirmez | Retrouver un objet importé, l'ouvrir dans HomeBox et repérer un import incomplet | Stocké localement, **chiffré avec votre phrase de passe** ; jamais envoyé ailleurs (activé par défaut, désactivable) |

L'extension ne lit **pas** votre adresse de livraison, votre moyen de paiement, votre historique de
navigation, ni aucune page autre que la page sur laquelle vous l'ouvrez (une page de commande Amazon ou, pour la détection générique, une page https d'un autre site)
et, pour proposer le fabricant et le modèle, la page produit Amazon de chaque produit de cette commande (même boutique, sans cookie). La
facture PDF est transmise telle quelle : elle peut contenir des informations imprimées par Amazon sur le
document, comme votre nom ou votre adresse ; elle ne part que vers votre instance HomeBox.

## Plusieurs instances HomeBox

Vous pouvez configurer **plusieurs instances HomeBox** (1 à 10), par exemple une pour la maison et une pour un
atelier, et choisir la cible dans le récapitulatif avant de confirmer un import. Elles sont stockées localement
dans une seule liste (`homeboxInstances`) : pour chaque instance, son adresse, son nom d'affichage, sa clé API
chiffrée, sa clé masquée et le résultat de son dernier test de connexion. **Une seule phrase de passe** protège
toutes les clés ; chaque clé est chiffrée séparément et ne peut être déchiffrée que pour l'adresse de sa propre
instance. Chaque instance a **sa propre permission d’accès**, limitée à l'**origine exacte** de son adresse et
demandée à l'ajout de l'instance ; elle est retirée dès qu'aucune autre instance ne l’utilise. Les données d'un
import ne partent que vers l'instance choisie (une reprise vise toujours l'instance où l'import a commencé),
jamais vers une autre. La dernière instance utilisée pour un import réussi (`lastInstanceId`, un identifiant)
est mémorisée pour la proposer la fois suivante.

Chaque entrée de l'historique des imports porte un **identifiant opaque** (`inst`, hors du contenu chiffré) de
l'instance vers laquelle l'import a été fait, pour que son lien ouvre l'objet dans cette instance et qu'elle
puisse être effacée avec elle. Cet identifiant ne dit rien de l'instance par lui-même (ni adresse, ni nom).

**Supprimer une instance** (Paramètres → **Supprimer cette instance**) efface son adresse, son nom, sa clé API
chiffrée, sa clé masquée, son dernier test de connexion, son dernier emplacement, son dernier type d'objet, son modèle d'objet par défaut, ses entrées d’historique et ses
imports interrompus, et retire sa permission d'accès si aucune autre instance ne l’utilise. **Supprimer toute la
configuration** (à partir de deux instances ; **Supprimer la configuration** avec une seule) efface toutes les
instances et ce qui leur est rattaché.

## Où les données sont traitées et conservées

- **Dans votre navigateur** (`storage.local`) : la liste des instances (`homeboxInstances` : adresses, noms
  d'affichage, clés API chiffrées, clés masquées comme `hb_••••abcd`, résultats du dernier test de connexion),
  la dernière instance utilisée pour un import réussi (`lastInstanceId`), le dernier emplacement utilisé par
  instance, le modèle d'objet par défaut de chaque instance (identifiant et nom du modèle,
  `defaultTemplateByInstance`, effacé avec l'instance ou les réglages), l'identifiant du dernier type d'objet utilisé avec chaque instance (`lastEntityTypeByInstance`, effacé avec l'instance ou les réglages), le réglage des champs de commande de chaque instance (`orderFieldsByInstance` : l'option et les trois noms de champs, effacé avec l'instance ou les réglages), la collection cible de chaque instance (`collectionByInstance` : identifiant et nom de la collection choisie et de la dernière lue, effacée avec l'instance ou les réglages), le réglage du lien vers la page de commande de chaque instance (`orderLinkByInstance` : l'option, effacé avec l'instance ou les réglages), thème, réglage de la garantie par défaut, réglage des tags automatiques (`tagSettings` : option du nom de la boutique et règles de tags), et l'historique des imports (chaque entrée chiffrée en AES-GCM 256 avec une clé
  d'historique aléatoire, elle-même scellée par votre phrase de passe comme la clé API) avec son réglage
  d'activation, le réglage du verrouillage automatique (`lockSettings`) et la version de la dernière
  annonce de mise à jour (`updateNotice`).
- **En mémoire du navigateur** (`storage.session`, effacée à la fermeture du navigateur ou au
  verrouillage, au rechargement, à la mise à jour ou à la désactivation de l'extension) : les clés API
  déchiffrées des instances tant que l'extension est déverrouillée, et les données d'un import en cours pour pouvoir le
  reprendre après une erreur (sans le contenu des fichiers), l'heure de la dernière utilisation de
  l'extension (`homeboxActivity`) et la version que le navigateur a prête à installer (`updateReady`).
- **Sur votre instance HomeBox** : les objets, factures et photos que vous choisissez d'importer. Sa
  conservation et sa sécurité relèvent de votre responsabilité.
- Rien n'est placé dans `storage.sync`. Rien n'est stocké sur un serveur exploité par l'auteur de
  l'extension.

## Aucun transfert à des tiers

- L'extension ne contacte que : (1) la page sur laquelle vous l'avez ouverte, uniquement à son origine exacte (par
  exemple `https://www.amazon.de`, ou le site d'une page traitée par la détection générique), pour lire les
  menus de facture et les pages produit d'une commande Amazon quand vous ouvrez l'extension, et pour télécharger la
  facture PDF choisie au moment de l'import ; et le serveur d'images de la boutique (`m.media-amazon.com` pour Amazon, `boulanger.scene7.com` pour Boulanger, `i2.cdscdn.com` pour Cdiscount, `static.fnac-static.com` pour Fnac)
  pour la photo du produit : son aperçu dans le récapitulatif, puis son téléchargement au moment de l'import ; (2) **vos**
  instances HomeBox, chacune uniquement pour les opérations qui la visent (une clé API n'est jamais envoyée à
  une autre instance que la sienne). Elle ne contacte jamais une autre boutique Amazon que celle de la commande, ni un autre site que la page sur laquelle vous l'ouvrez.
- Les tags proposés n'ajoutent **aucun nouveau destinataire** : la liste des tags est lue sur votre instance
  HomeBox (`GET /api/v1/tags`) et les tags absents y sont créés (`POST /api/v1/tags`) uniquement après votre
  confirmation. Aucune requête n'est faite à la boutique pour les tags : l'enseigne vient de l'extension elle-même.
- Les prix restent dans la devise de la commande : aucun service de taux de change ni autre tiers n'est
  contacté (aucune conversion de devise).
- Vos données et votre clé API ne sont **jamais** envoyées à l'auteur, à un serveur intermédiaire, à
  Amazon (la clé API ne part jamais de l'extension vers Amazon) ni à un autre tiers.
- Il n'y a ni publicité, ni statistiques, ni télémétrie, ni pistage, ni vente de données.
- L'extension ne charge aucun code distant.
- Rien n'est importé automatiquement : chaque import demande votre confirmation explicite.

## Verrouillage automatique

Vous choisissez quand l'extension oublie la clé API déchiffrée et vous redemande votre phrase de passe
(Configuration → **Verrouillage automatique**) : **à la fermeture du navigateur** (par défaut), **après
15 minutes**, **après 1 heure** ou **après 4 heures** d’inactivité, ou **à chaque ouverture de l’extension**.
L'inactivité correspond à l'absence d'utilisation de l'extension (popup, configuration, import) ; un import
en cours n'est jamais interrompu, le verrouillage s'applique à sa fin. Il n'y a **pas d'option « jamais »** :
la clé déchiffrée serait alors lisible par toute personne ou tout logiciel ayant accès à votre profil de
navigateur. Quel que soit votre choix, la clé est **oubliée à la fermeture du navigateur**, et vous pouvez
verrouiller l'extension à tout moment avec le bouton cadenas. Sans permission supplémentaire, le navigateur
ne réveille pas l'extension à heure fixe : le verrouillage est appliqué au plus tard à la première
utilisation de l'extension après l'échéance, avant tout usage de la clé. Le réglage lui-même ne contient
aucun secret.

## Mises à jour

L'extension ne fait **aucun appel réseau** pour vérifier les mises à jour : elle utilise seulement le
signal que le navigateur donne de lui-même quand une mise à jour a été installée ou est prête. Après une
mise à jour, une courte annonce (« Mise à jour vers vX ») propose un lien vers les notes de version sur
GitHub ; cette page n'est ouverte par le navigateur **que si vous cliquez** sur le lien. Quand le navigateur (Chrome ou Firefox) a une
mise à jour prête, un bouton **Mettre à jour maintenant** redémarre l'extension (la phrase de passe est
alors redemandée) ; il est désactivé tant qu'un import est en cours ou peut encore être repris. Les mises à
jour d'une installation depuis le Chrome Web Store viennent de ce magasin, celles d'une installation depuis
Firefox Add-ons (addons.mozilla.org) viennent de Firefox Add-ons ; l'extension elle-même ne contacte ni l'un
ni l'autre. Une installation Firefox chargée temporairement depuis une archive GitHub ne reçoit aucune mise à
jour du navigateur.

## Journaux

L'extension n'écrit aucune donnée personnelle dans la console du navigateur : seulement des codes
d'erreur, des statuts HTTP, des durées et des modèles génériques de points d'accès, jamais une adresse,
un nom de produit, un prix, un numéro de commande, un nom de tag, le texte d'une règle de tags ni la clé API.

## Conservation et suppression

- **Historique des imports** : au plus **200 entrées** et **12 mois** sont affichés ; les plus anciennes
  sont supprimées à l'ouverture de l'historique ou lors d'un import, extension déverrouillée (d'ici là,
  elles restent chiffrées et illisibles). Il est **chiffré avec votre phrase de passe**, comme la clé API : il est
  **illisible tant que l’extension est verrouillée** et **irrécupérable** si vous oubliez la phrase de
  passe. Il ne contient jamais la clé API, votre adresse de livraison, votre moyen de paiement, les
  factures ni les photos, ni l'adresse de la page Amazon. Vous pouvez l'effacer à tout moment, même
  verrouillée : **Supprimer** sur une entrée, **Tout effacer**, ou le désactiver dans la configuration (ce
  qui l'efface). **Supprimer la configuration** l'efface aussi. Reconfigurer l'extension verrouillée avec
  une nouvelle phrase de passe l'efface (un avertissement s'affiche avant). Désinstaller l'extension le
  supprime.
- Les données locales restent jusqu'à ce que vous les supprimiez. **Paramètres → Supprimer cette
  instance** efface une instance (voir « Plusieurs instances HomeBox » ci-dessus). **Paramètres → Supprimer la
  configuration** (**Supprimer toute la configuration** avec plusieurs instances) efface toutes les instances
  (adresses, noms, clés chiffrées), les imports en cours, les derniers emplacements, la dernière instance
  utilisée, l'historique des imports, et retire l'autorisation d'accès accordée à chaque instance (celle des photos Cdiscount ou Fnac, si vous l'avez donnée, se retire dans les réglages des extensions de votre navigateur ; l'accès aux boutiques donné pour le numéro sur l'icône, en désactivant ce numéro dans les paramètres). Le réglage du verrouillage automatique, la
  dernière annonce de mise à jour et le réglage des tags automatiques (`tagSettings`, aucune donnée personnelle) sont conservés. Désinstaller l'extension
  supprime tout son stockage dans le navigateur : dans Chrome depuis `chrome://extensions`, dans Firefox
  depuis `about:addons` (**Supprimer**).
- Vous pouvez aussi révoquer la clé API dans HomeBox à tout moment.
- Les objets déjà importés appartiennent à votre instance HomeBox : supprimez-les depuis celle-ci.
- L'auteur ne détient aucune copie de vos données : il n'y a donc rien à effacer de son côté.

## Vos droits (RGPD)

Comme l'auteur ne reçoit ni ne détient vos données, il n'existe aucune donnée détenue par l'auteur à
consulter, rectifier ou supprimer. Vos données restent sous votre contrôle, dans votre navigateur et sur
votre instance HomeBox, où vous pouvez les consulter, les rectifier, les exporter ou les supprimer à tout
moment. Si vous avez malgré tout une question ou une demande concernant cette politique, contactez-nous
comme indiqué plus bas. Vous avez aussi le droit d'introduire une réclamation auprès de votre autorité de
protection des données (en France, la CNIL).

## Politique relative aux données utilisateur du Chrome Web Store (Limited Use)

L'utilisation des informations reçues par homebox-clipper respecte la Chrome Web Store User Data Policy,
**y compris les exigences de « Limited Use »**. Les données servent uniquement à la finalité unique de
l'extension (importer un achat dans votre instance HomeBox), ne sont pas transférées à des tiers, ne
servent ni à la publicité ni à l'évaluation de solvabilité, et ne sont pas lues par des humains.

## Firefox Add-ons (addons.mozilla.org)

L'extension est aussi construite pour Firefox (version 140 ou ultérieure, ordinateur) et peut être publiée sur
Firefox Add-ons (addons.mozilla.org). **L'engagement est le même que ci-dessus et rien n'est affaibli** : les
données servent uniquement à la finalité unique de l'extension (importer un achat dans votre instance
HomeBox), ne sont pas transférées à des tiers, ne servent ni à la publicité ni à l'évaluation de solvabilité,
ne sont pas lues par des humains, et l'extension n'a ni serveur, ni compte, ni statistique, ni télémétrie.

- **Déclaration de collecte de données.** Firefox demande à chaque extension de déclarer, dans son manifeste
  (`data_collection_permissions`), les données qu'elle collecte ou transmet. HomeBox Clipper déclare une
  catégorie obligatoire : `websiteContent` (contenu de sites web). Elle signifie que le texte et l'adresse de
  la photo du produit de la page de commande Amazon que vous ouvrez (ou le numéro, la date de commande et les liens de facture d'une page https d'un autre site, pour la détection générique), ainsi que la facture PDF, sont lus à votre
  clic et ne quittent le navigateur **que vers votre propre instance HomeBox**, après votre confirmation de
  l'import. (Le numéro facultatif sur l'icône lit aussi une page de commande sans clic et y ajoute une carte ; rien de ce qui
  est lu ne quitte votre navigateur, mais la page de la boutique peut détecter la carte.) Rien ne va vers l'auteur ni vers un tiers, et il n'y a aucune télémétrie ; la déclaration décrit ce
  seul flux, pas un transfert de données vers nous.
- **Accès aux sites.** Aucun accès à un site n'est accordé à l'installation. L'extension lit l'onglet actif
  à votre clic, et demande l'accès à l'**origine exacte** de chaque instance HomeBox quand vous
  l'ajoutez. Dans Firefox, vous pouvez retirer cet accès à tout moment dans `about:addons` › l'extension ›
  **Permissions** ; l'effet est le même que le retrait dans Chrome : l'extension ne peut plus joindre cette
  instance tant que vous n'accordez pas de nouveau l'accès (la configuration propose alors de redemander
  l'accès). Si vous activez le numéro sur l'icône, l'extension demande aussi l'accès aux sites des boutiques prises en charge
  et lit leurs pages de commande sans clic ; le désactiver retire cet accès.
- **Fenêtres privées.** Firefox n'exécute pas les extensions dans les fenêtres privées sauf si vous
  l'autorisez (`about:addons` › l'extension › **Exécuter dans les fenêtres privées**). Le traitement des données
  est le même si vous l'autorisez.
- **Désinstallation.** Dans `about:addons`, **Supprimer** retire l'extension et ses données locales, comme
  `chrome://extensions` dans Chrome (voir « Conservation et suppression »).

## Sécurité

La clé API est protégée comme décrit sur la page
[Sécurité et confidentialité](https://github.com/Foufou-exe/homebox-clipper/wiki/Security-and-privacy).
Pour signaler une vulnérabilité, suivez [SECURITY.md](SECURITY.md) (pas d'issue publique).

## Modifications de cette politique

Les modifications sont publiées dans ce fichier, avec une date d'effet mise à jour ; son historique est
visible dans le dépôt. Un changement qui modifie le traitement des données sera annoncé dans les notes de
version.

## Contact

Pour toute question sur cette politique, ouvrez une issue sur
<https://github.com/Foufou-exe/homebox-clipper/issues> (n'y joignez jamais de clé API, d'adresse
d'instance ni de donnée personnelle), ou, pour un sujet de sécurité, suivez [SECURITY.md](SECURITY.md).

---

<sub>homebox-clipper est un projet indépendant, non affilié à Amazon ni à l'équipe HomeBox.</sub>
