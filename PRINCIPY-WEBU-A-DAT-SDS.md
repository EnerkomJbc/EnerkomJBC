# Principy webu ENERKOM a Společná datová služba (SDS)

**Stav dokumentu:** architektonický princip a cílový návrh. Popis aktuální implementace je výslovně oddělen od cílového stavu.  
**Verze aplikace:** V93 – průběžně aktualizovaný architektonický princip SDS.

## 1. Základní princip

ENERKOM má používat jednu společnou a dlouhodobě udržitelnou datovou vrstvu. Zdrojová data se mají zpracovat centrálně jednou, hotové výsledky uložit a následně je sdílet mezi stránkami aplikace. Každá stránka nemá znovu stahovat stejné rozsáhlé soubory a provádět stejné agregace.

Tato vrstva se nazývá **SDS – Společná datová služba**. SDS je centrální datový archiv a služba připravených dat; není synonymem pro cache prohlížeče.

## 2. Běžný způsob používání webu

Typická návštěva trvá přibližně 5–10 minut, u podrobnější kontroly nejvýše kolem 15 minut. Návštěvník si prohlédne mapu, tabulku a graf. Přihlášený člen si zobrazí svou část kartotéky, zkontroluje nastavení a analýzu, případně se vrátí o několik dnů zpět a ověří konkrétní spotřebu.

Proto optimalizujeme zejména:
- rychlé načtení právě otevřené stránky;
- stažení pouze dat potřebných pro aktuální pohled;
- rychlé přepínání období a grafických variant;
- předpočítané výsledky bez opakovaného sčítání rozsáhlých zdrojových souborů;
- správnost a dohledatelnost dat.

Cílem není dlouhodobě držet pracovní data v paměti prohlížeče po dobu hodin.

## 3. Cílová architektura SDS

1. **Zdrojová data:** EDC, MARFY a SPOT, včetně původních souborů a jejich identifikace.
2. **Centrální zpracování:** validace, normalizace, opravy a agregace se provedou jednou v centrálním procesu.
3. **Trvalé výstupy SDS:** uloží se hotová a minimalizovaná data – podle potřeby hodinová, denní, měsíční a roční. Pro sdílení a ekonomiku také souhrny podle dvojic výrobní EANd → odběrná EANo.
4. **Spotřebitelské stránky:** Index, Alokace, Členové a Ekonomika čtou stejná připravená data. Každý modul si ponechává vlastní prezentační a doménovou logiku, ale nevytváří si paralelní kopie společného zpracování.
5. **Aktualizace:** nová data a opravy aktualizují dotčené výstupy SDS. Opakovaně se nezpracovávají části, které se nezměnily.

Při návrhu úložiště je dovoleno vytvořit více souborů a agregací, pokud tím klesne objem opakovaných přenosů a výpočtů pro návštěvníky webu. Rozhodující je úspora celkového provozu a zachování jednoho důvěryhodného zdroje výsledků.

## 4. Časová pravidla a neměnnost

- **Uzavřené období:** hotové agregace a uzavřené reporty se považují za neměnné. Neprovádí se jejich rutinní opakované zpracování.
- **Otevřené období:** aktualizuje se podle nově doručených dat a doložených oprav.
- **Oprava historických dat:** musí být rozpoznána a musí cíleně vyvolat nové zpracování pouze dotčeného období a navazujících agregací. Změna musí být dohledatelná.
- **Opakované spuštění:** má být bezpečné a idempotentní; nesmí vytvářet duplicitní záznamy ani nechtěně měnit uzavřené výsledky.

## 5. Cache prohlížeče

Cache v prohlížeči je pouze volitelná pomocná optimalizace. Nesmí být zdrojem pravdy, náhradou SDS ani místem, kde se spoléhá na dlouhodobé uchování výsledků.

Šestihodinová cache není uživatelský požadavek ani součást cílové architektury. Může být použita jen v konkrétním případě, pokud měření prokáže její přínos. Po odchodu uživatele nemusí prohlížeč držet jeho pracovní data.

## 6. Rozdělení odpovědností

- **SDS:** zdrojová data, validace, centrální agregace, archivace, aktualizace a poskytování připravených dat.
- **Index:** mapa, přehledy a grafy nad připravenými daty.
- **Alokace:** plánování a výpočet alokací nad společnými vstupy.
- **Členové:** evidence, oprávněný pohled člena a analýzy jeho energetických míst.
- **Cenové skupiny:** měsíční sazby pro dvojice EANd → EANo; nepočítají množství sdílené energie.
- **Ekonomika-reporty:** finanční výpočet nad měsíčními agregacemi EDC a snapshotem cenových pravidel. MARFY je kontrolní zdroj, nikoli zdroj našich cen.

