# Principy webu ENERKOM a Společná datová služba (SDS)

**Aktuální stav: V94.** Tento dokument popisuje platnou architekturu a pravidla dalšího vývoje. Starší návrhové pasáže, které uvádějí SDS jako nedokončenou nebo pouze plánovanou, jsou překonané tímto aktuálním zněním.

## 1. Základní princip

ENERKOM používá jednu společnou a dlouhodobě rozšiřitelnou datovou vrstvu SDS. Zdrojová data se zpracují centrálně, ověřené výsledky se trvale uloží a moduly je sdílejí. Stránky nemají znovu stahovat a agregovat stejné rozsáhlé zdroje, pokud již SDS poskytuje odpovídající výsledek.

SDS je centrální datový archiv a služba připravených dat. Není to cache prohlížeče, náhrada zdrojových dat ani samostatný ekonomický report.

## 2. Aktuální datová architektura

1. **Původní zdroje:** EDC exporty, SPOT 15min exporty a kontrolní podklady MARFY. Původní zdroje se zachovávají.
2. **Hodinová vrstva:** normalizované hodinové EDC a SPOT soubory. Hodinová EDC data zůstávají důležitá pro Alokaci/OPT a specializované hodinové analýzy.
3. **SDS:** měsíční připravené energetické agregace podle EAN a relací EANd → EANo, včetně denních a měsíčních souhrnů a samostatných EDC hodnot.
4. **Ekonomická větev SDS a navazující reporty:** SDS připravuje ocenění relací v `economy` podle měsíčního cenového snapshotu včetně částek a marže. Ekonomika-report navazuje dalšími reportovými souhrny, kumulacemi a údaji pro Akvizici a další moduly.
5. **Spotřebitelské stránky:** načítají připravené hodnoty ze SDS nebo z navazujících reportů; vlastní doménovou logiku si ponechávají, ale nesmějí znovu vytvářet stejné společné agregace.

## 3. Umístění a granularita SDS

Měsíční soubory se ukládají do:

```text
DATA_WEB/SDS/YYYY/YYYY-MM.json
```

Jeden soubor odpovídá jednomu kalendářnímu měsíci. Samostatný roční JSON se nezakládá; roční přehled se skládá z měsíčních souborů. Autoritativní SDS data jsou v GitHub repozitáři, nikoli na Google Drive.

## 4. Datový význam

- **EANd** je výrobní EAN.
- **EANo** je odběrný EAN.
- Výroba není automaticky sdílení: přebytek může být dodán ven.
- Spotřeba není automaticky sdílení: část může být odebrána zvenku.
- Sdílení mezi konkrétní dvojicí EANd → EANo zůstává samostatnou relací.
- Výroba a sdílení pocházejí ze samostatných EDC souborů a mohou mít rozdílná koncová data.
- Naměřená nula je platná hodnota `0`; chybějící nebo nedoložená hodnota je `null`. Nikdy je nezaměňovat.
- Kontrolní bilance se vyhodnocují pouze v rozsahu odpovídajících a úplných zdrojových dat.

Pole `schemaVersion` v JSON je technické označení schématu pro validaci a kompatibilitu. Neznamená samostatnou produktovou řadu SDS V1/V2; ENERKOM udržuje jednu průběžně rozšiřovanou SDS.\n\n## 5. Větve SDS a zpětná kompatibilita

- `monthly` a `daily` zachovávají připravené agregace sdílení, včetně relací EANd → EANo.
- `edc` obsahuje samostatné hodnoty výroby EANd, dodávky ven, spotřeby EANo a odběru zvenku. Sdílení se sem nekopíruje.
- `economy` obsahuje připravené ekonomické hodnoty relací podle cenových pravidel, včetně částek a marže; nesmí se zaměňovat s fyzickým měřením EDC.

