# SPOT – cenový archiv a Apps Script

**Stav k 30. 12. 2026:** produkční Apps Script byl uživatelem nasazen a ruční opakované zpracování listopadu a prosince 2026 bylo úspěšně dokončeno. Endpoint hlásí **VERZE ENERKOMU V93 / BUILD ENERKOMU 3406**. Tato čísla označují web ENERKOM, nikoli samostatnou verzi či build služby SPOT.

## 1. Odpovědnost a hranice služby

SPOT je samostatná služba pro cenová data. Uchovává původní 15minutové ceny, hodinové ceny a připravené denní a měsíční cenové průměry.

**SPOT a SDS jsou zcela nezávislé služby.** SPOT nečte SDS, nepoužívá její data a nevytváří s ní společné výpočty ani import. SDS naopak nečte SPOT. Spotřebitelská aplikace může každou službu načíst samostatně, pokud to potřebuje.

## 2. Produkční skript a jeho dokumentace

Produkční skript běží v samostatném projektu Google Apps Script **ENERKOM SPOT archiv**. Zdrojový Apps Script není součástí tohoto repozitáře; jeho produkční kopii nelze zaměňovat se staršími exporty nebo archivními soubory.

Hlavička skriptu smí obsahovat pouze:
- název služby;
- `DATUM ÚPRAVY`;
- `VERZE ENERKOMU`;
- `BUILD ENERKOMU`.

Nesmí obsahovat `VERZE SLUŽBY`, `BUILD SLUŽBY`, vlastní číslování skriptu ani historii vzniku/úprav. Build ENERKOMU je build webové aplikace. Aktuální ověřený údaj endpointu při této aktualizaci: V93 / 3406.

### Funkce a režimy spuštění

- `refreshSpotArchive()` – běžný provozní běh; respektuje existující kontrolní značky a může přeskočit období, které už bylo v daném kontrolním cyklu zpracováno.
- `refreshSpotArchiveNow()` – ruční servisní opakování; vynutí nové zpracování bez nutnosti mazat kontrolní značky. Je určeno pro cílenou obnovu archivu, nikoli jako náhrada běžného běhu.

Kontrolní značky jsou uloženy v `ScriptProperties`. Běžný běh je používá k omezení opakovaného zpracování; ruční vynucený běh jejich kontrolní účinek obejde, ale nemaže je. Při zásahu do produkčního skriptu je nutné zachovat standardní chování běžné funkce.

## 3. Datový tok a výstupy

Pro každý měsíc se ukládají tři oddělené výstupy:

| Vrstva | Cesta | Obsah |
|---|---|---|
| Původní zdroj | `DATA_WEB/{rok}/data_spot/spot_{rok}-{měsíc}.csv` | 15minutové ceny |
| Hodinová data | `DATA_WEB/HOURLY/{rok}/spot_{rok}-{měsíc}.csv` | `datetime`, `price_1h`, `price_1d` |
| Souhrn SPOT | `DATA_WEB/SPOT/{rok}/{rok}-{měsíc}.json` | denní a měsíční průměry, coverage a kontroly |

Měsíční JSON obsahuje mimo jiné `generatedAt`, identifikaci zdroje, denní záznamy, měsíční průměr a informace o pokrytí, neúplných a duplicitních intervalech.

## 4. Pravidla výpočtu a kvality

- Hodinová cena se připravuje z dostupných 15minutových cen.
- Denní průměr se počítá z platných 15minutových hodnot příslušného místního dne.
- Měsíční průměr je vážený počtem platných 15minutových intervalů za celý měsíc; nejde o prostý průměr denních průměrů.
- Časové rozdělení dnů respektuje místní časovou zónu `Europe/Prague`, včetně změn délky dne při přechodu na letní a zimní čas.
- Chybějící den se eviduje v coverage; nesmí se vydávat za den s nulovou cenou.
- Duplicitní intervaly a neúplné dny se vykazují v kontrolních údajích. Nulový počet v protokolu znamená, že daný běh žádné takové případy nezjistil.

## 5. Napojení grafu

Soubor `assets/js/hourly-graph.js`:
- načítá hodinové hodnoty `price_1h` z `DATA_WEB/HOURLY`;
- denní průměry a měsíční průměry načítá z `DATA_WEB/SPOT`;
- měsíční průměr již znovu nesčítá v prohlížeči.

Tím se odstranil klientský výpočet `monthTotals` a dělení `total.sum / total.count`. Hodinová řada zůstává v hodinovém CSV; souhrny se čtou z měsíčního JSONu.

## 6. Ověřený běh 30. 12. 2026

Uživatel spustil `refreshSpotArchiveNow()`. Protokol vrátil `ok: true`, V93 / build 3406 a uložení všech výstupů pro oba měsíce.

| Kontrola | 2026-11 | 2026-12 |
|---|---:|---:|
| 15min intervaly | 2 880 | 2 880 |
| Hodinové řádky | 720 | 720 |
| Denní průměry | 30 | 30 |
| Neúplné dny | 0 | 0 |
| Duplicitní intervaly | 0 | 0 |
| Měsíční průměr | 6,162913194 | 5,2889375 |

Prosinec má 30 dnů s daty a jeden kalendářní den bez dat (31. 12. v okamžiku běhu ještě nenastal); žádný z 30 dostupných dnů nebyl označen jako neúplný.

### Ověřené soubory a zdrojové identifikátory

- [SPOT JSON 2026-11](2026/2026-11.json)
- [SPOT JSON 2026-12](2026/2026-12.json)
- [Hodinové CSV 2026-11](../HOURLY/2026/spot_2026-11.csv)
- [Hodinové CSV 2026-12](../../HOURLY/2026/spot_2026-12.csv)
- [Původní 15min CSV 2026-11](../2026/data_spot/spot_2026-11.csv)
- [Původní 15min CSV 2026-12](../../2026/data_spot/spot_2026-12.csv)

Ověřené JSONy mají `generatedAt` 2026-12-30T22:19:40.272Z (listopad) a 2026-12-30T22:19:51.335Z (prosinec). Pole `source.sha` odpovídají aktuálním původním 15min CSV. Obě hodinová CSV mají 720 datových řádků a obě původní CSV 2 880 datových řádků.

## 7. Provozní pravidla pro další změny

1. Před úpravou vždy získat aktuální produkční zdroj z Google Apps Scriptu; archivní export není důkazem aktuálního produkčního kódu.
2. Zachovat oddělení běžného a vynuceného spuštění.
3. Po změně nejprve ověřit syntaxi a chování skriptu, následně provést cílený běh a zkontrolovat všechny tři výstupní vrstvy.
4. Porovnat `source.sha` v JSON s původním CSV a zkontrolovat coverage, počty intervalů, denní a měsíční průměry.
5. Ověřit, že graf čte denní a měsíční souhrny z JSON a znovu je nepočítá v prohlížeči.
6. V dokumentaci popisovat skutečné vstupy, výstupy, funkce, kontrolní značky, výpočty a ověřené výsledky. Nevymýšlet spouštěče ani provozní automatizaci, které nebyly ověřeny.
