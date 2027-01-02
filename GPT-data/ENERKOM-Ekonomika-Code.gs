/**
 * ENERKOM Jablonecko – společná služba Ekonomika
 * DATUM ÚPRAVY: 02.01.2027
 * VERZE ENERKOMU: V95
 * BUILD ENERKOMU: 3693
 *
 * Účel:
 * - idempotentně založit měsíční Akvizici pro nadcházející období;
 * - ukládat Ekonomika-report do roční struktury DATA_WEB/EKONOMIKA/YYYY/.
 * SDS se vytváří v importním skriptu nezávisle na Ekonomika-reportu.
 */

const EKONOMIKA_CFG = Object.freeze({
  owner: 'EnerkomJbc',
  repo: 'EnerkomJBC',
  branch: 'main',
  api: 'https://api.github.com',
  tokenProperty: 'GITHUB_TOKEN',
  acquisitionRoot: 'DATA_WEB/AKVIZICE',
  economyRoot: 'DATA_WEB/EKONOMIKA',
  eansPath: 'DATA_WEB/CLENOVE/eany.json'
});

function doGet() {
  return jsonOutput_({
    ok: true,
    service: 'ENERKOM – Ekonomika',
    version: 'V95',
    actions: ['ensureUpcomingAcquisitionPeriod', 'saveEconomicReport']
  });
}

function doPost(e) {
  try {
    const body = e && e.postData && e.postData.contents
      ? JSON.parse(e.postData.contents)
      : {};
    const action = String(body.action || '');

    if (action === 'ensureUpcomingAcquisitionPeriod') {
      if (body.role !== 'ADMIN') throw new Error('Operace je dostupná pouze administrátorovi.');
      return jsonOutput_({ ok: true, result: ensureUpcomingAcquisitionPeriod() });
    }

    if (action === 'saveEconomicReport') {
      if (body.role !== 'ADMIN') throw new Error('Uložení reportu je dostupné pouze administrátorovi.');
      return jsonOutput_({ ok: true, result: saveEconomicReport_(body.report) });
    }

    throw new Error('Neznámá API akce: ' + action);
  } catch (err) {
    return jsonOutput_({ ok: false, error: String(err && err.message || err) });
  }
}

function ensureUpcomingAcquisitionPeriod() {
  const next = shiftPeriod_(currentPeriod_(), 1);
  return ensureAcquisitionPeriod_(next);
}

/**
 * Ruční kontrolní vstup. Příklad: ensureAcquisitionPeriod('2027-02').
 * Existující cílový soubor se nikdy nepřepisuje.
 */
function ensureAcquisitionPeriod(period) {
  return ensureAcquisitionPeriod_(period);
}

function installDailyTrigger() {
  const exists = ScriptApp.getProjectTriggers().some(function (trigger) {
    return trigger.getHandlerFunction() === 'ensureUpcomingAcquisitionPeriod';
  });
  if (!exists) {
    ScriptApp.newTrigger('ensureUpcomingAcquisitionPeriod')
      .timeBased()
      .everyDays(1)
      .atHour(3)
      .create();
  }
  return { ok: true, existing: exists, timezone: Session.getScriptTimeZone() };
}

