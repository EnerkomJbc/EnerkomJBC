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
- Karta člena v sekci „Přínos akvizitora“ zobrazuje tři řádky: předchozí období, aktuální období a celkem. Každý řádek samostatně vykazuje EANd a EANo, u každé strany připadající kWh a odměnu. Kumulované kWh se ukládají zvlášť pro přímého a nepřímého akvizitora, aby změna podílu v nové měsíční větvi zpětně nepřepočítala starší období.
- EANd a EANo se v součtu vykazují dvakrát jako dva samostatné ekonomické nároky; tento součet není unikátní fyzicky sdílená energie.
- Ekonomika-report za listopad 2026 je založen. Prosincový Ekonomika-report je také uložen jako průběžný report z EDC dat 1.–21.12.2026; při dalších dávkách EDC se musí znovu zpracovat a aktualizovat. Období akvizičního roku je 1.11.2026–31.10.2027; konečné roční vyúčtování navazuje na pozdější EDC dopočty.
- „Uzavřené období“ je pouze časové označení již proběhlého měsíce, nikoli zákaz zpětné změny. Nová, jiná nebo opravená dávka EDC může změnit kterýkoli měsíc. Znovu se zpracuje měsíc, ke kterému data patří, a přepočítají se navazující kumulované výsledky Ekonomiky, Akvizice a Fakturace. Aktuální měsíc se průběžně aktualizuje po každé nové dávce EDC.
- Karta EAN zobrazuje přímého a nepřímého akvizitora a jejich podíly z měsíčního Akvizice JSON. Karta člena zobrazuje přínos z uloženého Ekonomika-reportu v členění EANd/EANo a předchozí/aktuální/celkem.
- Obchodní odpovědnost akvizitora za platby členů je pouze vysvětlující pravidlo; software platební morálku nekontroluje a nekrátí provize.

## Audit souvisejících modulů
- Importní workflow `.github/workflows/kartoteka-inspect.yml` generuje soubory do historické složky `clenove/data/`; živá stránka Kartotéky načítá `DATA_WEB/CLENOVE/`. Automatické přenesení nového člena/EAN do živé evidence a měsíční Akvizice JSON proto zatím není zapojené. Před napojením je nutné vyřešit skutečný publikační tok; nesmí se přepsat živá evidence staršími importními výstupy.
- ekonomika-sdileni.html posílá měsíční report do Apps Script služby.
- GitHubový ENERKOM-Kartoteka.gs obsahuje saveEconomicReport a ukládání do DATA_WEB/EKONOMIKA/report-YYYY-MM.json.
- V GitHubu jsou uloženy DATA_WEB/EKONOMIKA/report-2026-11.json a report-2026-12.json. Prosincový report vychází z EDC souboru 1.–21.12.2026 a je průběžný, nikoli konečný.
- Editorový Apps Script soubor dodaný uživatelem neobsahoval saveEconomicReport, zatímco GitHubový zdroj ano. Před nasazením řešit rozdíl a zachovat funkce Kartotéky/Dokumentů.
- fakturace.html zatím znovu načítá hodinová EDC CSV a počítá relace a částky sama. Fakturace je ve fázi testování; nyní ji nepředělávat.

## Další postup
1. Ověřit Apps Script editor vs. GitHub a zachovat všechny existující funkce.
2. Ověřit skutečné ukládání/čtení reportů a tvar JSON; nezakládat druhé úložiště.
3. Definovat měsíční formát Akvizice JSON, který uchová pevné identity akvizitorů a měsíční pořadí/podíly EAN, včetně verzování a bezpečného zápisu/čtení.
4. Připravit výchozí akviziční vztahy a převést je do měsíčního Akvizice JSON; acquisitionMemberId je pouze výchozí zdroj pro migraci, po migraci nebude zdrojem pravdy pro kartu EAN ani Ekonomika-report.
5. Implementovat výpočet pouze nad uloženými ekonomickými relacemi.
6. Ověřit přepočet při nové dávce EDC za aktuální měsíc i při opravě staršího měsíce; potvrdit aktualizaci všech navazujících reportů.
7. Ověřit kartu člena a hlavní souhrn Akvizice na uloženém listopadovém a prosincovém reportu; zkontrolovat zvlášť kWh i Kč pro EANd a EANo.
8. Ověřit nasazení stránek a načítání nových měsíčních reportů v GitHub Pages.
9. Fakturaci napojit na společný Ekonomika-report až v samostatné etapě; její vlastní MARFY kontrola a fakturační logika zůstávají oddělené.

## Rozsah první stránky
akvizice.html je nahrazena jednotným návrhovým rozhraním, nikoli paralelní druhou verzí. akvizice-napoveda.html obsahuje úplné principy a postup. Hlavní tabulky již čtou měsíční evidenci a uložený Ekonomika-report. Uzávěrky, verzované opravy a roční výplaty zůstávají dalšími kroky.
