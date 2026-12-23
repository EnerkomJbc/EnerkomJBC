# SDS – audit současných datových zdrojů a agregací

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
- jasně dohledatelný a verzovaný centrální proces, který tyto EDC výstupy generuje a aktualizuje.

## 4. Důsledek pro návrh SDS

1. Zachovat původní čtvrthodinové soubory EDC a SPOT jako zdrojovou/rekonstrukční vrstvu.
2. Zachovat stávající hodinové EDC a SPOT výstupy; nepočítat je znovu při každém zobrazení.
3. Doplnit centrální agregace pro den, měsíc a rok podle skutečných potřeb modulů.
4. Pro ekonomiku připravit měsíční agregaci sdílení po dvojicích EANd → EANo; report pak pouze spojí tuto agregaci s cenovými pravidly.
5. Pro členskou analýzu připravit agregace po EAN a období, aby se nemusela znovu procházet celá široká tabulka.
6. V každém výstupu evidovat zdroj, období, granularitu, verzi schématu, stav uzavření a identifikaci běhu zpracování.
7. Nové nebo opravené zdroje mají vyvolat cílené přepočítání dotčeného období a jeho odvozených agregací. Uzavřené a nezměněné období se znovu nezpracovává.

## 5. Neuzavřená otázka – proces generování EDC HOURLY

V prohlédnutém repozitáři je vidět zdrojový EDC export i výsledné hodinové soubory, ale nebyl nalezen verzovaný skript, který převod z čtvrthodinových EDC exportů na hodinové soubory provádí. Před implementací nové centrální pipeline je nutné dohledat skutečný existující importní proces (např. Apps Script nebo jiný externí běh) a rozhodnout, zda jej rozšířit, nebo řízeně nahradit. Nesmí vzniknout druhý paralelní proces, který vytváří jiné výsledky.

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