**SDS je jedna zpětně kompatibilní struktura.** Nezavádí se SDS V1/V2 ani paralelní sklad. Budoucí moduly a propojení, která dnes ještě nejsou implementována, lze doplňovat aditivně novými větvemi, poli a funkcemi. Při rozšíření se musí:
- zachovat stávající větve a význam všech používaných polí;
- umožnit starším spotřebitelům bezpečně ignorovat nové položky;
- zachovat jednotky, časové pokrytí, validaci a rozlišení `null`/ `0`;
- ověřit dopad na všechny spotřebitele;
- aktualizovat nápovědy, README a Topologii.

## 6. Import a aktualizace

Ruční nahrání EDC přes Úklid dat navazuje na hodinové zpracování a aktualizaci SDS. Nová dávka nebo historická oprava musí obnovit dotčený měsíční soubor a všechny navazující výstupy, které z něj závisí. Nesmí se mazat původní 15minutové exporty ani hodinové CSV.

SDS a SPOT jsou nezávislé služby: nemají společný import, datové vstupy, výpočty ani vzájemnou závislost. Spotřebitelský modul je může načítat odděleně.

## 7. Odpovědnosti modulů

- **Index:** používá připravené provozní a grafové zdroje; hodinové grafy mohou číst hodinovou vrstvu.
- **Alokace:** pro OPT a práci s hodinovými profily nadále používá hodinová EDC data. SDS nenahrazuje detailní hodinový vstup optimalizace.
- **Členové:** čte členskou evidenci a uložené souhrny z navazujících reportů; nemá znovu agregovat stejné společné relace.
- **Ekonomika:** předává cenový snapshot do SDS a zpracovává její připravené ekonomické relace; ukládá navazující Ekonomika-reporty, kumulace a souhrny.
- **Akvizice:** používá uložené ekonomické reporty a vlastní měsíční přiřazení akvizitorů; znovu nesčítá hodinová EDC data.
- **Fakturace:** načítá měsíční ekonomické relace a hodnoty SDS a připojuje fakturační pravidla; nesmí vytvářet druhý výpočet společných relací.
- **Bilance:** používá SDS pro energetické a ekonomické souhrny a Ekonomika-report pro specializované údaje, které SDS neobsahuje.
- **SPOT:** zůstává nezávislým cenovým datovým zdrojem.

## 8. Pravidla před každou dílčí změnou

1. Načíst aktuální zdrojový kód dotčené stránky a všech jejích závislostí z větve `main`.
2. Zjistit skutečný zdroj dat, větev SDS, způsob čtení i případné zápisy.
3. Prověřit ostatní moduly, které používají stejná data nebo výstupy.
4. Pokud jde o společnou agregaci, doplnit ji do stávající SDS; nevytvářet lokální duplicitu.
5. Zachovat zpětnou kompatibilitu a význam stávajících polí.
6. Aktualizovat nápovědu dotčené stránky, tuto architekturu, SDS README a Topologii.
7. Ověřit syntaxi, datové součty, pokrytí a úspěšné GitHub Pages nasazení.

## 9. Řízení změn podle Procesních relací ENERKOM

Procesní relace v Topologii jsou povinnou pracovní mapou dopadů změn. Nejde pouze o ilustraci architektury. Pomáhají určit, co dalšího může změna ovlivnit, a brání tomu, aby se upravila jen první viditelná část systému.

Před změnou:
1. Najít dotčený uzel v části **Procesní relace ENERKOM**.
2. Projít jeho přímé vstupy a výstupy a následně všechny navazující moduly až k výsledným stránkám, reportům nebo úložištím.
3. U každé vazby ověřit skutečný směr a význam v aktuálním kódu: čtení, zápis, agregace, spuštění nebo pouze zobrazení.
4. Pokud Topologie chybí nebo nesprávně popisuje hranu, považovat to za součást úkolu a mapu opravit. Topologie je pracovní mapa, ale její tvrzení se vždy ověřují proti zdrojům.

Po změně:
1. Znovu projít celý přímý i nepřímý dopad změněného uzlu.
2. Ověřit všechny dotčené spotřebitele, zdroje, cache, datové struktury, výpočty, nápovědy, dokumentaci a testy.
3. Aktualizovat procesní uzly a hrany, datové propojení, datový model a seznam úložišť v Topologii podle skutečného výsledného stavu.
4. Ověřit, že žádný modul nepoužívá starý zdroj, opakovaně nepočítá společnou agregaci nebo neobsahuje zastaralý popis.
5. Změnu uzavřít až po kontrole celého souvisejícího řetězce a úspěšném nasazení.

