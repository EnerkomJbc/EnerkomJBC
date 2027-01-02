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

## 10. Vztah k historickým auditům

`SDS-AUDIT-DATOVYCH-ZDROJU.md` zachycuje průzkum před implementací SDS. Je užitečný pro původní strukturu EDC a SPOT, ale jeho tehdejší závěry o chybějící SDS nejsou aktuálním stavem. Aktuální implementaci popisuje tento dokument a `DATA_WEB/SDS/README.md`.
