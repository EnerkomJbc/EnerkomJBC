# ENERKOM – Společná datová služba (SDS)

Zdrojové soubory výpočetní knihovny SDS a jejích syntetických testů.

## Soubory
- `SDS_Library.gs` – čistá výpočetní knihovna bez přímého přístupu k Drive nebo GitHubu.
- `SDS_Tests.gs` – 12 syntetických testů.
- `Code-opraveny.txt` v nadřazené složce `GPT-data` – aktuální uploadovací skript včetně integrační funkce SDS.

## Zapojení
Knihovna se připojuje do uploadovacího Apps Script projektu pod identifikátorem **SDS**. Integrační kód v `Code-opraveny.txt` volá:
- `SDS.SDS_buildMonthly(input)`
- `SDS.SDS_validateMonthly(result)`

Testy se spouštějí funkcí `SDS_testRunAll()` v projektu knihovny.

## Datový model
Původní větve `monthly` a `daily` zůstávají agregací sdílení. Samostatná větev `edc` obsahuje výrobu EANd, dodávku ven EANd, spotřebu EANo a odběr zvenku EANo. Pokrytí výroby a sdílení se eviduje odděleně; rozdílné koncové datum zdrojových souborů není samo o sobě chybou.

## Stav
Zdrojové soubory jsou uloženy v GitHub repozitáři. Samotné publikování do Google Apps Script knihovny a připojení nové verze knihovny je samostatný krok v Apps Scriptu; GitHub commit jej automaticky neprovede. Produkční zpětné sestavení historických SDS se spouští odděleně a nesmí přepisovat hodinová zdrojová CSV ani Ekonomika-reporty.
