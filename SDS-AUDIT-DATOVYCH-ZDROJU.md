# SDS – historický audit datových zdrojů a agregací\n\n> **POZOR – historický snímek před SDS.** Následující nálezy a doporučení popisují stav při auditu V86, nikoli aktuální stav V94. SDS je nyní implementována, napojena na uploadovací tok a měsíční soubory jsou uloženy v `DATA_WEB/SDS/YYYY/YYYY-MM.json`. Pro aktuální rozhodování používej `DATA_WEB/SDS/README.md` a `PRINCIPY-WEBU-A-DAT-SDS.md`.

**Účel:** ověřený technický podklad pro návrh a implementaci SDS.  
**Stav:** průzkum repozitáře; nejde o tvrzení, že SDS je již dokončena.  
**Verze aplikace:** V86 – beze změny.

## 1. Ověřená struktura EDC

V repozitáři jsou oddělené zdrojové a odvozené soubory:

- Původní měsíční EDC exporty jsou v `DATA_WEB/{rok}/data_edc/`.
- Připravené časové soubory jsou v `DATA_WEB/HOURLY/{rok}/`.
- Sdílení má sloupce pojmenované dvojicí `EANd-EANo`.
- Výroba/spotřeba používá sloupce `IN-{EAN}-D`, `OUT-{EAN}-D`, `IN-{EAN}-O`, `OUT-{EAN}-O`.

**Oprava důležitého nedorozumění:** soubory `edc_sdileni_YYYY-MM.csv` a `edc_vyroba_YYYY-MM.csv` v `DATA_WEB/HOURLY` jsou skutečně hodinové agregace, nikoli čtyři samostatné řádky za hodinu. Mají sloupce `Datum;Hodina;Poradi;Intervalu`; typický řádek má `Intervalu=4`, tedy čtyři čtvrthodinové vstupy sloučené do jedné hodiny. Předchozí tvrzení, že v těchto souborech zůstávají čtyři řádky za hodinu, bylo chybné.

Ověřené počty řádků:
- Listopad 2026: 720 hodinových řádků (30 × 24).
- Říjen 2026: 745 hodinových řádků; zahrnuje 25hodinový den při přechodu na zimní čas.
- Prosinec 2026: 504 hodinových řádků v dostupném souboru (1.–21. 12.).
- Zdrojové EDC soubory za říjen mají 2 978 datových řádků v čtvrthodinovém exportu, zatímco hodinový výstup má 745 řádků. Počty je třeba validovat podle časových intervalů a sloupce `Intervalu`, ne slepým násobením čtyřmi; zdrojový export může obsahovat chybějící či nestandardní intervaly.

Hodinové soubory tedy již existují a jsou důležitým mezistupněm SDS. Původní čtvrthodinové exporty se zachovávají jako zdrojová a kontrolní vrstva.

## 2. Ověřená struktura SPOT

Pro listopad 2026 jsou v repozitáři dvě úrovně:
- `DATA_WEB/2026/data_spot/spot_2026-11.csv`: 2 880 řádků s `datetime, price_15min` – čtvrthodinový zdroj.
- `DATA_WEB/HOURLY/2026/spot_2026-11.csv`: 720 řádků s `datetime, price_1h, price_1d` – hodinový průměr a předpočítaný denní průměr.

Denní hodnota `price_1d` je zapsaná u prvního hodinového záznamu dne; ostatní hodinové řádky mají toto pole prázdné. To je existující příklad principu, kdy se denní agregace připraví předem a graf ji nemusí znovu počítat z čtvrthodinových hodnot.

## 3. Co už dnes existuje a co chybí

**Existuje:**
- zdrojová čtvrthodinová EDC data;
- hodinové agregace EDC výroby a sdílení;
- zdrojová čtvrthodinová SPOT data;
- hodinové a denní SPOT agregace;
- měsíční EDC soubory s dvojicemi EANd → EANo;
- klientský modul `assets/js/enerkom-data-core.js`, který v současné ekonomické stránce načítá hodinové sdílení a sčítá jej po dvojicích pro měsíc.

**Zatím není prokázáno / chybí jako centrální výstup SDS:**
- trvalé předpočítané denní, měsíční a roční EDC agregace;
- centrální měsíční součty sdílení pro každou dvojici EANd → EANo;
- jednotný manifest SDS s granularitou, stavem období, verzí schématu, zdrojovými soubory a časem zpracování;
- jednotná SDS vrstva nad existující hodinovou EDC vrstvou; její denní, měsíční, roční a vztahové agregace zatím nejsou doložené jako centrální výstupy. Zdrojový kód existující hodinové konverze je uložen v knihovně projektu (Apps Script v59), nikoli přímo v repozitáři; aktivní nasazení poslední úpravy je nutné ověřit.

