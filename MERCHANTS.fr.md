[English](MERCHANTS.md) | **Français**

# Feuille de route des marchands

homebox-clipper importe un achat en ligne depuis la page « Vos commandes » d'un marchand vers votre
instance [HomeBox](https://github.com/sysadminsmedia/homebox) auto-hébergée. Quatre marchands
sont lus aujourd'hui : Amazon, sur huit boutiques, Amazon.fr (supported, prise en charge) et Amazon.de,
.es, .it, .com.be, .nl, .co.uk et .com (testing, en test), Boulanger (testing, en test), Cdiscount (testing, en test) et Fnac (testing, en test). Cette page est la feuille de route : les sites de commande les
plus connus, la France d'abord, puis pays par pays et région par région, classés par priorité.

Votre boutique n'y figure pas ? [Demandez-la](https://github.com/Foufou-exe/homebox-clipper/issues/new?template=merchant-request.yml).

## Légende

| Statut | Signification |
|--------|---------------|
| ✅ supported | Fonctionne aujourd'hui et figure dans le registre des marchands de l'extension |
| 🟡 testing | Activé (en test), mais vérifié sur peu de pages : pages de test reconstituées seulement, ou une seule vraie page anonymisée (voir les notes). Signalez toute détection erronée |
| 🧪 planned (next) | Décidé, prochain sur la liste |
| 📋 backlog | Candidat, non planifié |

| Priorité | Signification |
|----------|---------------|
| P1 | Très forte audience et/ou prochaine étape du plan |
| P2 | Forte audience, à faire après les P1 |
| P3 | Niche, occasion/marketplace ou demande attendue plus faible |

Le classement est indicatif : il combine l'audience, la fréquence d'achat de biens durables sur le
site et la facilité attendue d'extraction des données. Les notes du type « facture PDF à vérifier »
sont des hypothèses à confirmer sur de vraies pages, pas des promesses. Voir [Sources](#sources).

> **Garantie :** la lecture de la garantie sur la page de commande est optionnelle par marchand (aucune page
> Amazon n'en affiche aujourd'hui). Ajouter une boutique exige son `country` et ses `ownSellers` (les noms sous
> lesquels la boutique vend elle-même) dans le catalogue et, pour un pays absent de la table des garanties
> légales (France, Allemagne, Italie, Belgique, Espagne), une ligne sourcée (texte officiel lu) avant de
> proposer une durée par défaut.

## Supported (supportés)

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Amazon France | `www.amazon.fr` | ✅ supported | P1 | Page de détail d'une commande ; nom, prix, date, numéro de commande, vendeur, quantité, photo, facture |
| Amazon Allemagne | `www.amazon.de` | 🟡 testing | P1 | Mêmes champs qu'Amazon.fr ; pages de test reconstituées seulement ; langues de page : allemand, anglais |
| Amazon Espagne | `www.amazon.es` | 🟡 testing | P1 | Mêmes champs qu'Amazon.fr ; pages de test reconstituées seulement ; langues de page : espagnol, anglais |
| Amazon Italie | `www.amazon.it` | 🟡 testing | P1 | Mêmes champs qu'Amazon.fr ; pages de test reconstituées seulement ; langues de page : italien, anglais |
| Amazon Belgique | `www.amazon.com.be` | 🟡 testing | P1 | Mêmes champs qu'Amazon.fr ; pages de test reconstituées seulement ; langues de page : français, néerlandais, anglais |
| Amazon Pays-Bas | `www.amazon.nl` | 🟡 testing | P1 | Mêmes champs qu'Amazon.fr ; pages de test reconstituées seulement ; langues de page : néerlandais, anglais |
| Amazon Royaume-Uni | `www.amazon.co.uk` | 🟡 testing | P1 | Mêmes champs qu'Amazon.fr ; pages de test reconstituées seulement ; langues de page : anglais ; prix en GBP, sans conversion |
| Amazon États-Unis | `www.amazon.com` | 🟡 testing | P1 | Mêmes champs qu'Amazon.fr ; pages de test reconstituées seulement ; langues de page : anglais ; prix en USD, sans conversion ; facture souvent HTML seulement |
| Boulanger | `www.boulanger.com` | 🟡 testing | P1 | Page de la liste des commandes (« Mes achats »), une commande choisie à la fois ; nom, prix, date, numéro de commande, total, photo ; ni facture, ni vendeur, ni quantité |
| Cdiscount | `clients.cdiscount.com` | 🟡 testing | P1 | Page de détail d'une commande et « Mes commandes » (la commande affichée) ; nom, prix, date, numéro de commande, quantité, photo (avec une autorisation), facture s'il y en a une ; ni vendeur, ni total |
| Fnac | `secure.fnac.com` | 🟡 testing | P1 | Page de détail d'une commande ; nom, date, numéro de commande, total, photo (avec une autorisation), facture ; ni prix par article, ni vendeur, ni quantité |

**Support partiel :** _None yet._ (aucun pour l'instant)

## France

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Amazon.fr | `www.amazon.fr` | ✅ supported | P1 | Marketplace et ventes en propre |
| Cdiscount | `www.cdiscount.com` | 🟡 testing | P1 | Marketplace ; pages de commande sur `clients.cdiscount.com` |
| Fnac | `www.fnac.com` | 🟡 testing | P1 | Ventes en propre et marketplace ; page de détail d'une commande sur `secure.fnac.com` |
| Boulanger | `www.boulanger.com` | 🟡 testing | P1 | Électroménager et électronique, usage garantie fort |
| Darty | `www.darty.com` | 📋 backlog | P2 | Même groupe que Fnac ; électroménager et électronique |
| Leroy Merlin | `www.leroymerlin.fr` | 📋 backlog | P2 | Bricolage et maison ; commandes en ligne et en magasin |
| Decathlon | `www.decathlon.fr` | 📋 backlog | P2 | Matériel de sport ; ventes en propre et marketplace |
| AliExpress | `fr.aliexpress.com` | 📋 backlog | P2 | Marketplace ; pas de facture standard attendue |
| Temu | `www.temu.com` | 📋 backlog | P2 | Marketplace ; pas de facture standard attendue |
| LDLC | `www.ldlc.com` | 📋 backlog | P2 | Informatique et électronique |
| ManoMano | `www.manomano.fr` | 📋 backlog | P2 | Marketplace bricolage et jardin |
| Back Market | `www.backmarket.fr` | 📋 backlog | P2 | Électronique reconditionnée, usage garantie |
| Conforama | `www.conforama.fr` | 📋 backlog | P2 | Meubles et électroménager ; même groupe que But |
| But | `www.but.fr` | 📋 backlog | P2 | Meubles et électroménager |
| Castorama | `www.castorama.fr` | 📋 backlog | P2 | Bricolage et maison |
| Leboncoin | `www.leboncoin.fr` | 📋 backlog | P3 | Petites annonces entre particuliers, pas de factures |
| Maisons du Monde | `www.maisonsdumonde.com` | 📋 backlog | P3 | Meubles et décoration |
| Veepee | `www.veepee.fr` | 📋 backlog | P3 | Ventes privées, produits variés |
| Vinted | `www.vinted.fr` | 📋 backlog | P3 | Occasion, surtout entre particuliers ; seuls les vendeurs professionnels doivent une facture |

## Allemagne

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Amazon.de | `www.amazon.de` | 🟡 testing | P1 | Même extracteur Amazon ; en test tant qu'il n'est pas vérifié sur une vraie page |
| eBay | `www.ebay.de` | 📋 backlog | P1 | Marketplace, particuliers et boutiques |
| Otto | `www.otto.de` | 📋 backlog | P1 | Généraliste avec marketplace |
| MediaMarkt | `www.mediamarkt.de` | 📋 backlog | P2 | Électronique ; facture PDF à vérifier |
| Kaufland | `www.kaufland.de` | 📋 backlog | P2 | Marketplace |
| Temu | `www.temu.com` | 📋 backlog | P2 | Marketplace |
| AliExpress | `www.aliexpress.com` | 📋 backlog | P2 | Marketplace |
| Saturn | `www.saturn.de` | 📋 backlog | P2 | Électronique (groupe MediaMarkt) |
| OBI | `www.obi.de` | 📋 backlog | P2 | Bricolage et jardin |
| Zalando | `www.zalando.de` | 📋 backlog | P3 | Mode |
| Alternate | `www.alternate.de` | 📋 backlog | P3 | Informatique et électronique |
| notebooksbilliger | `www.notebooksbilliger.de` | 📋 backlog | P3 | Informatique et électronique |

## Royaume-Uni

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Amazon.co.uk | `www.amazon.co.uk` | 🟡 testing | P1 | Même extracteur Amazon ; en test tant qu'il n'est pas vérifié sur une vraie page |
| eBay | `www.ebay.co.uk` | 📋 backlog | P1 | Marketplace |
| Argos | `www.argos.co.uk` | 📋 backlog | P2 | Généraliste |
| Currys | `www.currys.co.uk` | 📋 backlog | P2 | Électronique et électroménager |
| AO | `www.ao.com` | 📋 backlog | P2 | Électroménager et électronique |
| B&Q | `www.diy.com` | 📋 backlog | P2 | Bricolage et maison |
| Screwfix | `www.screwfix.com` | 📋 backlog | P2 | Outillage et bricolage |
| John Lewis | `www.johnlewis.com` | 📋 backlog | P3 | Maison et électronique |
| Etsy | `www.etsy.com` | 📋 backlog | P3 | Marketplace de vendeurs indépendants |
| Temu | `www.temu.com` | 📋 backlog | P3 | Marketplace |
| Very | `www.very.co.uk` | 📋 backlog | P3 | Généraliste en ligne |

## Espagne

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Amazon.es | `www.amazon.es` | 🟡 testing | P1 | Même extracteur Amazon ; en test tant qu'il n'est pas vérifié sur une vraie page |
| El Corte Inglés | `www.elcorteingles.es` | 📋 backlog | P1 | Grand magasin ; facture PDF à vérifier |
| PcComponentes | `www.pccomponentes.com` | 📋 backlog | P2 | Électronique et informatique |
| MediaMarkt | `www.mediamarkt.es` | 📋 backlog | P2 | Électronique |
| AliExpress | `es.aliexpress.com` | 📋 backlog | P2 | Marketplace |
| Temu | `www.temu.com` | 📋 backlog | P2 | Marketplace |
| Carrefour | `www.carrefour.es` | 📋 backlog | P3 | Supermarché, commandes hors alimentaire |
| Wallapop | `es.wallapop.com` | 📋 backlog | P3 | Petites annonces entre particuliers, pas de factures |

## Italie

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Amazon.it | `www.amazon.it` | 🟡 testing | P1 | Même extracteur Amazon ; en test tant qu'il n'est pas vérifié sur une vraie page |
| eBay | `www.ebay.it` | 📋 backlog | P2 | Marketplace |
| MediaWorld | `www.mediaworld.it` | 📋 backlog | P2 | Électronique (groupe MediaMarkt) |
| Unieuro | `www.unieuro.it` | 📋 backlog | P2 | Électronique et électroménager |
| AliExpress | `it.aliexpress.com` | 📋 backlog | P2 | Marketplace |
| Temu | `www.temu.com` | 📋 backlog | P2 | Marketplace |
| Zalando | `www.zalando.it` | 📋 backlog | P3 | Mode |

## Belgique

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Amazon.com.be | `www.amazon.com.be` | 🟡 testing | P1 | Même extracteur Amazon ; en test tant qu'il n'est pas vérifié sur une vraie page |
| bol | `www.bol.com` | 📋 backlog | P1 | Marketplace partagée avec les Pays-Bas |
| Coolblue | `www.coolblue.be` | 📋 backlog | P2 | Électronique et électroménager |
| MediaMarkt | `www.mediamarkt.be` | 📋 backlog | P2 | Électronique |
| AliExpress | `www.aliexpress.com` | 📋 backlog | P3 | Marketplace |
| Temu | `www.temu.com` | 📋 backlog | P3 | Marketplace |
| Zalando | `www.zalando.be` | 📋 backlog | P3 | Mode |

## Pays-Bas

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Amazon.nl | `www.amazon.nl` | 🟡 testing | P1 | Même extracteur Amazon ; en test tant qu'il n'est pas vérifié sur une vraie page |
| bol | `www.bol.com` | 📋 backlog | P1 | Première marketplace néerlandaise |
| Coolblue | `www.coolblue.nl` | 📋 backlog | P1 | Électronique et électroménager |
| MediaMarkt | `www.mediamarkt.nl` | 📋 backlog | P2 | Électronique |
| Marktplaats | `www.marktplaats.nl` | 📋 backlog | P3 | Petites annonces entre particuliers, pas de factures |
| Zalando | `www.zalando.nl` | 📋 backlog | P3 | Mode |
| Temu | `www.temu.com` | 📋 backlog | P3 | Marketplace |

## États-Unis

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Amazon.com | `www.amazon.com` | 🟡 testing | P1 | Même extracteur Amazon ; en test tant qu'il n'est pas vérifié sur une vraie page |
| Walmart | `www.walmart.com` | 📋 backlog | P1 | Ventes en propre et marketplace |
| eBay | `www.ebay.com` | 📋 backlog | P1 | Marketplace |
| Target | `www.target.com` | 📋 backlog | P2 | Généraliste |
| Best Buy | `www.bestbuy.com` | 📋 backlog | P2 | Électronique et électroménager |
| Home Depot | `www.homedepot.com` | 📋 backlog | P2 | Bricolage et maison |
| Lowe's | `www.lowes.com` | 📋 backlog | P2 | Bricolage et électroménager |
| Newegg | `www.newegg.com` | 📋 backlog | P2 | Informatique et électronique |
| Wayfair | `www.wayfair.com` | 📋 backlog | P2 | Meubles et maison |
| Costco | `www.costco.com` | 📋 backlog | P3 | Distributeur sur abonnement |
| Temu | `www.temu.com` | 📋 backlog | P3 | Marketplace |
| B&H | `www.bhphotovideo.com` | 📋 backlog | P3 | Photo, vidéo et électronique |
| Micro Center | `www.microcenter.com` | 📋 backlog | P3 | Informatique et électronique |
| Sam's Club | `www.samsclub.com` | 📋 backlog | P3 | Distributeur sur abonnement |
| Macy's | `www.macys.com` | 📋 backlog | P3 | Grand magasin, mode et maison |

## Canada

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Amazon.ca | `www.amazon.ca` | 🧪 planned (next) | P1 | Extension de l'extracteur Amazon |
| Walmart | `www.walmart.ca` | 📋 backlog | P1 | Ventes en propre et marketplace |
| Best Buy | `www.bestbuy.ca` | 📋 backlog | P2 | Électronique et électroménager |
| Canadian Tire | `www.canadiantire.ca` | 📋 backlog | P2 | Maison, auto, sport |
| Home Depot | `www.homedepot.ca` | 📋 backlog | P2 | Bricolage et maison |
| Costco | `www.costco.ca` | 📋 backlog | P3 | Distributeur sur abonnement |
| eBay | `www.ebay.ca` | 📋 backlog | P3 | Marketplace |

## Monde entier

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| IKEA | `www.ikea.com` | 📋 backlog | P1 | Mobilier et maison ; enseigne présente dans de nombreux pays et devises |
| Apple | `www.apple.com` | 📋 backlog | P2 | Électronique ; boutique de la marque |
| Samsung | `www.samsung.com` | 📋 backlog | P2 | Électronique et électroménager ; boutique de la marque |
| Dell | `www.dell.com` | 📋 backlog | P3 | Informatique ; boutique de la marque |
| Lenovo | `www.lenovo.com` | 📋 backlog | P3 | Informatique ; boutique de la marque |
| Nike | `www.nike.com` | 📋 backlog | P3 | Mode et sport |
| Zara | `www.zara.com` | 📋 backlog | P3 | Mode |
| H&M | `www2.hm.com` | 📋 backlog | P3 | Mode |
| ASOS | `www.asos.com` | 📋 backlog | P3 | Mode |
| Shein | `www.shein.com` | 📋 backlog | P3 | Marketplace, surtout de la mode |

## Reste de l'Europe et Asie centrale

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Amazon.ie (Irlande) | `www.amazon.ie` | 📋 backlog | P2 | Extension de l'extracteur Amazon ; l'euro et l'anglais sont déjà lus |
| Amazon.pl (Pologne) | `www.amazon.pl` | 📋 backlog | P3 | Extension de l'extracteur Amazon |
| Allegro (Pologne) | `allegro.pl` | 📋 backlog | P3 | Première marketplace polonaise |
| Amazon.se (Suède) | `www.amazon.se` | 📋 backlog | P3 | Extension de l'extracteur Amazon |
| Worten (Portugal) | `www.worten.pt` | 📋 backlog | P3 | Électronique et électroménager ; portugais |
| Digitec (Suisse) | `www.digitec.ch` | 📋 backlog | P3 | Électronique ; CHF |
| Galaxus (Suisse) | `www.galaxus.ch` | 📋 backlog | P3 | Généraliste ; CHF (vend aussi sur galaxus.de et galaxus.fr) |
| Ricardo (Suisse) | `www.ricardo.ch` | 📋 backlog | P3 | Enchères entre particuliers ; CHF |
| Elgiganten (Danemark) | `www.elgiganten.dk` | 📋 backlog | P3 | Électronique ; danois, DKK |
| Elkjøp (Norvège) | `www.elkjop.no` | 📋 backlog | P3 | Électronique ; norvégien, NOK |
| CDON (Suède) | `cdon.se` | 📋 backlog | P3 | Marketplace ; suédois, SEK |
| Verkkokauppa (Finlande) | `www.verkkokauppa.com` | 📋 backlog | P3 | Électronique ; finnois |
| FINN (Norvège) | `www.finn.no` | 📋 backlog | P3 | Petites annonces ; norvégien, NOK |
| x-kom (Pologne) | `www.x-kom.pl` | 📋 backlog | P3 | Informatique ; polonais, PLN |
| Alza (Tchéquie) | `www.alza.cz` | 📋 backlog | P3 | Électronique ; tchèque, CZK |
| eMAG (Roumanie) | `www.emag.ro` | 📋 backlog | P3 | Généraliste ; roumain, RON |
| Skroutz (Grèce) | `www.skroutz.gr` | 📋 backlog | P3 | Marketplace ; grec |
| Ozon (Russie) | `www.ozon.ru` | 📋 backlog | P3 | Marketplace ; russe, RUB |
| Wildberries (Russie) | `www.wildberries.ru` | 📋 backlog | P3 | Marketplace ; russe, RUB |
| Kaspi (Kazakhstan) | `kaspi.kz` | 📋 backlog | P3 | Marketplace ; KZT |

## Amérique latine

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Mercado Libre (Mexique) | `www.mercadolibre.com.mx` | 📋 backlog | P3 | Marketplace ; MXN |
| Mercado Livre (Brésil) | `www.mercadolivre.com.br` | 📋 backlog | P3 | Marketplace ; portugais, BRL |
| Falabella (plusieurs pays) | `www.falabella.com` | 📋 backlog | P3 | Grand magasin ; devises sud-américaines |
| Amazon.com.br (Brésil) | `www.amazon.com.br` | 📋 backlog | P3 | Extension de l'extracteur Amazon ; portugais, BRL |
| Magazine Luiza (Brésil) | `www.magazineluiza.com.br` | 📋 backlog | P3 | Généraliste ; portugais, BRL |
| Americanas (Brésil) | `www.americanas.com.br` | 📋 backlog | P3 | Généraliste ; portugais, BRL |
| Casas Bahia (Brésil) | `www.casasbahia.com.br` | 📋 backlog | P3 | Meubles et électroménager ; portugais, BRL |
| Amazon.com.mx (Mexique) | `www.amazon.com.mx` | 📋 backlog | P3 | Extension de l'extracteur Amazon ; MXN |
| Liverpool (Mexique) | `www.liverpool.com.mx` | 📋 backlog | P3 | Grand magasin ; MXN |

## Asie

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Amazon.co.jp (Japon) | `www.amazon.co.jp` | 📋 backlog | P3 | Interface japonaise, analyse dédiée nécessaire |
| Taobao (Chine) | `www.taobao.com` | 📋 backlog | P3 | Marketplace ; chinois, CNY |
| Tmall (Chine) | `www.tmall.com` | 📋 backlog | P3 | Marketplace ; chinois, CNY |
| JD.com (Chine) | `www.jd.com` | 📋 backlog | P3 | Généraliste ; chinois, CNY |
| Pinduoduo (Chine) | `mobile.yangkeduo.com` | 📋 backlog | P3 | Marketplace ; chinois, CNY ; commandes sur le site mobile |
| Rakuten (Japon) | `www.rakuten.co.jp` | 📋 backlog | P3 | Marketplace ; japonais, JPY |
| Yahoo! Shopping (Japon) | `shopping.yahoo.co.jp` | 📋 backlog | P3 | Marketplace ; japonais, JPY ; inaccessible depuis l'EEE et le Royaume-Uni |
| Yodobashi (Japon) | `www.yodobashi.com` | 📋 backlog | P3 | Électronique ; japonais, JPY |
| Mercari (Japon) | `jp.mercari.com` | 📋 backlog | P3 | Occasion entre particuliers ; japonais, JPY |
| Coupang (Corée du Sud) | `www.coupang.com` | 📋 backlog | P3 | Généraliste ; coréen, KRW |
| Gmarket (Corée du Sud) | `www.gmarket.co.kr` | 📋 backlog | P3 | Marketplace ; coréen, KRW |
| 11st (Corée du Sud) | `www.11st.co.kr` | 📋 backlog | P3 | Marketplace ; coréen, KRW |
| Naver Shopping (Corée du Sud) | `shopping.naver.com` | 📋 backlog | P3 | Portail d'achat ; coréen, KRW ; historique des commandes sur `pay.naver.com` |
| Shopee (Singapour) | `shopee.sg` | 📋 backlog | P3 | Marketplace ; SGD |
| Lazada (Singapour) | `www.lazada.sg` | 📋 backlog | P3 | Marketplace ; SGD |
| Amazon.sg (Singapour) | `www.amazon.sg` | 📋 backlog | P3 | Extension de l'extracteur Amazon ; SGD |
| Tokopedia (Indonésie) | `www.tokopedia.com` | 📋 backlog | P3 | Marketplace ; indonésien, IDR |
| Tiki (Vietnam) | `tiki.vn` | 📋 backlog | P3 | Marketplace ; vietnamien, VND |
| Amazon.in (Inde) | `www.amazon.in` | 📋 backlog | P3 | Extension de l'extracteur Amazon ; INR |
| Flipkart (Inde) | `www.flipkart.com` | 📋 backlog | P3 | Généraliste ; INR |
| Myntra (Inde) | `www.myntra.com` | 📋 backlog | P3 | Mode ; INR |
| Croma (Inde) | `www.croma.com` | 📋 backlog | P3 | Électronique et électroménager ; INR |
| Daraz (Pakistan) | `www.daraz.pk` | 📋 backlog | P3 | Marketplace ; PKR |

## Moyen-Orient et Turquie

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Noon (pays du Golfe) | `www.noon.com` | 📋 backlog | P3 | Marketplace ; AED, SAR |
| Amazon.ae (Émirats arabes unis) | `www.amazon.ae` | 📋 backlog | P3 | Extension de l'extracteur Amazon ; AED |
| Amazon.sa (Arabie saoudite) | `www.amazon.sa` | 📋 backlog | P3 | Extension de l'extracteur Amazon ; SAR |
| Amazon.com.tr (Turquie) | `www.amazon.com.tr` | 📋 backlog | P3 | Extension de l'extracteur Amazon ; turc, TRY |
| Trendyol (Turquie) | `www.trendyol.com` | 📋 backlog | P3 | Marketplace ; turc, TRY |
| Hepsiburada (Turquie) | `www.hepsiburada.com` | 📋 backlog | P3 | Marketplace ; turc, TRY |
| n11 (Turquie) | `www.n11.com` | 📋 backlog | P3 | Marketplace ; turc, TRY |
| Digikala (Iran) | `www.digikala.com` | 📋 backlog | P3 | Marketplace ; persan, IRR |

## Afrique

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Jumia (Nigeria) | `www.jumia.com.ng` | 📋 backlog | P3 | Marketplace ; NGN |
| Takealot (Afrique du Sud) | `www.takealot.com` | 📋 backlog | P3 | Généraliste ; ZAR |
| Amazon.co.za (Afrique du Sud) | `www.amazon.co.za` | 📋 backlog | P3 | Extension de l'extracteur Amazon ; ZAR |
| Amazon.eg (Égypte) | `www.amazon.eg` | 📋 backlog | P3 | Extension de l'extracteur Amazon ; EGP |

## Océanie

| Site | Domaine | Statut | Priorité | Notes |
|------|---------|--------|----------|-------|
| Amazon.com.au (Australie) | `www.amazon.com.au` | 📋 backlog | P2 | Extension de l'extracteur Amazon |
| JB Hi-Fi (Australie) | `www.jbhifi.com.au` | 📋 backlog | P3 | Électronique et électroménager ; AUD |
| Kogan (Australie) | `www.kogan.com` | 📋 backlog | P3 | Généraliste ; AUD |
| Bunnings (Australie) | `www.bunnings.com.au` | 📋 backlog | P3 | Bricolage et maison ; AUD |
| Kmart (Australie) | `www.kmart.com.au` | 📋 backlog | P3 | Généraliste ; AUD |
| Officeworks (Australie) | `www.officeworks.com.au` | 📋 backlog | P3 | Fournitures de bureau et électronique ; AUD |
| Trade Me (Nouvelle-Zélande) | `www.trademe.co.nz` | 📋 backlog | P3 | Enchères et marketplace ; NZD |
| The Warehouse (Nouvelle-Zélande) | `www.thewarehouse.co.nz` | 📋 backlog | P3 | Généraliste ; NZD |

## Comment un marchand est ajouté

1. **Les domaines Amazon d'abord.** L'extracteur Amazon couvre désormais `.fr`, `.de`, `.es`, `.it`,
   `.com.be`, `.nl`, `.co.uk` et `.com`. Une boutique passe de « en test » à « prise en charge » dès
   qu'une vraie page de commande anonymisée la couvre. Les autres domaines Amazon (`.ca`, `.pl`, `.se`,
   ...) suivront à la demande.
2. **Les autres sites un par un.** Chaque site demande un extracteur dédié, écrit et testé sur de
   **vraies pages de commande, anonymisées** (noms, adresses, numéros de commande et prix masqués).
   Ne joignez jamais de page brute ni de donnée personnelle à un ticket.
3. **Permission d'hôte au cas par cas.** L'extension ne déclare aucune permission d'hôte statique.
   Elle lit l'onglet du marchand via `activeTab` à l'ouverture de la popup. À l'exécution, elle demande, au
   cas par cas, l'origine de votre instance HomeBox, les serveurs d'images de Cdiscount et de Fnac (photos) et, seulement
   si vous activez le numéro sur l'icône, les sites des boutiques prises en charge, en une fois.
4. **Registre et cette page.** Un marchand est enregistré dans
   `src/content/merchants/registry.ts`, puis passe dans « Supported » ici (un test unitaire vérifie
   la cohérence). Voir [CONTRIBUTING.md](CONTRIBUTING.md).

Pour demander un site, ouvrez une
[demande de marchand](https://github.com/Foufou-exe/homebox-clipper/issues/new?template=merchant-request.yml)
(formulaire « Request a new merchant » : nom, domaines, pays, langue, factures).

## Sources

Les classements sont indicatifs ; aucun chiffre d'audience n'est repris ici. Consultées le
9 novembre 2026.

- France : baromètre d'audience e-commerce Fevad / Médiamétrie//NetRatings, T2 2026 (publié le
  1er septembre 2026), relayé par
  [Blog du Modérateur](https://www.blogdumoderateur.com/sites-e-commerce-visites-france-temu-shein-aliexpress/)
  (10 septembre 2026). Top 10 dans l'ordre : Amazon, Leboncoin, Booking.com, Temu, Vinted,
  E.Leclerc, Lidl, Carrefour, Shein, Cdiscount ; AliExpress est sorti du top 10. Booking.com, Lidl,
  Carrefour et E.Leclerc sont écartés de cette feuille de route (voyage ou grande distribution
  alimentaire).
- Allemagne : Semrush « Trending Websites, Retail », données de février 2025, via
  [eCommerce Germany](https://ecommercegermany.com/blog/most-visited-retail-websites-in-germany-2025/)
  (4 avril 2025).
- Europe (Royaume-Uni, Espagne, Italie, Pays-Bas, Belgique) : ChannelEngine,
  [The top European online marketplaces](https://channelengine.com/en/blog/top-european-online-marketplaces)
  (24 décembre 2025). Centré sur les marketplaces : des enseignes comme Boulanger, Currys ou
  Coolblue sont placées par jugement éditorial.
- États-Unis, Canada, autres pays : aucun classement récent vérifié ; l'ordre relève du jugement
  éditorial.
- Liste mondiale ([ticket #239](https://github.com/Foufou-exe/homebox-clipper/issues/239)), vérifiée
  le 26 décembre 2026 en interrogeant chaque domaine. Les fermetures n'ont été recherchées sur le web
  que pour une partie des boutiques. Beaucoup refusent ou ignorent les requêtes automatiques : leurs
  pages n'ont pas été lues, et aucun historique de commandes n'a été vérifié. Les priorités relèvent
  du jugement éditorial : une boutique dont l'extension ne sait pas lire la langue ou la devise est le
  plus souvent en P3, comme la mode et l'occasion.
- Une présence dans la liste n'est pas une recommandation ; homebox-clipper n'est affilié à aucun
  des marchands cités.
