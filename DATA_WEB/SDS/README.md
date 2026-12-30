# SDS – měsíční datový sklad

**Stav ve V93:** schéma SDS v1 je zavedeno. SDS je samostatná služba a není propojena se službou SPOT. Pro všechny dostupné hodinové soubory sdílení za únor–prosinec 2026 byly vytvořeny měsíční výstupy a ověřeny jejich energetické součty. Automatické generování a napojení spotřebitelských modulů zatím hotové nejsou.

## Nezávislost na SPOT

SDS obsahuje fyzická energetická data v kWh. SPOT obsahuje pouze cenová data. Nemají společný import, datové vstupy, výpočty ani vzájemné závislosti. Spotřebitelský modul může obě služby načíst odděleně podle své potřeby; tím se z nich nestává jedna služba.

## Umístění

```text
DATA_WEB/SDS/
├── 2026/
│   ├── 2026-01.json   (zatím chybí zdroj hodinového sdílení)
│   ├── 2026-02.json
│   ├── ...
│   └── 2026-12.json
└── 2027/
    └── 2027-01.json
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

Souhrny podle EAN vyjadřují energii započtenou do sdílení: `výroba` je součet relací, ve kterých EAN vystupuje jako EANd, a `spotřeba` jako EANo. Nejde o celkovou výrobu nebo celkovou spotřebu z měřidla.

## Schéma měsíčního JSON – verze 1

Každý soubor obsahuje:
- `schemaVersion`, `period`, `status` a dostupné úrovně `granularity`;
- `source`: původní hodinový EDC soubor, počet řádků, velikost, časové pokrytí, počet intervalů a počet relací;
- `generatedAt`: datum vytvoření výstupu;
- `coverage`: počet skutečně dostupných dnů, očekávaný počet kalendářních dnů, počet prázdných buněk a příznak úplnosti;
- `monthly.totalSharedKwh`: celková energie sdílení v měsíci;
- `monthly.relations`: měsíční součty všech dvojic `eanD` → `eanO`, včetně nulových relací a počtu chybějících intervalů;
- `monthly.eans`: měsíční součty sdílené energie podle EAN a směru `výroba` / `spotřeba`;
- `daily`: dostupné dny s denními součty, počty chybějících buněk, relacemi a souhrny podle EAN.

Energetické hodnoty jsou v kWh s přesností nejvýše devíti desetinných míst. Denní relace bez hodnoty a bez chybějících intervalů se neukládají. Prázdná buňka není nula: její počet se zachovává v `missingIntervals` a `missingCells`. Chybějící den se nesmí interpretovat jako den s nulovou spotřebou ani výrobou. `coverage.complete` je pravdivé pouze tehdy, když jsou dostupné všechny kalendářní dny a zdroj neobsahuje prázdné datové buňky.

`status` popisuje uzavření období, nikoli úplnost souboru. Hodnoty `unknown`, `open` a `closed` se nesmějí zaměňovat.

## Vytvořené měsíční soubory

| Měsíc | Řádky | Relace | Dny | Chybějící buňky | Sdílení (kWh) | Stav |
|---|---:|---:|---:|---:|---:|---|
| 2026-02 | 672 | 25 | 28/28 | 0 | 85,29 | neověřený |
| 2026-03 | 743 | 36 | 31/31 | 0 | 646,38 | neověřený |
| 2026-04 | 720 | 60 | 30/30 | 0 | 1 168,19 | neověřený |
| 2026-05 | 744 | 69 | 31/31 | 0 | 1 316,63 | neověřený |
| 2026-06 | 720 | 89 | 30/30 | 3 480 | 1 420,43 | neúplné hodnoty |
| 2026-07 | 744 | 86 | 31/31 | 0 | 1 532,73 | neověřený |
| 2026-08 | 744 | 105 | 31/31 | 0 | 1 995,61 | neověřený |
| 2026-09 | 720 | 137 | 30/30 | 0 | 1 624,19 | neověřený |
| 2026-10 | 745 | 142 | 31/31 | 0 | 960,29 | uzavřený |
| 2026-11 | 720 | 143 | 30/30 | 0 | 281,59 | uzavřený |
| 2026-12 | 504 | 143 | 21/31 | 0 | 48,87 | otevřený |

### Kontrolní výsledky

- Součty za listopad 2026: **281,59 kWh**; všech 111 nenulových relací se shoduje s Ekonomika-reportem. Zbývajících 32 dvojic je v hodinovém CSV nulových a v reportu nejsou uvedeny.
- Součet za prosinec 2026: **48,87 kWh**; všech 143 dvojic se přesně shoduje s Ekonomika-reportem.
- Červen 2026 obsahuje 3 480 prázdných buněk; záznamy jsou zachovány jako chybějící hodnoty, nikoli přepsány na nuly. Měsíc proto není označen jako úplný.
- Prosinec 2026 obsahuje data pouze za 1.–21. 12.; měsíc je otevřený a neúplný.
- Únor–listopad mají pokrytí všech kalendářních dnů. Březnových 743 a říjnových 745 řádků odpovídá přechodům letního a zimního času.
- Leden 2026 nemá v repozitáři doložený hodinový soubor sdílení. SDS pro něj nevytváří nulový soubor.

## Etapy další práce

1. Dohledat a ověřit aktuální produkční proces, který vytváří hodinové EDC soubory; SDS na něj musí navázat, nikoli vytvářet paralelní import.
2. Doplnit centrální generování denních a měsíčních souborů SDS včetně řízeného přepočtu po nové dávce a historické opravě.
3. Prověřit a případně doplnit chybějící zdroj ledna 2026 a vyřešit prázdné buňky června.
4. Ověřit další měsíční soubory proti hodinovým EDC zdrojům a odpovídajícím Ekonomika-reportům.
5. Přepojovat moduly postupně, vždy po samostatném ověření shody.

Aktivní měsíc lze průběžně přepočítávat. Oprava staršího měsíce musí cíleně aktualizovat dotčený měsíc a navazující výsledky. Kalendářní uzavření měsíce není zákazem opravy.

## Co zatím není hotové

- Automatické generování SDS při importu nebo aktualizaci EDC.
- Napojení Ekonomiky, Fakturace, Bilance, Členů a dalších modulů na SDS.
- Řízená invalidace a přepočet navazujících reportů po změně zdroje.

Stávající `assets/js/enerkom-data-core.js` zůstává společným načítacím modulem s klientským zpracováním; samotným založením SDS složky se žádný modul automaticky nepřepíná na nový sklad.
