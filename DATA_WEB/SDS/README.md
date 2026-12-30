# SDS – měsíční datový sklad

**Stav ve V93:** založena cílová složka a schváleno měsíční členění. Datové JSON soubory zatím nejsou vytvořeny; nejprve se musí uzavřít jejich schéma a ověřit zdrojové vazby.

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

## Účel

SDS ukládá společný energetický základ, aby moduly znovu nenačítaly a nesčítaly stejná hodinová data. Cílově obsahuje denní a měsíční agregace podle EAN a relací EANd → EANo včetně metadat zdrojů a kontrolních součtů.

SDS není náhradou původních zdrojových dat ani Ekonomika-reportu:
- původní EDC dávky zůstávají zachovány;
- hodinové EDC soubory zůstávají zachovány a ALOKACE je nadále používá pro OPT;
- Ekonomika-report přebírá energetické hodnoty SDS a doplňuje ceny, částky, marže, akviziční nároky a kumulace;
- Fakturace a Bilance následně spotřebovávají uložené společné výsledky.

## Etapy

1. Porovnat pole a agregace existujících Ekonomika-reportů se skutečnými potřebami všech modulů.
2. Schválit jednotné schéma měsíčního JSON, včetně původu dat, období, verze schématu a kontrolních součtů.
3. Vytvořit první měsíční soubor a porovnat jej s hodinovými EDC zdroji i uloženým Ekonomika-reportem.
4. Doplnit řízené přepočítání při nové dávce EDC a při opravě historického měsíce.
5. Přepojovat moduly postupně, vždy po samostatném ověření shody.

Aktivní měsíc lze průběžně přepočítávat. Oprava staršího měsíce musí cíleně aktualizovat dotčený měsíc a navazující výsledky. Kalendářní uzavření měsíce není zákazem opravy.

## Co zatím není hotové

- Měsíční JSON soubory SDS nejsou vytvořeny.
- Schéma měsíčního JSON není dosud uzavřeno.
- Stávající `assets/js/enerkom-data-core.js` je společný načítací modul s klientským zpracováním, nikoli hotový centrální sklad.
- Žádný modul se pouhým založením této složky automaticky nepřepíná na SDS.
