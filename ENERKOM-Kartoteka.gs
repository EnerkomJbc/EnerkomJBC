/**
 * ENERKOM – Kartotéka
 * Zdrojový kód pro Google Apps Script.
 *
 * Nastavení projektu (Script Properties):
 *   GITHUB_TOKEN = GitHub fine-grained token s Contents: Read and write
 *
 * Nasazení: Web app, Execute as: Me, access: Anyone.
 *
 * DOČASNÝ REŽIM V85:
 * Role ADMIN / ADMIN-KARTOTEKA přichází z přepínačů v UI.
 * Není to autentizace; požadavek lze technicky napodobit.
 * Po zavedení přihlášení se role budou ověřovat podle opravneni.json.
 */

const CFG = Object.freeze({
  owner: 'EnerkomJbc',
  repo: 'EnerkomJBC',
  branch: 'main',
  membersPath: 'DATA_WEB/CLENOVE/clenove.json',
  permissionsPath: 'DATA_WEB/CLENOVE/opravneni.json',
  preferencesPath: 'DATA_WEB/CLENOVE/zvyhodneni.json',
  api: 'https://api.github.com'
});

function doPost(e) {
  try {
    const body = e && e.postData && e.postData.contents
      ? JSON.parse(e.postData.contents)
      : {};
    const action = String(body.action || '');
    let result;

    if (action === 'saveAlias') {
      requireRole_(body.role, ['ADMIN', 'ADMIN-KARTOTEKA']);
      result = saveAlias_(body.memberId, body.aliasName);
    } else if (action === 'setMemberRoles') {
      requireRole_(body.role, ['ADMIN']);
      result = setMemberRoles_(body.memberId, body.roles);
    } else if (action === 'savePreference') {
      requireRole_(body.role, ['ADMIN', 'ADMIN-KARTOTEKA']);
      result = savePreference_(body.preference);
    } else if (action === 'deletePreference') {
      requireRole_(body.role, ['ADMIN', 'ADMIN-KARTOTEKA']);
      result = deletePreference_(body.preferenceId);
    } else if (action === 'savePreferenceNote') {
      requireRole_(body.role, ['ADMIN', 'ADMIN-KARTOTEKA']);
      result = savePreferenceNote_(body.eanId, body.note);
    } else if (action === 'zeroPreferencesForTest') {
      requireRole_(body.role, ['ADMIN', 'ADMIN-KARTOTEKA']);
      result = zeroPreferencesForTest_();
    } else if (action === 'restorePreferencesAfterTest') {
      requireRole_(body.role, ['ADMIN', 'ADMIN-KARTOTEKA']);
      result = restorePreferencesAfterTest_();
    } else {
      throw new Error('Neznámá operace.');
    }

    return json_({ ok: true, result: result });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function requireRole_(role, allowed) {
  const normalized = String(role || '').toUpperCase();
  if (allowed.indexOf(normalized) < 0) {
    throw new Error('Pro tuto operaci není zvolen odpovídající režim.');
  }
}

function saveAlias_(memberId, aliasName) {
  memberId = requiredString_(memberId, 'Chybí ID člena.');
  if (typeof aliasName !== 'string' || aliasName.length > 120) {
    throw new Error('Alias musí být text do 120 znaků.');
  }

  return withLock_(function () {
    const file = githubGet_(CFG.membersPath);
    const members = JSON.parse(file.text);
    if (!Array.isArray(members)) throw new Error('clenove.json nemá očekávanou strukturu pole.');
    const member = members.find(function (item) { return item.id === memberId; });
    if (!member) throw new Error('Člen s daným ID nebyl nalezen.');

    member.aliasName = aliasName.trim();
    githubPut_(CFG.membersPath, JSON.stringify(members, null, 2) + '\n',
      file.sha, 'Kartotéka: změna aliasu člena ' + memberId);
    return { memberId: memberId, aliasName: member.aliasName };
  });
}

function setMemberRoles_(memberId, roles) {
  memberId = requiredString_(memberId, 'Chybí ID člena.');
  if (!Array.isArray(roles)) throw new Error('Role musí být pole.');
  const allowed = ['ADMIN', 'ADMIN-KARTOTEKA'];
  const cleanRoles = Array.from(new Set(roles.map(function (role) {
    return String(role).toUpperCase();
  })));
  if (cleanRoles.some(function (role) { return allowed.indexOf(role) < 0; })) {
    throw new Error('Neznámá role.');
  }

  return withLock_(function () {
    const file = githubGet_(CFG.permissionsPath);
    const data = JSON.parse(file.text);
    if (!data || !Array.isArray(data.members)) {
      throw new Error('opravneni.json nemá očekávanou strukturu.');
    }
    let record = data.members.find(function (item) { return item.memberId === memberId; });
    if (!record) {
      record = { memberId: memberId, roles: [] };
      data.members.push(record);
    }
    record.roles = cleanRoles;
    githubPut_(CFG.permissionsPath, JSON.stringify(data, null, 2) + '\n',
      file.sha, 'Kartotéka: změna oprávnění člena ' + memberId);
    return { memberId: memberId, roles: record.roles };
  });
}


function savePreference_(input) {
  if (!input || typeof input !== 'object') throw new Error('Chybí zvýhodňovací relace.');
  const id = requiredString_(input.id, 'Chybí ID relace.');
  const consumerEanId = requiredString_(input.consumerEanId, 'Vyber odběrný EAN.');
  const sourceEanId = requiredString_(input.sourceEanId, 'Vyber výrobní EAN.');
  const relation = String(input.relation || '').trim().slice(0, 160);
  const percent = Number(input.percent);
  if (!Number.isFinite(percent) || percent <= 0 || percent > 100) throw new Error('Zvýhodnění musí být větší než 0 % a nejvýše 100 %.');
  if (consumerEanId === sourceEanId) throw new Error('Odběrný a výrobní EAN nemohou být stejné.');
  return withLock_(function () {
    const file = githubGet_(CFG.preferencesPath);
    const data = JSON.parse(file.text);
    if (!data || !Array.isArray(data.preferences)) throw new Error('zvyhodneni.json nemá očekávanou strukturu.');
    if (data.testBackup && Array.isArray(data.testBackup.preferences)) {
      throw new Error('Během testovacího nulování nelze měnit relace. Nejprve obnovte původní soupisku.');
    }
    const consumerFile = githubGet_('DATA_WEB/CLENOVE/eany.json');
    const eans = JSON.parse(consumerFile.text);
    const consumer = eans.find(function (item) { return item.id === consumerEanId; });
    const source = eans.find(function (item) { return item.id === sourceEanId; });
    if (!consumer || consumer.direction !== 'spotřeba') throw new Error('Vybraný odběrný EAN nebyl nalezen.');
    if (!source || source.direction !== 'výroba') throw new Error('Vybraný výrobní EAN nebyl nalezen.');
    const duplicate = data.preferences.find(function (item) {
      return item.id !== id && item.consumerEanId === consumerEanId && item.sourceEanId === sourceEanId;
    });
    if (duplicate) throw new Error('Tato dvojice odběrného a výrobního EAN už má zvýhodnění.');
    const total = data.preferences.reduce(function (sum, item) {
      return sum + (item.sourceEanId === sourceEanId && item.id !== id ? Number(item.percent) || 0 : 0);
    }, 0) + percent;
    if (total > 100.000001) throw new Error('Tato FVE by rozdávala ' + total.toFixed(2).replace('.', ',') + ' %. Limit je 100 %.');
    const now = new Date().toISOString();
    let record = data.preferences.find(function (item) { return item.id === id; });
    if (!record) {
      record = { id: id, createdAt: now };
      data.preferences.push(record);
    }
    record.consumerEanId = consumerEanId;
    record.sourceEanId = sourceEanId;
    record.relation = relation;
    record.percent = percent;
    record.updatedAt = now;
    githubPut_(CFG.preferencesPath, JSON.stringify(data, null, 2) + '\n',
      file.sha, 'Kartotéka: úprava zvýhodnění ' + id);
    return { preference: record, sourceTotal: total };
  });
}

function deletePreference_(preferenceId) {
  preferenceId = normalizePreferenceId_(preferenceId);
  if (!preferenceId) throw new Error('Chybí ID zvýhodnění.');
  return withLock_(function () {
    const file = githubGet_(CFG.preferencesPath);
    const data = JSON.parse(file.text);
    if (!data || !Array.isArray(data.preferences)) throw new Error('zvyhodneni.json nemá očekávanou strukturu.');
    if (data.testBackup && Array.isArray(data.testBackup.preferences)) {
      throw new Error('Během testovacího nulování nelze měnit relace. Nejprve obnovte původní soupisku.');
    }
    const before = data.preferences.length;
    data.preferences = data.preferences.filter(function (item) {
      return normalizePreferenceId_(item.id) !== preferenceId;
    });
    if (data.preferences.length === before) throw new Error('Zvýhodnění nebylo nalezeno.');
    githubPut_(CFG.preferencesPath, JSON.stringify(data, null, 2) + '\n',
      file.sha, 'Kartotéka: zrušení zvýhodnění ' + preferenceId);
    return { deleted: preferenceId };
  });
}

function zeroPreferencesForTest_() {
  return withLock_(function () {
    const file = githubGet_(CFG.preferencesPath);
    const data = JSON.parse(file.text);
    if (!data || !Array.isArray(data.preferences)) throw new Error('zvyhodneni.json nemá očekávanou strukturu.');
    if (data.testBackup && Array.isArray(data.testBackup.preferences)) {
      throw new Error('Testovací nulování už je aktivní. Nejprve obnovte původní soupisku.');
    }
    if (!data.preferences.length) throw new Error('Soupiska už je prázdná; není co dočasně nulovat.');
    data.testBackup = {
      createdAt: new Date().toISOString(),
      preferences: data.preferences
    };
    const count = data.preferences.length;
    data.preferences = [];
    githubPut_(CFG.preferencesPath, JSON.stringify(data, null, 2) + '\n',
      file.sha, 'Kartotéka: dočasné nulování zvýhodnění pro TEST');
    return { zeroed: true, count: count };
  });
}

function restorePreferencesAfterTest_() {
  return withLock_(function () {
    const file = githubGet_(CFG.preferencesPath);
    const data = JSON.parse(file.text);
    if (!data || !Array.isArray(data.preferences)) throw new Error('zvyhodneni.json nemá očekávanou strukturu.');
    if (!data.testBackup || !Array.isArray(data.testBackup.preferences)) {
      throw new Error('Záloha testovací soupisky nebyla nalezena.');
    }
    const restored = data.testBackup.preferences;
    data.preferences = restored;
    delete data.testBackup;
    githubPut_(CFG.preferencesPath, JSON.stringify(data, null, 2) + '\n',
      file.sha, 'Kartotéka: obnovení zvýhodnění po TESTU');
    return { restored: true, count: restored.length };
  });
}

function savePreferenceNote_(eanId, note) {
  eanId = requiredString_(eanId, 'Chybí ID EAN.');
  if (typeof note !== 'string' || note.length > 5000) throw new Error('Poznámka musí být text do 5 000 znaků.');
  return withLock_(function () {
    const file = githubGet_(CFG.preferencesPath);
    const data = JSON.parse(file.text);
    if (!data || !Array.isArray(data.preferences) || !data.notes) throw new Error('zvyhodneni.json nemá očekávanou strukturu.');
    if (note.trim()) data.notes[eanId] = note.trim();
    else delete data.notes[eanId];
    githubPut_(CFG.preferencesPath, JSON.stringify(data, null, 2) + '\n',
      file.sha, 'Kartotéka: poznámka návazností EAN ' + eanId);
    return { eanId: eanId, note: note.trim() };
  });
}

function githubGet_(path) {
  const response = githubRequest_('get', path);
  const decoded = Utilities.newBlob(
    Utilities.base64Decode(response.content.replace(/\s/g, ''))
  ).getDataAsString('UTF-8');
  return { text: decoded, sha: response.sha };
}

function githubPut_(path, content, sha, message) {
  const encoded = Utilities.base64Encode(
    Utilities.newBlob(content, 'application/json').getBytes()
  );
  return githubRequest_('put', path, {
    message: message,
    content: encoded,
    sha: sha,
    branch: CFG.branch
  });
}

function githubRequest_(method, path, payload) {
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('V Apps Script chybí Script Property GITHUB_TOKEN.');
  const url = CFG.api + '/repos/' + CFG.owner + '/' + CFG.repo +
    '/contents/' + path.split('/').map(encodeURIComponent).join('/');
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
  const response = UrlFetchApp.fetch(url, options);
  const code = response.getResponseCode();
  const text = response.getContentText();
  if (code < 200 || code >= 300) {
    throw new Error('GitHub API odmítlo operaci (HTTP ' + code + '): ' + text.slice(0, 500));
  }
  return JSON.parse(text);
}

function withLock_(callback) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return callback(); }
  finally { lock.releaseLock(); }
}

function normalizePreferenceId_(value) {
  return String(value == null ? '' : value).trim();
}

function requiredString_(value, message) {
  const text = String(value || '').trim();
  if (!text) throw new Error(message);
  return text;
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