function ensureAcquisitionPeriod_(period) {
  validatePeriod_(period);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Jiná operace Ekonomiky právě upravuje měsíční soubory.');

  try {
    const targetPath = acquisitionPath_(period);
    const target = githubReadFile_(targetPath);
    if (target) {
      return { created: false, exists: true, period: period, path: targetPath };
    }

    const previousPeriod = shiftPeriod_(period, -1);
    const previous = readPeriodJson_([
      acquisitionPath_(previousPeriod),
      EKONOMIKA_CFG.acquisitionRoot + '/' + previousPeriod + '.json'
    ]);
    if (!previous || !previous.document || previous.document.period !== previousPeriod ||
        !Array.isArray(previous.document.assignments)) {
      throw new Error('Nelze založit ' + period + ': chybí nebo je neplatná Akvizice za předchozí období ' + previousPeriod + '.');
    }

    const eansFile = githubReadFile_(EKONOMIKA_CFG.eansPath);
    if (!eansFile) throw new Error('Chybí Kartotéka EAN: ' + EKONOMIKA_CFG.eansPath);
    const eans = JSON.parse(eansFile.content);
    if (!Array.isArray(eans)) throw new Error('Kartotéka EAN nemá očekávané pole.');

    const bounds = periodBounds_(period);
    const skippedEans = [];
    const eligibleEans = [];

    eans.forEach(function (ean) {
      if (!ean || !/^\d{18}$/.test(String(ean.ean || ''))) return;

      if (!isValidIsoDate_(ean.validFrom)) {
        skippedEans.push({
          ean: String(ean.ean),
          reason: 'Chybí nebo je neplatné validFrom.',
          validFrom: ean.validFrom == null ? null : ean.validFrom,
          validTo: ean.validTo == null ? null : ean.validTo
        });
        return;
      }

      const validTo = ean.validTo ? String(ean.validTo) : null;
      if (validTo && !isValidIsoDate_(validTo)) {
        skippedEans.push({
          ean: String(ean.ean),
          reason: 'Hodnota validTo je neplatná.',
          validFrom: ean.validFrom,
          validTo: ean.validTo
        });
        return;
      }

      if (ean.validFrom <= bounds.end && (!validTo || validTo >= bounds.start)) {
        eligibleEans.push(ean);
      }
    });

    const branchCounts = {};
    eligibleEans.forEach(function (ean) {
      const acquirer = ean.acquisitionMemberId ? String(ean.acquisitionMemberId) : '';
      if (!acquirer || ean.validFrom >= bounds.start) return;
      if (ean.validTo && String(ean.validTo) < bounds.start) return;
      branchCounts[acquirer] = (branchCounts[acquirer] || 0) + 1;
    });

    const previousByEan = new Map();
    previous.document.assignments.forEach(function (assignment) {
      if (!assignment || !/^\d{18}$/.test(String(assignment.ean || ''))) {
        throw new Error('Předchozí Akvizice obsahuje neplatný EAN.');
      }
      if (previousByEan.has(assignment.ean)) {
        throw new Error('Předchozí Akvizice obsahuje duplicitní EAN ' + assignment.ean + '.');
      }
      previousByEan.set(assignment.ean, assignment);
    });

    const tierRates = [0.07, 0.08, 0.09, 0.10];
    const assignments = eligibleEans.map(function (ean) {
      const old = previousByEan.get(ean.ean) || {};
      const directAcquirer = Object.prototype.hasOwnProperty.call(old, 'directAcquirerMemberId')
        ? (old.directAcquirerMemberId || null)
        : (ean.acquisitionMemberId || null);
      const indirectAcquirer = old.indirectAcquirerMemberId || null;
      const branchEanCount = directAcquirer ? (branchCounts[directAcquirer] || 0) : 0;
      const branchStage = Math.min(4, Math.max(1, branchEanCount));
      const directTierRatePerKwh = tierRates[branchStage - 1];
      const hasIndirect = Boolean(indirectAcquirer);

      return {
        ean: ean.ean,
        direction: ean.direction || old.direction || null,
        memberId: ean.memberId || old.memberId || null,
        directAcquirerMemberId: directAcquirer,
        indirectAcquirerMemberId: indirectAcquirer,
        directSharePercent: old.directSharePercent == null ? 100 : Number(old.directSharePercent),
        indirectSharePercent: old.indirectSharePercent == null ? 0 : Number(old.indirectSharePercent),
        branchEanCount: branchEanCount,
        branchStage: branchStage,
        directTierRatePerKwh: directTierRatePerKwh,
        directRatePerKwh: hasIndirect ? directTierRatePerKwh : 0.12,
        indirectRatePerKwh: hasIndirect ? Number((0.12 - directTierRatePerKwh).toFixed(2)) : 0
      };
    });

    const seen = new Set();
    assignments.forEach(function (a) {
      if (seen.has(a.ean)) throw new Error('Duplicitní EAN při přípravě období: ' + a.ean);
      seen.add(a.ean);
      if (a.direction !== 'výroba' && a.direction !== 'spotřeba') {
        throw new Error('EAN ' + a.ean + ' nemá platný směr výroba/spotřeba.');
      }
      if (a.directSharePercent < 0 || a.indirectSharePercent < 0 ||
          a.directSharePercent + a.indirectSharePercent !== 100) {
        throw new Error('Neplatné rozdělení podílů u EAN ' + a.ean + '.');
      }
    });

    const output = {
      schemaVersion: previous.document.schemaVersion || 1,
      period: period,
      previousPeriod: previousPeriod,
      inheritedFromPeriod: previousPeriod,
      status: 'open',
      createdAt: new Date().toISOString(),
      source: {
        type: 'carried-forward',
        description: 'Převzetí přiřazení z období ' + previousPeriod +
          ' a přepočet stupňů akvizičních větví pro ' + period + '.'
      },
      rules: Object.assign({}, previous.document.rules || {}, {
        branchCountRule: 'počet všech aktivních EAN přiřazených témuž přímému akvizitorovi s validFrom před prvním dnem období; výroba a spotřeba společně',
        branchCountSource: EKONOMIKA_CFG.eansPath + ' → acquisitionMemberId + validFrom',
        branchStageEffective: 'od následujícího měsíce po validFrom'
      }),
      assignments: assignments,
      dataWarnings: { skippedCount: skippedEans.length, skippedEans: skippedEans },
      notes: Array.isArray(previous.document.notes) ? previous.document.notes.slice() : [],
      commissionEffectiveFrom: previous.document.commissionEffectiveFrom || '2026-11-01',
      commissionRulesVersion: previous.document.commissionRulesVersion || 2
    };

    const content = JSON.stringify(output, null, 2) + '\n';
    githubWriteFile_(targetPath, content, 'Ekonomika: založení Akvizice ' + period, null);
    return {
      created: true,
      exists: false,
      period: period,
      previousPeriod: previousPeriod,
      path: targetPath,
      assignments: assignments.length,
      skippedEanCount: skippedEans.length,
      skippedEans: skippedEans,
      unassignedAcquirers: assignments.filter(function (a) { return !a.directAcquirerMemberId; }).length
    };
  } finally {
    lock.releaseLock();
  }
}

