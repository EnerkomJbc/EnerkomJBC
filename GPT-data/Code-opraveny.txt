// ENERKOM Jablonecko – Apps Script: import dat, hodinová vrstva EDC a aktuální statistiky příběhu
/**
 * ENERKOM Jablonecko – ÚKLID DAT / Apps Script
 * DATUM ÚPRAVY: 1. 1. 2027
 * VERZE ENERKOMU: V93
 * BUILD ENERKOMU: 3406
 * Pravidlo Upload: vstupní CSV se odstraní až po zápisu do DATA_WEB,
 * úspěšné synchronizaci s GitHubem a ověření zveřejněných dat. Neznámé,
 * chybné, nevybrané a neúspěšně synchronizované soubory zůstávají v Upload.
 * MARFY přehled se rozpoznává podle hlavičky a datových řádků, ne názvu.
 * Jeden aktuální soubor se udržuje pro typ + skupinu + kalendářní měsíc.
 * EDC SESTAVA se rozděluje podle měsíce DatumOd; DatumDo se ignoruje.
 * Datum v názvu vstupního EDC exportu slouží pouze k identifikaci staženého snapshotu.
 * Starší měsíční revize se odstraňují až po ověření jejich odstranění z GitHubu.
 * Čas posledního úspěšného nahrání nebo potvrzení aktuálnosti se ukládá do popisu souboru a manifestu.
 * Po ověřené synchronizaci původního EDC CSV vzniká hodinový soubor přímo na GitHubu v DATA_WEB/HOURLY/YYYY/.
 * Hodinové soubory se neukládají na Google Drive a nejsou součástí manifestu pěti hlavních typů exportů.
 * Určeno jako úplná náhrada kódu stávajícího projektu Apps Script.
 */


const HISTORY_FOLDER_ID = '1yDAzfD0Xh6ppwJbAcoM9Pc9zd0bTE2n5';

// Vstupní složka Upload
const UPLOAD_FOLDER_ID = '1bmIHJqHICixT0-ld_wnFuSypfT9y6zjn';

// Cílová struktura Data_web (ID kořene je stabilní; podsložky se obnovují podle názvu)
const DATA_WEB_FOLDER_ID = '1j3jPpY23dT3tJ9o3R2pLWt8AdLmBKddO';
const DATA_WEB_2026_FOLDER_ID = '1D9D9x-0pBNE1XqE1pJL3I2BWoHQgWalI';
const DATA_MARFY_2026_FOLDER_ID = '1lZy_O5GdmOQ04r9LiW1wWGNTVaUQ7rwp';
const DATA_EDC_2026_FOLDER_ID = '1_I56IsHcTWzVEFXiJ3BH1HKyy6gh0KJF';


// ======================================================
// ROZPOZNÁVÁNÍ SOUBORŮ MARFY
// ======================================================

// Historická provozní CSV
const FILE_NAME_PATTERN =
  /^prehled_sdileni_skupiny_(sk-[A-Za-z0-9_-]+)_za_obdobi_(\d{2}-\d{2}-\d{4})_(\d{2}-\d{2}-\d{4})(?:\s*\(\d+\))?(?:\.csv)?$/i;

// Měsíční konfigurační CSV
const CONFIG_FILE_NAME_PATTERN =
  /^sestava_skupiny_sdileni_(sk-[A-Za-z0-9_-]+)_(\d{4})-(\d{2})(?:\s*\(\d+\))?(?:\.csv)?$/i;


// Kontrola povoleného názvu
function isAllowedCsvFile(name) {
  return FILE_NAME_PATTERN.test(name) ||
         CONFIG_FILE_NAME_PATTERN.test(name);
}


// ======================================================
// PRŮBĚŽNÝ STAV ÚKLIDU – čte jej web aplikace přes action=progress
// Ukládáme jen krátký stav a poslední události do Script Properties.
// ======================================================

const CLEANUP_PROGRESS_PROPERTY_ = 'ENERKOM_CLEANUP_PROGRESS';
const CLEANUP_REPORT_PROPERTY_ = 'ENERKOM_CLEANUP_LAST_REPORT';

function ulozitPrubehUklidu_(status, message, event) {
  const properties = PropertiesService.getScriptProperties();
  let state = {};
  try {
    state = JSON.parse(properties.getProperty(CLEANUP_PROGRESS_PROPERTY_) || '{}');
  } catch (e) {
    state = {};
  }
  state.status = status || state.status || 'running';
  state.message = message || state.message || 'Zpracování probíhá…';
  state.updated = new Date().toISOString();
  if (!Array.isArray(state.events)) state.events = [];
  if (event) {
    state.events.push({ time: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'HH:mm:ss'), text: String(event).slice(0, 160) });
    state.events = state.events.slice(-15);
  }
  properties.setProperty(CLEANUP_PROGRESS_PROPERTY_, JSON.stringify(state));
  if (event) Logger.log('[ÚKLID] ' + event);
  return state;
}


function ulozitReportUklidu_(result) {
  const state = nacistPrubehUklidu_();
  const lines = [
    'ENERKOM – REPORT POSLEDNÍHO ÚKLIDU DAT',
    'Datum a čas: ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd.MM.yyyy HH:mm:ss'),
    'Výsledek: ' + (result && result.ok ? 'DOKONČENO' : 'CHYBA'),
    '',
    result && result.message ? result.message : 'Bez souhrnné zprávy.',
    '',
    'Zpracováno CSV: ' + ((result && result.processed) ?? 0),
    'Nově vloženo: ' + ((result && result.newFiles) ?? 0),
    'Aktualizováno: ' + ((result && result.updatedFiles) ?? 0),
    'Přejmenováno: ' + ((result && result.renamedFiles) ?? 0),
    'Beze změny: ' + ((result && result.unchangedFiles) ?? 0),
    'Odstraněno z Upload po ověření GitHubu: ' + ((result && result.removed) ?? 0),
    'Ponecháno v Upload: ' + ((result && result.retained) ?? 0),
    'Odstraněné měsíční duplicity: ' + ((result && result.deduplicated) ?? 0)
  ];
  if (result && result.error) lines.push('', 'CHYBA:', result.error);
  ['removedFiles','retainedFiles'].forEach(key => {
    if (result && Array.isArray(result[key]) && result[key].length) {
      lines.push('', key === 'removedFiles' ? 'ODSTRANĚNO Z UPLOAD:' : 'PONECHÁNO V UPLOAD:');
      result[key].forEach(name => lines.push('  ' + name));
    }
  });
  if (result && Array.isArray(result.files) && result.files.length) {
    lines.push('', 'PODROBNOSTI SOUBORŮ:');
    result.files.forEach(file => lines.push(
      (file.action || 'ZPRACOVÁNO') + ' | ' + (file.type || 'CSV') + ' | ' +
      (file.period || 'období nezjištěno') + ' | ' + (file.name || '')
    ));
  }
  if (Array.isArray(state.events) && state.events.length) {
    lines.push('', 'PRŮBĚŽNÝ PROTOKOL:');
    state.events.forEach(event => lines.push((event.time ? event.time + '  ' : '') + event.text));
  }
  let reportText = lines.join('\n');
  // Script Properties mají limit velikosti jedné hodnoty; zachováme začátek i závěrečný protokol.
  if (reportText.length > 8000) reportText = reportText.slice(0, 7600) + '\n\n[Report byl zkrácen kvůli limitu úložiště.]\n';
  PropertiesService.getScriptProperties().setProperty(CLEANUP_REPORT_PROPERTY_, JSON.stringify({
    updated: new Date().toISOString(),
    reportText: reportText
  }));
}

function nacistPrubehUklidu_() {
  const raw = PropertiesService.getScriptProperties().getProperty(CLEANUP_PROGRESS_PROPERTY_);
  if (!raw) return { status: 'idle', message: 'Zatím nebylo spuštěno žádné zpracování.', events: [] };
  try {
    return JSON.parse(raw);
  } catch (e) {
    return { status: 'unknown', message: 'Stav zpracování se nepodařilo načíst.', events: [] };
  }
}

// ======================================================
// HLAVNÍ VSTUP PRO WEBOVOU SESTAVU
// ======================================================

function doGet(e) {
  const params = e && e.parameter ? e.parameter : {};
  const action = params.action || '';
  const callback = params.callback || '';
  const callbackValid = /^[a-zA-Z_$][0-9a-zA-Z_$]*$/.test(callback);

  // Dávkové zpracování vrací JSONP, aby výsledek šel zobrazit přímo
  // v aplikaci ENERKOM bez iframe a bez otevírání nového okna.
  // Přístup k webové aplikaci musí zůstat omezený na oprávněný účet.
  if (action === 'process') {
    if (!callbackValid) {
      return ContentService
        .createTextOutput('Invalid callback')
        .setMimeType(ContentService.MimeType.TEXT);
    }

    let result;
    PropertiesService.getScriptProperties().deleteProperty(CLEANUP_PROGRESS_PROPERTY_);
    ulozitPrubehUklidu_('running', 'Zahajuji zpracování dávky…', 'Spuštění úklidu dat.');
    try {
      result = zpracovatUpload();
      if (!result || typeof result !== 'object') {
        result = {
          ok: true,
          message: 'Dávka byla dokončena.',
          processed: 0,
          changed: 0,
          removed: 0
        };
      }
      ulozitPrubehUklidu_('done', 'Zpracování a synchronizace byly dokončeny.', 'Dávka úspěšně dokončena.');
      result.events = nacistPrubehUklidu_().events || [];
    } catch (err) {
      const errorText = err && err.message ? err.message : String(err);
      ulozitPrubehUklidu_('error', 'Zpracování skončilo chybou.', 'CHYBA: ' + errorText);
      result = {
        ok: false,
        message: 'Zpracování nebylo dokončeno. Soubory, které nebyly bezpečně zpracovány, zůstaly ve složce Upload.',
        error: errorText,
        processed: 0,
        removed: 0,
        events: nacistPrubehUklidu_().events || []
      };
    }

    ulozitReportUklidu_(result);
    return vytvorJsonpOdpoved_(callback, result);
  }

  if (action === 'report') {
    if (!callbackValid) {
      return ContentService.createTextOutput('Invalid callback')
        .setMimeType(ContentService.MimeType.TEXT);
    }
    let report = null;
    try {
      report = JSON.parse(PropertiesService.getScriptProperties().getProperty(CLEANUP_REPORT_PROPERTY_) || 'null');
    } catch (e) {}
    return vytvorJsonpOdpoved_(callback, report
      ? { status: 'OK', updated: report.updated, reportText: report.reportText }
      : { status: 'EMPTY' });
  }

  if (action === 'progress') {
    if (!callbackValid) {
      return ContentService.createTextOutput('Invalid callback')
        .setMimeType(ContentService.MimeType.TEXT);
    }
    return vytvorJsonpOdpoved_(callback, nacistPrubehUklidu_());
  }

  if (!callbackValid) {
    return ContentService
      .createTextOutput('Invalid callback')
      .setMimeType(ContentService.MimeType.TEXT);
  }

  let result;

  try {
    const folder = DriveApp.getFolderById(HISTORY_FOLDER_ID);

    if (action === 'list') {
      result = listHistoryFiles(folder);
    } else if (action === 'get') {
      result = getHistoryFile(folder, params.id);
    } else {
      result = {
        ok: false,
        error: 'Neznámá operace.'
      };
    }
  } catch (err) {
    result = {
      ok: false,
      error: 'Chyba Google Disku: ' + err.message
    };
  }

  return vytvorJsonpOdpoved_(callback, result);
}


function vytvorJsonpOdpoved_(callback, result) {
  const json = JSON.stringify(result)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');

  return ContentService
    .createTextOutput(callback + '(' + json + ');')
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}// ======================================================
// VÝPIS POVOLENÝCH CSV V HISTORICKÉ SLOŽCE
// ======================================================

function listHistoryFiles(folder) {
  const files = [];
  const iterator = folder.getFiles();

  while (iterator.hasNext()) {
    const file = iterator.next();
    const name = file.getName();

    if (!isAllowedCsvFile(name)) continue;

    files.push({
      id: file.getId(),
      name: name
    });
  }

  files.sort((a, b) => a.name.localeCompare(b.name, 'cs'));

  return {
    ok: true,
    files: files
  };
}


// ======================================================
// NAČTENÍ KONKRÉTNÍHO CSV PODLE ID
// ======================================================

function getHistoryFile(folder, fileId) {
  if (!fileId) {
    return {
      ok: false,
      error: 'Chybí ID souboru.'
    };
  }

  const iterator = folder.getFiles();
  let selectedFile = null;

  while (iterator.hasNext()) {
    const file = iterator.next();

    if (file.getId() === fileId) {
      selectedFile = file;
      break;
    }
  }

  if (!selectedFile || !isAllowedCsvFile(selectedFile.getName())) {
    return {
      ok: false,
      error: 'Soubor nebyl nalezen v povolené složce.'
    };
  }

  try {
    const content = selectedFile.getBlob().getDataAsString('UTF-8');

    return {
      ok: true,
      name: selectedFile.getName(),
      content: content
    };

  } catch (err) {
    return {
      ok: false,
      error: 'Soubor se nepodařilo přečíst: ' + err.message
    };
  }
}


// ======================================================
// TEST: OVĚŘENÍ NALEZENÍ A ČTENÍ KONFIGURAČNÍHO CSV
// ======================================================// ======================================================
// DIAGNOSTIKA UPLOAD
// Pouze čtení – nic nepřesouvá, nemaže ani neupravuje
// ======================================================

function diagnostikaUpload() {
  const folder = DriveApp.getFolderById(UPLOAD_FOLDER_ID);
  const files = folder.getFiles();

  Logger.log('====================================');
  Logger.log('DIAGNOSTIKA SLOŽKY UPLOAD');
  Logger.log('SLOŽKA: ' + folder.getName());
  Logger.log('====================================');

  let total = 0;

  while (files.hasNext()) {
    const file = files.next();
    const name = file.getName();

    if (!name.toLowerCase().endsWith('.csv')) continue;

    total++;

    Logger.log('');
    Logger.log('------------------------------------');
    Logger.log('SOUBOR: ' + name);
    Logger.log('ID: ' + file.getId());
    Logger.log('VELIKOST: ' + file.getSize() + ' B');

    try {
      let content = file.getBlob().getDataAsString('UTF-8');

      // Odstranění případné značky UTF-8 BOM
      content = content.replace(/^\uFEFF/, '');

      const firstLine = content.split(/\r?\n/)[0];

      if (!firstLine || !firstLine.trim()) {
        Logger.log('CHYBA: První řádek je prázdný.');
        continue;
      }

      const bestDelimiter = zjistiOddelovacCSV_(firstLine);

      const delimiterName =
        bestDelimiter === ';' ? 'středník' :
        bestDelimiter === ',' ? 'čárka' : 'tabulátor';

      const header = Utilities.parseCsv(
        firstLine,
        bestDelimiter
      )[0];

      Logger.log('ODDĚLOVAČ: ' + delimiterName);
      Logger.log('POČET SLOUPCŮ: ' + header.length);
      Logger.log('HLAVIČKA:');

      header.forEach(function(column, index) {
        Logger.log((index + 1) + '. ' + column);
      });

      Logger.log('VÝSLEDEK: OK');

    } catch (err) {
      Logger.log('CHYBA ČTENÍ: ' + err.message);
    }
  }

  Logger.log('');
  Logger.log('====================================');
  Logger.log('CELKEM CSV SOUBORŮ: ' + total);
  Logger.log('DIAGNOSTIKA DOKONČENA');
  Logger.log('====================================');
}


// ======================================================
// ÚKLID DAT – KONTROLNÍ REŽIM
// Pouze čtení a kontrola. Žádné změny na Google Disku.
// ======================================================

