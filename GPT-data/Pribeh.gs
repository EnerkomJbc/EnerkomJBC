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