function saveEconomicReport_(report) {
  if (!report || typeof report !== 'object') throw new Error('Chybí objekt Ekonomika-reportu.');
  validatePeriod_(report.period);
  if (report.schemaVersion !== 2) throw new Error('Ekonomika-report musí mít schemaVersion 2.');
  if (report.status !== 'open' && report.status !== 'closed') throw new Error('Neplatný stav Ekonomika-reportu.');
  if (!Array.isArray(report.relations) || !Array.isArray(report.unpricedRelations) ||
      !Array.isArray(report.pricingSnapshot && report.pricingSnapshot.pairs) ||
      !Array.isArray(report.memberAcquisitionTotals) ||
      !report.totals || !report.periodTotals) {
    throw new Error('Ekonomika-report nemá úplnou očekávanou strukturu.');
  }
  if (report.pricingSnapshot.period !== report.period) {
    throw new Error('Cenový snapshot neodpovídá období reportu.');
  }

  const period = report.period;
  const targetPath = economyPath_(period);
  const legacyPath = EKONOMIKA_CFG.economyRoot + '/report-' + period + '.json';
  const existing = githubReadFile_(targetPath);

  if (!existing && githubReadFile_(legacyPath)) {
    throw new Error('Pro období ' + period + ' existuje starý report v ' + legacyPath +
      '. Nejprve proveďte bezpečnou migraci; automat nové cesty nesmí vytvořit druhou kopii.');
  }

  let oldReport = null;
  if (existing) {
    try { oldReport = JSON.parse(existing.content); }
    catch (_) { throw new Error('Existující Ekonomika-report nelze načíst: ' + targetPath); }
    if (oldReport.period !== period) throw new Error('Existující soubor neodpovídá období ' + period + '.');
    if (oldReport.status === 'closed') throw new Error('Uzavřený Ekonomika-report nelze přepsat.');
  }

  const saved = JSON.parse(JSON.stringify(report));
  saved.createdAt = oldReport && oldReport.createdAt ? oldReport.createdAt : (saved.createdAt || new Date().toISOString());
  saved.updatedAt = new Date().toISOString();
  const content = JSON.stringify(saved, null, 2) + '\n';
  githubWriteFile_(targetPath, content, 'Ekonomika: uložení reportu ' + period, existing ? existing.sha : null);
  return { path: targetPath, period: period, status: saved.status, relations: saved.relations.length };
}