function uklidDat() {
  const expected = {
    MARFY_PREHLED: 1,
    MARFY_SESTAVA: 1,
    EDC_VYROBA: 1,
    EDC_SDILENI: 2,
    EDC_SESTAVA: 1
  };

  const found = {
    MARFY_PREHLED: 0,
    MARFY_SESTAVA: 0,
    EDC_VYROBA: 0,
    EDC_SDILENI: 0,
    EDC_SESTAVA: 0
  };

  const targets = {
    MARFY_PREHLED: DATA_MARFY_2026_FOLDER_ID,
    MARFY_SESTAVA: DATA_MARFY_2026_FOLDER_ID,
    EDC_VYROBA: DATA_EDC_2026_FOLDER_ID,
    EDC_SDILENI: DATA_EDC_2026_FOLDER_ID,
    EDC_SESTAVA: DATA_EDC_2026_FOLDER_ID
  };

  Logger.log('====================================');
  Logger.log('ÚKLID DAT – KONTROLNÍ REŽIM');
  Logger.log('====================================');

  // 1. Kontrola cílových složek
  Logger.log('');
  Logger.log('KONTROLA CÍLOVÝCH SLOŽEK');

  const folders = [
    { id: DATA_WEB_FOLDER_ID, name: 'Data_web' },
    { id: DATA_WEB_2026_FOLDER_ID, name: '2026' },
    { id: DATA_MARFY_2026_FOLDER_ID, name: 'data_marfy' },
    { id: DATA_EDC_2026_FOLDER_ID, name: 'data_edc' }
  ];

  let foldersOK = true;

  folders.forEach(function(item) {
    try {
      const folder = DriveApp.getFolderById(item.id);

      Logger.log(
        (folder.getName() === item.name ? 'OK' : 'VAROVÁNÍ') +
        ' – ' + item.name +
        ' / skutečný název: ' + folder.getName()
      );

      if (folder.getName() !== item.name) {
        foldersOK = false;
      }

    } catch (err) {
      Logger.log(
        'CHYBA SLOŽKY: ' + item.name + ' – ' + err.message
      );
      foldersOK = false;
    }
  });

  // 2. Načtení souborů z Upload
  Logger.log('');
  Logger.log('ANALÝZA SOUBORŮ UPLOAD');

  const upload = DriveApp.getFolderById(UPLOAD_FOLDER_ID);
  const files = upload.getFiles();

  let total = 0;
  let unknown = 0;
  let errors = 0;

  while (files.hasNext()) {
    const file = files.next();
    const name = file.getName();

    if (!name.toLowerCase().endsWith('.csv')) continue;

    total++;

    try {
      let content = file.getBlob().getDataAsString('UTF-8');
      content = content.replace(/^\uFEFF/, '');

      const firstLine = content.split(/\r?\n/)[0];

      if (!firstLine || !firstLine.trim()) {
        Logger.log('CHYBA – prázdná hlavička: ' + name);
        errors++;
        continue;
      }

      const delimiter = zjistiOddelovacCSV_(firstLine);
      // Pro rozpoznání podle obsahu potřebujeme celou tabulku,
      // nejen hlavičku. MARFY přehled ověřuje i datumové hodnoty v řádcích.
      const rows = Utilities.parseCsv(content, delimiter);
      const header = rows[0] || [];

      const type = urciTypCSV_(name, header, rows);

      if (!type) {
        Logger.log('NEROZPOZNÁNO: ' + name);
        unknown++;
        continue;
      }

      found[type]++;

      const target = DriveApp.getFolderById(targets[type]);

      Logger.log('------------------------------');
      Logger.log('SOUBOR: ' + name);
      Logger.log('TYP: ' + type);
      Logger.log('ID: ' + file.getId());
      Logger.log('VELIKOST: ' + file.getSize() + ' B');
      Logger.log('SLOUPCE: ' + header.length);
      Logger.log('CÍLOVÁ SLOŽKA: ' + target.getName());
      Logger.log('VÝSLEDEK: OK');

    } catch (err) {
      Logger.log('CHYBA: ' + name + ' – ' + err.message);
      errors++;
    }
  }

  // 3. Souhrn
  Logger.log('');
  Logger.log('====================================');
  Logger.log('SOUHRN ROZPOZNANÝCH SOUBORŮ');
  Logger.log('====================================');

  let allExpected = true;

  Object.keys(expected).forEach(function(type) {
    Logger.log(
      type + ': ' + found[type] +
      ' / očekáváno: ' + expected[type]
    );

    if (found[type] < expected[type]) {
      allExpected = false;
    }
  });

  Logger.log('CELKEM CSV: ' + total);
  Logger.log('NEZNÁMÉ SOUBORY: ' + unknown);
  Logger.log('CHYBY: ' + errors);

  const success =
    total >= 6 &&
    allExpected &&
    unknown === 0 &&
    errors === 0 &&
    foldersOK;

  Logger.log('');
  Logger.log('====================================');
  Logger.log(
    success
      ? 'KONTROLA DOKONČENA – VŠE PŘIPRAVENO'
      : 'KONTROLA DOKONČENA – NUTNÁ KONTROLA'
  );
  Logger.log('====================================');
  Logger.log('REŽIM: POUZE ČTENÍ');
  Logger.log('ŽÁDNÉ SOUBORY NEBYLY ZMĚNĚNY.');
}


// ======================================================
// URČENÍ TYPU CSV PODLE NÁZVU A HLAVIČKY
// ======================================================

function urciTypCSV_(name, header, rows) {
  const normalizedHeader = (header || []).map(function(value) {
    return String(value || '').trim().toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ');
  });

  // EDC SESTAVA: export aktuálního nastavení skupiny z EDC.
  // DatumOd/DatumDo popisují platnost vazeb, nikoli datum stažení exportu.
  // Snapshot identifikujeme podle data v názvu souboru a jeho struktury.
  const edcHeaderIndex = {};
  normalizedHeader.forEach(function(value, index) { edcHeaderIndex[value] = index; });
  const edcRequired = ['idskupinysdileni','operace','eano','datumod','datumdo','eand1','alokacniklic1'];
  const isEdcSestavaHeader = edcRequired.every(function(key) {
    return Object.prototype.hasOwnProperty.call(edcHeaderIndex, key);
  });
  if (isEdcSestavaHeader && Array.isArray(rows) && rows.length > 1) {
    const dataRows = rows.slice(1).filter(function(row) {
      return row && row.some(function(value) { return String(value || '').trim() !== ''; });
    });
    const isDate = function(value) {
      return /^(?:[0-9]{1,2}\.[0-9]{1,2}\.[0-9]{4}|[0-9]{4}-[0-9]{2}-[0-9]{2})$/.test(String(value || '').trim());
    };
    const validRows = dataRows.length > 0 && dataRows.every(function(row) {
      if (!/^[0-9]{18}$/.test(String(row[edcHeaderIndex.eano] || '').trim())) return false;
      // DatumOd určuje měsíc zařazení. DatumDo se záměrně neověřuje ani nepoužívá.
      if (!isDate(row[edcHeaderIndex.datumod])) return false;
      let hasSource = false;
      for (let i = 1; i <= 5; i++) {
        const eanIndex = edcHeaderIndex['eand' + i];
        const keyIndex = edcHeaderIndex['alokacniklic' + i];
        if (eanIndex === undefined) continue;
        const ean = String(row[eanIndex] || '').trim();
        const key = keyIndex === undefined ? '' : String(row[keyIndex] || '').trim();
        if (!ean) continue;
        if (!/^[0-9]{18}$/.test(ean) || !/^[+-]?[0-9]+(?:[,.][0-9]+)?$/.test(key)) return false;
        hasSource = true;
      }
      return hasSource;
    });
    if (validRows) return 'EDC_SESTAVA';
  }

  // MARFY PŘEHLED rozpoznáváme podle struktury CSV, nikoli názvu souboru.
  // Export má datum začátku v prvním a datum konce ve třetím sloupci.
  // Současně ověříme skutečné datumové hodnoty v datových řádcích.
  const marfyDateHeader = normalizedHeader.length >= 3 &&
    /datum\s*od/.test(normalizedHeader[0]) &&
    /datum\s*do/.test(normalizedHeader[2]);
  const isDateValue = function(value) {
    const text = String(value || '').trim();
    return /^(?:\d{1,2}[.]\d{1,2}[.]\d{4}|\d{4}-\d{2}-\d{2})$/.test(text);
  };
  const hasMarfyDateRows = Array.isArray(rows) && rows.slice(1).some(function(row) {
    return row && isDateValue(row[0]) && isDateValue(row[2]);
  });
  if (marfyDateHeader && hasMarfyDateRows) {
    return 'MARFY_PREHLED';
  }

  // Původní pojmenování zůstává podpůrnou cestou pro starší diagnostiky.
  if (FILE_NAME_PATTERN.test(name)) return 'MARFY_PREHLED';
  if (CONFIG_FILE_NAME_PATTERN.test(name)) return 'MARFY_SESTAVA';

  // EDC SDÍLENÍ:
  // Každý datový sloupec představuje jedno propojení EANd-EANo.
  // Počet propojení se může měnit podle sestavy skupiny.
  if (
    header.length >= 4 &&
    header[0] === 'Datum' &&
    header[1] === 'Cas od' &&
    header[2] === 'Cas do' &&
    header.slice(3).every(function(value) {
      return /^\d{18}-\d{18}$/.test(value);
    })
  ) {
    return 'EDC_SDILENI';
  }

  // EDC VÝROBA:
  // Každý EAN má dvojici sloupců IN/OUT.
  if (
    header.length >= 5 &&
    (header.length - 3) % 2 === 0 &&
    header[0] === 'Datum' &&
    header[1] === 'Cas od' &&
    header[2] === 'Cas do'
  ) {
    let platne = true;

    for (let i = 3; i < header.length; i += 2) {
      const vstup = header[i].match(
        /^IN-(\d{18})-([DO])$/
      );

      const vystup = header[i + 1].match(
        /^OUT-(\d{18})-([DO])$/
      );

      if (
        !vstup ||
        !vystup ||
        vstup[1] !== vystup[1] ||
        vstup[2] !== vystup[2]
      ) {
        platne = false;
        break;
      }
    }

    if (platne) {
      return 'EDC_VYROBA';
    }
  }

  return null;
}


// ======================================================
// ZJIŠTĚNÍ ODDĚLOVAČE CSV
// ======================================================

function zjistiOddelovacCSV_(line) {
  const delimiters = [';', ',', '\t'];
  let best = ';';
  let bestCount = -1;

  delimiters.forEach(function(delimiter) {
    let count = 0;
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === delimiter && !inQuotes) {
        count++;
      }
    }

    if (count > bestCount) {
      bestCount = count;
      best = delimiter;
    }
  });

  return best;
}


// ======================================================
// DIAGNOSTIKA DÁVKY UPLOAD – POUZE ČTENÍ
// Žádné změny na Google Disku.
// ======================================================
function diagnostikaDavkyUpload() {
  const upload = DriveApp.getFolderById(UPLOAD_FOLDER_ID);
  const files = upload.getFiles();

  let pocetCSV = 0;
  let rozpoznane = 0;
  let nerozpoznane = 0;
  let chyby = 0;

  Logger.log('====================================');
  Logger.log('DIAGNOSTIKA DÁVKY – UPLOAD');
  Logger.log('====================================');

  while (files.hasNext()) {
    const soubor = files.next();
    const nazev = soubor.getName();

    // Jiné soubory než CSV ignorujeme.
    if (!/\.csv$/i.test(nazev)) {
      continue;
    }

    pocetCSV++;

    try {
      const blob = soubor.getBlob();
      const obsah = blob.getDataAsString('UTF-8').replace(/^\uFEFF/, '');
      const radky = obsah.split(/\r?\n/).filter(r => r.trim() !== '');

      if (radky.length < 2) {
        throw new Error('Soubor neobsahuje datové řádky.');
      }

      const oddelovac = zjistiOddelovacCSV_(radky[0]);
      const data = Utilities.parseCsv(obsah, oddelovac);

      const hlavicka = data[0];
      const typ = urciTypCSV_(nazev, hlavicka, data);

      const hash = Utilities.computeDigest(
        Utilities.DigestAlgorithm.SHA_256,
        blob.getBytes()
      ).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');

      const vytvoreno = Utilities.formatDate(
        soubor.getDateCreated(),
        Session.getScriptTimeZone(),
        'yyyy-MM-dd HH:mm:ss'
      );

      const obdobi = urciObdobiDavky_(typ, nazev, data);

      Logger.log('------------------------------------');
      Logger.log('SOUBOR: ' + nazev);
      Logger.log('TYP: ' + (typ || 'NEROZPOZNÁNO'));
      Logger.log('OBDOBÍ: ' + obdobi);
      Logger.log('VYTVOŘENO: ' + vytvoreno);
      Logger.log('ŘÁDKY: ' + (data.length - 1));
      Logger.log('SLOUPCE: ' + hlavicka.length);
      Logger.log('SHA-256: ' + hash);

      if (typ) {
        rozpoznane++;
        Logger.log('STAV: PŘIPRAVENO K DALŠÍ KONTROLE');
      } else {
        nerozpoznane++;
        Logger.log('STAV: NEROZPOZNANÝ SOUBOR – PONECHAT V UPLOAD');
      }

    } catch (e) {
      chyby++;
      Logger.log('------------------------------------');
      Logger.log('SOUBOR: ' + nazev);
      Logger.log('CHYBA: ' + e.message);
      Logger.log('STAV: PONECHAT V UPLOAD');
    }
  }

  Logger.log('====================================');
  Logger.log('SOUHRN');
  Logger.log('CSV CELKEM: ' + pocetCSV);
  Logger.log('ROZPOZNANÉ: ' + rozpoznane);
  Logger.log('NEROZPOZNANÉ: ' + nerozpoznane);
  Logger.log('CHYBY: ' + chyby);

  if (pocetCSV === 0) {
    Logger.log('NENÍ CO ZPRACOVAT');
  }

  Logger.log('====================================');
}


function urciObdobiDavky_(typ, nazev, data) {
  // EDC SESTAVA: období určuje výhradně DatumOd v jednotlivých řádcích.
  // DatumDo se záměrně ignoruje. Každý měsíční výřez má vlastní soubor.
  if (typ === 'EDC_SESTAVA') {
    const index = (data[0] || []).map(function(v) {
      return String(v || '').trim().toLowerCase();
    }).indexOf('datumod');
    if (index < 0) return 'NEZJIŠTĚNO';
    const months = {};
    (data || []).slice(1).forEach(function(row) {
      const m = String(row[index] || '').trim().match(/^(?:(\d{1,2})\.(\d{1,2})\.(\d{4})|(\d{4})-(\d{2})-(\d{2}))$/);
      if (!m) return;
      const year = m[3] ? m[3] : m[4];
      const month = m[2] ? m[2] : m[5];
      months[year + '-' + String(Number(month)).padStart(2, '0')] = true;
    });
    const keys = Object.keys(months).sort();
    if (keys.length !== 1) return keys.length ? 'VÍCE OBDOBÍ' : 'NEZJIŠTĚNO';
    return keys[0].slice(5, 7) + '/' + keys[0].slice(0, 4);
  }

  // MARFY sestava má období uvedené v názvu souboru.
  if (typ === 'MARFY_SESTAVA') {
    const shoda = nazev.match(/_(\d{4})-(\d{2})(?:\s*\(\d+\))?\.csv$/i);
    return shoda ? shoda[2] + '/' + shoda[1] : 'NEZJIŠTĚNO';
  }

  let minimum = null;
  let maximum = null;

  function pridejDatum(hodnota) {
    const text = String(hodnota || '').trim();
    let shoda;

    if ((shoda = text.match(/^(\d{2})[.-](\d{2})[.-](\d{4})$/))) {
      var datum = new Date(+shoda[3], +shoda[2] - 1, +shoda[1]);
    } else if ((shoda = text.match(/^(\d{4})-(\d{2})-(\d{2})$/))) {
      var datum = new Date(+shoda[1], +shoda[2] - 1, +shoda[3]);
    } else {
      return;
    }

    if (isNaN(datum.getTime())) return;

    if (!minimum || datum < minimum) minimum = datum;
    if (!maximum || datum > maximum) maximum = datum;
  }

  // EDC má datum v prvním sloupci.
  if (typ === 'EDC_VYROBA' || typ === 'EDC_SDILENI') {
    for (let i = 1; i < data.length; i++) {
      pridejDatum(data[i][0]);
    }
  } else if (typ === 'MARFY_PREHLED') {
    // MARFY má Datum od v prvním a Datum do ve třetím sloupci.
    // Období proto určujeme z obsahu, nikoli z názvu exportu.
    for (let i = 1; i < data.length; i++) {
      pridejDatum(data[i][0]);
      pridejDatum(data[i][2]);
    }
  } else {
    // U ostatních formátů prohledáme datové buňky.
    for (let i = 1; i < data.length; i++) {
      for (let j = 0; j < data[i].length; j++) {
        pridejDatum(data[i][j]);
      }
    }
  }

  if (!minimum || !maximum) return 'NEZJIŠTĚNO';

  const format = d => Utilities.formatDate(
    d,
    Session.getScriptTimeZone(),
    'dd.MM.yyyy'
  );

  return format(minimum) + ' až ' + format(maximum);
}


// Pro MARFY přehled vytvoří kanonický název podle skutečných dat v CSV.
// Původní soubor v Upload se nemění; cílový soubor v DATA_WEB dostane
// rozsah odpovídající obsahu až v rámci bezpečné dávky a synchronizace.
function nazevPodleSkutecnehoObdobiDavky_(typ, nazev, rows) {
  if (typ !== 'MARFY_PREHLED') return nazev;

  const skupina = String(nazev).match(
    /^prehled_sdileni_skupiny_(sk-[A-Za-z0-9_-]+)_za_obdobi_/i
  );
  // Tato instalace ENERKOM zpracovává skupinu EnerkomJBC_01.
  // U přejmenovaného vstupu skupinu nelze odvodit z názvu; používáme
  // proto pevnou identitu této datové sestavy, nikoli jméno uploadu.
  const groupId = skupina ? skupina[1] : 'sk-EnerkomJBC_01';

  let minimum = null;
  let maximum = null;

  function parseDatum(hodnota) {
    const text = String(hodnota || '').trim();
    const match = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    if (!match) return null;
    const date = new Date(+match[3], +match[2] - 1, +match[1]);
    return isNaN(date.getTime()) ? null : date;
  }

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i] || [];
    const from = parseDatum(row[0]); // MARFY: Datum od
    const to = parseDatum(row[2]);   // MARFY: Datum do
    if (from && (!minimum || from < minimum)) minimum = from;
    if (to && (!maximum || to > maximum)) maximum = to;
  }

  if (!minimum || !maximum) {
    throw new Error('Nelze bezpečně vytvořit název podle skutečného období CSV: ' + nazev);
  }

  const format = date => Utilities.formatDate(
    date, Session.getScriptTimeZone(), 'dd-MM-yyyy'
  );
  const canonical = 'prehled_sdileni_skupiny_' + groupId +
    '_za_obdobi_' + format(minimum) + '_' + format(maximum) + '.csv';

  return canonical;
}