## 7. Aktuální implementace – co je a není hotové

Tento oddíl brání tomu, aby byl cílový návrh zaměněn za již dokončenou funkci.

- V repozitáři existují hodinové soubory EDC v `DATA_WEB/HOURLY` a archiv SPOT s připravenými časovými agregacemi.
- Existuje `assets/js/enerkom-data-core.js`, který sdílí načítání evidence EAN a měsíčních vstupů mezi novými ekonomickými stránkami, deduplikuje souběžné požadavky a obsahuje pomocnou klientskou cache.
- **Současný ekonomický modul stále stahuje hodinový soubor `edc_sdileni_YYYY-MM.csv` a měsíční součty relací EANd → EANo vypočítává v prohlížeči.** To není centrálně předpočítaná měsíční agregace SDS.
- Současný `enerkom-data-core.js` používá šestihodinovou cache v localStorage. Je to pouze současná technická implementace, nikoli požadovaný cílový princip.
- **Plná SDS zatím není dokončena.** Není tedy správné tvrdit, že Index, Alokace, Členové a Ekonomika již všechny čtou centrální archiv hotových agregací.
- Cenové skupiny a Ekonomika-reporty jsou založeny jako samostatné moduly. Jejich napojení na skutečné centrálně předpočítané agregace SDS a širší sjednocení načítání je navazující práce.

## 8. Ověřený stav zdrojových agregací

V repozitáři již existují hodinové agregace EDC výroby a sdílení v `DATA_WEB/HOURLY/{rok}/`; nejde o čtyři samostatné řádky za hodinu. Sloupce `Datum;Hodina;Poradi;Intervalu` a typická hodnota `Intervalu=4` vyjadřují sloučení čtyř čtvrthodinových vstupů do jedné hodiny. Původní čtvrthodinové EDC exporty zůstávají v `DATA_WEB/{rok}/data_edc/`. SPOT má původní 15min data v `DATA_WEB/{rok}/data_spot/` a vedle nich hodinový soubor s `price_1h` a předpočítaným denním `price_1d`. Podrobný audit a počty ověřených řádků jsou v `SDS-AUDIT-DATOVYCH-ZDROJU.md`.

To však ještě neznamená, že je hotová celá SDS: chybí zejména trvalé denní/měsíční/roční EDC agregace a centrální měsíční součty sdílení podle dvojic EANd → EANo. V repozitáři zatím nebyl nalezen verzovaný proces, který EDC hodinové soubory generuje; před novou pipeline je nutné dohledat a znovu použít či řízeně nahradit skutečný existující import.

## 9. Pravidla pro další vývoj

1. Před vytvořením nového načítání nejprve ověřit, zda stejná data nebo agregace již v SDS či DATA_WEB existují.
2. Nevytvářet paralelní výpočty stejných společných dat v jednotlivých stránkách.
3. Zachovat původní zdrojová data a dohledatelnou cestu od zdroje k agregaci.
4. U každé agregace uvést období, granularitu, zdroj, verzi schématu a stav otevřeno/uzavřeno, kde je to relevantní.
5. Aktualizovat pouze období a agregace dotčené novými nebo opravenými daty.
6. Měřit skutečné objemy stažených dat a časy zpracování; optimalizace se zavádí podle naměřeného přínosu.
7. Nápověda, Topologie a technická dokumentace musí popisovat skutečný stav a viditelně odlišovat hotové části od plánovaných.

## 10. Vztah k topologii

Stránka `topologie.html` znázorňuje datové zdroje, centrální archiv a spotřebitelské moduly. SDS je v diagramu uvedena jako cílová společná vrstva; její přítomnost v diagramu sama o sobě neznamená, že je celá implementována. Aktuální stav je popsán v tomto dokumentu a v nápovědě Ekonomiky-reportů.


## 11. Upřesnění po načtení exportu hlavního Apps Scriptu

V repozitáři je nyní dohledán uživatelem dodaný export `GPT-data/Code-opraveny.txt` (3 129 řádků; hlavička uvádí web V80 a datum 18. 12. 2026). Tento soubor obsahuje hlavní importní proces i funkční hodinovou vrstvu EDC. Import nejprve ověřuje původní CSV na GitHubu, následně publikuje hodinové soubory do `DATA_WEB/HOURLY/{rok}/` a vstupy z Upload odstraňuje až po ověření. Hodinová vrstva tedy není nově navrhovaný paralelní proces; SDS na ni musí navázat.

