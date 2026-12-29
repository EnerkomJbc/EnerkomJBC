# Akvizice – stav a postup

## Platné principy
- Přímý akvizitor získal člena přímo; nepřímý akvizitor získal přímého akvizitora. Nejvýše jedna nepřímá úroveň.
- ENERKOM Jablonecko je plnohodnotný přímý akvizitor.
- Výrobní a odběrné EANy se počítají společně pro stupeň větve. Neprovádí se kontrola vyváženosti výroby a spotřeby.
- Sazby přímý/nepřímý: 1. EAN 0,060/0,040; 2. 0,070/0,030; 3. 0,075/0,025; 4. 0,080/0,020; 5.+ 0,085/0,015 Kč/kWh. Součet vždy 0,10 Kč/kWh.
- Po získání dalšího EANu se nový stupeň použije od následujícího měsíce pro celou větev. Větve jsou nezávislé.
- Základ pouze z relací EANd→EANo s kladnou marží v uloženém Ekonomika-reportu. Akvizice nesmí znovu agregovat hodinová EDC data ani přepočítávat marži.
- Každý měsíc má vlastní soubor Akvizice JSON v DATA_WEB/AKVIZICE/; je jediným zdrojem pravdy pro akvizitory a podíly daného měsíce.
- Identita přímého i nepřímého akvizitora je pevná a běžným přechodem měsíce se nemění. Mění se pouze počet/pořadí EAN ve větvi a z něj odvozené podíly.
- Nový měsíc převezme pravidla předchozího. Nově získaný EAN posune pořadí a od následujícího měsíce upraví podíly všech EAN v téže větvi; jiné větve zůstávají beze změny. Výrobní a odběrné EANy se počítají společně.
- Při určeném nepřímém akvizitorovi platí sazby přímý/nepřímý: 1. EAN 0,060/0,040; 2. 0,070/0,030; 3. 0,075/0,025; 4. 0,080/0,020; 5.+ 0,085/0,015 Kč/kWh. Pokud nepřímý akvizitor není určen, má 0 % a přímý má 100 %. Součet vždy 0,10 Kč/kWh.
- Ekonomika-report načte měsíční Akvizice JSON a podle něj rozdělí kvalifikované kWh a odměnu mezi oba akvizitory. Karta EAN načte stejné údaje ze stejného souboru. Hlavní Akvizice sečte reportované kWh a odměny podle akvizitorů; karty členů zobrazí stejné přiřazení a výsledky.
- Přehled akvizitora: předchozí stav, aktuální přírůstek, celkem. Otevřený měsíc se aktualizuje.
- Listopadový Ekonomika-report je založen jako otevřený pracovní report; prosincová evidence Akvizice je založena, ale prosincový Ekonomika-report zatím uložen není. Období končí 31.10.2027; finální vyúčtování po EDC dopočtech v listopadu 2027.
- Oprava uzavřeného měsíce pouze po potvrzení administrátorem; vytvoří novou verzi, původní zůstává. Návazné měsíce se verzovaně přepočítají.
- Karta EAN zobrazí přímého a nepřímého akvizitora a jejich měsíční podíly z Akvizice JSON; karta člena zobrazí přínos v Kč a kWh ze stejné měsíční evidence jako souhrnná tabulka.
- Obchodní odpovědnost akvizitora za platby členů je pouze vysvětlující pravidlo; software platební morálku nekontroluje a nekrátí provize.

## Audit souvisejících modulů
- Importní workflow `.github/workflows/kartoteka-inspect.yml` generuje soubory do historické složky `clenove/data/`; živá stránka Kartotéky načítá `DATA_WEB/CLENOVE/`. Automatické přenesení nového člena/EAN do živé evidence a měsíční Akvizice JSON proto zatím není zapojené. Před napojením je nutné vyřešit skutečný publikační tok; nesmí se přepsat živá evidence staršími importními výstupy.
- ekonomika-sdileni.html posílá měsíční report do Apps Script služby.
- GitHubový ENERKOM-Kartoteka.gs obsahuje saveEconomicReport a ukládání do DATA_WEB/EKONOMIKA/report-YYYY-MM.json.
- V GitHubu je uložen DATA_WEB/EKONOMIKA/report-2026-11.json (otevřený pracovní report); prosincový report zatím uložen není.
- Editorový Apps Script soubor dodaný uživatelem neobsahoval saveEconomicReport, zatímco GitHubový zdroj ano. Před nasazením řešit rozdíl a zachovat funkce Kartotéky/Dokumentů.
- fakturace.html zatím znovu načítá hodinová EDC CSV a počítá relace a částky sama. Fakturace je ve fázi testování; nyní ji nepředělávat.

## Další postup
1. Ověřit Apps Script editor vs. GitHub a zachovat všechny existující funkce.
2. Ověřit skutečné ukládání/čtení reportů a tvar JSON; nezakládat druhé úložiště.
3. Definovat měsíční formát Akvizice JSON, který uchová pevné identity akvizitorů a měsíční pořadí/podíly EAN, včetně verzování a bezpečného zápisu/čtení.
4. Připravit výchozí akviziční vztahy a převést je do měsíčního Akvizice JSON; acquisitionMemberId je pouze výchozí zdroj pro migraci, po migraci nebude zdrojem pravdy pro kartu EAN ani Ekonomika-report.
5. Implementovat výpočet pouze nad uloženými ekonomickými relacemi.
6. Implementovat kumulativní stavy, uzávěrky, porovnání EDC změn a administrátorsky potvrzené opravy.
7. Napojit kartu Akvizice v clenove.html na stejnou evidenci.
8. Ověřit reálná data, diff a až poté provozní nasazení.
9. Fakturaci řešit později; nyní je testovací.

## Rozsah první stránky
akvizice.html je nahrazena jednotným návrhovým rozhraním, nikoli paralelní druhou verzí. akvizice-napoveda.html obsahuje úplné principy a postup. Hlavní tabulky již čtou měsíční evidenci a uložený Ekonomika-report. Uzávěrky, verzované opravy a roční výplaty zůstávají dalšími kroky.