function porovnatUploadSDataWeb() {
  const upload = DriveApp.getFolderById(UPLOAD_FOLDER_ID);
  const slozky = {
    MARFY_PREHLED: DriveApp.getFolderById(DATA_MARFY_2026_FOLDER_ID),
    MARFY_SESTAVA: DriveApp.getFolderById(DATA_MARFY_2026_FOLDER_ID),
    EDC_VYROBA: DriveApp.getFolderById(DATA_EDC_2026_FOLDER_ID),
    EDC_SDILENI: DriveApp.getFolderById(DATA_EDC_2026_FOLDER_ID),
    EDC_SESTAVA: DriveApp.getFolderById(DATA_EDC_2026_FOLDER_ID)
  };

  const souboryUpload = upload.getFiles();

  Logger.log('====================================');
  Logger.log('POROVNÁNÍ UPLOAD S DATA_WEB');
  Logger.log('POUZE KONTROLA – BEZ ZÁPISU');
  Logger.log('====================================');

  let pocet = 0;

  while (souboryUpload.hasNext()) {
    const novy = souboryUpload.next();
    const nazev = novy.getName();

    if (!/\.csv$/i.test(nazev)) continue;

    pocet++;

    try {
      const novyBlob = novy.getBlob();
      const novyObsah = novyBlob.getDataAsString('UTF-8').replace(/^\uFEFF/, '');
      const novyData = Utilities.parseCsv(
        novyObsah,
        zjistiOddelovacCSV_(novyObsah.split(/\r?\n/)[0])
      );

      const typ = urciTypCSV_(nazev, novyData[0], novyData);

      if (!typ || !slozky[typ]) {
        Logger.log('NEZNÁMÝ TYP: ' + nazev);
        continue;
      }

      const obdobi = urciObdobiDavky_(typ, nazev, novyData);
      const identita = mesicKlicDavky_(obdobi, typ);
      const novyHash = hashSouborDavky_(novyBlob);
      const cilovaSlozka = slozky[typ];
      const existujici = cilovaSlozka.getFiles();

      const shody = [];

      while (existujici.hasNext()) {
        const stary = existujici.next();

        if (!/\.csv$/i.test(stary.getName())) continue;

        try {
          const staryBlob = stary.getBlob();
          const staryObsah = staryBlob.getDataAsString('UTF-8').replace(/^\uFEFF/, '');
          const staryRadky = staryObsah.split(/\r?\n/).filter(r => r.trim() !== '');

          if (staryRadky.length < 2) continue;

          const staryData = Utilities.parseCsv(
            staryObsah,
            zjistiOddelovacCSV_(staryRadky[0])
          );

          const staryTyp = urciTypCSV_(stary.getName(), staryData[0], staryData);

          if (staryTyp !== typ) continue;

          const stareObdobi = urciObdobiDavky_(
            staryTyp,
            stary.getName(),
            staryData
          );

          if (mesicKlicDavky_(stareObdobi, staryTyp) === identita) {
            shody.push({
              soubor: stary,
              hash: hashSouborDavky_(staryBlob),
              vytvoreno: stary.getDateCreated()
            });
          }
        } catch (e) {
          Logger.log('NELZE PROVĚŘIT EXISTUJÍCÍ SOUBOR: ' +
            stary.getName() + ' – ' + e.message);
        }
      }

      Logger.log('------------------------------------');
      Logger.log('NOVÝ SOUBOR: ' + nazev);
      Logger.log('TYP: ' + typ);
      Logger.log('OBDOBÍ: ' + obdobi);

      if (shody.length === 0) {
        Logger.log('VÝSLEDEK: NOVÝ SOUBOR – V DATA_WEB ZATÍM NENÍ');
      } else if (shody.length > 1) {
        Logger.log('VÝSLEDEK: VÍCE EXISTUJÍCÍCH SOUBORŮ – NUTNÁ KONTROLA');
        shody.forEach(s => Logger.log('  EXISTUJE: ' + s.soubor.getName()));
      } else {
        const stary = shody[0];

        Logger.log('EXISTUJE: ' + stary.soubor.getName());

        if (novyHash === stary.hash) {
          Logger.log('VÝSLEDEK: OBSAH JE STEJNÝ – NENÍ TŘEBA AKTUALIZOVAT');
        } else if (novy.getDateCreated().getTime() >
                   stary.vytvoreno.getTime()) {
          Logger.log('VÝSLEDEK: NOVĚJŠÍ EXPORT – NAVRHNOUT AKTUALIZACI');
        } else if (novy.getDateCreated().getTime() <
                   stary.vytvoreno.getTime()) {
          Logger.log('VÝSLEDEK: UPLOAD JE STARŠÍ – NEPŘEPISOVAT');
        } else {
          Logger.log('VÝSLEDEK: STEJNÝ ČAS VYTVOŘENÍ – NUTNÁ KONTROLA');
        }

        Logger.log('ČAS UPLOAD: ' + novy.getDateCreated());
        Logger.log('ČAS DATA_WEB: ' + stary.vytvoreno);
      }

    } catch (e) {
      Logger.log('CHYBA PŘI POROVNÁNÍ: ' + nazev + ' – ' + e.message);
    }
  }

  Logger.log('====================================');
  Logger.log('CSV V UPLOAD: ' + pocet);

  if (pocet === 0) {
    Logger.log('NENÍ CO ZPRACOVAT');
  }

  Logger.log('KONEC KONTROLY – ŽÁDNÉ SOUBORY NEBYLY ZMĚNĚNY');
  Logger.log('====================================');
}


function hashSouborDavky_(blob) {
  return Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    blob.getBytes()
  ).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}



function testAktualizaceSouboruNaKopii() {
  const nazev =
    'sestava_skupiny_sdileni_sk-EnerkomJBC_01_2026-11.csv';

  const slozka = DriveApp.getFolderById(DATA_MARFY_2026_FOLDER_ID);
  const nalezene = slozka.getFilesByName(nazev);

  if (!nalezene.hasNext()) {
    throw new Error('Původní soubor nebyl nalezen.');
  }

  const original = nalezene.next();
  const puvodniObsah = original.getBlob().getDataAsString('UTF-8');
  const puvodniId = original.getId();

  let kopie = null;

  Logger.log('TEST AKTUALIZACE – DOČASNÁ KOPIE');
  Logger.log('PŮVODNÍ SOUBOR: ' + nazev);

  try {
    kopie = original.makeCopy(
      'TEST_AKTUALIZACE_DOČASNÝ_SOUBOR.csv',
      slozka
    );

    const idKopie = kopie.getId();

    Logger.log('KOPIE VYTVOŘENA: ' + idKopie);

    const testovaciObsah =
      puvodniObsah + '\nTEST AKTUALIZACE – DOČASNÝ ŘÁDEK';

    kopie.setContent(testovaciObsah);

    const novyObsah = kopie.getBlob().getDataAsString('UTF-8');

    Logger.log('ID PO AKTUALIZACI: ' + kopie.getId());
    Logger.log('OBSAH ZMĚNĚN: ' + (novyObsah === testovaciObsah));
    Logger.log('ID ZACHOVÁNO: ' + (idKopie === kopie.getId()));
    Logger.log('ORIGINÁL NEDOTČEN: ' +
      (original.getId() === puvodniId &&
       original.getBlob().getDataAsString('UTF-8') === puvodniObsah));

  } finally {
    if (kopie) {
      kopie.setTrashed(true);
      Logger.log('DOČASNÁ KOPIE ODSTRANĚNA.');
    }
  }

  Logger.log('KONEC TESTU');
}



// ======================================================
// NOVÉ BEZPEČNÉ DÁVKOVÉ ZPRACOVÁNÍ UPLOAD
// Hlavní funkce pro budoucí tlačítko „Nahrát data na web“
// ======================================================

// Nahrazené revize, které již nemají být součástí DATA_WEB.
const ZASTARALE_REVIZE_DATA_WEB_ = [
  { folder: 'edc', name: 'edc_sdileni_sk-EnerkomJBC_01_2026-11.csv' },
  { folder: 'edc', name: 'edc_vyroba_sk-EnerkomJBC_01_2026-11.csv' },
  { folder: 'edc', name: 'edc_vyroba_sk-EnerkomJBC_01_2026-11_OLD_2026-11-26.csv' },
  { folder: 'marfy', name: 'prehled_sdileni_skupiny_sk-EnerkomJBC_01_za_obdobi_01-11-2026_18-11-2026_OLD_2026-11-18.csv' },
  { folder: 'marfy', name: 'prehled_sdileni_skupiny_sk-EnerkomJBC_01_za_obdobi_01-11-2026_21-11-2026_OLD_2026-11-21.csv' },
  { folder: 'marfy', name: 'prehled_sdileni_skupiny_sk-EnerkomJBC_01_za_obdobi_01-11-2026_23-11-2026_OLD_2026-11-23.csv' }
];

function odstranitZastaraleRevizeDrive_() {
  // Složky vyhledáme podle názvu pod stabilním kořenem DATA_WEB.
  // Pokud byla některá omylem smazána, bezpečně ji znovu vytvoříme.
  const struktura = ziskejCiloveSlozkyRoku_(2026, {});
  const folders = {
    marfy: struktura.marfy,
    edc: struktura.edc
  };
  let removed = 0;

  ZASTARALE_REVIZE_DATA_WEB_.forEach(function(item) {
    const files = folders[item.folder].getFilesByName(item.name);
    while (files.hasNext()) {
      const file = files.next();
      file.setTrashed(true);
      removed++;
      Logger.log('ODSTRANĚNA NAHRAZENÁ REVIZE DATA_WEB: ' + item.name);
    }
  });

  return removed;
}

// Jednorázová oprava manifestu po chybné konverzi období EDC.
// Znovu načte všechny CSV z existujícího DATA_WEB/2026 a opraví jejich
// metadata v manifest.json; vstupní složky Upload se nedotkne.
function opravitManifestDataWeb2026() {
  const struktura = ziskejCiloveSlozkyRoku_(2026, {});
  Logger.log('====================================');
  Logger.log('OPRAVA MANIFESTU DATA_WEB – ROK 2026');
  Logger.log('CSV V UPLOAD SE NEMĚNÍ.');
  Logger.log('====================================');
  synchronizovatRokyNaGitHubu_({ '2026': struktura }, true);
  Logger.log('OPRAVA MANIFESTU DOKONČENA.');
  Logger.log('====================================');
}



// Měsíční identita exportu: jeden soubor pro typ + skupinu + kalendářní měsíc.
 // U MARFY přehledu ignorujeme rozdílný konec průběžného exportu (1., 2., 5. den…).
 // U EDC SESTAVA je měsíc určen sloupcem DatumOd, nikoli názvem exportu.
function mesicKlicDavky_(period, type) {
  // EDC SESTAVA se eviduje po měsících podle DatumOd stejně jako ostatní data.
  const value = String(period || '').trim();
  let m = value.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (m) return m[3] + '-' + String(Number(m[2])).padStart(2, '0');
  m = value.match(/(?:^|\D)(0?[1-9]|1[0-2])\/(\d{4})(?:$|\D)/);
  if (m) return m[2] + '-' + String(Number(m[1])).padStart(2, '0');
  m = value.match(/(\d{4})-(0[1-9]|1[0-2])/);
  if (m) return m[1] + '-' + m[2];
  throw new Error('Nelze určit kalendářní měsíc období: ' + value);
}


// Rozdělí EDC_SESTAVA podle měsíce DatumOd. DatumDo se nikdy nepoužívá.
// Jeden původní export může vytvořit více samostatných měsíčních souborů.
function rozdelitEdcSestavuPoMesicich_(rows) {
  if (!Array.isArray(rows) || rows.length < 2) {
    throw new Error('EDC SESTAVA neobsahuje datové řádky.');
  }
  const header = rows[0] || [];
  const normalized = header.map(function(v) {
    return String(v || '').trim().toLowerCase();
  });
  const dateIndex = normalized.indexOf('datumod');
  if (dateIndex < 0) throw new Error('V EDC SESTAVA chybí sloupec DatumOd.');

  const groups = {};
  rows.slice(1).forEach(function(row, rowIndex) {
    if (!row || !row.some(function(v) { return String(v == null ? '' : v).trim() !== ''; })) return;
    const raw = String(row[dateIndex] || '').trim();
    let match = raw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    let year, month, day;
    if (match) {
      day = Number(match[1]); month = Number(match[2]); year = Number(match[3]);
    } else {
      match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (match) { year = Number(match[1]); month = Number(match[2]); day = Number(match[3]); }
    }
    if (!match || month < 1 || month > 12 || day < 1 || day > 31) {
      throw new Error('Neplatné DatumOd v řádku ' + (rowIndex + 2) + ': ' + raw);
    }
    const check = new Date(Date.UTC(year, month - 1, day));
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
      throw new Error('Neplatné kalendářní DatumOd v řádku ' + (rowIndex + 2) + ': ' + raw);
    }
    const key = year + '-' + String(month).padStart(2, '0');
    if (!groups[key]) groups[key] = [];
    groups[key].push(row);
  });

  return Object.keys(groups).sort().map(function(key) {
    const monthRows = [header].concat(groups[key]);
    const content = monthRows.map(function(row) {
      return row.map(function(value) {
        const cell = String(value == null ? '' : value);
        return /[;"\r\n]/.test(cell) ? '"' + cell.replace(/"/g, '""') + '"' : cell;
      }).join(';');
    }).join('\r\n') + '\r\n';
    const year = key.slice(0, 4);
    const month = key.slice(5, 7);
    return {
      monthKey: key,
      period: month + '/' + year,
      year: Number(year),
      name: 'edc_sestava_sk-EnerkomJBC_01_' + key + '.csv',
      content: content,
      rowCount: groups[key].length
    };
  });
}

function skupinaDavky_(type, name) {
  if (type === 'EDC_SESTAVA') return 'EnerkomJBC_01';
  const value = String(name || '');
  let match = null;
  if (type === 'MARFY_PREHLED') {
    match = value.match(/sk-([A-Za-z0-9_-]+?)_za_obdobi_/i);
  } else if (type === 'MARFY_SESTAVA') {
    match = value.match(/sk-([A-Za-z0-9_-]+?)_\d{4}-\d{2}/i);
  } else {
    match = value.match(/sk-([A-Za-z0-9_-]+?)_\d{4}-\d{2}/i);
  }
  return match ? match[1] : 'EnerkomJBC_01';
}

function konecObdobiDavky_(period) {
  const value = String(period || '').trim();
  const matches = value.match(/\d{1,2}\.\d{1,2}\.\d{4}/g);
  if (matches && matches.length) {
    const last = matches[matches.length - 1].match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    return new Date(+last[3], +last[2] - 1, +last[1]).getTime();
  }
  const month = value.match(/(\d{1,2})\/(\d{4})/);
  if (month) return new Date(+month[2], +month[1], 0).getTime();
  const iso = value.match(/(\d{4})-(\d{2})/);
  if (iso) return new Date(+iso[1], +iso[2], 0).getTime();
  return 0;
}

function nahranoZPopisuDavky_(description) {
  const text = String(description || '');
  const match = text.match(/ENERKOM_LAST_CONFIRMED_AT:\s*(\d{4}-\d{2}-\d{2}T[^\s]+)/) ||
    text.match(/ENERKOM_UPLOAD_AT:\s*(\d{4}-\d{2}-\d{2}T[^\s]+)/);
  return match ? match[1] : '';
}

function popisSNahranimDavky_(description, confirmedAt) {
  const lines = String(description || '').split(/\r?\n/).filter(function(line) {
    return !/^ENERKOM_(?:UPLOAD_AT|LAST_CONFIRMED_AT):/i.test(line.trim());
  });
  lines.push('ENERKOM_LAST_CONFIRMED_AT: ' + confirmedAt);
  return lines.filter(Boolean).join('\n');
}


// Najde duplicitní měsíční revize napříč DATA_WEB. Nic nemaže.
// Výstup se publikuje jedním GitHub commitem; Drive kopie se odstraní
// až po ověření, že GitHub staré cesty skutečně neobsahuje.
// Původní export EDC je archivní zdrojový soubor, který může obsahovat
// více měsíců DatumOd. Nesmí se porovnávat jako jediný měsíční soubor ani
// použít jako cíl přepsání; jeho řádky se zpracovávají do kanonických měsíčních CSV.
function jeArchivniExportEdcSestavy_(type, name) {
  return type === 'EDC_SESTAVA' &&
    /^Export-odberovych-EAN-\d{4}-\d{2}-\d{2}(?:\s*\(\d+\))?\.csv$/i.test(String(name || '').trim());
}

function zjistitMesicniDuplicityDataWeb_() {
  const root = DriveApp.getFolderById(DATA_WEB_FOLDER_ID);
  const foldersByYear = {};
  const groups = {};

  const yearFolders = root.getFolders();
  while (yearFolders.hasNext()) {
    const yearFolder = yearFolders.next();
    const yearName = yearFolder.getName();
    if (!/^\d{4}$/.test(yearName)) continue;
    const cache = {};
    const folders = ziskejCiloveSlozkyRoku_(Number(yearName), cache);
    foldersByYear[yearName] = folders;

    [
      { folder: folders.marfy },
      { folder: folders.edc }
    ].forEach(function(section) {
      const files = section.folder.getFiles();
      while (files.hasNext()) {
        const file = files.next();
        if (!/\.csv$/i.test(file.getName())) continue;
        try {
          const content = file.getBlob().getDataAsString('UTF-8').replace(/^\uFEFF/, '');
          const rows = Utilities.parseCsv(content, zjistiOddelovacCSV_(content.split(/\r?\n/)[0]));
          const type = urciTypCSV_(file.getName(), rows[0], rows);
          if (!type) continue;
          if (jeArchivniExportEdcSestavy_(type, file.getName())) {
            // Víceměsíční zdrojový export ponecháme jako archiv. Jeho
            // měsíční části se evidují samostatnými kanonickými soubory.
            rozdelitEdcSestavuPoMesicich_(rows);
            Logger.log('ARCHIVNÍ EDC EXPORT – ponecháno bez kontroly duplicit: ' + file.getName());
            continue;
          }
          const period = urciObdobiDavky_(type, file.getName(), rows);
          const monthKey = mesicKlicDavky_(period, type);
          const group = skupinaDavky_(type, file.getName());
          const key = type + '|' + group + '|' + monthKey;
          if (!groups[key]) groups[key] = [];
          groups[key].push({
            file: file,
            name: file.getName(),
            type: type,
            group: group,
            period: period,
            monthKey: monthKey,
            endDate: konecObdobiDavky_(period),
            uploadedAt: nahranoZPopisuDavky_(file.getDescription()),
            created: file.getDateCreated().getTime(),
            year: Number(yearName)
          });
        } catch (e) {
          // Nečitelný nebo nepodporovaný soubor se nikdy nemaže automaticky.
          Logger.log('DUPLICITY – PONECHÁNO BEZ ZÁSAHU: ' + file.getName() + ' – ' + e.message);
        }
      }
    });
  }

  const staleFiles = [];
  Object.keys(groups).forEach(function(key) {
    const items = groups[key];
    if (items.length < 2) return;
    items.sort(function(a, b) {
      if (a.endDate !== b.endDate) return b.endDate - a.endDate;
      const au = a.uploadedAt ? new Date(a.uploadedAt).getTime() : 0;
      const bu = b.uploadedAt ? new Date(b.uploadedAt).getTime() : 0;
      if (au !== bu) return bu - au;
      return b.created - a.created;
    });
    items.slice(1).forEach(function(item) {
      item.path = 'DATA_WEB/' + item.year + '/' +
        (item.type.indexOf('MARFY_') === 0 ? 'data_marfy' : 'data_edc') +
        '/' + item.name;
      staleFiles.push(item);
      Logger.log('NALEZENA MĚSÍČNÍ DUPLICITA: ' + key + ' | ' + item.name);
    });
  });

  return {
    foldersByYear: foldersByYear,
    staleFiles: staleFiles,
    purgedPaths: staleFiles.map(function(item) { return item.path; })
  };
}