Export zatím neobsahuje centrální denní, měsíční a roční EDC agregace ani agregace sdílení podle EANd → EANo. To je další samostatná fáze po existujícím hodinovém převodu. Přesná shoda exportu s aktuálně nasazeným Apps Scriptem není z textového souboru nezávisle ověřitelná; před náhradou produkčního kódu se musí porovnat s aktuálním Code.gs.

Kontrola archivu 24. 12. 2026 navíc zjistila, že hodinová výroba existuje pro leden–prosinec 2026, ale hodinové sdílení pouze pro únor–prosinec 2026. Leden sdílení se při backfillu nesmí považovat za nulový měsíc; musí být veden jako chybějící zdroj, dokud nebude dohledán nebo doplněn.


## 12. Univerzální pravidla seznamů, stromů a vztahů

Tato pravidla platí pro seznam Členové i pro další evidenční a navigační seznamy ENERKOMu. Jde o závazný princip návrhu; konkrétní implementace se mu musí přizpůsobit podle skutečného datového modelu.

1. **Data jsou jediným zdrojem struktury.** Organizace, skupiny, členové, energetická místa, EANy, propoje a další položky se zobrazují podle skutečných záznamů a jejich vazeb v datech. Názvy, osoby, identifikátory, počty ani pořadí konkrétních položek se nesmějí natvrdo zapisovat do zobrazovací logiky.
2. **Bez předpokladu pevného počtu a hloubky.** Řešení nesmí předpokládat, že existuje právě jedna skupina, určitý počet členů nebo jen jedna úroveň vztahů, pokud to výslovně nevyplývá z ověřeného datového modelu. Přidání další organizace, skupiny, člena, energetického místa nebo propoje nesmí vyžadovat ruční dopisování další podmínky pro konkrétní záznam.
3. **Vazby určují hierarchii.** Nadřazenost, členství, vlastnictví a propojení se odvozují z explicitních identifikátorů a relací v datech. Nesmějí se odhadovat podle názvu, pozice v seznamu, pořadového čísla ani podobnosti textu.
4. **Identita není popisek.** Pro výběr, aktualizaci a navigaci se používají stabilní identifikátory z datového modelu. Zobrazovaný název je pouze popisek a může se změnit, aniž by se tím změnila identita záznamu.
5. **Rozhraní se generuje z obecných pravidel.** Stejná pravidla vykreslení a chování se uplatní na všechny záznamy odpovídající danému typu a vztahu. Výjimka je přípustná pouze tehdy, když ji odůvodňuje skutečný a zdokumentovaný rozdíl v datech nebo oprávněních, nikoli konkrétní jméno či současný stav seznamu.
6. **Nezaměňovat nepřítomnost a nulovou hodnotu.** Chybějící, neznámý, neaktivní a nulový údaj jsou odlišné stavy. Zobrazovací logika ani výpočty je nesmějí svévolně slévat.
7. **Zachovat existující funkce.** Úprava stromu, seznamu nebo karty nesmí bez výslovného zadání odstranit či skrýt dosavadní záložky, akce, údaje, oprávnění ani chování jiných typů záznamů. Pokud navržená změna může mít takový dopad, musí být dopad předem popsán a vyžádat si rozhodnutí uživatele.
8. **Nejasnost se neřeší domněnkou.** Pokud není zřejmá datová struktura, význam vztahu, rozsah změny nebo očekávané chování, práce se pozastaví a položí se konkrétní otázka. Totéž platí, pokud zadání připouští více výkladů nebo vypadá, že požaduje odstranění již nasazené funkčnosti.
9. **Před změnou ověřit skutečnost.** Nejprve se prohlédne aktuální datový model, zdrojový kód a existující chování. Teprve poté se navrhne a provede nejmenší změna odpovídající zadání. Nesmí se vytvářet paralelní či zjednodušený model jen proto, že je momentálně snazší jej implementovat.
10. **Ověřit rozšiřitelnost a regresi.** Před nasazením se kontroluje, že změna funguje nad kolekcí záznamů, ne pouze nad dnešními konkrétními položkami, a že zachovává dosavadní funkce nesouvisejících typů záznamů. Diff musí obsahovat pouze schválený rozsah změny.

**Pracovní pravidlo pro asistenta:** plnit výslovné zadání bez improvizací. Při nejasnosti, dvojznačnosti nebo podezření, že změna odstraní či naruší již nasazenou funkčnost, nejprve upozornit uživatele a vyžádat si upřesnění. Univerzální řešení musí vycházet z ověřených dat a vztahů, nikoli z natvrdo zapsaných současných položek.


## 13. Etapa V93 – měsíční sklad SDS

Schválené umístění měsíčních datových výstupů je:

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