Při každém novém auditu se vychází ze všech předchozích auditů: otevřené body se znovu ověří, vyřešené se nepřenášejí jako závady, nové nálezy se doplní a aktuální seznam se udržuje nahoře. Historie auditů zůstává dole jako stručný, sbalený záznam. Datum auditu a jeho stav v Topologii se mění společně.

## 10. Google Apps Script – správa knihovny SDS a předávací soubory

`GPT-data/` nikdy nebyl součástí živého webu ani běhového prostředí. Šlo pouze o dočasný předávací adresář pro textové kopie zdrojových kódů, `.gs` skriptů, testů, exportů a screenshotů, které uživatel předával asistentovi nebo z nich kopíroval obsah do Google Apps Script. Obsah této složky není autoritativní, nemusí odpovídat skutečně publikovanému kódu a po předání může zastarat. Složka byla z repozitáře odstraněna. Do živého repozitáře se takové pracovní RAW/TXT kopie ani dočasné skripty neukládají.

Provozní SDS knihovna žije přímo v Google Apps Script:

- Zdrojový projekt knihovny: `Enerkom SDS`.
- Identifikátor knihovny: `SDS`.
- Poslední potvrzená publikovaná verze: **6**, potvrzeno 1. 1. 2027.
- Potvrzený konzument knihovny: `Enerkom – Historie sdílení`; při posledním auditu měl vybranou knihovní verzi **6**.
- Evidence uvádí pouze uživatelem potvrzené Apps Script projekty; konzumentem knihovny je doložen pouze projekt `Enerkom – Historie sdílení`.

Při změně knihovny se postupuje v tomto pořadí:
1. Upravit zdrojový projekt `Enerkom SDS` přímo v Google Apps Script.
2. Spustit knihovní testy `SDS_testRunAll()` a vyhodnotit jejich výsledek.
3. Publikovat novou číslovanou verzi knihovny.
4. Ověřit a uložit aktuální výběr knihovní verze v projektech `Enerkom SDS` a `Enerkom – Historie sdílení`; oba projekty musí odpovídat právě publikované verzi.
5. Pokud se mění samostatná webová aplikace Apps Script, provést její nové nasazení přes **Nasadit → Spravovat nasazení → Upravit → Nová verze** a ověřit, že URL zůstala správná.
6. Ověřit provozní běh a zapsat datum, publikovanou verzi knihovny, vybrané verze ve spotřebitelích, verzi nasazení webové aplikace a výsledek testu.

Číslo knihovní verze, číslo nasazení Apps Script webové aplikace, verze webu ENERKOM (např. V94) a JSON `schemaVersion` jsou čtyři různé údaje. Poslední potvrzená verze 6 je historicky doložený stav, nikoli automatické živé ověření aktuální konfigurace Google Apps Script.

## 11. Struktura kořene repozitáře

- `DATA_WEB/` – autoritativní provozní data webu, včetně SDS.
- `ALOKACE/` – aktivní úložiště výsledků Alokace a EDC archivu; stránky jej přímo čtou, proto patří do kořene a nesmí se považovat za historický balast.
- `docs/EDC/` – uživatelské návody a referenční podklady k EDC; nejde o běhové součásti webu.
- `docs/archiv/` – historické a nepoužívané podklady uchované mimo kořen.
- `GPT-data/` – odstraněno; nepoužívat jako cestu, zdroj kódu ani úložiště webu.

Předávací soubory pro asistenta se předávají přímo v konverzaci nebo jiným výslovně dohodnutým kanálem. Pokud je nutné dočasně sdílet zdroj Google Apps Script, musí být označen jako pracovní kopie s datem a nesmí se zaměňovat za publikovaný zdroj v Google Apps Script.

## 12. Vztah k historickým auditům