## 4. Důsledek pro návrh SDS

1. Zachovat původní čtvrthodinové soubory EDC a SPOT jako zdrojovou/rekonstrukční vrstvu.
2. Zachovat stávající hodinové EDC a SPOT výstupy; nepočítat je znovu při každém zobrazení.
3. Doplnit centrální agregace pro den, měsíc a rok podle skutečných potřeb modulů.
4. Pro ekonomiku připravit měsíční agregaci sdílení po dvojicích EANd → EANo; report pak pouze spojí tuto agregaci s cenovými pravidly.
5. Pro členskou analýzu připravit agregace po EAN a období, aby se nemusela znovu procházet celá široká tabulka.
6. V každém výstupu evidovat zdroj, období, granularitu, verzi schématu, stav uzavření a identifikaci běhu zpracování.
7. Nové nebo opravené zdroje mají vyvolat cílené přepočítání dotčeného období a jeho odvozených agregací. Uzavřené a nezměněné období se znovu nezpracovává.

## 5. Ověřený proces generování EDC HOURLY

Zdrojový kód hodinového převodu byl dohledán v uložených souborech Apps Script:

- `59-enerkom-AppsScript-hodinova-vrstva.gs` – základní rozšíření verze 59 z 8. 12. 2026.
- `ENERKOM_UKLID_DAT_EDC_SESTAVA.gs` – pozdější úplná verze 59 z 12. 12. 2026, rozšířená také o rozpoznání EDC sestavy.

Rozhodující funkce:
- `zpracovatUpload()` – hlavní dávkový proces ÚKLID DAT.
- `vytvoritASynchronizovatHodinovaEDC_(plan)` – vybere EDC výrobu a sdílení z právě zpracované dávky, vytvoří hodinové soubory a publikuje je na GitHub.
- `vytvoritHodinovyEDCObsah_(sourceContent, type, sourceName)` – provádí vlastní převod čtvrthodin na hodinové součty.

### Skutečný tok v historickém kódu z období webové V59

1. CSV se načtou ze složky `Upload`, rozpoznají podle obsahu a určí se jejich typ a období.
2. Dávka se porovná s existujícími soubory v `DATA_WEB`; kontrolují se revize, duplicity a shoda obsahu.
3. Původní EDC/MARFY soubory se zapíší do Google Drive `DATA_WEB` a synchronizují do odpovídajících cest na GitHubu.
4. Teprve po ověření původních zdrojových EDC CSV na GitHubu se spustí hodinový převod.
5. Hodinové soubory se vytvářejí přímo do `DATA_WEB/HOURLY/YYYY/` na GitHubu. Na Google Drive se neukládají a nejsou součástí hlavního manifestu exportů.
6. Skript kontroluje SHA blobu zdrojového CSV proti GitHubu, připraví nové hodinové soubory, publikuje je jedním Git commitem a znovu ověří zdrojové i výsledné SHA.
7. Vstupy z `Upload` se odstraňují až po úspěšném dokončení a ověření celého procesu. Při chybě hodinového převodu zůstávají zdrojové vstupy zachované pro opakování.

### Pravidla převodu ověřená v kódu

- Čtyři navazující 15minutové intervaly se sčítají do jednoho hodinového řádku.
- Prázdné buňky zůstávají prázdné; nepřevádějí se na nulu.
- Číselné hodnoty se sčítají v celočíselné mikro-kWh přesnosti a zachovává se maximální počet desetinných míst vstupních hodnot (do šesti).
- Kontroluje se návaznost data, hodin a všech čtyř čtvrthodinových intervalů.
- Je ošetřen jarní přechod na letní čas i opakovaná hodina při podzimním přechodu.
- Výstup má sloupce `Datum;Hodina;Poradi;Intervalu` a původní datové sloupce; `Intervalu=4` označuje počet sloučených čtvrthodin.

### Důležitá hranice

Historický kód vytvořený v období webové V59 řeší převod původních EDC CSV na hodinové soubory výroby a sdílení. **Neobsahuje centrální denní, měsíční a roční EDC agregace ani agregace po dvojicích EANd → EANo pro SDS.** Tyto výstupy je třeba přidat jako navazující centrální fázi, která bude používat ověřené hodinové hodnoty a nebude znovu parsovat původní čtvrthodinové zdroje.