// ======================================================
// AKTUÁLNÍ STATISTIKY PŘÍBĚHU – aktualizace po ověřeném importu
// Počty zdrojů a odběrných míst odpovídají nejnovějšímu MARFY_PREHLED.
// Celoživotní energie se počítá stejně jako KPI INDEXU ze všech tří skupin.
// ======================================================

function normalizovatTextPribehu_(value) {
  return String(value || '').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().trim();
}

function obdobiSouboruPribehu_(name) {
  const m = String(name || '').match(/za_obdobi_(\d{2})-(\d{2})-(\d{4})_(\d{2})-(\d{2})-(\d{4})/i);
  if (!m) return null;
  return {
    from: new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime(),
    to: new Date(Number(m[6]), Number(m[5]) - 1, Number(m[4])).getTime()
  };
}

function klicSkupinySouboruPribehu_(name) {
  const m = String(name || '').match(/sk-(.+?)_za_obdobi_/i);
  if (!m) return 'ostatni skupiny';
  return normalizovatTextPribehu_(m[1].replace(/\.csv$/i, '').replace(/_/g, ' ').trim());
}

function skupinaSouboruPribehu_(name) {
  const key = klicSkupinySouboruPribehu_(name);
  if (key.indexOf('enerkomjbc') !== -1 || key.indexOf('enerkom jbc') !== -1) return 'ENERKOM JBC 01';
  if (key.indexOf('janov') !== -1) return 'JANOV';
  if (key.indexOf('palackeho') !== -1) return 'PALACKÉHO';
  return '';
}

function nacistHistoriiPribehuZGitHubu_() {
  // Jediný zdroj historických dat: veřejný manifest a CSV na GitHub Pages.
  // Tato funkce záměrně nepoužívá Google Drive ani DriveApp.
  const baseUrl = 'https://enerkomjbc.github.io/EnerkomJBC/';
  const manifestUrl = baseUrl + 'DATA_WEB/manifest.json?v=' + Date.now();
  const manifestResponse = UrlFetchApp.fetch(manifestUrl, {
    muteHttpExceptions: true,
    followRedirects: true
  });
  const manifestCode = manifestResponse.getResponseCode();
  if (manifestCode < 200 || manifestCode >= 300) {
    throw new Error('Manifest historie na GitHubu se nepodařilo načíst (HTTP ' + manifestCode + ').');
  }

  let manifest;
  try {
    manifest = JSON.parse(manifestResponse.getContentText('UTF-8'));
  } catch (error) {
    throw new Error('Manifest DATA_WEB na GitHubu neobsahuje platný JSON: ' + error.message);
  }

  const sourceFiles = (Array.isArray(manifest.files) ? manifest.files : [])
    .filter(function(file) {
      return file &&
        file.type === 'marfy_prehled' &&
        file.status !== 'old' &&
        file.path &&
        file.name;
    })
    .map(function(file) {
      const period = obdobiSouboruPribehu_(file.name);
      if (!period) return null;
      const path = String(file.path);
      if (path.indexOf('DATA_WEB/') !== 0 || path.indexOf('..') !== -1) return null;
      return {
        name: String(file.name),
        path: path,
        groupKey: klicSkupinySouboruPribehu_(file.name),
        group: skupinaSouboruPribehu_(file.name),
        period: period
      };
    })
    .filter(function(file) { return !!file; });

  // Stejná logika odstranění překryvů jako removeContainedHistoryExports()
  // na INDEXU; pořadí stejného období zůstává podle manifestu.
  const valid = sourceFiles.filter(function(candidate, index) {
    return !sourceFiles.some(function(other, otherIndex) {
      if (index === otherIndex || candidate.groupKey !== other.groupKey) return false;
      const contains = other.period.from <= candidate.period.from &&
        other.period.to >= candidate.period.to;
      if (!contains) return false;
      const longer = other.period.from < candidate.period.from ||
        other.period.to > candidate.period.to;
      return longer || otherIndex < index;
    });
  });

  if (!valid.length) {
    throw new Error('V manifestu DATA_WEB na GitHubu nebyly nalezeny platné MARFY_PREHLED soubory.');
  }

  return valid;
}

function nactiHistorickeCsvPribehuZGitHubu_(item) {
  const url = 'https://enerkomjbc.github.io/EnerkomJBC/' +
    item.path + '?v=' + Date.now();
  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    followRedirects: true
  });
  const code = response.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('CSV z GitHubu se nepodařilo načíst (HTTP ' + code + '): ' + item.name);
  }

  const csv = response.getContentText('UTF-8').replace(/^\uFEFF/, '');
  const firstLine = csv.split(/\r?\n/)[0] || '';
  const rows = Utilities.parseCsv(csv, zjistiOddelovacCSV_(firstLine));
  if (!rows || rows.length < 2) {
    throw new Error('MARFY_PREHLED na GitHubu neobsahuje datové řádky: ' + item.name);
  }

  const headers = (rows[0] || []).map(function(value) {
    return String(value || '').trim();
  });
  let idxValue = headers.findIndex(function(header) {
    const normalized = header.toLowerCase();
    return normalized.indexOf('množství') !== -1 ||
      normalized.indexOf('energie') !== -1 ||
      normalized.indexOf('kwh') !== -1 ||
      normalized.indexOf('sdílené') !== -1;
  });
  if (idxValue < 0) idxValue = headers.length - 1;

  return { rows: rows, idxValue: idxValue };
}

function najitAktualniPrehledPribehu_() {
  // INDEX čte manifest a CSV výhradně z DATA_WEB na GitHub Pages.
  // Příběh používá tentýž zdroj, filtr, odstranění překryvů a způsob součtu.
  // Google Drive se pro statistiky příběhu vůbec nepoužívá.
  const valid = nacistHistoriiPribehuZGitHubu_();

  // Počty zdrojů a odběrů bereme z nejnovějšího přehledu, stejně jako
  // aktuální stav mapy na INDEXU.
  const orderedNewest = valid.slice().sort(function(a, b) {
    return b.period.to - a.period.to;
  });
  const selected = orderedNewest[0];
  const current = nactiHistorickeCsvPribehuZGitHubu_(selected);
  const headers = (current.rows[0] || []).map(function(value) {
    return String(value || '').trim();
  });
  const idxSource = headers.findIndex(function(header) {
    return header.toLowerCase().indexOf('eand') !== -1;
  });
  const idxTarget = headers.findIndex(function(header) {
    return header.toLowerCase().indexOf('eano') !== -1;
  });
  if (idxSource < 0 || idxTarget < 0) {
    throw new Error('V aktuálním MARFY_PREHLED na GitHubu chybí sloupce EANd nebo EANo.');
  }

  const sources = {};
  const targets = {};
  current.rows.slice(1).forEach(function(row) {
    if (!row[idxSource] || !row[idxTarget]) return;
    const source = String(row[idxSource]).trim().replace(/^PVE/i, 'FVE');
    const target = String(row[idxTarget]).trim();
    sources[source] = true;
    targets[target] = true;
  });

  // Stejný výběr skupin jako INDEX: JANOV, PALACKÉHO, ENERKOM JBC 01.
  const energyGroups = {
    'JANOV': true,
    'PALACKÉHO': true,
    'ENERKOM JBC 01': true
  };
  const energyFiles = valid.filter(function(item) {
    return !!energyGroups[item.group];
  });
  if (!energyFiles.length) {
    throw new Error('Na GitHubu nebyly nalezeny historické přehledy tří započítávaných skupin.');
  }

  let totalKwh = 0;
  energyFiles.forEach(function(item) {
    const parsed = nactiHistorickeCsvPribehuZGitHubu_(item);
    parsed.rows.slice(1).forEach(function(row) {
      const value = parseFloat(String(row[parsed.idxValue] == null ? '' : row[parsed.idxValue])
        .replace(/\s/g, '').replace(',', '.'));
      if (Number.isFinite(value)) totalKwh += value;
    });
  });

  const sourceCount = Object.keys(sources).length;
  const targetCount = Object.keys(targets).length;
  if (!sourceCount || !targetCount) {
    throw new Error('Z aktuálního MARFY_PREHLED na GitHubu se nepodařilo zjistit počty zdrojů a odběrných míst.');
  }
  return {
    sources: sourceCount,
    targets: targetCount,
    members: sourceCount + targetCount,
    totalKwh: totalKwh,
    file: selected.name,
    energyFiles: energyFiles.length,
    source: 'GitHub DATA_WEB'
  };
}

function aktualizovatAktualniStavPribehu_() {
  const counts = najitAktualniPrehledPribehu_();
  const now = new Date();
  const state = {
    schemaVersion: 1,
    updated: now.toISOString(),
    aktualni: {
      id: 'soucasnost',
      datum: Utilities.formatDate(now, 'Europe/Prague', 'd. M. yyyy'),
      statistiky: {
        zdroje: counts.sources,
        odbernaMista: counts.targets,
        sdilenaEnergieMWh: Number((counts.totalKwh / 1000).toFixed(2)),
        clenove: counts.members
      }
    }
  };
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('Chybí GITHUB_TOKEN pro aktualizaci aktuálního stavu příběhu.');
  const api = 'https://api.github.com/repos/EnerkomJbc/EnerkomJBC';
  const path = 'DATA_WEB/pribeh/aktualni-stav.json';
  const current = githubApiDavka_(api + '/contents/' + path + '?ref=main', 'get', token);
  if (!current || !current.sha) throw new Error('GitHub nevrátil SHA existujícího aktualni-stav.json.');
  const response = githubApiDavka_(api + '/contents/' + path, 'put', token, {
    message: 'Aktualizace aktuálních statistik příběhu po ověřeném importu',
    content: Utilities.base64Encode(Utilities.newBlob(JSON.stringify(state, null, 2), 'application/json').getBytes()),
    sha: current.sha,
    branch: 'main'
  });
  if (!response || !response.commit || !response.commit.sha) throw new Error('GitHub nepotvrdil zápis aktuálních statistik příběhu.');
  Logger.log('PŘÍBĚH AKTUALIZOVÁN: ' + JSON.stringify(state.aktualni.statistiky) +
    ' | aktuální přehled: ' + counts.file +
    ' | historických souborů pro energii: ' + counts.energyFiles +
    ' | commit: ' + response.commit.sha);
  return state;
}



function testAktualizovatAktualniStavPribehu() {
  return aktualizovatAktualniStavPribehu_();
}