Každý kalendářní měsíc má vlastní JSON. Samostatné roční soubory se nezakládají; roční přehled se skládá z měsíčních souborů. Původní zdrojová data a hodinové soubory EDC zůstávají zachovány. ALOKACE nadále pracuje s hodinovými profily, které potřebuje pro svůj specifický optimalizační výpočet.

Před tvorbou prvního měsíčního JSON se musí uzavřít schéma na základě skutečných potřeb všech spotřebitelských modulů a porovnání s existujícími Ekonomika-reporty. SDS má obsahovat společné energetické údaje a agregace (zejména denní a měsíční součty podle EAN a relací EANd → EANo), nikoli bez rozmyslu kopírovat ceny, marže, provize nebo jiné ekonomické výsledky, které patří do Ekonomika-reportu.

Cílový tok je:

`EDC hodinová data → SDS měsíční energetické agregace → Ekonomika-report → Fakturace a Bilance`.

Ekonomika-report přidává k energetickému základu cenová pravidla, částky, marže, akviziční nároky a kumulace. Akvizice a Fakturace mají společné výsledky spotřebovávat, nikoli znovu agregovat stejné hodinové CSV. Jednotlivé moduly se však přepojují postupně a vždy až po ověření datové shody.

Aktivní měsíc lze průběžně přepočítávat. Nová dávka EDC nebo oprava historických zdrojů musí cíleně znovu zpracovat dotčený měsíc a všechny navazující výstupy, které jsou na změně závislé. Kalendářní uzavření měsíce samo o sobě nebrání oprávněné opravě. Každý výstup musí uchovávat původ, období, verzi schématu a kontrolní součty.

Existující `assets/js/enerkom-data-core.js` je pouze výchozí společný načítací modul. Jeho současná klientská agregace a šestihodinová localStorage cache nejsou cílovou podobou SDS. V93 nejprve vymezí datové schéma a vytvoří první ověřený měsíční výstup; následná migrace modulů bude samostatná etapa.

## 13. Nezávislost datových služeb a pravidla popisu skriptů (30. 12. 2026)

### SDS a SPOT jsou dvě samostatné služby

- **SDS** obsahuje fyzická energetická data v kWh: sdílení EANd → EANo, a v navazující etapě také spotřebu EANo a výrobu EANd.
- **SPOT** obsahuje cenová data: hodinové ceny, denní průměry a měsíční průměry.
- Služby se **neprolínají**. Nemají společný import, datové vstupy, výpočty, archiv ani vzájemné závislosti.
- Spotřebitelská aplikace může podle potřeby samostatně načíst SDS i SPOT, ale nesmí z toho vzniknout propojení těchto služeb.
- Neúplnost, nepřesnost nebo provozní výpadek SPOT nesmí ovlivnit SDS a naopak.

### Povinný způsob popisu hlaviček služeb a skriptů

Každá upravovaná hlavička obsahuje pouze název služby a tyto tři údaje:

- `DATUM ÚPRAVY`
- `VERZE ENERKOMU`
- `BUILD ENERKOMU`

Příklad:
```js
/**
 * ENERKOM – SPOT archiv
 * DATUM ÚPRAVY: 30.12.2026
 * VERZE ENERKOMU: V93
 * BUILD ENERKOMU: 3406
 */
```

**Zakázané položky:** `VERZE SLUŽBY`, `BUILD SLUŽBY`, vlastní číslování verzí/buildů skriptu a historie vzniku či úprav v hlavičce. Build ENERKOMU označuje ověřený build webové aplikace, nikoli samostatný build služby. Hodnoty se nikdy neodhadují; přebírají se pouze z ověřeného nasazení.

### Povinný obsah technického popisu skriptu

Hlavička je pouze stručná identifikace. Samostatná dokumentace skriptu musí podle skutečné implementace popsat:
1. účel a odpovědnost skriptu;
2. vstupní zdroje a jejich formát;
3. výstupní soubory a přesné cesty úložiště;
4. prováděné transformace a agregace včetně časové zóny, přesnosti a pravidel pro chybějící či duplicitní hodnoty;
5. běžný způsob spuštění a případný ruční servisní způsob;
6. kontrolní značky, podmínky přeskočení a chování při opakovaném/vynuceném běhu;
7. návaznost na spotřebitelské moduly a výslovné hranice vůči jiným službám;
8. ověřené provozní výsledky, známá omezení a datum poslední kontroly.

Popis musí rozlišovat ověřený produkční kód od historické či pracovní kopie. Nesmí přisuzovat skriptu funkce, spouštěče ani automatizaci, které nebyly ověřeny v aktuálním zdroji nebo provozním výsledku. Změna skriptu se nesmí dokumentovat pouze změnou jeho hlavičky.