`docs/archiv/SDS-AUDIT-DATOVYCH-ZDROJU.md` zachycuje průzkum před implementací SDS. Je užitečný pro původní strukturu EDC a SPOT, ale jeho tehdejší závěry o chybějící SDS nejsou aktuálním stavem. Aktuální implementaci popisuje tento dokument a `DATA_WEB/SDS/README.md`.


## 13. Apps Script – audit projektu Enerkom – Historie sdílení

Projekt `Enerkom – Historie sdílení` má dvě odlišné role, které se nesmějí zaměňovat:

- **Běžný provoz webu:** nasazení „Enerkom sestava“ obsluhuje Úklid dat přes `process`, `progress` a `report`. Po EDC uploadu navazuje hodinové zpracování a aktualizace SDS.
- **Historická údržba:** ruční funkce `SDS_prepoctitHistoriiNaGitHubu()` přepočítává historické měsíce z uložených hodinových EDC CSV, cenového snapshotu a případné měsíční EDC sestavy. Výstupem je pouze `DATA_WEB/SDS/{rok}/{rrrr-mm}.json`; původní ani hodinové CSV neupravuje.

Historický přepočet používá knihovnu `SDS` a funkce `SDS.SDS_buildMonthly()` a `SDS.SDS_validateMonthly()`. Je to údržbový nástroj pro obnovu historických výstupů, nikoli paralelní výpočet nebo pravidelná provozní cesta. Projekt byl 2. 1. 2027 auditován: nemá spouštěče, knihovna byla potvrzena ve verzi 6, webová aplikace „Enerkom sestava“ ve verzi 24 a historický přepočet má tři úspěšné běhy z 1. 1. 2027.

Aktuální Index už nepoužívá staré routy `list/get` pro historii CSV; čte manifest a CSV přímo z GitHub Pages. Routy však zůstávají, dokud nebude ověřeno, že je nepoužívá jiný klient. Detailní audit je v `docs/APP-SCRIPT-HISTORIE-SDILENI.md` a v rozbalitelném detailu projektu v Topologii.

Při každém dalším auditu Apps Scriptu je nutné oddělit běžnou provozní cestu od historických/údržbových nástrojů a ověřit, zda některé staré cesty nebyly nahrazeny SDS. Zachovávat je pouze s doloženým účelem a známými spotřebiteli.

## 14. Hlavičky zdrojových souborů a evidence poslední úpravy

Každý předávaný nebo upravovaný zdrojový soubor ENERKOM, včetně HTML, CSS, JavaScriptu a Google Apps Scriptů, musí mít hlavičku, která popisuje **aktuální výsledný celek a jeho poslední úpravu**. Nejde o historii jednotlivých kroků.

Používané údaje:
- `DATUM ÚPRAVY` – datum poslední změny zdrojového souboru; počítá se i změna hlavičky, auditní úprava a příprava nového nasazení.
- `VERZE ENERKOMU` – aktuální verze webu ENERKOM, ke které soubor patří.
- `BUILD ENERKOMU` – aktuální build ENERKOMU odpovídající poslední úpravě.

Pravidla:
1. Při každé úpravě aktualizovat datum, verzi a build na aktuální hodnoty výsledného vydání. Samotné přepsání hlavičky nebo příprava nasazení je také úprava.
2. Staré datum, starou verzi ani starý build v aktuální hlavičce neponechávat.
3. Neuvádět historii kroků, předchozí verze, samostatné `VERZE SLUŽBY` ani `BUILD SLUŽBY`.
4. Název služby lze uvést jako identifikaci souboru nebo služby, nikoli jako další číslování.
5. Hlavička musí umožnit jednoznačně zjistit, kdy byl aktuální zdroj naposledy upraven a ke které verzi a buildu ENERKOMU patří.

Standardní podoba:

```js
/**
 * ENERKOM – [název služby]
 * DATUM ÚPRAVY: DD.MM.RRRR
 * VERZE ENERKOMU: VNN
 * BUILD ENERKOMU: NNNN
 */
```

Toto pravidlo platí pro celý aktuální zdrojový soubor. Při předání kompletního kódu se nesmí vracet původní hlavička ani původní údaje z doby, kdy služba vznikla.