function zpracovatUpload() {
  ulozitPrubehUklidu_('running', 'Kontroluji cílové složky DATA_WEB…', 'Kontrola cílové struktury DATA_WEB.');
  // Nejdřív ověříme a případně obnovíme strukturu DATA_WEB/2026.
  // Bez dostupného kořene DATA_WEB se proces zastaví ještě před úpravou souborů.
  const struktura2026 = ziskejCiloveSlozkyRoku_(2026, {});
  Logger.log('CÍLOVÁ STRUKTURA 2026: ' + struktura2026.year.getName() +
    ' / ' + struktura2026.marfy.getName() + ' / ' + struktura2026.edc.getName());
  ulozitPrubehUklidu_('running', 'Cílové složky jsou dostupné. Načítám soubory z Upload…', 'Cílová struktura DATA_WEB je v pořádku.');

  // Žádné starší soubory v DATA_WEB nemažeme před ověřením celé dávky.

  const upload = DriveApp.getFolderById(UPLOAD_FOLDER_ID);
  const iterator = upload.getFiles();
  const davka = [];
  const chyby = [];

  Logger.log('====================================');
  Logger.log('ENERKOM – DÁVKOVÉ ZPRACOVÁNÍ UPLOAD');
  Logger.log('====================================');

  // 1. Načtení a úplná kontrola vstupní dávky.
  while (iterator.hasNext()) {
    const file = iterator.next();
    const name = file.getName();

    // TXT a jiné soubory se ignorují a zůstávají v Upload.
    if (!/\.csv$/i.test(name)) continue;

    try {
      // Uchováme původní text přesně pro zápis a případný rollback.
      // BOM odstraníme pouze v pracovní kopii pro rozpoznání CSV.
      const rawContent = file.getBlob().getDataAsString('UTF-8');
      const content = rawContent.replace(/^\uFEFF/, '');
      const lines = content.split(/\r?\n/).filter(function(line) {
        return line.trim() !== '';
      });

      if (lines.length < 2) {
        throw new Error('CSV neobsahuje datové řádky.');
      }

      const delimiter = zjistiOddelovacCSV_(lines[0]);
      const rows = Utilities.parseCsv(content, delimiter);
      const header = rows[0];
      const type = urciTypCSV_(name, header, rows);

      if (!type) {
        throw new Error('Nepodařilo se rozpoznat typ CSV.');
      }

      const created = file.getDateCreated().getTime();
      const uploadedAt = new Date(created).toISOString();
      const confirmedAt = new Date().toISOString();

      if (type === 'EDC_SESTAVA') {
        // Každý řádek patří do měsíce podle DatumOd; DatumDo ignorujeme.
        const monthlyParts = rozdelitEdcSestavuPoMesicich_(rows);
        if (!monthlyParts.length) throw new Error('EDC SESTAVA neobsahuje platné řádky.');
        monthlyParts.forEach(function(part) {
          const blob = Utilities.newBlob(part.content, 'text/csv');
          davka.push({
            file: file,
            name: part.name,
            content: part.content,
            type: type,
            period: part.period,
            monthKey: part.monthKey,
            group: 'EnerkomJBC_01',
            endDate: konecObdobiDavky_(part.period),
            year: part.year,
            hash: hashSouborDavky_(blob),
            created: created,
            uploadedAt: uploadedAt,
            confirmedAt: confirmedAt,
            sourceName: name,
            sourceMonthRows: part.rowCount
          });
          Logger.log('EDC SESTAVA ROZDĚLENA: ' + name + ' → ' + part.name +
            ' | ' + part.period + ' | ' + part.rowCount + ' odběrů');
          ulozitPrubehUklidu_('running', 'Rozděluji EDC sestavu podle DatumOd…',
            'EDC SESTAVA: ' + part.period + ' | ' + part.rowCount + ' odběrů');
        });
      } else {
        const period = urciObdobiDavky_(type, name, rows);
        if (!period || period === 'NEZJIŠTĚNO') {
          throw new Error('Nepodařilo se určit období.');
        }
        const targetName = nazevPodleSkutecnehoObdobiDavky_(type, name, rows);
        davka.push({
          file: file,
          name: targetName,
          content: rawContent,
          type: type,
          period: period,
          monthKey: mesicKlicDavky_(period, type),
          group: skupinaDavky_(type, targetName),
          endDate: konecObdobiDavky_(period),
          year: rokZObdobiDavky_(type, name, period),
          hash: hashSouborDavky_(file.getBlob()),
          created: created,
          uploadedAt: uploadedAt,
          confirmedAt: confirmedAt
        });
        Logger.log('ROZPOZNÁNO: ' + name + ' | ' + type + ' | ' + period +
          ' | ' + rows.length + ' řádků');
        ulozitPrubehUklidu_('running', 'Načítám a kontroluji CSV v Upload…',
          'Rozpoznán soubor: ' + name + ' | ' + type + ' | ' + period);
      }
    } catch (e) {
      chyby.push(name + ': ' + e.message);
      Logger.log('CHYBA: ' + name + ' – ' + e.message);
    }
  }

  // Neznámý nebo chybný CSV zastaví celou dávku před jakýmkoliv zápisem.
  if (chyby.length > 0) {
    throw new Error(
      'DÁVKA ZASTAVENA. Nejdříve je nutné prověřit tyto soubory:\n' +
      chyby.join('\n')
    );
  }

  // Při každém běhu také bezpečně zkontrolujeme, zda DATA_WEB neobsahuje
  // více průběžných exportů stejného typu/skupiny/měsíce.
  const monthlyCleanup = zjistitMesicniDuplicityDataWeb_();

  if (davka.length === 0) {
    if (!monthlyCleanup.staleFiles.length) {
      Logger.log('NENÍ CO ZPRACOVAT. DATA_WEB NEMÁ MĚSÍČNÍ DUPLICITY.');
      return {ok:true, message:'Ve složce Upload nejsou CSV a v DATA_WEB nejsou měsíční duplicity.', processed:0, removed:0, retained:0};
    }

    Logger.log('BEZ VSTUPNÍCH CSV – PROBÍHÁ POUZE BEZPEČNÉ ODSTRANĚNÍ MĚSÍČNÍCH DUPLICIT.');
    synchronizovatRokyNaGitHubu_(monthlyCleanup.foldersByYear, false, monthlyCleanup.purgedPaths);
    const cleanupWarnings = [];
    monthlyCleanup.staleFiles.forEach(function(item) {
      try {
        item.file.setTrashed(true);
        if (!item.file.isTrashed()) throw new Error('Disk nepotvrdil přesun do koše.');
        Logger.log('MĚSÍČNÍ DUPLICITA ODSTRANĚNA PO OVĚŘENÍ GITHUBU: ' + item.name);
      } catch (driveError) {
        cleanupWarnings.push(item.name + ': ' + driveError.message);
        Logger.log('VAROVÁNÍ – DUPLICITA ZŮSTALA V DATA_WEB, ALE NA GITHUBU JE ODSTRANĚNA: ' +
          item.name + ' – ' + driveError.message);
      }
    });
    return {
      ok:true,
      message:'Měsíční duplicity byly odstraněny z publikovaného GitHubu a ověřeny.' +
        (cleanupWarnings.length ? ' Některé starší kopie zůstaly v Google Drive: ' + cleanupWarnings.join(' | ') : ''),
      processed:0,
      removed:0,
      retained:0,
      warnings:cleanupWarnings,
      deduplicated:monthlyCleanup.staleFiles.length,
      removedFiles:[],
      retainedFiles:[],
      events:nacistPrubehUklidu_().events || []
    };
  }

  ulozitPrubehUklidu_('running', 'Porovnávám nahrané soubory s DATA_WEB…', 'Vstupní CSV jsou načtena a prošla základní kontrolou.');

  // 2. U každého typu, skupiny a měsíce vybereme export s nejdelším pokrytím; při shodě rozhoduje čas nahrání.
  // Při shodném čase se bezpečně zastavíme.
  const skupiny = {};
  davka.forEach(function(item) {
    const key = item.type + '|' + item.group + '|' + item.monthKey;
    if (!skupiny[key]) skupiny[key] = [];
    skupiny[key].push(item);
  });

  const vybrane = [];
  Object.keys(skupiny).forEach(function(key) {
    const items = skupiny[key].slice().sort(function(a, b) {
      if (a.endDate !== b.endDate) return a.endDate - b.endDate;
      return a.created - b.created;
    });

    for (let i = 1; i < items.length; i++) {
      if (items[i].endDate === items[i - 1].endDate &&
          items[i].created === items[i - 1].created &&
          items[i].hash !== items[i - 1].hash) {
        throw new Error(
          'DÁVKA ZASTAVENA – dva exporty mají stejný čas vytvoření: ' +
          items[i].name + ' a ' + items[i - 1].name
        );
      }
    }

    const newest = items[items.length - 1];
    newest.uploadFilesToRemove = items;
    vybrane.push(newest);

    if (items.length > 1) {
      Logger.log(
        'VÍCE EXPORTŮ PRO ' + key +
        ' – vybrán nejnovější: ' + newest.name
      );
    }
  });

  // 3. Připravíme cílové složky a určíme odpovídající soubory.
  const plan = [];
  const folderCache = Object.assign({}, monthlyCleanup.foldersByYear);

  vybrane.forEach(function(item) {
    const folders = ziskejCiloveSlozkyRoku_(item.year, folderCache);
    const targetFolder = item.type.indexOf('MARFY_') === 0
      ? folders.marfy
      : folders.edc;

    const matches = [];
    const existingFiles = targetFolder.getFiles();

    while (existingFiles.hasNext()) {
      const oldFile = existingFiles.next();
      if (!/\.csv$/i.test(oldFile.getName())) continue;

      try {
        const oldRawContent = oldFile.getBlob().getDataAsString('UTF-8');
        const oldContent = oldRawContent.replace(/^\uFEFF/, '');
        const oldRows = Utilities.parseCsv(
          oldContent,
          zjistiOddelovacCSV_(oldContent.split(/\r?\n/)[0])
        );
        const oldType = urciTypCSV_(oldFile.getName(), oldRows[0], oldRows);
        if (oldType !== item.type) continue;
        if (jeArchivniExportEdcSestavy_(oldType, oldFile.getName())) {
          // Původní export může obsahovat více měsíců DatumOd. Nejprve
          // ověříme, že jej lze rozdělit, ale nikdy jej nepoužijeme jako
          // měsíční cíl – ten tvoří samostatná edc_sestava_YYYY-MM.csv.
          rozdelitEdcSestavuPoMesicich_(oldRows);
          Logger.log('ARCHIVNÍ EDC EXPORT – vynechán z měsíčního porovnání: ' + oldFile.getName());
          continue;
        }

        const oldPeriod = urciObdobiDavky_(
          oldType, oldFile.getName(), oldRows
        );

        const oldMonthKey = mesicKlicDavky_(oldPeriod, oldType);
        const oldGroup = skupinaDavky_(oldType, oldFile.getName());
        if (oldMonthKey === item.monthKey && oldGroup === item.group) {
          matches.push({
            file: oldFile,
            name: oldFile.getName(),
            content: oldRawContent,
            hash: hashSouborDavky_(oldFile.getBlob()),
            created: oldFile.getDateCreated().getTime(),
            period: oldPeriod,
            endDate: konecObdobiDavky_(oldPeriod),
            uploadedAt: nahranoZPopisuDavky_(oldFile.getDescription()),
            description: oldFile.getDescription() || ''
          });
        }
      } catch (e) {
        throw new Error(
          'Nelze bezpečně prověřit soubor v DATA_WEB: ' +
          oldFile.getName() + ' – ' + e.message
        );
      }
    }

    if (matches.length) {
      // Při historických duplicitách ponecháme jako pracovní cíl soubor
      // s nejdelším skutečným pokrytím; ostatní cesty se odstraní až po
      // ověřeném GitHub commitu.
      matches.sort(function(a, b) {
        if (a.endDate !== b.endDate) return b.endDate - a.endDate;
        const au = a.uploadedAt ? new Date(a.uploadedAt).getTime() : 0;
        const bu = b.uploadedAt ? new Date(b.uploadedAt).getTime() : 0;
        if (au !== bu) return bu - au;
        return b.created - a.created;
      });
      const old = matches[0];
      const staleFiles = matches.slice(1);

      if (item.endDate < old.endDate) {
        throw new Error(
          'DÁVKA ZASTAVENA – nový export pokrývá kratší období než aktuální DATA_WEB: ' +
          item.name + ' (' + item.period + ' oproti ' + old.period + ').'
        );
      }
      if (item.endDate === old.endDate && old.uploadedAt &&
          item.created < new Date(old.uploadedAt).getTime() && item.hash !== old.hash) {
        throw new Error(
          'DÁVKA ZASTAVENA – nahraný export je starší než již uložená revize: ' +
          item.name
        );
      }

      plan.push({
        item: item,
        folder: targetFolder,
        target: old.file,
        oldName: old.name,
        oldContent: old.content,
        oldHash: old.hash,
        oldDescription: old.description,
        staleFiles: staleFiles,
        action: old.hash !== item.hash ? 'AKTUALIZACE' : (old.name !== item.name ? 'PREJMENOVANI' : 'STEJNY')
      });
      if (staleFiles.length) {
        Logger.log('MĚSÍČNÍ DUPLICITY K ODSTRANĚNÍ PO OVĚŘENÍ GITHUBU: ' +
          staleFiles.map(function(x) { return x.name; }).join(' | '));
      }
    } else {
      plan.push({
        item: item,
        folder: targetFolder,
        target: null,
        oldName: null,
        oldContent: null,
        oldHash: null,
        oldDescription: '',
        staleFiles: [],
        action: 'NOVY'
      });
    }
  });

  Logger.log('------------------------------------');
  Logger.log('KONTROLA DÁVKY DOKONČENA');
  plan.forEach(function(p) {
    const actionLabel = p.action === 'STEJNY' ? 'BEZE ZMĚNY' : p.action === 'AKTUALIZACE' ? 'AKTUALIZACE' : p.action === 'PREJMENOVANI' ? 'PŘEJMENOVÁNÍ' : 'NOVÝ SOUBOR';
    const detail = actionLabel + ': ' + p.item.type + ' | ' + p.item.period + ' | ' + p.item.name;
    Logger.log(detail);
    ulozitPrubehUklidu_('running', 'Porovnání dokončeno. Připravuji změny v DATA_WEB…', detail);
  });
  Logger.log('------------------------------------');

  // 4. Provedeme změny v DATA_WEB. Původní obsah uchováme pro návrat.
  ulozitPrubehUklidu_('running', 'Zapisuji a ověřuji změny v DATA_WEB…', 'Začíná zápis nových nebo aktualizovaných souborů.');
  const provedene = [];

  try {
    plan.forEach(function(p) {
      if (p.action === 'STEJNY') {
        const wantedDescription = popisSNahranimDavky_(p.oldDescription || '', p.item.confirmedAt);
        if ((p.oldDescription || '') !== wantedDescription) {
          provedene.push(p);
          p.target.setDescription(wantedDescription);
        }
        Logger.log('BEZE ZMĚNY OBSAHU: ' + p.target.getName());
        ulozitPrubehUklidu_('running', 'Kontroluji soubory v DATA_WEB…', 'BEZE ZMĚNY OBSAHU: ' + p.target.getName());
        return;
      }

      if (p.action === 'AKTUALIZACE' || p.action === 'PREJMENOVANI') {
        // Změnu zaevidujeme před zápisem/přejmenováním, aby šla vrátit i při chybě.
        provedene.push(p);
        if (p.action === 'AKTUALIZACE') p.target.setContent(p.item.content);
        if (p.target.getName() !== p.item.name) p.target.setName(p.item.name);
        p.target.setDescription(popisSNahranimDavky_(p.oldDescription || '', p.item.confirmedAt));
        if (hashSouborDavky_(p.target.getBlob()) !== p.item.hash || p.target.getName() !== p.item.name) {
          throw new Error(
            'Kontrola aktualizace v DATA_WEB selhala: ' +
            p.target.getName()
          );
        }
        const renameOnly = p.action === 'PREJMENOVANI';
        Logger.log((renameOnly ? 'PŘEJMENOVÁNO A OVĚŘENO: ' : 'AKTUALIZOVÁNO A OVĚŘENO: ') + p.target.getName());
        ulozitPrubehUklidu_('running', renameOnly ? 'Sjednocuji názvy souborů v DATA_WEB…' : 'Aktualizuji soubory v DATA_WEB…', (renameOnly ? 'PŘEJMENOVÁNO A OVĚŘENO: ' : 'AKTUALIZOVÁNO A OVĚŘENO: ') + p.target.getName());
      } else {
        // Vytvoříme nový soubor přesně z připraveného obsahu.
        // U EDC_SESTAVA jde o měsíční výřez podle DatumOd, nikoli o kopii celého zdroje.
        const createdFile = p.folder.createFile(
          p.item.name,
          p.item.content,
          MimeType.CSV
        );
        p.target = createdFile;
        createdFile.setDescription(popisSNahranimDavky_('', p.item.confirmedAt));
        // Nový soubor zaevidujeme hned po vytvoření, ještě před ověřením.
        provedene.push(p);

        if (hashSouborDavky_(createdFile.getBlob()) !== p.item.hash) {
          throw new Error(
            'Kontrola nového souboru v DATA_WEB selhala: ' +
            p.item.name
          );
        }
        Logger.log('NOVÝ SOUBOR ZKOPÍROVÁN A OVĚŘEN: ' + p.item.name);
        ulozitPrubehUklidu_('running', 'Vkládám nové soubory do DATA_WEB…', 'NOVÝ SOUBOR ZKOPÍROVÁN A OVĚŘEN: ' + p.item.name);
      }
    });

    // 5. Synchronizace dotčených roků s GitHubem jako jeden commit na rok.
    ulozitPrubehUklidu_('running', 'Synchronizuji DATA_WEB s GitHubem…', 'Zahájena synchronizace dat a manifestu s GitHubem.');
    const years = {};
    Object.keys(monthlyCleanup.foldersByYear).forEach(function(year) {
      years[year] = true;
    });
    plan.forEach(function(p) {
      years[p.item.year] = true;
    });

    const foldersByYear = {};
    Object.keys(years).forEach(function(year) {
      foldersByYear[year] = folderCache[year];
    });
    const renamedPaths = monthlyCleanup.purgedPaths.slice();
    const confirmationByPath = {};
    plan.forEach(function(p) {
      const folderName = p.item.type.indexOf('MARFY_') === 0 ? 'data_marfy' : 'data_edc';
      const currentName = p.target ? p.target.getName() : p.item.name;
      const currentPath = 'DATA_WEB/' + p.item.year + '/' + folderName + '/' + currentName;
      confirmationByPath[currentPath] = p.item.confirmedAt;
      if (p.oldName && p.oldName !== p.item.name) {
        renamedPaths.push('DATA_WEB/' + p.item.year + '/' + folderName + '/' + p.oldName);
      }
      (p.staleFiles || []).forEach(function(stale) {
        renamedPaths.push('DATA_WEB/' + p.item.year + '/' + folderName + '/' + stale.name);
      });
    });
    synchronizovatRokyNaGitHubu_(foldersByYear, false, renamedPaths, confirmationByPath);
    ulozitPrubehUklidu_('running', 'Původní CSV jsou ověřeny na GitHubu. Vytvářím hodinová EDC data…', 'Synchronizace původních dat DATA_WEB dokončena a ověřena.');

    // Hodinovou vrstvu vytváříme až po ověření původních čtvrthodinových CSV
    // na GitHubu, ale ještě před odstraněním kteréhokoli vstupu z Upload.
    // Pokud hodinový převod nebo jeho publikace selže, původní synchronizaci
    // nevracíme zpět: vstupy zůstanou v Upload a další běh může převod zopakovat.
    try {
      const hourlyResult = vytvoritASynchronizovatHodinovaEDC_(plan);
      if (hourlyResult.skipped) {
        ulozitPrubehUklidu_('running', 'V dávce nejsou EDC soubory; hodinová vrstva zůstává beze změny.',
          'Hodinový převod přeskočen – dávka obsahuje pouze soubory MARFY.');
      } else {
        ulozitPrubehUklidu_('running', 'Hodinová EDC data jsou na GitHubu ověřena.',
          'Hodinová vrstva: ' + hourlyResult.created + ' vytvořeno/aktualizováno, ' + hourlyResult.unchanged + ' beze změny; SDS: ' + (hourlyResult.sdsCreated || 0) + ' vytvořeno/aktualizováno.');
      }
    } catch (hourlyError) {
      // githubCommitted nastavuje výhradně integrační funkce, a to až po
      // potvrzeném update Git ref a při následné chybě ověřování.
      throw hourlyError;
    }
    ulozitPrubehUklidu_('running', 'Synchronizace s GitHubem dokončena. Ověřuji výsledek…', 'Původní i hodinová EDC data jsou synchronizována a ověřena.');

  } catch (e) {
    // Pokud GitHub už přijal commit a selhalo až následné ověření,
    // ponecháme Drive v novém stavu a vstupy nesmažeme.
    if (e.githubCommitted) {
      throw e;
    }

    Logger.log('CHYBA – VRACÍM ZMĚNY V DATA_WEB.');

    for (let i = provedene.length - 1; i >= 0; i--) {
      const p = provedene[i];
      try {
        if (p.action === 'AKTUALIZACE') {
          p.target.setContent(p.oldContent);
        }
        if (p.action === 'STEJNY' || p.action === 'AKTUALIZACE' || p.action === 'PREJMENOVANI') {
          p.target.setDescription(p.oldDescription || '');
        }
        if (p.oldName && p.target.getName() !== p.oldName) {
          p.target.setName(p.oldName);
        }
        if (p.action === 'AKTUALIZACE' || p.action === 'PREJMENOVANI' || p.action === 'STEJNY') {
          Logger.log('VRÁCENO: ' + p.target.getName());
        } else {
          p.target.setTrashed(true);
          Logger.log('NOVÝ SOUBOR ODSTRANĚN PO NEÚSPĚCHU: ' +
            p.item.name);
        }
      } catch (rollbackError) {
        Logger.log(
          'KRITICKÁ CHYBA PŘI VRACENÍ ' +
          p.item.name + ': ' + rollbackError.message
        );
      }
    }

    throw new Error(
      'DÁVKA NEBYLA DOKONČENA. Soubory v Upload nebyly smazány. ' +
      'Příčina: ' + e.message
    );
  }

  // 5b. Teprve po ověřeném GitHub commitu odstraníme starší měsíční duplicity z DATA_WEB.
  // Cesty už byly ve stejném commitu ověřeně odstraněny i na GitHubu.
  const staleById = {};
  monthlyCleanup.staleFiles.forEach(function(item) { staleById[item.file.getId()] = item; });
  plan.forEach(function(p) {
    (p.staleFiles || []).forEach(function(item) { staleById[item.file.getId()] = item; });
  });
  Object.keys(staleById).forEach(function(id) {
    const stale = staleById[id];
    try {
      stale.file.setTrashed(true);
      if (!stale.file.isTrashed()) throw new Error('Disk nepotvrdil přesun do koše.');
      Logger.log('STARŠÍ MĚSÍČNÍ DUPLICITA ODSTRANĚNA Z DATA_WEB: ' + stale.name);
      ulozitPrubehUklidu_('running', 'Odstraňuji nahrazené měsíční revize…',
        'Odstraněna starší měsíční duplicita: ' + stale.name);
    } catch (cleanupError) {
      Logger.log('VAROVÁNÍ – DUPLICITA ZŮSTALA V DATA_WEB, ALE NA GITHUBU JE ODSTRANĚNA: ' +
        stale.name + ' – ' + cleanupError.message);
    }
  });

  // 5c. Aktualizujeme poslední milník příběhu až po ověřené publikaci dat.
  // Chyba vedlejšího JSON nesmí zneplatnit úspěšný import ani smazat jeho výsledek.
  try {
    aktualizovatAktualniStavPribehu_();
    ulozitPrubehUklidu_('running', 'Aktuální statistiky příběhu byly aktualizovány.',
      'Příběh: aktualizován aktuální milník podle ověřených dat INDEXU.');
  } catch (storyError) {
    Logger.log('VAROVÁNÍ – AKTUÁLNÍ STAV PŘÍBĚHU SE NEPODAŘILO AKTUALIZOVAT: ' + storyError.message);
    ulozitPrubehUklidu_('running', 'Import je ověřen; aktualizace příběhu se nepodařila.',
      'VAROVÁNÍ příběhu: ' + storyError.message);
  }

  // 6. Vstupní soubory mažeme až po dokončené synchronizaci a ověření GitHubu.
  // Mažou se pouze zdrojové soubory skutečně vybrané a zpracované v této dávce.
  // Starší duplicitní exporty, neznámé soubory a soubory mimo CSV zůstávají v Upload.
  let removed = 0;
  const removedNames = [];
  const retainedNames = [];
  const removedIds = [];
  const retainedIds = [];
  const sourceFilesToRemove = {};
  vybrane.forEach(function(item) {
    sourceFilesToRemove[item.file.getId()] = item.file;
  });
  Object.keys(sourceFilesToRemove).forEach(function(sourceId) {
    const sourceFile = sourceFilesToRemove[sourceId];
    let deleteErrorText = '';
    try {
      sourceFile.setTrashed(true);
      if (!sourceFile.isTrashed()) {
        throw new Error('Disk nepotvrdil přesun souboru do koše.');
      }
    } catch (deleteError) {
      deleteErrorText = deleteError.message;
    }

    if (!deleteErrorText) {
      removed++;
      removedIds.push(sourceFile.getId());
      removedNames.push(sourceFile.getName());
      Logger.log('ODSTRANĚNO Z UPLOAD PO OVĚŘENÍ VŠECH MĚSÍČNÍCH ČÁSTÍ: ' + sourceFile.getName());
      ulozitPrubehUklidu_('running', 'Odstraňuji úspěšně publikované vstupy z Upload…',
        'Odstraněno po ověření GitHubu: ' + sourceFile.getName());
    } else {
      retainedIds.push(sourceFile.getId());
      retainedNames.push(sourceFile.getName());
      Logger.log('NEPODAŘILO SE ODSTRANIT Z UPLOAD – SOUBOR ZŮSTÁVÁ: ' +
        sourceFile.getName() + ' – ' + deleteErrorText);
      ulozitPrubehUklidu_('running', 'Některé vstupy zůstaly v Upload…',
        'Ponecháno v Upload: ' + sourceFile.getName() + ' – ' + deleteErrorText);
    }
  });

  // Všechny vstupní CSV, které nebyly vybrány ke zpracování (např. starší
  // export stejného období), ponecháváme. Nejsou považovány za publikované.
  davka.forEach(function(item) {
    const sourceId = item.file.getId();
    if (removedIds.indexOf(sourceId) !== -1 || retainedIds.indexOf(sourceId) !== -1) return;
    retainedIds.push(sourceId);
    retainedNames.push(item.file.getName());
    Logger.log('PONECHÁNO V UPLOAD (NEBYL TO VYBRANÝ EXPORT): ' + item.file.getName());
  });
  const retained = retainedNames.length;

  Logger.log('====================================');
  Logger.log('DÁVKA DOKONČENA');
  Logger.log('CSV ROZPOZNÁNO: ' + davka.length);
  Logger.log('CSV ZPRACOVÁNO A PUBLIKOVÁNÍ OVĚŘENO: ' + vybrane.length);
  Logger.log('Z DATA_WEB NOVÝCH/AKTUALIZOVANÝCH: ' +
    plan.filter(p => p.action !== 'STEJNY').length);
  Logger.log('CSV ODSTRANĚNO Z UPLOAD: ' + removed);
  Logger.log('CSV PONECHÁNO V UPLOAD: ' + retained);
  Logger.log('====================================');

  return {
    ok: true,
    processed: vybrane.length,
    changed: plan.filter(function(p) { return p.action !== 'STEJNY'; }).length,
    newFiles: plan.filter(function(p) { return p.action === 'NOVY'; }).length,
    updatedFiles: plan.filter(function(p) { return p.action === 'AKTUALIZACE'; }).length,
    renamedFiles: plan.filter(function(p) { return p.action === 'PREJMENOVANI'; }).length,
    unchangedFiles: plan.filter(function(p) { return p.action === 'STEJNY'; }).length,
    removed: removed,
    retained: retained,
    deduplicated: Object.keys(staleById).length,
    removedFiles: removedNames,
    retainedFiles: retainedNames,
    files: plan.map(function(p) {
      return {
        name: p.item.name,
        type: p.item.type,
        period: p.item.period,
        action: p.action,
        targetName: p.target ? p.target.getName() : p.item.name
      };
    }),
    message: 'Dávka byla zpracována, synchronizace s GitHubem ověřena a pouze úspěšně publikované vstupy byly odstraněny z Upload.'
  };
}


