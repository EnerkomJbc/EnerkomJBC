# Audit Apps Script – Enerkom – Historie sdílení

**Stav auditu: uzavřen jako funkční historický nástroj · 2. 1. 2027**  
**Projekt Google Apps Script:** `Enerkom – Historie sdílení`  
**Repozitář:** `EnerkomJbc/EnerkomJBC`, větev `main`

## 1. Účel projektu

Projekt obsahuje hlavní provozní skript pro Úklid dat a související zpracování importů a samostatný ručně spouštěný nástroj pro historický přepočet SDS. Nejde o dva konkurenční způsoby běžného výpočtu:

- **Běžný provoz:** webová aplikace Apps Script „Enerkom sestava“ obsluhuje akce Úklidu dat. Po úspěšném EDC uploadu navazuje hodinové zpracování a aktualizace příslušného měsíce SDS.
- **Historický přepočet:** funkce `SDS_prepoctitHistoriiNaGitHubu()` slouží k cílenému přepočtu již uložených historických měsíců. Je to údržbový nástroj, nikoli pravidelná provozní cesta.

## 2. Hlavní provozní skript

Předaný a porovnaný zdrojový soubor je `GPT-data/Code-opraveny.txt`. Obsahuje hlavní zpracování Uploadu, MARFY/EDC, synchronizaci GitHubu, hodinovou konverzi EDC, aktualizaci SDS, Příběhu a obsluhu serverových požadavků.

Živý web používá nasazení **Enerkom sestava**, verze **24** (stav ověřený 2. 1. 2027), na URL:

`https://script.google.com/macros/s/AKfycbyIYLMvyK1SsOxZG3jmvXJmIgoOzsoEjQoIjyZ5ykkOBfId1EDJkDOnwC91IONx8lPx/exec`

V aktuálním `index.html` jsou doložena volání:

- `action=process` – spuštění zpracování Uploadu;
- `action=progress` – průběžný stav zpracování;
- `action=report` – poslední protokol.

To je aktivní webová provozní vazba. Historické routy `action=list` a `action=get` v `doGet()` zůstávají ve skriptu, ale aktuální Index je pro přehled historie CSV nahradil přímým čtením manifestu a souborů z GitHub Pages. Zatím není doloženo, zda tyto staré routy používá jiný klient; proto se nemažou bez kontroly všech volajících.

## 3. Historický přepočet SDS

Druhý zdrojový soubor v projektu, označený `SD Historie`, obsahuje:

- `SDS_prepoctitHistoriiNaGitHubu()` – hlavní ručně spouštěná funkce;
- `sdsParseRelationPeriods_()` – pomocná funkce pro platnosti relací.

Používá knihovnu `SDS` a funkce:

- `SDS.SDS_buildMonthly()`;
- `SDS.SDS_validateMonthly()`.

Pomocné funkce pro GitHub API a kontrolní součty jsou přítomny v hlavním skriptu:

- `githubApiDavka_()`;
- `githubBlobShaDavka_()`;
- `sdsSha256_()`.

### Vstupy

Historický přepočet čte z GitHubu:

1. hodinové EDC CSV;
2. měsíční cenový snapshot;
3. případně měsíční EDC sestavu, pokud je dostupná – z ní přebírá platnosti relací.

Při absenci měsíční sestavy používá zdokumentovaný celoměsíční fallback. Kontroluje návaznost relací v hodinových datech a cenovém snapshotu.

### Výstup a zápis

Výstup zapisuje výhradně do:

`DATA_WEB/SDS/{rok}/{rrrr-mm}.json`

Původní EDC exporty ani hodinová CSV neupravuje. Vytváří GitHub blob/tree/commit a aktualizuje větev `main` bez force push. Po commitu výstup znovu ověřuje. Pokud se žádný měsíční výstup nezměnil, nový commit nevytváří.

### Vztah k běžnému SDS

Historický přepočet používá stejnou knihovnu a stejné měsíční SDS schéma jako běžný provoz. Nevytváří paralelní sklad, druhou produktovou verzi SDS ani alternativní výpočet pro stránky. Jeho účelem je zpětně dopočítat nebo obnovit vybrané historické výstupy.

## 4. Struktura měsíčního JSON

Jeden soubor odpovídá jednomu kalendářnímu měsíci. Základní větve a jejich význam:

| Pole / větev | Význam |
|---|---|
| `schemaVersion` | Technické označení schématu pro validaci a kompatibilitu; nejde o produktovou verzi SDS. |
| `period` | Identifikace období, ke kterému se měsíční soubor vztahuje. |
| `status` | Stav zpracování / úplnosti výstupu. |
| `source` | Informace o zdrojových datech použitých při sestavení. |
| `coverage` | Pokrytí a úplnost zdrojových hodnot. |
| `monthly` | Měsíční agregace sdílení a relací EANd → EANo. |
| `daily` | Denní agregace sdílení a relací EANd → EANo. |
| `edc` | Samostatné fyzické hodnoty výroby EANd, dodávky ven, spotřeby EANo a odběru zvenku. Sdílení se sem neduplikuje. |
| `economy` | Připravené ekonomické hodnoty relací podle cenového snapshotu, pokud jsou součástí výstupu. |

Zásadní datové pravidlo: `0` je platná naměřená nula; `null` znamená chybějící nebo nedoloženou hodnotu. Detailní vnořená pole se řídí aktuálním výstupem knihovny SDS a její README; tento audit nevymýšlí další názvy polí, které nebyly ověřeny v konkrétním JSON.

## 5. Knihovna, nastavení a provozní ověření

- Knihovna: identifikátor `SDS`, vybraná verze **8** v obou projektech `Enerkom SDS` a `Enerkom – Historie sdílení`.
- Script Properties: `GITHUB_TOKEN` je přítomen; jeho hodnota se nikam nekopíruje.
- Spouštěče projektu: žádné.
- Nasazení „Enerkom sestava“: webová aplikace, verze **24**.
- Další položka nasazení „SDS Historie“: verze **24**; typ nebyl při auditu potvrzen a není důvod jej domýšlet.
- Historický přepočet byl úspěšně dokončen třikrát: 1. 1. 2027 ve 21:39:01, 21:52:44 a 22:06:34. Poslední běh trval přibližně 133 sekund.

## 6. Závěr auditu

Projekt je ponechán. Jeho dvě role jsou odlišné a účelné: běžná obsluha webového Uploadu a ruční historická údržba SDS. Není důvod odstraňovat historickou funkci kvůli velikosti kódu.

Otevřeným bodem zůstává pouze ověření, zda nějaký další klient používá staré routy `list/get`. Dokud nejsou prověřeni všichni klienti, routy se nemažou. Tento bod neblokuje uzavření funkčního auditu projektu.

## 7. Pravidlo pro další úpravy

Dne 2. 1. 2027 byla publikována knihovna SDS verze **8** a tato verze byla vybrána v obou projektech `Enerkom SDS` a `Enerkom – Historie sdílení`. Testy `SDS_testRunAll()` proběhly s výsledkem **17/17 PASS**. Následný běh `SDS_prepoctitHistoriiNaGitHubu()` v projektu Historie sdílení byl dokončen úspěšně; protokol uvedl, že všechny dostupné měsíce odpovídají aktuálním zdrojům a žádný měsíc nebyl změněn. Tato auditní aktualizace nemění funkčnost, datový tok ani schéma SDS.
