# SDS – Společná datová služba ENERKOM

**Aktuální stav: V94 – implementováno a používáno.** SDS je centrální zpětně kompatibilní datová vrstva ENERKOMu. Není to návrh ani browser cache. Její měsíční výstupy jsou trvale verzované v GitHub repozitáři.

## Umístění a granularita

```text
DATA_WEB/SDS/
├── 2026/
│   ├── 2026-01.json
│   ├── 2026-02.json
│   ├── ...
│   └── 2026-12.json
└── 2027/
    └── YYYY-MM.json
```

Jeden soubor představuje jeden kalendářní měsíc. Roční JSON se nezakládá; roční pohled se skládá z měsíčních souborů. Autoritativní SDS data jsou v GitHubu, nikoli na Google Drive.

## Datové vrstvy

- `monthly` a `daily`: připravené agregace sdílení, včetně relací EANd → EANo.
- `edc`: samostatné fyzické hodnoty EDC – výroba EANd, dodávka ven, spotřeba EANo a odběr zvenku. Sdílení se zde neduplikuje; zůstává ve své stávající větvi.
- `economy`: oddělené připravené ekonomické hodnoty, pokud jsou součástí konkrétního výstupu SDS. Ekonomická data se nesmějí vydávat za fyzické měření EDC.

EANd označuje výrobní EAN, EANo odběrný EAN. Ne všechna výroba se sdílí a ne všechna spotřeba pochází ze sdílení. Výroba a sdílení mohou mít rozdílná koncová data, protože pocházejí ze samostatných EDC souborů.

## Úplnost a validace

- `0` znamená platnou naměřenou nulu.
- `null` znamená chybějící, nedostupnou nebo nedoloženou hodnotu.
- Nesmí se zaměnit chybějící údaj za nulu.
- Kontrolují se bilance `výroba − dodávka ven = sdílení` a `spotřeba − odběr zvenku = sdílení` v rozsahu úplných a odpovídajících zdrojových dat.
- Časové řady respektují délku měsíce a přechody letního/zimního času.

## Zdrojový tok a odpovědnosti

1. Původní EDC exporty se zachovávají v `DATA_WEB/{rok}/data_edc/`.
2. Hodinové EDC soubory v `DATA_WEB/HOURLY/{rok}/` zůstávají zachovány jako vstup pro SDS a pro specializované hodinové výpočty, zejména Alokaci/OPT.
3. Upload EDC přes Úklid dat navazuje na hodinové zpracování a aktualizaci SDS.
4. SDS poskytuje připravené energetické agregace dalším modulům. Moduly nemají znovu sčítat stejné společné relace z hodinových CSV.
5. Ekonomika a navazující reporty přidávají ocenění, ceny, marže a ekonomické souhrny podle své odpovědnosti.

Pole `schemaVersion` v JSON je technické označení datového schématu pro validaci a kompatibilitu. Nejde o samostatnou produktovou řadu SDS V1/V2; ENERKOM udržuje jednu průběžně rozšiřovanou SDS.

## Zpětná kompatibilita a rozšiřitelnost

SDS je **jedna rozšiřitelná struktura**, nikoli sada verzí V1/V2. Budoucí propojení, která dnes ještě nejsou implementována, lze doplnit aditivně: novou větví, novými poli nebo novou funkcí knihovny. Při rozšíření platí:

- zachovat existující větve a význam všech používaných polí;
- nové položky přidávat tak, aby je starší spotřebitelé mohli bezpečně ignorovat;
- zachovat validaci, jednotky, časové pokrytí a rozlišení `null`/`0`;
- aktualizovat všechny relevantní nápovědy, README a Topologii;
- nevytvářet duplicitní výpočty ani paralelní sklad.

## Nezávislost na SPOT

SDS obsahuje energetická a navazující strukturovaná data. SPOT obsahuje cenová data. Nemají společný import, datové vstupy, výpočty ani vzájemné závislosti. Spotřebitelský modul může obě služby načíst samostatně.

## Google Apps Script – provozní knihovna

- Zdrojový projekt knihovny: `Enerkom SDS`.
- Identifikátor knihovny: `SDS`.
- Poslední potvrzená publikovaná verze: **6** (1. 1. 2027).
- Potvrzený konzument knihovny: `Enerkom – Historie sdílení`, kde byla při posledním potvrzení vybrána verze **6**.
- Při vydání nové verze knihovny se musí ověřit a uložit aktuální výběr verze v projektech `Enerkom SDS` a `Enerkom – Historie sdílení`, podle jejich skutečného nastavení v Apps Scriptu.
- Úprava knihovny: změnit zdrojový projekt, spustit `SDS_testRunAll()`, publikovat novou verzi a ověřit napojení obou uvedených projektů.
- Nasazení samostatné Apps Script webové aplikace se aktualizuje zvlášť a nesmí se zaměňovat s knihovní verzí.

### Potvrzený seznam Apps Script projektů ENERKOM

1. `Enerkom SDS`
2. `Enerkom – Historie sdílení`
3. `UPLOAD_BACKUP_PRED_SDS`
4. `ENERKOM – SPOT archiv`
5. `ENERKOM – Kartotéka`
6. `ENERKOM-Dokumenty`
7. `Pribeh`
8. `EnerkomAlokace`
9. `ENERKOM – počítadlo návštěv`
10. `EDC-export ENERKOM`

Tento seznam je evidencí potvrzených projektů, nikoli tvrzením, že každý z nich používá knihovnu SDS. Projekt `ENERKOM UPLOAD` v potvrzeném seznamu není a nesmí být uváděn jako existující projekt.

Tyto údaje zachycují poslední potvrzený stav, nikoli živé ověření Google Apps Scriptu. `GPT-data/` byla pouze dočasná předávací složka a není součástí běhu webu; pracovní kopie skriptů se zde již neukládají.

## Historie a dokumentace

Starší návrhové dokumenty a audity popisují stav v době svého vzniku. Pro aktuální stav platí tento README a `PRINCIPY-WEBU-A-DAT-SDS.md`; historický checkpoint `docs/SDS-ROZPRACOVANO.md` je uzavřen a nahrazen stavem V94.

## Historický přepočet SDS – Apps Script

Historické měsíce lze cíleně obnovit ruční funkcí `SDS_prepoctitHistoriiNaGitHubu()` v projektu Google Apps Script `Enerkom – Historie sdílení`. Funkce používá stejnou knihovnu `SDS` a stejné měsíční JSON jako běžný provoz; nevytváří paralelní sklad ani druhou verzi SDS. Čte hodinová EDC CSV, měsíční cenový snapshot a případně měsíční EDC sestavu s platnostmi relací. Zapisuje pouze dotčené soubory `DATA_WEB/SDS/{rok}/{rrrr-mm}.json`; originální a hodinová CSV ponechává beze změny. Pokud výstup není změněn, nový GitHub commit nevytváří.

Tento nástroj je určen pro historickou údržbu, nikoli jako běžná cesta aktualizace po uploadu. Audit projektu z 2. 1. 2027 je v `docs/APP-SCRIPT-HISTORIE-SDILENI.md`.