// Určí rok období pro adresářovou strukturu DATA_WEB.
function rokZObdobiDavky_(type, name, period) {
  if (type === 'MARFY_SESTAVA') {
    const match = name.match(/_(\d{4})-(\d{2})(?:\s*\(\d+\))?\.csv$/i);
    if (!match) throw new Error('Nelze určit rok sestavy: ' + name);
    return Number(match[1]);
  }

  // MARFY_PREHLED a EDC vracejí období jako MM/YYYY.
  // Starší formát DD.MM.YYYY ponecháváme jako záložní variantu.
  const monthYear = String(period).match(/(?:^|\D)(0?[1-9]|1[0-2])\/(\d{4})(?:$|\D)/);
  if (monthYear) return Number(monthYear[2]);

  const dates = String(period).match(/\d{2}\.\d{2}\.(\d{4})/g);
  if (dates && dates.length > 0) {
    return Number(dates[dates.length - 1].slice(-4));
  }

  throw new Error('Nelze určit rok období: ' + period);
}


// Vrátí nebo vytvoří složky DATA_WEB/<rok>/data_marfy a data_edc.
// Pro rok 2026 už nepoužívá pevná ID podsložek: dohledává je podle názvu
// pod stabilním kořenem DATA_WEB. Smazaná podsložka se tak obnoví.
function ziskejCiloveSlozkyRoku_(year, cache) {
  const key = String(year);
  if (cache[key]) return cache[key];

  // Kořen DATA_WEB je jediný pevný bod. Pokud není dostupný, nesmíme
  // automaticky zakládat nový kořen jinde ani mazat vstupní soubory.
  const root = DriveApp.getFolderById(DATA_WEB_FOLDER_ID);
  const yearFolder = najdiNeboVytvorPodslozku_(root, key);
  const marfy = najdiNeboVytvorPodslozku_(yearFolder, 'data_marfy');
  const edc = najdiNeboVytvorPodslozku_(yearFolder, 'data_edc');

  cache[key] = {
    year: yearFolder,
    marfy: marfy,
    edc: edc
  };
  return cache[key];
}


function najdiNeboVytvorPodslozku_(parent, name) {
  const matches = parent.getFoldersByName(name);
  if (matches.hasNext()) {
    const folder = matches.next();
    if (matches.hasNext()) {
      throw new Error(
        'Ve složce ' + parent.getName() +
        ' existuje více podsložek s názvem ' + name +
        '. Úklid byl zastaven; nic z Upload nebylo odstraněno.'
      );
    }
    return folder;
  }
  Logger.log('CHYBĚJÍCÍ SLOŽKA – VYTVÁŘÍM: ' + parent.getName() + '/' + name);
  return parent.createFolder(name);
}


// ======================================================
// AUTOMATICKÁ HODINOVÁ VRSTVA EDC – PŘÍMÝ ZÁPIS NA GITHUB
// Zdroj: ověřené čtvrthodinové CSV z DATA_WEB/<rok>/data_edc.
// Hodinové soubory se nikdy neukládají na Google Drive.
// ======================================================

// ======================================================
// AUTOMATICKÁ HODINOVÁ VRSTVA EDC – PŘÍMÝ ZÁPIS NA GITHUB
// Zdroj: ověřené čtvrthodinové CSV z DATA_WEB/<rok>/data_edc.
// Hodinové soubory se nikdy neukládají na Google Drive.
// ======================================================

/**
 * ENERKOM SDS – integrační náhrada funkce vytvoritASynchronizovatHodinovaEDC_.
 *
 * Vložení do uploadovacího Apps Scriptu:
 * 1) Připojit projekt Enerkom SDS jako Apps Script Library.
 * 2) Nastavit identifikátor knihovny na SDS.
 * 3) Nahradit stávající vytvoritASynchronizovatHodinovaEDC_ touto verzí
 *    a přidat níže uvedené pomocné funkce.
 *
 * Funkce využívá existující helpery upload skriptu:
 * githubApiDavka_(), githubBlobShaDavka_(), vytvoritHodinovyEDCObsah_().
 * Nic nezapisuje na Google Drive. Publikuje hodinové CSV + SDS JSON
 * jedním GitHub commitem. Původní čtvrthodinové CSV už jsou publikována
 * předchozím krokem uploadu a jejich blob SHA se zde ověřuje.
 */
function vytvoritASynchronizovatHodinovaEDC_(plan) {
  var edcItems = (plan || []).filter(function (entry) {
    return entry && entry.item &&
      (entry.item.type === 'EDC_VYROBA' || entry.item.type === 'EDC_SDILENI');
  }).map(function (entry) {
    return { item: entry.item, sourceFile: entry.target };
  });
  // Změna EDC sestavy může upravit aktivní období relací, i když hodinová
  // výroba nebo sdílení zůstaly beze změny. I tak musí vzniknout nový SDS.
  var assemblyItems = (plan || []).filter(function (entry) {
    return entry && entry.item && entry.item.type === 'EDC_SESTAVA';
  }).map(function (entry) {
    return { item: entry.item, sourceFile: entry.target };
  });
  if (!edcItems.length && !assemblyItems.length) {
    return { created: 0, unchanged: 0, sdsCreated: 0, files: [], skipped: true };
  }

  if (typeof SDS === 'undefined' ||
      typeof SDS.SDS_buildMonthly !== 'function' ||
      typeof SDS.SDS_validateMonthly !== 'function') {
    throw new Error('Není dostupná knihovna SDS.');
  }

  var repo = 'EnerkomJbc/EnerkomJBC';
  var branch = 'main';
  var token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('Chybí GITHUB_TOKEN pro hodinovou vrstvu a SDS.');
  var api = 'https://api.github.com/repos/' + repo;

  // Připravíme nové hodinové soubory pouze pro změněné zdroje.
  var hourlyFiles = edcItems.map(function (entry) {
    var item = entry.item;
    var sourceFile = entry.sourceFile;
    if (!sourceFile) throw new Error('Chybí ověřený cílový soubor EDC v DATA_WEB: ' + item.name);

    var sourceName = sourceFile.getName();
    var sourcePath = 'DATA_WEB/' + item.year + '/data_edc/' + sourceName;
    var sourceBytes = sourceFile.getBlob().getBytes();
    var sourceBlobSha = githubBlobShaDavka_(sourceBytes);
    var sourceContent = sourceFile.getBlob().getDataAsString('UTF-8');
    var output = vytvoritHodinovyEDCObsah_(sourceContent, item.type, sourceName);
    var period = String(item.monthKey || mesicKlicDavky_(item.period));
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      throw new Error('Neplatný měsíční klíč EDC: ' + period);
    }
    var suffix = item.type === 'EDC_VYROBA' ? 'vyroba' : 'sdileni';
    var outputName = 'edc_' + suffix + '_' + period + '.csv';
    var path = 'DATA_WEB/HOURLY/' + period.slice(0, 4) + '/' + outputName;
    var bytes = Utilities.newBlob(output.content, 'text/csv').getBytes();
    return {
      period: period,
      type: item.type,
      sourcePath: sourcePath,
      sourceBlobSha: sourceBlobSha,
      path: path,
      content: output.content,
      bytes: bytes,
      sha256: sdsSha256_(bytes),
      rows: output.rows,
      name: outputName
    };
  });

  // Měsíce se zpracují jako celek. Pro každý dotčený měsíc se načtou oba
  // aktuální hodinové zdroje – změněný z dávky a druhý z dosavadního GitHubu.
  var affectedPeriods = {};
  hourlyFiles.forEach(function (file) { affectedPeriods[file.period] = true; });
  assemblyItems.forEach(function (entry) {
    var period = String(entry.item.monthKey || mesicKlicDavky_(entry.item.period));
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      throw new Error('Neplatné měsíční období EDC sestavy: ' + period);
    }
    affectedPeriods[period] = true;
  });

  var ref = githubApiDavka_(api + '/git/ref/heads/' + branch, 'get', token);
  var parentCommitSha = ref.object.sha;
  var parentCommit = githubApiDavka_(api + '/git/commits/' + parentCommitSha, 'get', token);
  var baseTreeSha = parentCommit.tree.sha;
  var treeData = githubApiDavka_(api + '/git/trees/' + baseTreeSha + '?recursive=1', 'get', token);
  if (treeData.truncated) throw new Error('GitHub vrátil neúplný strom; publikace hodinových dat a SDS zastavena.');

  var githubFiles = {};
  (treeData.tree || []).forEach(function (entry) {
    if (entry.type === 'blob') githubFiles[entry.path] = entry.sha;
  });

  // Zdrojové čtvrthodinové CSV musí odpovídat přesně souborům, ze kterých
  // byly nové hodinové hodnoty vypočteny.
  hourlyFiles.forEach(function (file) {
    if (githubFiles[file.sourcePath] !== file.sourceBlobSha) {
      throw new Error('Zdrojový EDC CSV na GitHubu neodpovídá převáděnému souboru: ' + file.sourcePath);
    }
  });

  var blobCache = {};
  function readGitHubBlob(path) {
    if (!githubFiles[path]) return null;
    if (blobCache[path]) return blobCache[path];
    var blob = githubApiDavka_(api + '/git/blobs/' + githubFiles[path], 'get', token);
    if (!blob || blob.encoding !== 'base64' || !blob.content) {
      throw new Error('GitHub nevrátil čitelný base64 blob: ' + path);
    }
    var bytes = Utilities.base64Decode(String(blob.content).replace(/\s/g, ''));
    var value = {
      bytes: bytes,
      content: Utilities.newBlob(bytes).getDataAsString('UTF-8'),
      sha256: sdsSha256_(bytes),
      gitSha: githubFiles[path]
    };
    blobCache[path] = value;
    return value;
  }

  var pricingPath = 'DATA_WEB/EKONOMIKA/cenove-skupiny.json';
  var pricingFile = readGitHubBlob(pricingPath);
  var pricingDocument = pricingFile ? JSON.parse(pricingFile.content) : null;
  if (pricingDocument && !Array.isArray(pricingDocument.periods)) {
    throw new Error('cenove-skupiny.json nemá očekávané pole periods.');
  }

  var outputByPath = {};
  hourlyFiles.forEach(function (file) { outputByPath[file.path] = file; });
  var sdsFiles = [];

  Object.keys(affectedPeriods).sort().forEach(function (period) {
    var year = Number(period.slice(0, 4));
    var month = Number(period.slice(5, 7));
    var productionPath = 'DATA_WEB/HOURLY/' + year + '/edc_vyroba_' + period + '.csv';
    var sharingPath = 'DATA_WEB/HOURLY/' + year + '/edc_sdileni_' + period + '.csv';

    var productionPrepared = outputByPath[productionPath] || null;
    var sharingPrepared = outputByPath[sharingPath] || null;
    var productionExisting = productionPrepared ? null : readGitHubBlob(productionPath);
    var sharingExisting = sharingPrepared ? null : readGitHubBlob(sharingPath);
    var production = productionPrepared || productionExisting;
    var sharing = sharingPrepared || sharingExisting;

    var pricingPeriod = null;
    if (pricingDocument) {
      for (var p = 0; p < pricingDocument.periods.length; p++) {
        if (pricingDocument.periods[p] && pricingDocument.periods[p].period === period) {
          pricingPeriod = pricingDocument.periods[p];
          break;
        }
      }
    }

    if (sharing && (!pricingPeriod || !Array.isArray(pricingPeriod.pairs))) {
      throw new Error('Pro období ' + period + ' chybí měsíční cenový snapshot v ' + pricingPath + '.');
    }

    var sdsPath = 'DATA_WEB/SDS/' + year + '/' + period + '.json';
    var oldSdsFile = readGitHubBlob(sdsPath);
    var oldSds = null;
    if (oldSdsFile) {
      try { oldSds = JSON.parse(oldSdsFile.content); }
      catch (parseError) { throw new Error('Existující SDS JSON nelze načíst: ' + sdsPath + ' – ' + parseError.message); }
    }

    // Stav období přebíráme z měsíčního Ekonomika-reportu.
    // Status cenového snapshotu popisuje snapshot cen, nikoli stav období SDS.
    // Starý SDS soubor není autoritativní: může obsahovat historicky chybný status.
    var reportPath = 'DATA_WEB/EKONOMIKA/report-' + period + '.json';
    var reportFile = readGitHubBlob(reportPath);
    if (!reportFile) throw new Error('Pro SDS ' + period + ' chybí měsíční Ekonomika-report: ' + reportPath);
    var reportDocument;
    try { reportDocument = JSON.parse(reportFile.content); }
    catch (reportParseError) { throw new Error('Ekonomika-report nelze načíst: ' + reportPath + ' – ' + reportParseError.message); }
    if (!reportDocument || reportDocument.period !== period ||
        ['open', 'closed'].indexOf(reportDocument.status) < 0) {
      throw new Error('Ekonomika-report nemá platný stav období pro SDS: ' + period);
    }
    var status = reportDocument.status;

    var sources = {};
    if (production) {
      sources.production = {
        file: productionPath,
        sha256: production.sha256,
        bytes: production.bytes.length
      };
    }
    if (sharing) {
      sources.sharing = {
        file: sharingPath,
        sha256: sharing.sha256,
        bytes: sharing.bytes.length
      };
    }

    // Platnost každé relace načítáme z měsíčního EDC snapshotu.
    // Bez něj nelze bezpečně určit, které dny relace skutečně existovala.
    var assemblyPath = 'DATA_WEB/' + year + '/data_edc/edc_sestava_sk-EnerkomJBC_01_' + period + '.csv';
    var assemblyFile = readGitHubBlob(assemblyPath);

    // Starší archivní snapshot EDC může být uložen pouze jako původní
    // Export-odberovych-EAN-YYYY-MM-DD.csv. Použijeme jej jen tehdy,
    // když pro období neexistuje měsíční výřez a v archivu je jediný kandidát.
    if (!assemblyFile) {
      var exportPrefix = 'DATA_WEB/' + year + '/data_edc/';
      var exportPaths = Object.keys(githubFiles).filter(function(path) {
        if (path.indexOf(exportPrefix) !== 0) return false;
        return /^Export-odberovych-EAN-\d{4}-\d{2}-\d{2}\.csv$/i.test(path.slice(exportPrefix.length));
      });
      if (exportPaths.length === 1) {
        assemblyPath = exportPaths[0];
        assemblyFile = readGitHubBlob(assemblyPath);
      } else if (exportPaths.length > 1 && (production || sharing)) {
        throw new Error('Pro SDS ' + period + ' chybí měsíční EDC sestava a archiv obsahuje více exportních snapshotů; nelze bezpečně vybrat zdroj platnosti relací.');
      }
    }

    var relationPeriods = [];
    if (assemblyFile) {
      relationPeriods = sdsParseRelationPeriodsUpload_(assemblyFile.content, year, month);
    } else if (production || sharing) {
      throw new Error('Pro SDS ' + period + ' chybí měsíční EDC sestava s platností relací: ' + assemblyPath);
    }

    var input = {
      year: year,
      month: month,
      status: status,
      productionCsv: production ? production.content : null,
      sharingCsv: sharing ? sharing.content : null,
      pricingPairs: sharing ? pricingPeriod.pairs : undefined,
      relationPeriods: relationPeriods,
      sources: sources,
      generatedAt: oldSds && oldSds.generatedAt ? oldSds.generatedAt : new Date().toISOString(),
      requireSourceHashes: true
    };

    var sdsResult = SDS.SDS_buildMonthly(input);
    SDS.SDS_validateMonthly(sdsResult);

    // Zachováme generatedAt při idempotentním opakování. Pokud se změnil
    // výsledek (např. cenový snapshot), vytvoříme nový čas zpracování.
    if (oldSds && JSON.stringify(sdsResult) !== JSON.stringify(oldSds)) {
      input.generatedAt = new Date().toISOString();
      sdsResult = SDS.SDS_buildMonthly(input);
      SDS.SDS_validateMonthly(sdsResult);
    }

    var jsonText = JSON.stringify(sdsResult, null, 2) + '\n';
    var jsonBytes = Utilities.newBlob(jsonText, 'application/json').getBytes();
    sdsFiles.push({
      period: period,
      path: sdsPath,
      bytes: jsonBytes,
      sha256: sdsSha256_(jsonBytes),
      gitSha: githubBlobShaDavka_(jsonBytes),
      relationCount: sdsResult.monthly.relations.length,
      edcEanCount: sdsResult.edc.monthly.eans.length
    });
  });

  // Jeden Git Tree/Commit obsahuje všechny změněné hodinové soubory
  // i odpovídající měsíční SDS JSON.
  var publishFiles = [];
  hourlyFiles.forEach(function (file) {
    publishFiles.push({ path: file.path, bytes: file.bytes, expectedSha: githubBlobShaDavka_(file.bytes), kind: 'hourly' });
  });
  sdsFiles.forEach(function (file) {
    publishFiles.push({ path: file.path, bytes: file.bytes, expectedSha: file.gitSha, kind: 'sds' });
  });

  var treeEntries = [];
  var expectedHashes = {};
  var created = 0;
  var unchanged = 0;
  var sdsCreated = 0;
  publishFiles.forEach(function (file) {
    expectedHashes[file.path] = file.expectedSha;
    if (githubFiles[file.path] === file.expectedSha) {
      unchanged++;
      return;
    }
    var blob = githubApiDavka_(api + '/git/blobs', 'post', token, {
      content: Utilities.base64Encode(file.bytes),
      encoding: 'base64'
    });
    if (!blob || blob.sha !== file.expectedSha) {
      throw new Error('GitHub vytvořil jiný blob hash: ' + file.path);
    }
    treeEntries.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
    if (file.kind === 'hourly') created++;
    else sdsCreated++;
  });

  var committed = false;
  var commitSha = null;
  if (treeEntries.length) {
    var newTree = githubApiDavka_(api + '/git/trees', 'post', token, {
      base_tree: baseTreeSha,
      tree: treeEntries
    });
    var commit = githubApiDavka_(api + '/git/commits', 'post', token, {
      message: 'Aktualizace hodinových EDC dat a SDS – ' + Object.keys(affectedPeriods).sort().join(', '),
      tree: newTree.sha,
      parents: [parentCommitSha]
    });
    var updateResult = githubApiDavka_(api + '/git/refs/heads/' + branch, 'patch', token, {
      sha: commit.sha,
      force: false
    });
    committed = true;
    commitSha = commit.sha;

    try {
      var verifiedCommit = githubApiDavka_(api + '/git/commits/' + commit.sha, 'get', token);
      var verifiedTree = githubApiDavka_(api + '/git/trees/' + verifiedCommit.tree.sha + '?recursive=1', 'get', token);
      if (verifiedTree.truncated) throw new Error('Ověřovací GitHub strom je neúplný.');
      var verified = {};
      (verifiedTree.tree || []).forEach(function (entry) {
        if (entry.type === 'blob') verified[entry.path] = entry.sha;
      });
      Object.keys(expectedHashes).forEach(function (path) {
        if (verified[path] !== expectedHashes[path]) throw new Error('GitHub ověření nesouhlasí: ' + path);
      });
      hourlyFiles.forEach(function (file) {
        if (verified[file.sourcePath] !== file.sourceBlobSha) {
          throw new Error('Původní čtvrthodinový zdroj se při commitu změnil: ' + file.sourcePath);
        }
      });
      sdsFiles.forEach(function (file) {
        if (verified[file.path] !== file.gitSha) throw new Error('SDS JSON nebyl po commitu ověřen: ' + file.path);
      });
    } catch (verifyError) {
      verifyError.githubCommitted = true;
      throw verifyError;
    }
  } else {
    // Opakované spuštění bez změn: ověříme stávající hodinové i SDS soubory.
    Object.keys(expectedHashes).forEach(function (path) {
      if (githubFiles[path] !== expectedHashes[path]) throw new Error('Soubor chybí nebo neodpovídá GitHubu: ' + path);
    });
  }

  return {
    created: created,
    unchanged: unchanged,
    sdsCreated: sdsCreated,
    files: publishFiles.map(function (file) { return file.path; }),
    periods: Object.keys(affectedPeriods).sort(),
    committed: committed,
    commit: commitSha,
    skipped: false
  };
}


