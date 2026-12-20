# Datová vrstva kartotéky

Tento adresář je vyhrazen pro datové exporty a importní mezivýsledky kartotéky.

- Struktura a mapování jsou veřejná konfigurace v `../struktura.json` a `../import/excel-mapping.json`.
- Skutečné záznamy členů, adresy, identifikátory a EANy budou při provizorním provozu vedeny odděleně od konfigurace.
- Přístupové údaje se sem nikdy neukládají v čitelné podobě; jejich hodnoty patří do neveřejného správce tajemství.
- Dokumenty a soukromé fotografie patří do neveřejného úložiště.
- Před naplněním daty je nutné dokončit ověření mapování aktuálního Excelu a určit cílový způsob publikace.