### Historie hlavního skriptu – důležité rozlišení verzí

Číslo 59 v názvu historického kódu označuje tehdejší verzi webové aplikace ENERKOM, ve které byla hodinová vrstva naprogramována. **Nejde o označení dnešní aktivní verze ani o potvrzení aktuálního nasazení Apps Scriptu.**

Z dohledané historie projektu:

- **8.–12. 12. 2026, web V59:** vznikla hodinová EDC vrstva a její rozšíření o EDC sestavu.
- **12. 12. 2026:** hlavní projekt Apps Script ENERKOM UPLOAD, soubor Code.gs, byl nasazen po úpravě rozdělení víceobdobového EDC exportu podle DatumOd. Následný běh vytvořil a ověřil pět měsíčních souborů, ale synchronizace manifestu selhala na kontrole „VÍCE OBDOBÍ“. Oprava vyřadila původní víceobdobový archivní export z manifestu.
- **13. 12. 2026, web V69:** existoval další hlavní skript Code-opraveny.txt; jde o samostatný historický snímek, nikoli důkaz aktuálního kódu.
- **18. 12. 2026, web V80:** uživatel nahrál hlavní ENERKOM UPLOAD / Code.gs. Upravený soubor měl 3 553 řádků; zahrnoval import MARFY, výpočet historického sdílení a aktualizaci příběhu po úspěšném importu. Test vykázal 10 zdrojů, 34 odběrných míst, 44 členů a 12,3 MWh; commit datové aktualizace byl 87ed0f4a907e3d9e29acf0cd76106e7cd478ccca. Následná historie potvrzuje nasazení hlavního Apps Scriptu 18. 12.
- **16. 12. 2026:** samostatný projekt ENERKOM SPOT archiv byl ve V78 / build 1208. Tento projekt se nesmí zaměňovat s hlavním ENERKOM UPLOAD.
- **Aktuální web:** V86. Toto číslo samo o sobě neurčuje verzi ani obsah nasazeného Apps Scriptu.

### Co je skutečně ověřeno a co chybí

Je potvrzeno, že hodinová vrstva vznikla v období V59 a že hlavní ENERKOM UPLOAD Apps Script byl později upravován a znovu nasazen ve vývoji webu V80. Z dohledaného historického záznamu V80 ale nelze bezpečně potvrdit, že hodinové funkce z historického snímku V59 byly beze změny přeneseny do nasazeného Code.gs.

V knihovně jsou historické kopie 59-enerkom-AppsScript-hodinova-vrstva.gs, ENERKOM_UKLID_DAT_EDC_SESTAVA.gs, Code-opraveny.txt a ENERKOM_AppsScript_oprava_prosinec_2026.gs. Poslední z těchto dohledaných kopií má 2 323 řádků a neobsahuje hodinovou funkci. Není to však doložený aktuální produkční Code.gs o 3 553 řádcích z V80.

**Pro pokračování SDS je tedy nutné porovnat aktuální produkční Code.gs projektu ENERKOM UPLOAD s historickou hodinovou implementací.** Do té doby nebudeme předpokládat, že hodinová vrstva je v aktuálním skriptu přítomna, ani vytvářet paralelní import.

## 6. Návaznost na principy SDS

Tento audit doplňuje `PRINCIPY-WEBU-A-DAT-SDS.md`. Cílová SDS zůstává centrálním archivem hotových agregací. Cache prohlížeče je pouze volitelná pomocná optimalizace a nesmí nahrazovat trvalé datové výstupy.


## 7. Dohledání skutečného importního procesu – výsledek kontroly repozitáře

Byly prověřeny všechny soubory aktuálního stromu repozitáře (240 položek), zejména workflow GitHub Actions, složka `EDC/`, dokumentace exportu a historie přidávání hodinových CSV.

### Co je potvrzené

