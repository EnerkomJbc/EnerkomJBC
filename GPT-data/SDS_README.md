# ENERKOM – Společná datová služba (SDS)

Technická dokumentace knihovny a integračního toku SDS. **Aktuální stav: V94 – knihovna je zapojena do uploadovacího toku a měsíční výstupy jsou v GitHubu.**

## Soubory

- `SDS_Library.gs` – výpočetní knihovna bez přímého přístupu k Drive nebo GitHubu.
- `SDS_Tests.gs` – syntetické testy; vstupní funkce je `SDS_testRunAll()`.
- `Code-opraveny.txt` – předávací kopie uploadovacího skriptu s integrační funkcí SDS.

## Zapojení

Knihovna se v uploadovacím Apps Script projektu používá pod identifikátorem **SDS**. Integrační API:

- `SDS.SDS_buildMonthly(input)`
- `SDS.SDS_validateMonthly(result)`

Při změně knihovny je nutné ověřit publikovanou verzi a návaznost uploadovacího projektu. GitHub commit sám o sobě nepublikuje knihovnu Apps Scriptu.

## Datový model

Měsíční výstupy se ukládají do `DATA_WEB/SDS/YYYY/YYYY-MM.json`.

- `monthly` a `daily`: sdílení a relace EANd → EANo.
- `edc`: výroba EANd, dodávka ven EANd, spotřeba EANo a odběr zvenku EANo.
- `economy`: oddělené připravené ekonomické údaje, pokud jsou součástí konkrétního výstupu.

Sdílení se neduplikuje do větve `edc`. Naměřená nula je `0`; chybějící hodnota je `null`.

## Kompatibilita

SDS je jedna zpětně kompatibilní struktura. Nové větve, pole a funkce lze doplňovat aditivně pro budoucí moduly. Stávající pole se nemažou ani nemění jejich význam. Starší spotřebitelé musí bezpečně fungovat, i když nové položky nečtou. Každé rozšíření vyžaduje validaci a aktualizaci nápověd a Topologie.

## Provozní pravidla

Původní EDC exporty a hodinová CSV zůstávají zachovány. Upload EDC navazuje na hodinové zpracování a aktualizaci SDS. Historické opravy obnovují dotčený měsíc a všechny závislé výstupy. SDS a SPOT jsou nezávislé služby.
