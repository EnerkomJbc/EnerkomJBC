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

function requiredString_(value, message) {
  const text = String(value || '').trim();
  if (!text) throw new Error(message);
  return text;
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