- Workflow `.github/workflows/main.yml` se jmenuje „EDC automatický export“, ale spouští se pouze ručně přes `workflow_dispatch`. Jeho kroky ověřují dostupnost serverů EDC, přítomnost přihlašovacích údajů a přihlášení pomocí `EDC/test_edc_login.py`. Neobjednává report, nestahuje CSV, nezapisuje je do `DATA_WEB` a nevytváří hodinové agregace.
- Dokument `EDC/EDC-postup-6-pokracovani.txt` potvrzuje existenci samostatného Google Apps Script projektu **EDC-export ENERKOM** a složky Google Drive **EDC-Export**. Popisuje již ověřený zápis do Drive a test stažení reportu přes dynamické ID. Dokument ale neobsahuje hotový produkční import ani převod na hodinová data.
- Historie GitHubu ukazuje samostatné commity přidávající jednotlivé hodinové EDC soubory (např. říjnová výroba a sdílení dne 8. 12. 2026). V aktuálním repozitáři není odpovídající zdrojový převodní skript.
- Samostatný Google Apps Script **EnerkomSestava** používaný stránkou `sestava.html` slouží k načítání konfigurační sestavy z Google Drive; není doloženo, že vytváří hodinová EDC data.

### Závěr

Současný tok je možné doložit pouze po tuto hranici:

`EDC → exportní report → Google Drive (EDC-Export)`

Následující část:

`původní EDC CSV → hodinové EDC CSV v DATA_WEB/HOURLY`

je doložena výslednými soubory, nikoli zdrojovým automatizačním kódem ani jeho provozním umístěním. Nesmíme proto tvrdit, že tuto část dnes automaticky zajišťuje GitHub Actions nebo dohledaný Apps Script.

### Co je potřeba získat pro bezpečné pokračování

Zdrojový kód nebo export projektu Google Apps Script **EDC-export ENERKOM** a informaci, zda právě tento projekt (nebo jiný externí skript) vytváří hodinové soubory. Tajné údaje, tokeny ani přihlašovací údaje nejsou potřeba; pro audit stačí samotný kód bez hodnot Script Properties.

Do té doby se nesmí spouštět nový paralelní EDC převod. Lze připravovat cílovou strukturu SDS a validační pravidla, ale napojení na produkční import musí vycházet z ověřeného zdroje.


## 8. Které stránky dnes data čtou

Kontrola aktuálního kódu hlavních stránek ukazuje, že společná hodinová vrstva už slouží více modulům, ale vyšší agregace si některé stránky stále počítají samostatně.

| Modul | Dnešní vstupy | Co s nimi dělá |
|---|---|---|
| Index | `DATA_WEB/manifest.json`, vybrané původní EDC/MARFY CSV; také `ALOKACE/aktualni.json` | Zobrazuje historii a kontrolní přehled zdrojových exportů. |
| Alokace | Manifest a původní měsíční EDC/MARFY CSV; pro časový graf `HOURLY/edc_vyroba` a `HOURLY/edc_sdileni` | Z hodinových souborů sestavuje graf a pracovní výpočty; pro jiné části načítá původní měsíční exporty. |
| Členové | `DATA_WEB/CLENOVE/*.json`; pro grafy oba hodinové EDC soubory v každém požadovaném měsíci | V prohlížeči skládá měsíční a roční souhrny a vztahy výrobních EANd k odběrným EANo. |
| Ekonomika | `DATA_WEB/CLENOVE/eany.json` a hodinové `edc_sdileni` | V prohlížeči sčítá hodinové hodnoty po dvojicích EANd → EANo; pomocný modul má 6hodinovou cache localStorage. |

Z toho vyplývá konkrétní pořadí sjednocení:

1. Zachovat existující import a ověřenou hodinovou vrstvu EDC jako vstupní základ.
2. V centrálním běhu po hodinovém převodu vytvořit společné denní, měsíční a roční agregace.
3. Ve stejném běhu vytvořit agregace sdílení po dvojicích EANd → EANo a souhrny po EAN pro členské grafy.
4. Publikovat všechny výstupy do trvalé struktury SDS a ověřit je proti zdrojovým hodinovým souborům.
5. Postupně přesměrovat Index, Alokace, Členy a Ekonomiku na stejné předpočítané soubory. Prohlížeč pak nebude opakovaně stahovat a sčítat stejné hodinové řádky.

**Historická poznámka:** tato formulace zachycuje stav před implementací SDS a již neplatí pro V94. Aktuální měsíční soubory a datové větve jsou popsány v `DATA_WEB/SDS/README.md`.

## 9. Ověřená struktura hodinových EDC CSV – základ SDS

Kontrola skutečných souborů v repozitáři za říjen 2026 potvrdila následující rozměry:

