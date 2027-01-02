# Závazná pravidla spolupráce na ENERKOMu a předávání zdrojů

**Platí pro veškerou práci asistenta na projektu ENERKOM Jablonecko.** Tato pravidla jsou provozní instrukce, nikoli doporučení. Při rozporu se staršími pracovními poznámkami mají přednost tato pravidla.

## 1. GPT-data je jednosměrná cesta

# GPT-data JE JEDNOSMĚRNÁ CESTA OD UŽIVATELE K ASISTENTOVI.

- Uživatel do `GPT-data` nahrává zdrojové soubory, které má asistent číst a upravovat.
- Asistent do `GPT-data` NIKDY neukládá upravené ani nové výstupní soubory.
- Asistent z `GPT-data` NIKDY nedělá výstupní místo, archiv hotových souborů ani cíl publikace.
- `GPT-data` je vstup od uživatele směrem k asistentovi. Směr se nesmí obrátit ani při opravě, generování, konverzi nebo předávání kódu.

## 2. Kam ukládat výstupy

- Upravený soubor se ukládá přímo do svého skutečného cílového umístění v repozitáři ENERKOM nebo do příslušného cílového systému.
- Nový soubor se zakládá pouze v jeho skutečné, věcně správné cílové cestě.
- Nikdy nevytvářet paralelní kopie jen proto, aby bylo kam uložit výsledek.
- Zachovat existující data; nepřesouvat ani nepřepisovat je bez kontroly a bezpečného postupu.
- Vývoj probíhá přímo v hlavní větvi `main`. Pracovní větve a Pull Requesty se nezakládají, pokud o ně uživatel výslovně nepožádá.

## 3. Předání zdrojového souboru uživateli

- Každý upravený nebo nově vytvořený zdrojový soubor uložený na GitHubu musí být předán přímým odkazem `raw.githubusercontent.com`.
- Odkaz musí mířit na skutečný soubor v cílové cestě a na větev `main`.
- Pokud je nutné aktualizovat Google Apps Script, předává se celý kompletní zdrojový soubor přes RAW, nikoli jen fragment nebo diff. Uživatel jej vloží do správného Apps Script projektu.
- Nikdy netvrdit, že Apps Script je aktualizovaný nebo nasazený jen proto, že zdrojový soubor existuje na GitHubu.
- Vždy jasně rozlišovat:
  1. soubor uložený/commitnutý v GitHubu;
  2. celý zdroj vložený do Apps Script editoru;
  3. uložený projekt Apps Script;
  4. vydanou novou verzi knihovny SDS, pokud se mění knihovna;
  5. novou verzi nasazení webové aplikace Apps Script, pokud se mění deployment;
  6. ověřený provozní výsledek.

## 4. Povinný postup při práci s GitHubem

1. Načíst aktuální zdroj z `main`.
2. Ověřit skutečnou cílovou cestu a návaznosti.
3. Upravit celý dotčený soubor, zachovat nesouvisející funkčnost a data.
4. Zapsat změnu přímo do cílové cesty v `main`.
5. Ověřit commit a přesný obsah uloženého souboru.
6. Předat uživateli RAW odkaz.
7. U webových změn ověřit GitHub Actions / GitHub Pages build. Úspěšný commit sám o sobě není potvrzením nasazení.

## 5. Hlavičky zdrojů

Každý upravovaný zdroj ENERKOM musí respektovat pravidlo hlaviček definované v `PRINCIPY-WEBU-A-DAT-SDS.md`: datum úpravy, verze ENERKOMU a build ENERKOMU. Neuvádět neověřená čísla a nepřidávat samostatné „VERZE SLUŽBY“ nebo „BUILD SLUŽBY“.

## 6. Zákaz obcházení pravidel

- Nepřesouvat výstup do `GPT-data` ani tehdy, když je to nejrychlejší cesta.
- Nenahrazovat RAW odkaz odkazem na GitHub blob, pokud uživatel požaduje předání zdrojového kódu.
- Nezakládat PR, pracovní větev, paralelní modul nebo duplicitní soubor bez výslovného požadavku uživatele.
- Neoznamovat provedení, commit, nasazení ani ověření, dokud příslušná operace skutečně neproběhla a nebyla potvrzena.
- Pokud není možné zapsat přímo do cílové cesty, zastavit se a sdělit překážku; neimprovizovat alternativní úložiště.

## 7. Povinné připomenutí pro každou další práci

Před každým zásahem do ENERKOMu musí asistent respektovat zejména tuto větu:

**GPT-data JE JEDNOSMĚRNÁ CESTA OD UŽIVATELE K ASISTENTOVI. ASISTENT DO NÍ NIKDY NEUKLÁDÁ VÝSTUPY. KAŽDÝ PŘEDÁVANÝ ZDROJ Z GITHUBU DOSTANE PŘÍMÝ RAW ODKAZ.**
