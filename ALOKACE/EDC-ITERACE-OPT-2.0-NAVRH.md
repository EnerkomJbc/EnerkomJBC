# ENERKOM ALOKACE – EDC-ITERACE-OPT-2.0

**Stav:** vývojový návrh, zatím nenasazeno  
**Větev:** `alokace-opt-2-0-vyvoj`  
**Výchozí algoritmus:** `EDC-ITERACE-OPT-1.3` (zůstává beze změny)  
**Cíl:** samostatná optimalizační metoda pro měsíční procenta vazeb EANd → EANo v celé skupině ENERKOM Jablonecko.

## 1. Základní princip

Optimalizovat se musí celá aktuální sestava společně, nikoli jednotlivé zdroje nebo odběry odděleně. Výstupem je pevné měsíční procento pro každou vazbu EANd → EANo. Procenta se během měsíce nemění.

Primární cíl je maximalizovat celkové skutečně sdílené množství energie v kWh. Současně se má mírně zvýhodnit menší odběr a mírně omezit koncentrace alokace u největších odběrů. Tato preference je měkká: nesmí způsobit výrazné zhoršení celkového sdílení.

## 2. Vstupní data

- Aktuální MARFY sestava pro cílový měsíc: vazby, EANd, EANo, priority a současná procenta.
- Čtvrthodinová EDC výroba a spotřeba od července 2026.
- Historické MARFY sestavy pro určení toho, které vazby a EAN byly v jednotlivých měsících skutečně aktivní.
- Cílová sestava určuje množinu vazeb, jejichž procenta se optimalizují. Historická data dodávají časové profily výroby a spotřeby.

Hodinové soubory slouží pro přehled a kontrolu. Optimalizace a simulace EDC musí používat původní čtvrthodinová data.

### Zacházení s měnící se sítí

Počet vazeb se v roce 2026 měnil: červenec 86, srpen 105, září 137, říjen 142, listopad 143 a prosinec 143. Algoritmus proto nesmí předpokládat konstantní síť.

Pokud aktuální EAN v historickém období ještě nebyl aktivní, jeho chybějící profil se pro toto období považuje za nulový pouze po ověření proti tehdejší MARFY sestavě. Jestliže měl být EAN podle tehdejší sestavy aktivní, ale chybí v EDC exportu, jde o chybu vstupních dat a výpočet se musí zastavit nebo období výslovně vyloučit s upozorněním. Chybějící data se nesmějí bez rozlišení tiše převádět na nulu.

## 3. Simulace EDC

Použít ověřený model prioritního cyklu:

1. Pro každou čtvrthodinu načíst výrobu všech EANd a spotřebu všech EANo.
2. Zpracovávat vazby podle priority EDC.
3. Pro vazbu vypočítat příděl jako minimum zbývající spotřeby odběru a zbývající výroby zdroje násobené alokačním procentem.
4. Příděl zaokrouhlit dolů na 0,01 kWh, odečíst ho od zbývající spotřeby a započítat čerpání zdroje.
5. Po průchodu prioritami odečíst celkové čerpání od výroby zdrojů a opakovat cyklus, nejvýše pětkrát, případně skončit dříve, když už další energie nepřibývá.

Tento model byl porovnán se skutečnými EDC exporty za všech šest dostupných období. Celkový součet i součty všech jednotlivých vazeb vyšly přesně:

| Období | Vazeb v tehdejší sestavě | Skutečné sdílení | Simulace |
|---|---:|---:|---:|
| 2026-07 | 86 | 1 532,73 kWh | 1 532,73 kWh |
| 2026-08 | 105 | 1 995,61 kWh | 1 995,61 kWh |
| 2026-09 | 137 | 1 624,19 kWh | 1 624,19 kWh |
| 2026-10 | 142 | 960,29 kWh | 960,29 kWh |
| 2026-11 | 143 | 281,59 kWh | 281,59 kWh |
| 2026-12 (1.–7.) | 143 | 48,31 kWh | 48,31 kWh |

To ověřuje simulátor; samo o sobě to ještě neověřuje kvalitu optimalizační metody 2.0.

## 4. Historické vážení

Každé historické období se přepočítá na srovnatelnou délku cílového měsíce. Váha musí zohlednit sezónní podobnost s cílovým měsícem, úplnost dat a také to, jak dobře se dané období osvědčí při zpětném testování.

Dosavadní vzorec `1 / (1 + circularMonthDistance) × coverage²` je pouze jedna z testovaných variant, nikoli předem schválené pravidlo. Musí se porovnat alespoň:
- lineární sezónní pokles `1 / (1 + d)`;
- silnější pokles `1 / (1 + d)²`;
- exponenciální pokles `exp(-d / τ)` pro několik hodnot τ;
- různé způsoby zohlednění úplnosti období (coverage, coverage² a mírnější průběh).