| Soubor | Zdrojové čtvrthodinové CSV | Hodinové CSV | Datové sloupce |
|---|---:|---:|---|
| `edc_vyroba` | 91 sloupců celkem | 92 sloupců celkem | 44 EAN, každý se samostatným `IN-…` a `OUT-…` sloupcem; 10 výrobních a 34 odběrných EAN |
| `edc_sdileni` | 145 sloupců celkem | 146 sloupců celkem | 142 dvojicových sloupců `EANd-EANo` |

Rozdíl v počtu sloupců mezi zdrojovým a hodinovým souborem tvoří metadata času: zdroj má `Datum;Cas od;Cas do`, hodinový výstup má `Datum;Hodina;Poradi;Intervalu`.

### Důsledky pro SDS

- Hodinové soubory jsou již agregovaným a ověřeným vstupem; SDS je nemá znovu skládat ze čtvrthodinových CSV.
- Sdílení je již ve zdroji rozděleno přesně po dvojicích EANd → EANo. Denní, měsíční a roční agregace proto mohou zachovat tuto dvojici jako primární klíč, aniž by znovu rekonstruovaly vztahy z jiného souboru.
- U výroby/odběru je nutné zachovat oba sloupce `IN` a `OUT` pro každý EAN. Jejich význam se nesmí při první agregaci sloučit ani odvozovat jen podle znaménka; případné pojmenování výsledných veličin musí vycházet z ověřené definice EDC.
- Pro agregace používat přesnou celočíselnou jednotku (mikro-kWh) nebo ekvivalentní desetinnou aritmetiku. Nezaokrouhlovat průběžné součty na zobrazovací přesnost.
- V každém výstupu zachovat datum/období, EAN a typ veličiny; u sdílení oba EANy. Nulové hodnoty a chybějící hodnoty se nesmějí zaměnit.
- Ověření nových agregací musí porovnat součty s hodinovými vstupy po každém období a zvlášť ošetřit 23hodinový a 25hodinový den při změně času.

### Konkrétní cílové agregace

1. `daily` – součet každého EAN a každého typu IN/OUT za kalendářní den; sdílení po každé dvojici EANd → EANo za den.
2. `monthly` – stejná klíčová struktura za kalendářní měsíc.
3. `yearly` – stejná klíčová struktura za kalendářní rok.
4. Všechny tři úrovně budou odvozeny z hodinových dat a zveřejněny jako trvalé soubory SDS; stránky je budou pouze číst.

Zatím jde o ověřenou specifikaci výstupů, nikoli o tvrzení, že tyto agregace již existují nebo jsou nasazené.

## 10. Dodatečně ověřený export hlavního Apps Scriptu – Code-opraveny.txt

Dne 24. 12. 2026 byl načten soubor `GPT-data/Code-opraveny.txt`, který uživatel označil jako kód stažený z Google Apps Scriptu. Jde o úplný textový soubor o 3 129 řádcích (přibližně 113 kB). Jeho vlastní hlavička uvádí poslední úpravu ve webové verzi V80 a datum 18. 12. 2026. SHA souboru v repozitáři při kontrole: `76ad221561e06bf59282a64284115fe1c688fc31`.

Soubor obsahuje hlavní importní funkci `zpracovatUpload()` a hodinové funkce `vytvoritASynchronizovatHodinovaEDC_()` a `vytvoritHodinovyEDCObsah_()`. Tím je doloženo, že tato konkrétní kopie hlavního importního skriptu hodinovou EDC vrstvu obsahuje. Hlavička souboru výslovně označuje V80 jako poslední verzi webu, ve které byl skript upraven; nejde o verzi samotné Apps Script služby.

### Ověřený tok v tomto souboru

1. Skript načte a rozpozná dávku CSV z Upload.
2. Vybere aktuální soubory podle typu a období, porovná je s DATA_WEB a připraví plán nových souborů, aktualizací a souborů beze změny.
3. Zapíše nebo aktualizuje původní soubory v Google Drive DATA_WEB a ověří jejich obsah.
4. Synchronizuje dotčené roky a manifest na GitHub; až poté pokračuje hodinová vrstva.
5. Funkce `vytvoritASynchronizovatHodinovaEDC_()` zpracuje EDC výrobu a sdílení z položek plánu. Zdrojový blob načte z cílového souboru v Drive, ověří jeho Git blob SHA proti již publikovanému původnímu CSV a připraví hodinový soubor.
6. Hodinové soubory publikuje do `DATA_WEB/HOURLY/{rok}/` jedním Git commitem pro připravenou dávku a ověří SHA výsledných souborů i původních zdrojů.
7. Teprve po úspěšném ověření obou vrstev se pokračuje k odstranění vybraných vstupů z Upload. Při chybě hodinové vrstvy vstupy zůstávají zachovány pro opakování.