// Převede měsíční EDC sestavu na metadata platnosti relací pro SDS.
// Každá dvojice EANd–EANo se předává právě jednou s přesným intervalem.
function sdsParseRelationPeriodsUpload_(csvContent, year, month) {
  var content = String(csvContent || '').replace(/^\uFEFF/, '');
  var firstLine = content.split(/\r?\n/)[0];
  var delimiter = zjistiOddelovacCSV_(firstLine);
  var rows = Utilities.parseCsv(content, delimiter);
  if (!rows || rows.length < 2) {
    throw new Error('Měsíční EDC sestava neobsahuje datové řádky.');
  }

  function norm(value) {
    return String(value == null ? '' : value).trim().toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, '');
  }
  var header = rows[0].map(norm);
  var indexes = {};
  header.forEach(function(name, index) { indexes[name] = index; });

  ['eano', 'datumod', 'datumdo'].forEach(function(name) {
    if (indexes[name] === undefined) {
      throw new Error('V měsíční EDC sestavě chybí sloupec ' + name + '.');
    }
  });

  function isoDate(value, label, rowNumber) {
    var raw = String(value == null ? '' : value).trim();
    var match = raw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    var y, m, d;
    if (match) {
      d = Number(match[1]); m = Number(match[2]); y = Number(match[3]);
    } else {
      match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (match) {
        y = Number(match[1]); m = Number(match[2]); d = Number(match[3]);
      }
    }
    if (!match) {
      throw new Error('Neplatné ' + label + ' v EDC sestavě, řádek ' + rowNumber + ': ' + raw);
    }
    var check = new Date(Date.UTC(y, m - 1, d));
    if (m < 1 || m > 12 || d < 1 ||
        check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 ||
        check.getUTCDate() !== d) {
      throw new Error('Neplatné kalendářní ' + label + ' v EDC sestavě, řádek ' + rowNumber + ': ' + raw);
    }
    return String(y).padStart(4, '0') + '-' +
      String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }

  var result = [];
  var seen = {};
  rows.slice(1).forEach(function(row, index) {
    var rowNumber = index + 2;
    if (!row || !row.some(function(v) { return String(v == null ? '' : v).trim() !== ''; })) return;

    var eanO = String(row[indexes.eano] || '').trim();
    if (!/^\d{18}$/.test(eanO)) {
      throw new Error('Neplatné EANo v EDC sestavě, řádek ' + rowNumber + ': ' + eanO);
    }
    var dateFrom = isoDate(row[indexes.datumod], 'DatumOd', rowNumber);
    var dateTo = isoDate(row[indexes.datumdo], 'DatumDo', rowNumber);
    if (dateFrom > dateTo) {
      throw new Error('DatumOd je po DatumDo v EDC sestavě, řádek ' + rowNumber + '.');
    }

    for (var i = 1; i <= 5; i++) {
      var column = indexes['eand' + i];
      if (column === undefined) continue;
      var eanD = String(row[column] || '').trim();
      if (!eanD) continue;
      if (!/^\d{18}$/.test(eanD)) {
        throw new Error('Neplatné EANd' + i + ' v EDC sestavě, řádek ' + rowNumber + ': ' + eanD);
      }
      var key = eanD + '-' + eanO;
      if (seen[key]) {
        throw new Error('Dvojice EANd–EANo je v EDC sestavě uvedena vícekrát: ' + key);
      }
      seen[key] = true;
      result.push({
        eanD: eanD,
        eanO: eanO,
        dateFrom: dateFrom,
        dateTo: dateTo
      });
    }
  });

  if (!result.length) {
    throw new Error('Měsíční EDC sestava neobsahuje žádnou platnou relaci EANd–EANo.');
  }
  return result;
}

function sdsSha256_(bytes) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)
    .map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); })
    .join('');
}

// Převod EDC čtvrthodin na hodinové součty. Časové pořadí vstupu zachovává
// obě opakované hodiny při podzimním přechodu na zimní čas.
function vytvoritHodinovyEDCObsah_(sourceContent, type, sourceName) {
  const content = String(sourceContent || '').replace(/^\uFEFF/, '');
  const firstLine = content.split(/\r?\n/)[0];
  const delimiter = zjistiOddelovacCSV_(firstLine);
  if (delimiter !== ';') throw new Error('EDC CSV musí používat středník: ' + sourceName);
  const rows = Utilities.parseCsv(content, delimiter);
  if (!rows || rows.length < 2) throw new Error('EDC CSV neobsahuje datové řádky: ' + sourceName);
  const header = rows[0];
  if (header.length < 4 || header[0] !== 'Datum' || header[1] !== 'Cas od' || header[2] !== 'Cas do') {
    throw new Error('Neočekávaná hlavička EDC CSV: ' + sourceName);
  }
  const detectedType = urciTypCSV_(sourceName, header, rows);
  if (detectedType !== type) throw new Error('Typ EDC CSV neodpovídá obsahu: ' + sourceName);

  const dataRows = rows.slice(1).filter(function(row) {
    return row && row.some(function(cell){return String(cell == null ? '' : cell).trim() !== '';});
  });
  if (!dataRows.length) throw new Error('EDC CSV neobsahuje žádné intervaly: ' + sourceName);

  const output = [[ 'Datum', 'Hodina', 'Poradi', 'Intervalu' ].concat(header.slice(3))];
  const occurrenceByDateHour = {};
  let previousDate = null;
  let previousHour = null;
  let index = 0;
  while (index < dataRows.length) {
    const first = dataRows[index];
    if (first.length !== header.length) throw new Error('Nesprávný počet sloupců v řádku ' + (index + 2) + ': ' + sourceName);
    const date = String(first[0] || '').trim();
    const timeMatch = String(first[1] || '').trim().match(/^(\d{2}):(\d{2})$/);
    if (!/^\d{2}\.\d{2}\.\d{4}$/.test(date) || !timeMatch) {
      throw new Error('Neplatné datum nebo čas v řádku ' + (index + 2) + ': ' + sourceName);
    }
    const hour = Number(timeMatch[1]);
    const minute = Number(timeMatch[2]);
    if (hour < 0 || hour > 23 || minute !== 0) {
      throw new Error('Hodinová skupina nezačíná na celé hodině: ' + date + ' ' + first[1]);
    }
    const dateParts = date.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    const dateStamp = Date.UTC(Number(dateParts[3]), Number(dateParts[2]) - 1, Number(dateParts[1]));
    const validDate = new Date(dateStamp);
    if (validDate.getUTCFullYear() !== Number(dateParts[3]) ||
        validDate.getUTCMonth() !== Number(dateParts[2]) - 1 ||
        validDate.getUTCDate() !== Number(dateParts[1])) {
      throw new Error('Neplatné kalendářní datum: ' + date);
    }
    const key = date + '|' + hour;
    const occurrence = (occurrenceByDateHour[key] || 0) + 1;
    occurrenceByDateHour[key] = occurrence;
    if (occurrence > 2) throw new Error('Hodina se v jednom dni opakuje více než dvakrát: ' + key);

    if (previousDate !== null) {
      if (date === previousDate) {
        if (hour === previousHour) {
          // Opakovaná 02:00 je povolena pouze při podzimním přechodu.
          if (occurrence !== 2 || hour !== 2 || !jePosledniNedeleRijen_(date)) {
            throw new Error('Neplatné opakování hodiny: ' + date + ' ' + hour);
          }
        } else if (hour !== previousHour + 1 &&
                   !(previousHour === 1 && hour === 3 && jePosledniNedeleBrezen_(date))) {
          throw new Error('V EDC CSV chybí hodinový interval mezi ' + date + ' ' + previousHour + ':00 a ' + hour + ':00.');
        }
      } else {
        const previousParts = previousDate.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
        const previousStamp = Date.UTC(Number(previousParts[3]), Number(previousParts[2]) - 1, Number(previousParts[1]));
        if (dateStamp !== previousStamp + 86400000 || previousHour !== 23 || hour !== 0) {
          throw new Error('Datum nebo hodinová návaznost v EDC CSV není úplná: ' + previousDate + ' → ' + date);
        }
      }
    }
    const hourRows = dataRows.slice(index, index + 4);
    if (hourRows.length !== 4) throw new Error('Neúplná hodinová skupina na konci souboru: ' + date + ' ' + hour + ':00');
    const sums = new Array(header.length - 3).fill(0);
    const hasValue = new Array(header.length - 3).fill(false);
    const precisions = new Array(header.length - 3).fill(0);

    hourRows.forEach(function(row, q) {
      if (!row || row.length !== header.length) throw new Error('Nesprávný počet sloupců v EDC řádku ' + (index + q + 2));
      const rowDate = String(row[0] || '').trim();
      const startMatch = String(row[1] || '').trim().match(/^(\d{2}):(\d{2})$/);
      const endMatch = String(row[2] || '').trim().match(/^(\d{2}):(\d{2})$/);
      if (rowDate !== date || !startMatch || Number(startMatch[1]) !== hour || Number(startMatch[2]) !== q * 15) {
        throw new Error('Čtvrthodinové intervaly nejsou úplné nebo navazující: ' + date + ' ' + hour + ':00, řádek ' + (index + q + 2));
      }
      if (!endMatch) throw new Error('Neplatný konec intervalu v řádku ' + (index + q + 2));
      const expectedEndMinutes = (hour * 60 + q * 15 + 15) % 1440;
      const actualEndMinutes = Number(endMatch[1]) * 60 + Number(endMatch[2]);
      const springClockJump = q === 3 && hour === 1 && jePosledniNedeleBrezen_(date);
      if (actualEndMinutes !== expectedEndMinutes &&
          !(springClockJump && actualEndMinutes === 180)) {
        throw new Error('Neočekávaný konec čtvrthodinového intervalu v řádku ' + (index + q + 2));
      }

      for (let col = 3; col < header.length; col++) {
        const raw = String(row[col] == null ? '' : row[col]).trim();
        if (raw === '') continue; // Prázdné buňky se nikdy nepřevádějí na nulu.
        const numberMatch = raw.match(/^([+-]?\d+)(?:,(\d+)|\.(\d+))?$/);
        if (!numberMatch) throw new Error('Nečíselná hodnota "' + raw + '" ve sloupci ' + header[col] + ', řádek ' + (index + q + 2));
        const decimals = numberMatch[2] || numberMatch[3] || '';
        if (decimals.length > 6) throw new Error('Hodnota má více než 6 desetinných míst: ' + raw);
        const scaled = Math.round(Number(raw.replace(',', '.')) * 1000000);
        if (!isFinite(scaled)) throw new Error('Neplatná číselná hodnota: ' + raw);
        sums[col - 3] += scaled;
        hasValue[col - 3] = true;
        precisions[col - 3] = Math.max(precisions[col - 3], decimals.length);
      }
    });

    const values = sums.map(function(sum, col) {
      if (!hasValue[col]) return '';
      return (sum / 1000000).toFixed(precisions[col]).replace('.', ',');
    });
    output.push([date, String(hour), String(occurrence), '4'].concat(values));
    previousDate = date;
    previousHour = hour;
    index += 4;
  }

  const csv = output.map(function(row) {
    return row.map(function(value) {
      const text = String(value == null ? '' : value);
      return /[;"\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    }).join(';');
  }).join('\r\n') + '\r\n';
  return {content:csv, rows:output.length - 1};
}

function jePosledniNedeleRijen_(dateText) {
  const match = String(dateText || '').match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!match || Number(match[2]) !== 10) return false;
  const date = new Date(Date.UTC(Number(match[3]), 9, Number(match[1])));
  if (date.getUTCDay() !== 0) return false;
  const lastDay = new Date(Date.UTC(Number(match[3]), 10, 0)).getUTCDate();
  return Number(match[1]) + 7 > lastDay;
}

function jePosledniNedeleBrezen_(dateText) {
  const match = String(dateText || '').match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!match || Number(match[2]) !== 3) return false;
  const date = new Date(Date.UTC(Number(match[3]), 2, Number(match[1])));
  if (date.getUTCDay() !== 0) return false;
  const lastDay = new Date(Date.UTC(Number(match[3]), 3, 0)).getUTCDate();
  return Number(match[1]) + 7 > lastDay;
}

function githubBlobShaDavka_(bytes) {
  const prefix = 'blob ' + bytes.length + '\0';
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_1,
    Utilities.newBlob(prefix).getBytes().concat(bytes)
  );
  return digest.map(function(b) {
    return ('0' + ((b + 256) % 256).toString(16)).slice(-2);
  }).join('');
}