Váhy se normalizují na součet 1. Krátký aktuální měsíc nesmí převážit nad úplnými obdobími, ale nesmí být ani automaticky ignorován. Sezónní vážení se vybere podle zpětných testů, ne podle toho, která varianta dává nejvyšší výsledek na datech, na kterých se optimalizuje.

Pro leden 2027 budou k dispozici profily červenec až prosinec 2026. Červencová a srpnová data postrádají část EAN, které v tehdejší síti ještě nebyly aktivní; tyto případy se musí ověřit proti tehdejší MARFY sestavě. U EAN, který tehdy aktivní byl, se chybějící sloupec považuje za chybu, nikoli za nulu.

## 5. Optimalizační omezení

- Součet procent všech vazeb jednoho zdroje se zachová přesně na hodnotě ze vstupní sestavy (v prosincové sestavě přibližně 99,9–100 % podle zdroje).
- Každá vazba může mít procento v rozsahu 0–100 %.
- Priorita vazby se při optimalizaci nemění; určuje ji aktuální MARFY sestava.
- Nezavádět pevné ochranné limity podle velikosti odběru, které by malým nebo velkým odběrům zakazovaly změny.
- Neomezovat počet přijatých změn na vazbách. Hledání končí až po konvergenci při nejjemnějším kroku.
- Každá přijatá změna se vyhodnotí na celé síti, protože jeden odběr může být napojen na více zdrojů a změna jedné vazby ovlivňuje dostupnou spotřebu pro ostatní vazby.

## 6. Navržené hledání

Nový algoritmus nesmí opakovat hlavní omezení verze 1.3, která pro každý zdroj vybírala pouze jednoho nejméně efektivního dárce a jednoho nejefektivnějšího příjemce a navíc omezovala počet přesunů na krok.

Vývojová varianta 2.0 má:

- vyhodnocovat více kandidátních přesunů mezi vazbami stejného zdroje;
- opakovaně přepočítávat pořadí kandidátů po každé přijaté změně;
- používat adaptivní kroky od větších přesunů po jemné dolaďování;
- používat více výchozích stavů / restartů, aby se snížilo riziko uvíznutí v lokálním optimu;
- kandidáty může předběžně filtrovat na reprezentativním vzorku, ale přijetí změny i konečný výsledek se musí ověřit na kompletních čtvrthodinových datech.

Předběžný seznam kroků pro testování: 2; 1; 0,5; 0,1 procentního bodu. Nejjemnější krok se může po testech upravit podle přesnosti a výpočetní náročnosti.

## 7. Mírné zvýhodnění menších odběrů

Velikost odběru se má vyhodnocovat plynule podle historické spotřeby, nikoli pouze pevnými kategoriemi. Primární skóre zůstává celkové sdílení v kWh.

Navržený postup je dvoufázový:

1. Nejprve nalézt nejlepší dosažené celkové sdílení.
2. Poté hledat spravedlivější rozdělení mezi odběry, které zůstane v předem stanoveném malém tolerančním pásmu pod nejlepším energetickým výsledkem.

Jako sekundární ukazatel se bude testovat míra pokrytí spotřeby sdílenou energií jednotlivých odběrů, s mírně vyšší váhou pro menší odběry. Přesná síla preference a toleranční pásmo nejsou zatím uzamčeny; porovná se několik variant, například 0,1 %, 0,25 % a 0,5 % možné ztráty primárního energetického výsledku. Vybere se varianta, která přináší malým odběrům měřitelný prospěch bez nepřiměřeného poklesu celkového sdílení.

## 8. Zpětné testování před nasazením

Před připojením do stránky Alokace je nutné provést oddělené backtesty:

- optimalizovat říjnovou sestavu jen z dat dostupných před říjnem a vyhodnotit na skutečném říjnu;
- obdobně listopad a prosinec (prosinec zatím pouze na dostupném úseku 1.–7. 12.);
- porovnat výsledek 2.0 se současnými procenty i s algoritmem 1.3;
- ověřit celkové sdílení, sdílení po jednotlivých vazbách, rozdělení mezi malé a velké odběry, zachování součtů zdrojů a citlivost na sezónní váhy;
- zvlášť ověřit, že výsledek není jen přeučením na historická data.

Výstup každého běhu musí obsahovat použitá období a váhy, počet a typ změn, výchozí a výsledné kWh, rozdíl proti současnému nastavení, přehled změn po vazbách, součty procent po zdrojích, validaci simulátoru a upozornění na neúplná data.

## 9. Stav nasazení

Tento dokument je specifikace samostatné vývojové větve `EDC-ITERACE-OPT-2.0`. Nesmí měnit `EDC-ITERACE-OPT-1.3`, aktuální výsledky, `ALOKACE/aktualni.json`, historii ani ostrou stránku Alokace. Do ostrého provozu se 2.0 dostane až po dokončení implementace, zpětných testů a samostatném schválení.