### Co skript zatím nedělá

- Nevytváří denní, měsíční a roční EDC agregace SDS.
- Nevytváří samostatné předpočítané souhrny sdílení podle EANd → EANo.
- Nezapisuje centrální agregace pro spotřebitelské stránky; jeho hodinový výstup je zatím konec datového zpracování.
- Hodinové CSV publikuje přímo na GitHub, nikoli do Google Drive.

### Hranice jistoty

Tato kopie je uživatelem označena jako stažená z Apps Scriptu a její obsah i hlavička jsou ověřeny. Nelze však pouze z textového souboru nezávisle ověřit, že jeho obsah přesně odpovídá aktuálně nasazené produkční verzi v editoru Apps Script. Dřívější historický záznam z 18. 12. uváděl jinou délku upraveného V80 souboru (3 553 řádků); rozdíl je nutné vyřešit porovnáním s aktuálním Code.gs před jakoukoli náhradou produkčního skriptu. Do té doby tento soubor používáme jako nejlepší dostupný podklad, nikoli jako nezávisle potvrzený deployment.

## 11. Aktuální kontrola archivu a klientského součtování

Při nové kontrole stromu DATA_WEB dne 24. 12. 2026 bylo v `DATA_WEB/HOURLY/2026/` nalezeno:
- 12 souborů `edc_vyroba_2026-MM.csv` (leden–prosinec);
- 11 souborů `edc_sdileni_2026-MM.csv` (únor–prosinec); lednový hodinový soubor sdílení v této složce chybí;
- 12 souborů `spot_2026-MM.csv` (leden–prosinec).

V `DATA_WEB/2026/data_edc/` jsou původní zdrojové soubory EDC a archivní sestavy. Aktuální strom obsahuje zdrojové čtvrthodinové soubory pojmenované také jako `Export-dat-...`; nelze proto při budoucím zpětném doplnění spoléhat pouze na starší pevný vzor názvu souboru. Je třeba vycházet z obsahu a metadat manifestu a ověřit konkrétní měsíční pokrytí.

Současný `assets/js/enerkom-data-core.js` stále stahuje hodinové sdílení pro vybraný měsíc a v prohlížeči sčítá jednotlivé sloupce relací. Součet započítává pouze hodnoty větší než nula; prázdné a explicitně nulové buňky nerozlišuje a případné záporné hodnoty by nezapočítal. Před přesunem tohoto výpočtu do SDS je proto nutné definovat zacházení s chybějícími hodnotami a ověřit, zda se záporné hodnoty mohou ve zdrojových datech legitimně objevit. Současný klientský výpočet není náhradou centrální agregace.

### Doporučené pořadí další implementace

1. Zachovat stávající upload a hodinový převod jako první dvě fáze.
2. Navázat na jejich ověřený hodinový výstup centrálním SDS agregátorem; pro každé změněné EDC období přepočítat pouze dotčený měsíc a jeho denní/měsíční/roční souhrny.
3. Pro první naplnění archivu provést řízený backfill již existujících hodinových CSV; chybějící leden sdílení označit jako chybějící zdroj, nikoli jako nulovou spotřebu.
4. Vytvořit ověřovací protokol: počet hodin, počet relací/EAN, součty před a po agregaci, zachování prázdných hodnot a zvláštní kontrola přechodů času.
5. Teprve po porovnání výsledků přesměrovat Ekonomiku, Členy, Alokace a Index na připravené soubory SDS. Původní klientské načítání odstranit až po ověření shody.

Tento oddíl doplňuje a v otázce zdrojového kódu nahrazuje starší poznámky, že převodní kód nebyl v repozitáři dohledán. Stále však nerozhoduje o tom, zda je tato přesná kopie totožná s aktuálně nasazeným Apps Scriptem.
\n\n## Dodatek V94 – aktuální stav\n\nPůvodní auditní nálezy o chybějících měsíčních a vztahových agregacích byly následnou implementací SDS vyřešeny. V repozitáři jsou měsíční soubory 2026-01 až 2026-12. Původní části tohoto dokumentu zůstávají zachovány jako historický záznam tehdejšího průzkumu; při rozhodování o současném datovém toku se používá V94 dokumentace SDS.\n