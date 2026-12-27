**English** | [Français](MERCHANTS.fr.md)

# Merchants roadmap

homebox-clipper imports an online purchase from a merchant's "Your orders" page into your
self-hosted [HomeBox](https://github.com/sysadminsmedia/homebox). Four merchants are read
today: Amazon, on eight stores, Amazon.fr (supported) and Amazon.de, .es, .it, .com.be, .nl, .co.uk
and .com (testing), Boulanger (testing), Cdiscount (testing) and Fnac (testing). This page is the roadmap: the best-known order sites, France first, then
country by country and region by region, ranked by priority.

Your store is not listed? [Request it](https://github.com/Foufou-exe/homebox-clipper/issues/new?template=merchant-request.yml).

## Legend

| Status | Meaning |
|--------|---------|
| ✅ supported | Works today and is listed in the extension's merchant registry |
| 🟡 testing | Enabled, but checked on few pages: reconstructed test pages only, or a single real anonymized page (see the notes). Please report any wrong detection |
| 🧪 planned (next) | Decided, next in line |
| 📋 backlog | Candidate, not scheduled |

| Priority | Meaning |
|----------|---------|
| P1 | Very large audience and/or next step of the plan |
| P2 | Large audience, worth doing after P1 |
| P3 | Niche, second-hand/marketplace or lower expected demand |

The ranking is indicative and mixes audience, how often people buy durable goods there, and how
easy it should be to extract data. Notes such as "PDF invoice to check" are hypotheses to verify
on real pages, not promises. See [Sources](#sources).

## Supported

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Amazon France | `www.amazon.fr` | ✅ supported | P1 | Order detail page; name, price, date, order number, seller, quantity, photo, invoice |
| Amazon Germany | `www.amazon.de` | 🟡 testing | P1 | Same fields as Amazon.fr; reconstructed test pages only; page languages: German, English |
| Amazon Spain | `www.amazon.es` | 🟡 testing | P1 | Same fields as Amazon.fr; reconstructed test pages only; page languages: Spanish, English |
| Amazon Italy | `www.amazon.it` | 🟡 testing | P1 | Same fields as Amazon.fr; reconstructed test pages only; page languages: Italian, English |
| Amazon Belgium | `www.amazon.com.be` | 🟡 testing | P1 | Same fields as Amazon.fr; reconstructed test pages only; page languages: French, Dutch, English |
| Amazon Netherlands | `www.amazon.nl` | 🟡 testing | P1 | Same fields as Amazon.fr; reconstructed test pages only; page languages: Dutch, English |
| Amazon United Kingdom | `www.amazon.co.uk` | 🟡 testing | P1 | Same fields as Amazon.fr; reconstructed test pages only; page languages: English; price in GBP, no conversion |
| Amazon United States | `www.amazon.com` | 🟡 testing | P1 | Same fields as Amazon.fr; reconstructed test pages only; page languages: English; price in USD, no conversion; invoice often HTML only |
| Boulanger | `www.boulanger.com` | 🟡 testing | P1 | Order list page ("Mes achats"), one order chosen at a time; name, price, date, order number, total, photo; no invoice, seller or quantity |
| Cdiscount | `clients.cdiscount.com` | 🟡 testing | P1 | Order detail page and "Mes commandes" (the order shown); name, price, date, order number, quantity, photo (with a permission), invoice when there is one; no seller or total |
| Fnac | `secure.fnac.com` | 🟡 testing | P1 | Order detail page; name, date, order number, total, photo (with a permission), invoice; no price per product, seller or quantity |

**Partial support:** _None yet._

**Warranty:** reading a warranty from the order page is opt-in per merchant (no Amazon page shows one today).
Adding a store requires its `country` and `ownSellers` (the names under which the store itself sells) in the
catalog and, for a country that is not yet in the legal-warranty table (France, Germany, Italy, Belgium, Spain),
a sourced line (official text read) before any default duration is proposed.

## France

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Amazon.fr | `www.amazon.fr` | ✅ supported | P1 | Marketplace and own sales |
| Cdiscount | `www.cdiscount.com` | 🟡 testing | P1 | Marketplace; order pages on `clients.cdiscount.com` |
| Fnac | `www.fnac.com` | 🟡 testing | P1 | Own sales plus marketplace; order detail page on `secure.fnac.com` |
| Boulanger | `www.boulanger.com` | 🟡 testing | P1 | Home appliances and electronics, strong warranty use case |
| Darty | `www.darty.com` | 📋 backlog | P2 | Same group as Fnac; appliances and electronics |
| Leroy Merlin | `www.leroymerlin.fr` | 📋 backlog | P2 | DIY and home; online and in-store orders |
| Decathlon | `www.decathlon.fr` | 📋 backlog | P2 | Sports gear; own sales plus marketplace |
| AliExpress | `fr.aliexpress.com` | 📋 backlog | P2 | Marketplace; no standard invoice expected |
| Temu | `www.temu.com` | 📋 backlog | P2 | Marketplace; no standard invoice expected |
| LDLC | `www.ldlc.com` | 📋 backlog | P2 | Computing and electronics |
| ManoMano | `www.manomano.fr` | 📋 backlog | P2 | DIY and garden marketplace |
| Back Market | `www.backmarket.fr` | 📋 backlog | P2 | Refurbished electronics, warranty use case |
| Conforama | `www.conforama.fr` | 📋 backlog | P2 | Furniture and appliances; same group as But |
| But | `www.but.fr` | 📋 backlog | P2 | Furniture and appliances |
| Castorama | `www.castorama.fr` | 📋 backlog | P2 | DIY and home |
| Leboncoin | `www.leboncoin.fr` | 📋 backlog | P3 | Peer-to-peer classifieds, no invoices |
| Maisons du Monde | `www.maisonsdumonde.com` | 📋 backlog | P3 | Furniture and decoration |
| Veepee | `www.veepee.fr` | 📋 backlog | P3 | Flash sales, mixed goods |
| Vinted | `www.vinted.fr` | 📋 backlog | P3 | Second-hand, mostly between individuals; only professional sellers owe an invoice |

## Germany

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Amazon.de | `www.amazon.de` | 🟡 testing | P1 | Same Amazon extractor; testing until checked on a real page |
| eBay | `www.ebay.de` | 📋 backlog | P1 | Marketplace, private sellers and shops |
| Otto | `www.otto.de` | 📋 backlog | P1 | Generalist retailer plus marketplace |
| MediaMarkt | `www.mediamarkt.de` | 📋 backlog | P2 | Electronics; PDF invoice to check |
| Kaufland | `www.kaufland.de` | 📋 backlog | P2 | Marketplace |
| Temu | `www.temu.com` | 📋 backlog | P2 | Marketplace |
| AliExpress | `www.aliexpress.com` | 📋 backlog | P2 | Marketplace |
| Saturn | `www.saturn.de` | 📋 backlog | P2 | Electronics (MediaMarkt group) |
| OBI | `www.obi.de` | 📋 backlog | P2 | DIY and garden |
| Zalando | `www.zalando.de` | 📋 backlog | P3 | Fashion |
| Alternate | `www.alternate.de` | 📋 backlog | P3 | Computing and electronics |
| notebooksbilliger | `www.notebooksbilliger.de` | 📋 backlog | P3 | Computing and electronics |

## United Kingdom

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Amazon.co.uk | `www.amazon.co.uk` | 🟡 testing | P1 | Same Amazon extractor; testing until checked on a real page |
| eBay | `www.ebay.co.uk` | 📋 backlog | P1 | Marketplace |
| Argos | `www.argos.co.uk` | 📋 backlog | P2 | Generalist retailer |
| Currys | `www.currys.co.uk` | 📋 backlog | P2 | Electronics and appliances |
| AO | `www.ao.com` | 📋 backlog | P2 | Appliances and electronics |
| B&Q | `www.diy.com` | 📋 backlog | P2 | DIY and home |
| Screwfix | `www.screwfix.com` | 📋 backlog | P2 | Tools and DIY |
| John Lewis | `www.johnlewis.com` | 📋 backlog | P3 | Home and electronics |
| Etsy | `www.etsy.com` | 📋 backlog | P3 | Marketplace of independent sellers |
| Temu | `www.temu.com` | 📋 backlog | P3 | Marketplace |
| Very | `www.very.co.uk` | 📋 backlog | P3 | Generalist online retailer |

## Spain

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Amazon.es | `www.amazon.es` | 🟡 testing | P1 | Same Amazon extractor; testing until checked on a real page |
| El Corte Inglés | `www.elcorteingles.es` | 📋 backlog | P1 | Department store; PDF invoice to check |
| PcComponentes | `www.pccomponentes.com` | 📋 backlog | P2 | Electronics and computing |
| MediaMarkt | `www.mediamarkt.es` | 📋 backlog | P2 | Electronics |
| AliExpress | `es.aliexpress.com` | 📋 backlog | P2 | Marketplace |
| Temu | `www.temu.com` | 📋 backlog | P2 | Marketplace |
| Carrefour | `www.carrefour.es` | 📋 backlog | P3 | Supermarket, non-food orders |
| Wallapop | `es.wallapop.com` | 📋 backlog | P3 | Peer-to-peer classifieds, no invoices |

## Italy

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Amazon.it | `www.amazon.it` | 🟡 testing | P1 | Same Amazon extractor; testing until checked on a real page |
| eBay | `www.ebay.it` | 📋 backlog | P2 | Marketplace |
| MediaWorld | `www.mediaworld.it` | 📋 backlog | P2 | Electronics (MediaMarkt group) |
| Unieuro | `www.unieuro.it` | 📋 backlog | P2 | Electronics and appliances |
| AliExpress | `it.aliexpress.com` | 📋 backlog | P2 | Marketplace |
| Temu | `www.temu.com` | 📋 backlog | P2 | Marketplace |
| Zalando | `www.zalando.it` | 📋 backlog | P3 | Fashion |

## Belgium

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Amazon.com.be | `www.amazon.com.be` | 🟡 testing | P1 | Same Amazon extractor; testing until checked on a real page |
| bol | `www.bol.com` | 📋 backlog | P1 | Marketplace shared with the Netherlands |
| Coolblue | `www.coolblue.be` | 📋 backlog | P2 | Electronics and appliances |
| MediaMarkt | `www.mediamarkt.be` | 📋 backlog | P2 | Electronics |
| AliExpress | `www.aliexpress.com` | 📋 backlog | P3 | Marketplace |
| Temu | `www.temu.com` | 📋 backlog | P3 | Marketplace |
| Zalando | `www.zalando.be` | 📋 backlog | P3 | Fashion |

## Netherlands

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Amazon.nl | `www.amazon.nl` | 🟡 testing | P1 | Same Amazon extractor; testing until checked on a real page |
| bol | `www.bol.com` | 📋 backlog | P1 | Largest Dutch marketplace |
| Coolblue | `www.coolblue.nl` | 📋 backlog | P1 | Electronics and appliances |
| MediaMarkt | `www.mediamarkt.nl` | 📋 backlog | P2 | Electronics |
| Marktplaats | `www.marktplaats.nl` | 📋 backlog | P3 | Peer-to-peer classifieds, no invoices |
| Zalando | `www.zalando.nl` | 📋 backlog | P3 | Fashion |
| Temu | `www.temu.com` | 📋 backlog | P3 | Marketplace |

## United States

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Amazon.com | `www.amazon.com` | 🟡 testing | P1 | Same Amazon extractor; testing until checked on a real page |
| Walmart | `www.walmart.com` | 📋 backlog | P1 | Own sales plus marketplace |
| eBay | `www.ebay.com` | 📋 backlog | P1 | Marketplace |
| Target | `www.target.com` | 📋 backlog | P2 | Generalist retailer |
| Best Buy | `www.bestbuy.com` | 📋 backlog | P2 | Electronics and appliances |
| Home Depot | `www.homedepot.com` | 📋 backlog | P2 | DIY and home |
| Lowe's | `www.lowes.com` | 📋 backlog | P2 | DIY and appliances |
| Newegg | `www.newegg.com` | 📋 backlog | P2 | Computing and electronics |
| Wayfair | `www.wayfair.com` | 📋 backlog | P2 | Furniture and home |
| Costco | `www.costco.com` | 📋 backlog | P3 | Membership retailer |
| Temu | `www.temu.com` | 📋 backlog | P3 | Marketplace |
| B&H | `www.bhphotovideo.com` | 📋 backlog | P3 | Photo, video and electronics |
| Micro Center | `www.microcenter.com` | 📋 backlog | P3 | Computing and electronics |
| Sam's Club | `www.samsclub.com` | 📋 backlog | P3 | Membership retailer |
| Macy's | `www.macys.com` | 📋 backlog | P3 | Department store, fashion and home |

## Canada

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Amazon.ca | `www.amazon.ca` | 🧪 planned (next) | P1 | Extension of the Amazon extractor |
| Walmart | `www.walmart.ca` | 📋 backlog | P1 | Own sales plus marketplace |
| Best Buy | `www.bestbuy.ca` | 📋 backlog | P2 | Electronics and appliances |
| Canadian Tire | `www.canadiantire.ca` | 📋 backlog | P2 | Home, auto, sports |
| Home Depot | `www.homedepot.ca` | 📋 backlog | P2 | DIY and home |
| Costco | `www.costco.ca` | 📋 backlog | P3 | Membership retailer |
| eBay | `www.ebay.ca` | 📋 backlog | P3 | Marketplace |

## Worldwide

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| IKEA | `www.ikea.com` | 📋 backlog | P1 | Furniture and home; own stores in many countries and currencies |
| Apple | `www.apple.com` | 📋 backlog | P2 | Electronics; own store |
| Samsung | `www.samsung.com` | 📋 backlog | P2 | Electronics and appliances; own store |
| Dell | `www.dell.com` | 📋 backlog | P3 | Computers; own store |
| Lenovo | `www.lenovo.com` | 📋 backlog | P3 | Computers; own store |
| Nike | `www.nike.com` | 📋 backlog | P3 | Fashion and sport |
| Zara | `www.zara.com` | 📋 backlog | P3 | Fashion |
| H&M | `www2.hm.com` | 📋 backlog | P3 | Fashion |
| ASOS | `www.asos.com` | 📋 backlog | P3 | Fashion |
| Shein | `www.shein.com` | 📋 backlog | P3 | Marketplace, mostly fashion |

## Rest of Europe and Central Asia

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Amazon.ie (Ireland) | `www.amazon.ie` | 📋 backlog | P2 | Extension of the Amazon extractor; EUR and English are already read |
| Amazon.pl (Poland) | `www.amazon.pl` | 📋 backlog | P3 | Extension of the Amazon extractor |
| Allegro (Poland) | `allegro.pl` | 📋 backlog | P3 | Largest Polish marketplace |
| Amazon.se (Sweden) | `www.amazon.se` | 📋 backlog | P3 | Extension of the Amazon extractor |
| Worten (Portugal) | `www.worten.pt` | 📋 backlog | P3 | Electronics and appliances; Portuguese |
| Digitec (Switzerland) | `www.digitec.ch` | 📋 backlog | P3 | Electronics; CHF |
| Galaxus (Switzerland) | `www.galaxus.ch` | 📋 backlog | P3 | Generalist; CHF (also sells on galaxus.de and galaxus.fr) |
| Ricardo (Switzerland) | `www.ricardo.ch` | 📋 backlog | P3 | Auctions between individuals; CHF |
| Elgiganten (Denmark) | `www.elgiganten.dk` | 📋 backlog | P3 | Electronics; Danish, DKK |
| Elkjøp (Norway) | `www.elkjop.no` | 📋 backlog | P3 | Electronics; Norwegian, NOK |
| CDON (Sweden) | `cdon.se` | 📋 backlog | P3 | Marketplace; Swedish, SEK |
| Verkkokauppa (Finland) | `www.verkkokauppa.com` | 📋 backlog | P3 | Electronics; Finnish |
| FINN (Norway) | `www.finn.no` | 📋 backlog | P3 | Classifieds; Norwegian, NOK |
| x-kom (Poland) | `www.x-kom.pl` | 📋 backlog | P3 | Computing; Polish, PLN |
| Alza (Czechia) | `www.alza.cz` | 📋 backlog | P3 | Electronics; Czech, CZK |
| eMAG (Romania) | `www.emag.ro` | 📋 backlog | P3 | Generalist; Romanian, RON |
| Skroutz (Greece) | `www.skroutz.gr` | 📋 backlog | P3 | Marketplace; Greek |
| Ozon (Russia) | `www.ozon.ru` | 📋 backlog | P3 | Marketplace; Russian, RUB |
| Wildberries (Russia) | `www.wildberries.ru` | 📋 backlog | P3 | Marketplace; Russian, RUB |
| Kaspi (Kazakhstan) | `kaspi.kz` | 📋 backlog | P3 | Marketplace; KZT |

## Latin America

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Mercado Libre (Mexico) | `www.mercadolibre.com.mx` | 📋 backlog | P3 | Marketplace; MXN |
| Mercado Livre (Brazil) | `www.mercadolivre.com.br` | 📋 backlog | P3 | Marketplace; Portuguese, BRL |
| Falabella (several countries) | `www.falabella.com` | 📋 backlog | P3 | Department store; South American currencies |
| Amazon.com.br (Brazil) | `www.amazon.com.br` | 📋 backlog | P3 | Extension of the Amazon extractor; Portuguese, BRL |
| Magazine Luiza (Brazil) | `www.magazineluiza.com.br` | 📋 backlog | P3 | Generalist; Portuguese, BRL |
| Americanas (Brazil) | `www.americanas.com.br` | 📋 backlog | P3 | Generalist; Portuguese, BRL |
| Casas Bahia (Brazil) | `www.casasbahia.com.br` | 📋 backlog | P3 | Furniture and appliances; Portuguese, BRL |
| Amazon.com.mx (Mexico) | `www.amazon.com.mx` | 📋 backlog | P3 | Extension of the Amazon extractor; MXN |
| Liverpool (Mexico) | `www.liverpool.com.mx` | 📋 backlog | P3 | Department store; MXN |

## Asia

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Amazon.co.jp (Japan) | `www.amazon.co.jp` | 📋 backlog | P3 | Japanese interface, needs dedicated parsing |
| Taobao (China) | `www.taobao.com` | 📋 backlog | P3 | Marketplace; Chinese, CNY |
| Tmall (China) | `www.tmall.com` | 📋 backlog | P3 | Marketplace; Chinese, CNY |
| JD.com (China) | `www.jd.com` | 📋 backlog | P3 | Generalist; Chinese, CNY |
| Pinduoduo (China) | `mobile.yangkeduo.com` | 📋 backlog | P3 | Marketplace; Chinese, CNY; orders on the mobile site |
| Rakuten (Japan) | `www.rakuten.co.jp` | 📋 backlog | P3 | Marketplace; Japanese, JPY |
| Yahoo! Shopping (Japan) | `shopping.yahoo.co.jp` | 📋 backlog | P3 | Marketplace; Japanese, JPY; not available from the EEA or the UK |
| Yodobashi (Japan) | `www.yodobashi.com` | 📋 backlog | P3 | Electronics; Japanese, JPY |
| Mercari (Japan) | `jp.mercari.com` | 📋 backlog | P3 | Second-hand between individuals; Japanese, JPY |
| Coupang (South Korea) | `www.coupang.com` | 📋 backlog | P3 | Generalist; Korean, KRW |
| Gmarket (South Korea) | `www.gmarket.co.kr` | 📋 backlog | P3 | Marketplace; Korean, KRW |
| 11st (South Korea) | `www.11st.co.kr` | 📋 backlog | P3 | Marketplace; Korean, KRW |
| Naver Shopping (South Korea) | `shopping.naver.com` | 📋 backlog | P3 | Shopping portal; Korean, KRW; order history on `pay.naver.com` |
| Shopee (Singapore) | `shopee.sg` | 📋 backlog | P3 | Marketplace; SGD |
| Lazada (Singapore) | `www.lazada.sg` | 📋 backlog | P3 | Marketplace; SGD |
| Amazon.sg (Singapore) | `www.amazon.sg` | 📋 backlog | P3 | Extension of the Amazon extractor; SGD |
| Tokopedia (Indonesia) | `www.tokopedia.com` | 📋 backlog | P3 | Marketplace; Indonesian, IDR |
| Tiki (Vietnam) | `tiki.vn` | 📋 backlog | P3 | Marketplace; Vietnamese, VND |
| Amazon.in (India) | `www.amazon.in` | 📋 backlog | P3 | Extension of the Amazon extractor; INR |
| Flipkart (India) | `www.flipkart.com` | 📋 backlog | P3 | Generalist; INR |
| Myntra (India) | `www.myntra.com` | 📋 backlog | P3 | Fashion; INR |
| Croma (India) | `www.croma.com` | 📋 backlog | P3 | Electronics and appliances; INR |
| Daraz (Pakistan) | `www.daraz.pk` | 📋 backlog | P3 | Marketplace; PKR |

## Middle East and Turkey

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Noon (Gulf countries) | `www.noon.com` | 📋 backlog | P3 | Marketplace; AED, SAR |
| Amazon.ae (United Arab Emirates) | `www.amazon.ae` | 📋 backlog | P3 | Extension of the Amazon extractor; AED |
| Amazon.sa (Saudi Arabia) | `www.amazon.sa` | 📋 backlog | P3 | Extension of the Amazon extractor; SAR |
| Amazon.com.tr (Turkey) | `www.amazon.com.tr` | 📋 backlog | P3 | Extension of the Amazon extractor; Turkish, TRY |
| Trendyol (Turkey) | `www.trendyol.com` | 📋 backlog | P3 | Marketplace; Turkish, TRY |
| Hepsiburada (Turkey) | `www.hepsiburada.com` | 📋 backlog | P3 | Marketplace; Turkish, TRY |
| n11 (Turkey) | `www.n11.com` | 📋 backlog | P3 | Marketplace; Turkish, TRY |
| Digikala (Iran) | `www.digikala.com` | 📋 backlog | P3 | Marketplace; Persian, IRR |

## Africa

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Jumia (Nigeria) | `www.jumia.com.ng` | 📋 backlog | P3 | Marketplace; NGN |
| Takealot (South Africa) | `www.takealot.com` | 📋 backlog | P3 | Generalist; ZAR |
| Amazon.co.za (South Africa) | `www.amazon.co.za` | 📋 backlog | P3 | Extension of the Amazon extractor; ZAR |
| Amazon.eg (Egypt) | `www.amazon.eg` | 📋 backlog | P3 | Extension of the Amazon extractor; EGP |

## Oceania

| Site | Domain | Status | Priority | Notes |
|------|--------|--------|----------|-------|
| Amazon.com.au (Australia) | `www.amazon.com.au` | 📋 backlog | P2 | Extension of the Amazon extractor |
| JB Hi-Fi (Australia) | `www.jbhifi.com.au` | 📋 backlog | P3 | Electronics and appliances; AUD |
| Kogan (Australia) | `www.kogan.com` | 📋 backlog | P3 | Generalist; AUD |
| Bunnings (Australia) | `www.bunnings.com.au` | 📋 backlog | P3 | DIY and home; AUD |
| Kmart (Australia) | `www.kmart.com.au` | 📋 backlog | P3 | Generalist; AUD |
| Officeworks (Australia) | `www.officeworks.com.au` | 📋 backlog | P3 | Office supplies and electronics; AUD |
| Trade Me (New Zealand) | `www.trademe.co.nz` | 📋 backlog | P3 | Auctions and marketplace; NZD |
| The Warehouse (New Zealand) | `www.thewarehouse.co.nz` | 📋 backlog | P3 | Generalist; NZD |

## How support is added

1. **Amazon domains first.** The Amazon extractor now covers `.fr`, `.de`, `.es`, `.it`, `.com.be`,
   `.nl`, `.co.uk` and `.com`. A store moves from "testing" to "supported" once an anonymized real order
   page covers it. Other Amazon domains (`.ca`, `.pl`, `.se`, ...) will follow on request.
2. **Other sites one by one.** Each site needs a dedicated extractor, written and tested against
   **real order pages, anonymised** (names, addresses, order numbers and prices masked). Never
   attach raw pages or personal data to an issue.
3. **Host permission on demand.** The extension declares no static host permission. It reads the
   merchant tab through `activeTab` when you open the popup. At runtime it asks, case by case, for the
   origin of your HomeBox instance, for the Cdiscount and Fnac image servers (photos) and, only if you turn on
   the number on the icon, for the sites of the supported shops, all at once.
4. **Registry and this page.** A merchant is registered in
   `src/content/merchants/registry.ts`, then moved to "Supported" here (a unit test checks the
   consistency). See [CONTRIBUTING.md](CONTRIBUTING.md).

To ask for a site, open a
[merchant request](https://github.com/Foufou-exe/homebox-clipper/issues/new?template=merchant-request.yml)
(form "Request a new merchant": name, domains, country, language, invoices).

## Sources

Rankings are indicative; no audience figure is reproduced here. Consulted on 9 November 2026.

- France: Fevad / Médiamétrie//NetRatings e-commerce audience barometer, Q2 2026 (published
  1 September 2026), as reported by
  [Blog du Modérateur](https://www.blogdumoderateur.com/sites-e-commerce-visites-france-temu-shein-aliexpress/)
  (10 September 2026). Top 10 in order: Amazon, Leboncoin, Booking.com, Temu, Vinted, E.Leclerc,
  Lidl, Carrefour, Shein, Cdiscount; AliExpress left the top 10. Booking.com, Lidl, Carrefour and
  E.Leclerc are left out of this roadmap (travel or grocery).
- Germany: Semrush "Trending Websites, Retail", February 2025 data, via
  [eCommerce Germany](https://ecommercegermany.com/blog/most-visited-retail-websites-in-germany-2025/)
  (4 April 2025).
- Europe (UK, Spain, Italy, Netherlands, Belgium): ChannelEngine,
  [The top European online marketplaces](https://channelengine.com/en/blog/top-european-online-marketplaces)
  (24 December 2025). Marketplace-oriented, so retailers such as Boulanger, Currys or Coolblue
  were placed by editorial judgement.
- United States, Canada, other countries: no recent ranking was checked; the order is editorial
  judgement.
- World list ([issue #239](https://github.com/Foufou-exe/homebox-clipper/issues/239)), checked on
  26 December 2026 by requesting each domain. Closures were searched for on the web for only part of
  the shops. Many shops refuse or ignore automated requests, so their pages were not read, and no
  order history was checked. Priorities are editorial judgement: a shop whose language or currency
  the extension cannot read today is mostly P3, as are fashion and second-hand.
- Inclusion is not an endorsement; homebox-clipper is not affiliated with any listed merchant.