// GitHub API pomocná funkce.
function githubApiDavka_(url, method, token, payload) {
  const options = {
    method: method,
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    },
    muteHttpExceptions: true
  };

  if (payload !== undefined) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(payload);
  }

  const response = UrlFetchApp.fetch(url, options);
  const code = response.getResponseCode();

  if (code < 200 || code >= 300) {
    throw new Error(
      'GitHub API HTTP ' + code + ': ' + response.getContentText()
    );
  }

  const text = response.getContentText();
  return text ? JSON.parse(text) : {};
}


// Synchronizuje všechny CSV daného roku jedním atomickým Git commitem.
function synchronizovatRokyNaGitHubu_(foldersByYear, preserveAllPaths, additionalPurgedPaths, confirmationByPath) {
  const purgedPaths = Array.from(new Set((preserveAllPaths ? [] : [
    'DATA_WEB/2026/data_edc/edc_sdileni_sk-EnerkomJBC_01_2026-11.csv',
    'DATA_WEB/2026/data_edc/edc_vyroba_sk-EnerkomJBC_01_2026-11.csv',
    'DATA_WEB/2026/data_edc/edc_vyroba_sk-EnerkomJBC_01_2026-11_OLD_2026-11-26.csv',
    'DATA_WEB/2026/data_marfy/prehled_sdileni_skupiny_sk-EnerkomJBC_01_za_obdobi_01-11-2026_18-11-2026_OLD_2026-11-18.csv',
    'DATA_WEB/2026/data_marfy/prehled_sdileni_skupiny_sk-EnerkomJBC_01_za_obdobi_01-11-2026_21-11-2026_OLD_2026-11-21.csv',
    'DATA_WEB/2026/data_marfy/prehled_sdileni_skupiny_sk-EnerkomJBC_01_za_obdobi_01-11-2026_23-11-2026_OLD_2026-11-23.csv'
  ]).concat(additionalPurgedPaths || [])));
  const purgedPathSet = new Set(purgedPaths);
  const repo = 'EnerkomJbc/EnerkomJBC';
  const branch = 'main';
  const token = PropertiesService.getScriptProperties()
    .getProperty('GITHUB_TOKEN');

  if (!token) throw new Error('Chybí GITHUB_TOKEN.');

  const api = 'https://api.github.com/repos/' + repo;
  const ref = githubApiDavka_(
    api + '/git/ref/heads/' + branch, 'get', token
  );
  const parentCommitSha = ref.object.sha;

  const parentCommit = githubApiDavka_(
    api + '/git/commits/' + parentCommitSha, 'get', token
  );
  const baseTreeSha = parentCommit.tree.sha;

  const treeData = githubApiDavka_(
    api + '/git/trees/' + baseTreeSha + '?recursive=1', 'get', token
  );

  if (treeData.truncated) {
    throw new Error(
      'GitHub vrátil neúplný strom souborů; synchronizace zastavena.'
    );
  }

  const githubFiles = {};
  (treeData.tree || []).forEach(function(entry) {
    if (entry.type === 'blob') githubFiles[entry.path] = entry.sha;
  });

  let localFiles = [];
  Object.keys(foldersByYear).forEach(function(year) {
    const folders = foldersByYear[year];

    [
      { folder: folders.marfy, path: 'DATA_WEB/' + year + '/data_marfy' },
      { folder: folders.edc, path: 'DATA_WEB/' + year + '/data_edc' }
    ].forEach(function(group) {
      const files = group.folder.getFiles();
      while (files.hasNext()) {
        const file = files.next();
        if (!/\.csv$/i.test(file.getName())) continue;

        const blob = file.getBlob();
        const bytes = blob.getBytes();
        const path = group.path + '/' + file.getName();
        if (purgedPathSet.has(path)) continue;
        const prefix = 'blob ' + bytes.length + '\0';
        const gitBlobHash = Utilities.computeDigest(
          Utilities.DigestAlgorithm.SHA_1,
          Utilities.newBlob(prefix).getBytes().concat(bytes)
        ).map(function(b) {
          return ('0' + ((b + 256) % 256).toString(16)).slice(-2);
        }).join('');

        const content = blob.getDataAsString('UTF-8').replace(/^\uFEFF/, '');
        const rows = Utilities.parseCsv(
          content,
          zjistiOddelovacCSV_(content.split(/\r?\n/)[0])
        );
        const type = urciTypCSV_(file.getName(), rows[0], rows);

        // Původní stažený EDC export může obsahovat více měsíců DatumOd.
        // Je pouze archivním snapshotem; do manifestu vstupují jeho rozdělené měsíční soubory.
        if (jeArchivniExportEdcSestavy_(type, file.getName())) {
          const archiveParts = rozdelitEdcSestavuPoMesicich_(rows);
          if (!archiveParts || !archiveParts.length) {
            throw new Error('Archivní EDC export neobsahuje ověřitelné měsíční části: ' + file.getName());
          }
          Logger.log('GITHUB MANIFEST: archivní víceměsíční EDC export ověřen a vynechán z manifestu: ' + file.getName());
          return;
        }

        const periodRaw = urciObdobiDavky_(type, file.getName(), rows);
        let period = String(periodRaw || '').trim();
        const monthYear = period.match(/(0?[1-9]|1[0-2])\/(\d{4})/);
        const firstDate = period.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
        if (monthYear) {
          period = monthYear[2] + '-' + String(monthYear[1]).padStart(2, '0');
        } else if (firstDate) {
          // Rozsah EDC má tvar DD.MM.YYYY až DD.MM.YYYY;
          // pro kalendář používáme měsíc a rok skutečného prvního data.
          period = firstDate[3] + '-' + String(firstDate[2]).padStart(2, '0');
        } else if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
          throw new Error('Nelze převést období do manifestu YYYY-MM: ' + periodRaw);
        }

        let source = type.indexOf('MARFY_') === 0 ? 'MARFY' : 'EDC';
        let manifestType = ({
          MARFY_PREHLED: 'marfy_prehled',
          MARFY_SESTAVA: 'marfy_sestava',
          EDC_VYROBA: 'edc_vyroba',
          EDC_SDILENI: 'edc_sdileni',
          EDC_SESTAVA: 'edc_sestava'
        })[type];
        if (!manifestType) {
          throw new Error('Nelze určit typ CSV pro manifest: ' + file.getName());
        }
        if (!period || period === 'NEZJIŠTĚNO') {
          throw new Error('Nelze určit období CSV pro manifest: ' + file.getName());
        }

        let groupName = 'EnerkomJBC_01';
        if (source === 'MARFY') {
          let match = file.getName().match(/sk-([^_]+(?:_[^_]+)*)_(?:za_obdobi|\d{4}-\d{2})/i);
          if (match) groupName = match[1];
        }

        const uploadedAt = (confirmationByPath && confirmationByPath[path]) || nahranoZPopisuDavky_(file.getDescription());
        const manifestEntry = {
          name: file.getName(),
          path: path,
          source: source,
          type: manifestType,
          group: groupName,
          period: period,
          status: 'current'
        };
        if (uploadedAt) {
          manifestEntry.last_confirmed_at = uploadedAt;
          manifestEntry.uploaded_at = uploadedAt; // zpětná kompatibilita se starší verzí webu
        }
        localFiles.push({
          file: file,
          bytes: bytes,
          path: path,
          hash: gitBlobHash,
          manifest: manifestEntry
        });
      }
    });
  });

  const manifestPath = 'DATA_WEB/manifest.json';
  let manifest = {
    schema_version: 1,
    updated: '',
    description: 'Evidence datových souborů používaných aplikací ENERKOM Jablonecko.',
    files: []
  };

  if (githubFiles[manifestPath]) {
    const oldBlob = githubApiDavka_(
      api + '/git/blobs/' + githubFiles[manifestPath], 'get', token
    );
    const decoded = Utilities.newBlob(
      Utilities.base64Decode(oldBlob.content)
    ).getDataAsString('UTF-8');
    const parsed = JSON.parse(decoded);
    if (!parsed || !Array.isArray(parsed.files)) {
      throw new Error('Existující manifest.json nemá očekávanou strukturu.');
    }
    manifest = parsed;
  }

  // Nahrazené revize se nearchivují jako OLD: odstraníme je z manifestu.
  const originalManifestState = JSON.stringify({
    files: manifest.files,
    purged_paths: manifest.purged_paths || []
  });
  manifest.files = manifest.files.filter(function(entry) {
    return entry && entry.path &&
      entry.status !== 'old' &&
      !purgedPathSet.has(entry.path);
  });
  manifest.purged_paths = Array.from(new Set(
    (manifest.purged_paths || []).concat(purgedPaths)
  ));

  const entriesByPath = {};
  manifest.files.forEach(function(entry) {
    if (entry && entry.path) entriesByPath[entry.path] = entry;
  });

  const changes = localFiles.filter(function(item) {
    return githubFiles[item.path] !== item.hash;
  });

  localFiles.forEach(function(item) {
    const previous = entriesByPath[item.path];

    // Každé období má v manifestu pouze aktuální soubor.
    // Nahrazení probíhá přímo v cílovém souboru; staré revize se nearchivují.
    entriesByPath[item.path] = Object.assign({}, previous || {}, item.manifest, {
      status: 'current'
    });
  });

  manifest.files = Object.keys(entriesByPath).sort().map(function(path) {
    return entriesByPath[path];
  });

  // Při opakovaném spuštění beze změn nevytváříme zbytečný GitHub commit.
  const manifestEntriesChanged =
    JSON.stringify({
      files: manifest.files,
      purged_paths: manifest.purged_paths || []
    }) !== originalManifestState;
  const hasPurgedGithubFiles = purgedPaths.some(function(path) {
    return !!githubFiles[path];
  });
  if (changes.length === 0 && !manifestEntriesChanged && !hasPurgedGithubFiles) {
    Logger.log('GITHUB: všechny CSV i manifest.json již odpovídají DATA_WEB.');
    return;
  }

  const dateNow = Utilities.formatDate(
    new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'
  );
  manifest.updated = dateNow;

  const manifestText = JSON.stringify(manifest, null, 2);
  const manifestBytes = Utilities.newBlob(manifestText, 'application/json').getBytes();
  const manifestPrefix = 'blob ' + manifestBytes.length + '\0';
  const manifestHash = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_1,
    Utilities.newBlob(manifestPrefix).getBytes().concat(manifestBytes)
  ).map(function(b) {
    return ('0' + ((b + 256) % 256).toString(16)).slice(-2);
  }).join('');

  const treeEntries = [];

  purgedPaths.forEach(function(path) {
    if (githubFiles[path]) {
      treeEntries.push({
        path: path,
        mode: '100644',
        type: 'blob',
        sha: null
      });
    }
  });

  changes.forEach(function(item) {
    const blob = githubApiDavka_(
      api + '/git/blobs',
      'post',
      token,
      {
        content: Utilities.base64Encode(item.bytes),
        encoding: 'base64'
      }
    );

    if (blob.sha !== item.hash) {
      throw new Error('GitHub vytvořil jiný hash souboru: ' + item.path);
    }

    treeEntries.push({
      path: item.path,
      mode: '100644',
      type: 'blob',
      sha: blob.sha
    });
  });

  if (githubFiles[manifestPath] !== manifestHash) {
    const manifestBlob = githubApiDavka_(
      api + '/git/blobs',
      'post',
      token,
      {
        content: Utilities.base64Encode(manifestBytes),
        encoding: 'base64'
      }
    );

    if (manifestBlob.sha !== manifestHash) {
      throw new Error('GitHub vytvořil jiný hash manifest.json.');
    }

    treeEntries.push({
      path: manifestPath,
      mode: '100644',
      type: 'blob',
      sha: manifestBlob.sha
    });
  }

  if (treeEntries.length === 0) {
    Logger.log('GITHUB: CSV i manifest již odpovídají DATA_WEB.');
    return;
  }

  const newTree = githubApiDavka_(
    api + '/git/trees',
    'post',
    token,
    {
      base_tree: baseTreeSha,
      tree: treeEntries
    }
  );

  const commit = githubApiDavka_(
    api + '/git/commits',
    'post',
    token,
    {
      message: 'Aktualizace dat a manifestu ENERKOM – dávka Upload',
      tree: newTree.sha,
      parents: [parentCommitSha]
    }
  );

  githubApiDavka_(
    api + '/git/refs/heads/' + branch,
    'patch',
    token,
    {
      sha: commit.sha,
      force: false
    }
  );

  try {
    const verifiedCommit = githubApiDavka_(
      api + '/git/commits/' + commit.sha, 'get', token
    );
    const verifiedTree = githubApiDavka_(
      api + '/git/trees/' + verifiedCommit.tree.sha + '?recursive=1',
      'get',
      token
    );

    const verified = {};
    (verifiedTree.tree || []).forEach(function(entry) {
      if (entry.type === 'blob') verified[entry.path] = entry.sha;
    });

    localFiles.forEach(function(item) {
      if (verified[item.path] !== item.hash) {
        throw new Error('GitHub ověření nesouhlasí: ' + item.path);
      }
    });

    if (verified[manifestPath] !== manifestHash) {
      throw new Error('GitHub ověření manifest.json nesouhlasí.');
    }
    purgedPaths.forEach(function(path) {
      if (verified[path]) {
        throw new Error('Nahrazená revize zůstala na GitHubu: ' + path);
      }
    });
  } catch (e) {
    e.githubCommitted = true;
    throw e;
  }

  Logger.log(
    'GITHUB: synchronizace ověřena. CSV: ' + changes.length +
    ' změněných, manifest.json aktualizován/ověřen.'
  );
}

// ======================================================
// DIAGNOSTIKA STRUKTURY EDC
// POUZE ČTENÍ – NIC NEUPRAVUJE
// ======================================================

function diagnostikaStrukturyEDC() {
  const folder = DriveApp.getFolderById(UPLOAD_FOLDER_ID);
  const files = folder.getFiles();

  Logger.log('====================================');
  Logger.log('DIAGNOSTIKA STRUKTURY EDC');
  Logger.log('POUZE ČTENÍ – BEZ ZÁPISU');
  Logger.log('====================================');

  let pocet = 0;

  while (files.hasNext()) {
    const file = files.next();
    if (!/\.csv$/i.test(file.getName())) continue;

    const content = file.getBlob()
      .getDataAsString('UTF-8')
      .replace(/^\uFEFF/, '');

    const delimiter = zjistiOddelovacCSV_(
      content.split(/\r?\n/)[0]
    );

    const rows = Utilities.parseCsv(content, delimiter);
    if (!rows.length) continue;

    const header = rows[0];
    const typ = urciTypCSV_(file.getName(), header, rows);

    if (typ !== 'EDC_VYROBA' && typ !== 'EDC_SDILENI' && typ !== 'EDC_SESTAVA') {
      continue;
    }

    pocet++;

    Logger.log('');
    Logger.log('------------------------------------');
    Logger.log('SOUBOR: ' + file.getName());
    Logger.log('ROZPOZNANÝ TYP: ' + typ);
    Logger.log('VYTVOŘENO: ' + file.getDateCreated());
    Logger.log('POČET SLOUPCŮ: ' + header.length);
    Logger.log('POČET ŘÁDKŮ: ' + rows.length);

    Logger.log('HLAVIČKA – VŠECHNY SLOUPCE:');

    header.forEach(function(value, index) {
      Logger.log((index + 1) + ': ' + value);
    });

    Logger.log('PRVNÍ TŘI DATOVÉ ŘÁDKY:');

    for (let i = 1; i < Math.min(rows.length, 4); i++) {
      Logger.log(
        'ŘÁDEK ' + (i + 1) + ': ' +
        rows[i].map(function(value) {
          return String(value).substring(0, 60);
        }).join(' | ')
      );
    }
  }

  Logger.log('');
  Logger.log('====================================');
  Logger.log('NALEZENÉ EDC SOUBORY: ' + pocet);
  Logger.log('DIAGNOSTIKA DOKONČENA');
  Logger.log('ŽÁDNÝ SOUBOR NEBYL ZMĚNĚN.');
  Logger.log('====================================');
}