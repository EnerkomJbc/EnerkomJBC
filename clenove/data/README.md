# Datová vrstva kartotéky

Tento adresář obsahuje aktuální datové JSON soubory používané stránkou `clenove.html`.

## Aktuální import

Poslední evidovaný import ze zdroje `GPT-data/seznam.cz.xlsx` obsahuje:

- 33 členů,
- 36 odběrných EANo,
- 10 výrobních EANd,
- 38 fyzických energetických míst,
- 142 historických/evidenčních vazeb,
- 0 nepřiřazených výrobních EANd,
- 0 měřicích míst (zatím bez importovaných záznamů).

Souhrn je v `../import/import-summary.json`. Import vytváří `clenove.json`, `energeticka-mista.json`, `merici-mista.json`, `eany.json` a `historie-vazeb.json`.

## Zdroj a pravidla

- Import provádí `.github/workflows/kartoteka-inspect.yml`.
- Členové vznikají pouze z tabulky odběrných EANo. Výrobní EANd se přiřazují k existujícím členům; jeden výrobní zdroj může být sdílen více členy.
- Datový model je popsán v `../struktura.json`; obecný popis mapování v `../import/excel-mapping.json`. Konkrétní sloupce a párovací logika jsou určeny importním workflow.
- Po změně zdrojového Excelu nebo jeho struktury je nutné ověřit sloupce, přiřazení, duplicity a úplnost importu.
- Přihlašovací údaje, hesla, tokeny a jiné tajné hodnoty se nikdy neimportují ani neukládají do veřejného repozitáře.
- Skutečné dokumenty a soukromé fotografie patří pouze do neveřejného úložiště. Dokumentová část aplikace zatím není aktivní.
