# SDS – měsíční datový sklad

**Stav ve V93:** schéma SDS v1 je zavedeno a první měsíční výstup za prosinec 2026 byl vytvořen a porovnán s Ekonomika-reportem. Automatické generování a napojení spotřebitelských modulů zatím hotové nejsou.

## Umístění

```text
DATA_WEB/SDS/
├── 2026/
│   ├── 2026-01.json
│   ├── 2026-02.json
│   └── ...
└── 2027/
    ├── 2027-01.json
    └── ...
```

Jeden soubor představuje jeden kalendářní měsíc. Roční JSON se nezakládá; roční pohled se skládá z měsíčních souborů.

## Účel a hranice odpovědností

SDS ukládá společný energetický základ, aby moduly znovu nenačítaly a nesčítaly stejná hodinová data. Obsahuje denní a měsíční agregace sdílení podle EAN a relací EANd → EANo.

SDS není náhradou původních zdrojových dat ani Ekonomika-reportu:
- původní EDC dávky zůstávají zachovány;
- hodinové EDC soubory zůstávají zachovány a Alokace je nadále používá pro OPT;
- SDS z hodinového souboru EDC připravuje denní a měsíční energetické součty;
- Ekonomika-report přebírá energetické hodnoty SDS a doplňuje ceny, částky, marže, akviziční nároky a kumulace;
- Fakturace a Bilance následně spotřebovávají uložené společné výsledky.

Souhrny podle EAN v tomto schématu vyjadřují energii započtenou do sdílení: `výroba` je součet relací, ve kterých EAN vystupuje jako EANd, a `spotřeba` jako EANo. Nejde o celkovou výrobu nebo celkovou spotřebu z měřidla.

## Schéma měsíčního JSON – verze 1

Každý soubor obsahuje tyto části:

- `schemaVersion`: verze struktury SDS.
- `period`: kalendářní měsíc ve formátu `YYYY-MM`.
- `status`: stav období, například `open` nebo `closed`.
- `granularity`: dostupné úrovně agregace; nyní `day` a `month`.
- `source`: původní hodinový EDC soubor, počet řádků, velikost, časové pokrytí, počet intervalů a počet relací.
- `generatedAt`: datum vytvoření výstupu.
- `coverage`: počet skutečně dostupných dnů, očekávaný počet kalendářních dnů a příznak úplnosti.
- `monthly.totalSharedKwh`: celková energie sdílení v měsíci.
- `monthly.relations`: měsíční součty všech dvojic `eanD` → `eanO`; obsahuje i dvojice s nulovým součtem.
- `monthly.eans`: měsíční součty sdílené energie podle EAN a směru `výroba` / `spotřeba`.
- `daily`: pole dostupných dnů. Každý den obsahuje datum, nenulové relace a denní součty podle EAN a směru.

Energetické hodnoty jsou ukládány v kWh s přesností nejvýše devíti desetinných míst. Denní relace s nulovou hodnotou se neukládají; měsíční seznam relací naopak zachovává všechny dvojice zdrojového CSV. Chybějící den se nesmí interpretovat jako den s nulovou spotřebou ani výrobou.

## První ověřený výstup

Soubor `2026/2026-12.json` byl vytvořen z dostupného hodinového souboru `DATA_WEB/HOURLY/2026/edc_sdileni_2026-12.csv`.

- Zdroj obsahoval 504 hodinových řádků za 1.–21. 12. 2026, tedy 21 z očekávaných 31 dnů.
- Obsahoval 143 dvojic EANd → EANo a 2 016 dílčích intervalů.
- SDS vypočítala celkem **48,87 kWh** sdílené energie.
- Všech 143 měsíčních součtů relací se přesně shodovalo s odpovídajícími hodnotami `kwhExact` v `report-2026-12.json`; nebyl nalezen žádný rozdíl.
- Prosinec je veden jako otevřený a neúplný (`coverage.complete=false`). Výstup proto není uzavřeným měsíčním výsledkem a musí být přepočítán po dodání dalších dat.

## Etapy další práce

1. Dohledat a ověřit aktuální produkční proces, který vytváří hodinové EDC soubory; SDS na něj musí navázat, nikoli vytvářet paralelní import.
2. Doplnit centrální generování denních a měsíčních souborů SDS včetně řízeného přepočtu po nové dávce a historické opravě.
3. Prověřit dostupnost a úplnost jednotlivých měsíců. Chybějící měsíc (zejména leden 2026, u kterého dosavadní audit nedoložil hodinové sdílení) se nesmí automaticky doplnit nulami.
4. Ověřit další měsíční soubory proti hodinovým EDC zdrojům a odpovídajícím Ekonomika-reportům.
5. Přepojovat moduly postupně, vždy po samostatném ověření shody.

Aktivní měsíc lze průběžně přepočítávat. Oprava staršího měsíce musí cíleně aktualizovat dotčený měsíc a navazující výsledky. Kalendářní uzavření měsíce není zákazem opravy.

## Co zatím není hotové

- Automatické generování SDS při importu nebo aktualizaci EDC.
- Kompletní backfill všech dostupných měsíců.
- Napojení Ekonomiky, Fakturace, Bilance, Členů a dalších modulů na SDS.
- Řízená invalidace a přepočet navazujících reportů po změně zdroje.

Stávající `assets/js/enerkom-data-core.js` zůstává společným načítacím modulem s klientským zpracováním; samotným založením SDS složky se žádný modul automaticky nepřepíná na nový sklad.