function readPeriodJson_(paths) {
  for (let i = 0; i < paths.length; i++) {
    const file = githubReadFile_(paths[i]);
    if (!file) continue;
    try {
      return { path: paths[i], file: file, document: JSON.parse(file.content) };
    } catch (err) {
      throw new Error('JSON nelze načíst: ' + paths[i] + ' – ' + err.message);
    }
  }
  return null;
}

function acquisitionPath_(period) {
  const year = period.slice(0, 4);
  return EKONOMIKA_CFG.acquisitionRoot + '/' + year + '/akvizice-' + period.slice(2) + '.json';
}

function economyPath_(period) {
  const year = period.slice(0, 4);
  return EKONOMIKA_CFG.economyRoot + '/' + year + '/ekonomika-' + period.slice(2) + '.json';
}

function periodBounds_(period) {
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  const start = period + '-01';
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return { start: start, end: end };
}

function currentPeriod_() {
  return Utilities.formatDate(new Date(), 'Europe/Prague', 'yyyy-MM');
}

function shiftPeriod_(period, delta) {
  validatePeriod_(period);
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return date.getUTCFullYear() + '-' + String(date.getUTCMonth() + 1).padStart(2, '0');
}

function isValidIsoDate_(value) {
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(String(value || ''))) return false;
  const parts = String(value).split('-').map(Number);
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return date.getUTCFullYear() === parts[0] &&
    date.getUTCMonth() === parts[1] - 1 &&
    date.getUTCDate() === parts[2];
}

function validatePeriod_(period) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(period || ''))) {
    throw new Error('Neplatné období: ' + period);
  }
}

function githubReadFile_(path) {
  const response = githubRequest_('get', '/contents/' + encodeGitHubPath_(path), null);
  if (response.status === 404) return null;
  if (response.status !== 200) {
    throw new Error('GitHub čtení ' + path + ' selhalo (' + response.status + '): ' + response.text);
  }
  const data = JSON.parse(response.text);
  if (!data || !data.content || data.encoding !== 'base64') {
    throw new Error('GitHub nevrátil obsah souboru ' + path + '.');
  }
  const bytes = Utilities.base64Decode(String(data.content).replace(/\s/g, ''));
  return {
    path: path,
    sha: data.sha,
    content: Utilities.newBlob(bytes).getDataAsString('UTF-8')
  };
}

function githubWriteFile_(path, content, message, sha) {
  const payload = {
    message: message,
    content: Utilities.base64Encode(Utilities.newBlob(content, 'application/json').getBytes()),
    branch: EKONOMIKA_CFG.branch
  };
  if (sha) payload.sha = sha;
  const response = githubRequest_('put', '/contents/' + encodeGitHubPath_(path), payload);
  if (response.status !== 200 && response.status !== 201) {
    throw new Error('GitHub zápis ' + path + ' selhal (' + response.status + '): ' + response.text);
  }
  const data = JSON.parse(response.text);
  return { path: path, sha: data.content && data.content.sha, commit: data.commit && data.commit.sha };
}

function githubRequest_(method, endpoint, payload) {
  const token = PropertiesService.getScriptProperties().getProperty(EKONOMIKA_CFG.tokenProperty);
  if (!token) throw new Error('V projektu nastavte Script Property GITHUB_TOKEN.');
  const options = {
    method: method,
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    },
    muteHttpExceptions: true
  };
  if (payload) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(payload);
  }
  const response = UrlFetchApp.fetch(EKONOMIKA_CFG.api +
    '/repos/' + EKONOMIKA_CFG.owner + '/' + EKONOMIKA_CFG.repo + endpoint, options);
  return { status: response.getResponseCode(), text: response.getContentText() };
}

function encodeGitHubPath_(path) {
  return path.split('/').map(function (part) { return encodeURIComponent(part); }).join('/');
}

function jsonOutput_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
