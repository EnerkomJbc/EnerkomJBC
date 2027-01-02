# SDS – implementace a předání (stav V94)

> Uzavřený implementační checkpoint. Pro aktuální architekturu platí `PRINCIPY-WEBU-A-DAT-SDS.md` a `DATA_WEB/SDS/README.md`.

## Aktuální stav

- SDS je jedna zpětně kompatibilní společná datová struktura.
- Zdrojový projekt knihovny je `Enerkom SDS` v Google Apps Script; identifikátor knihovny je `SDS`.
- Poslední potvrzená publikovaná verze knihovny je **6** (potvrzeno 1. 1. 2027).
- Doložený spotřebitel knihovny: `Enerkom – Historie sdílení`, kde byla při posledním potvrzení vybrána verze **6**. Samotný seznam ostatních Apps Script projektů nedokládá jejich použití knihovny.
- Nahrání EDC přes Úklid dat navazuje na hodinové zpracování a aktualizaci SDS.
- Měsíční soubory jsou verzované v `DATA_WEB/SDS/YYYY/YYYY-MM.json`.
- Původní EDC exporty a hodinová CSV zůstávají zachovány.
- SDS a SPOT jsou nezávislé služby.

## Datový význam a kompatibilita

- `monthly` a `daily` zachovávají agregace sdílení podle EAN a relací EANd → EANo.
- `edc` odděluje výrobu EANd, dodávku ven, spotřebu EANo a odběr zvenku.
- `economy` obsahuje připravené ekonomické hodnoty relací podle měsíčního cenového snapshotu.
- Naměřená nula je `0`; chybějící nebo nedoložená hodnota je `null`.
- Výroba a sdílení mohou mít rozdílné koncové datum.
- Struktura je zpětně kompatibilní a rozšiřitelná; nevytváří se paralelní SDS V2.

## Správa verzí Google Apps Script

Při změně knihovny upravit zdrojový projekt `Enerkom SDS`, spustit `SDS_testRunAll()`, publikovat novou číslovanou verzi a přepnout knihovnu `SDS` ve všech spotřebitelských projektech. Pokud se mění webová aplikace Apps Script, její nasazení se aktualizuje samostatně přes **Nasadit → Spravovat nasazení → Upravit → Nová verze**.

Nezaměňovat:
- publikovanou verzi knihovny SDS;
- vybranou verzi knihovny v jednotlivém spotřebitelském projektu;
- verzi nasazení webové aplikace Apps Script;
- verzi webu ENERKOM;
- JSON `schemaVersion`.

Verze nasazení webové aplikace nebyla v tomto checkpointu živě ověřena. Verze knihovny 6 je poslední doložený stav, nikoli automatické potvrzení aktuální konfigurace.

## Pravidla dalšího vývoje

1. Před úpravou stránky zjistit, zda požadovaná data již poskytuje SDS a kterou větev používají ostatní moduly.
2. Společné agregace připravovat centrálně, ne opakovaně v prohlížeči.
3. Zachovat hodinová data tam, kde je vyžaduje OPT nebo specializovaná hodinová analýza.
4. Po změně zdroje nebo schématu ověřit validační pravidla, kontrolní součty, pokrytí období a všechny spotřebitele.
5. Aktualizovat nápovědy, centrální architekturu, SDS README a Topologii.
6. Při opravě historického měsíce obnovit také všechny navazující výstupy.

## Související zdroje

- `DATA_WEB/SDS/README.md` – aktuální popis datového skladu.
- `PRINCIPY-WEBU-A-DAT-SDS.md` – architektura, Google Apps Script a pravidla datových toků.
- `docs/archiv/SDS-AUDIT-DATOVYCH-ZDROJU.md` – historický audit zdrojů.
