# SDS – rozpracováno

**Stav k 31. 12. 2026 – pracovní předávací bod pro další pokračování**

## Kde jsme skončili

V repozitáři jsou uloženy a znovu načtením z GitHubu ověřeny tyto tři soubory:

- `GPT-data/SDS_Library.gs` – výpočetní knihovna SDS.
- `GPT-data/SDS_Tests.gs` – sada 12 syntetických testů; obsahuje funkci `SDS_testRunAll()`.
- `GPT-data/SDS_README.md` – stručný popis zapojení a datového modelu.

Hlavní integrační skript `GPT-data/Code-opraveny.txt` už obsahuje volání:

- `SDS.SDS_buildMonthly(input)`
- `SDS.SDS_validateMonthly(result)`

Používaný identifikátor knihovny v Apps Scriptu je tedy **`SDS`**.

## Co zatím hotové není

- Nová verze knihovny nebyla publikována ani připojena v Google Apps Scriptu.
- Spuštění a výsledek 12 syntetických testů zatím nejsou ověřeny.
- Nebyl spuštěn integrační běh ani zpětné sestavení historických měsíčních JSON SDS.
- Nebyly měněny existující hodinové EDC CSV, měsíční SDS JSON ani Ekonomika-reporty.
- Samotné nahrání souborů do GitHubu neznamená nasazení knihovny do Apps Scriptu.

## Schválené schéma

Každý měsíc bude mít vlastní soubor `DATA_WEB/SDS/YYYY/YYYY-MM.json`.

- Stávající větve `monthly` a `daily` zůstávají určeny pro sdílení EANd → EANo.
- Přidává se samostatná větev `edc` pro výrobu EANd, dodávku ven EANd, spotřebu EANo a odběr zvenku EANo.
- Sdílení se nesmí kopírovat do nové větve `edc`.
- Výroba a sdílení mohou mít rozdílná koncová data, protože pocházejí ze samostatných EDC souborů. Tento rozdíl sám o sobě není chyba ani důvod k zastavení.
- ENERKOM dále pracuje s hodinovými daty; původní 15minutové EDC exporty se zachovávají jako zdroj.

## Přesný další postup

1. Otevřít Apps Script projekt knihovny SDS a ověřit, že obsahuje aktuální `SDS_Library.gs`.
2. Publikovat novou verzi knihovny a ověřit její připojení v uploadovacím projektu pod identifikátorem `SDS`.
3. Spustit `SDS_testRunAll()` a zaznamenat skutečný výsledek všech 12 testů.
4. Teprve po úspěšných testech spustit integrační zpracování podle `Code-opraveny.txt`.
5. Řízeně sestavit historické měsíční výstupy SDS a ověřit je proti zdrojovým hodinovým souborům.
6. Zachovat původní hodinová CSV i Ekonomika-reporty. Rozdíly a historické nesrovnalosti řešit následně v kontrolních auditech; nepředbíhat je při samotném zprovoznění.

## Ověřené odkazy

- [SDS_Library.gs](https://github.com/EnerkomJbc/EnerkomJBC/blob/main/GPT-data/SDS_Library.gs)
- [SDS_Tests.gs](https://github.com/EnerkomJbc/EnerkomJBC/blob/main/GPT-data/SDS_Tests.gs)
- [SDS_README.md](https://github.com/EnerkomJbc/EnerkomJBC/blob/main/GPT-data/SDS_README.md)
- [Code-opraveny.txt](https://github.com/EnerkomJbc/EnerkomJBC/blob/main/GPT-data/Code-opraveny.txt)

**Pravidlo pro pokračování:** navázat přímo od publikace a ověření knihovny v Apps Scriptu. Nezačínat znovu návrhem architektury a neprovádět žádné vedlejší úpravy.
