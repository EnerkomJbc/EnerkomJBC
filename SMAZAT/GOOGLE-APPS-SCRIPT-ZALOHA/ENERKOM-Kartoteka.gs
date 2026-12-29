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
  billingPath: 'DATA_WEB/fakturace-nastaveni.json',
  api: 'https://api.github.com'
});

function doPost(e) {
  try {
    const body = e && e.postData && e.postData.contents
      ? JSON.parse(e.postData.contents)
      : {};
    const action = String(body.action || '');
    Logger.log('KARTOTEKA POST | start | action=' + action + ' | role=' + String(body.role || ''));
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
    } else if (action === 'setPreferenceMode') {
      requireRole_(body.role, ['ADMIN', 'ADMIN-KARTOTEKA']);
      result = setPreferenceMode_(body.mode);
    } else if (action === 'saveBillingSettings') {
      requireRole_(body.role, ['ADMIN', 'ADMIN-KARTOTEKA']);
      result = saveBillingSettings_(body.memberId, body.settings);
    } else if (action === 'saveEconomicPricing') {
      requireRole_(body.role, ['ADMIN']);
      result = saveEconomicPricing_(body.archive);
    } else if (action === 'saveEconomicReport') {
      requireRole_(body.role, ['ADMIN']);
      result = saveEconomicReport_(body.report);
    } else if (action === 'analyzeDocument') {
      result = analyzeDocument_(body);
    } else if (action === 'ensurePreferencePeriod') {
      result = ensurePreferenceArchive_();
    } else {
      throw new Error('Neznámá operace.');
    }

    Logger.log('KARTOTEKA POST | success | action=' + action);
    return json_({ ok: true, result: result });
  } catch (err) {
    const errorText = String(err && err.stack || err);
    Logger.log('KARTOTEKA POST | ERROR | ' + errorText);
    try {
      const diagnostic = {
        createdAt: new Date().toISOString(),
        action: String((e && e.postData && e.postData.contents) ? (JSON.parse(e.postData.contents).action || '') : ''),
        error: String(err && err.message || err),
        stack: errorText
      };
      const path = 'DATA_WEB/CLENOVE/diagnostika/kartoteka-error-' + Date.now() + '.json';
      githubRequest_('put', path, {
        message: 'Kartotéka: diagnostika chyby ukládání',
        content: Utilities.base64Encode(Utilities.newBlob(JSON.stringify(diagnostic, null, 2) + '\n', 'application/json').getBytes()),
        branch: CFG.branch
      });
    } catch (diagnosticError) {
      Logger.log('KARTOTEKA DIAGNOSTIKA SELHALA | ' + String(diagnosticError && diagnosticError.stack || diagnosticError));
    }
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


function saveBillingSettings_(memberId, settings) {
  memberId = requiredString_(memberId, 'Chybí ID člena.');
  if (!settings || typeof settings !== 'object') throw new Error('Chybí nastavení fakturace.');
  var grouping = String(settings.grouping || '');
  var periodicity = String(settings.periodicity || '');
  var limit = settings.limit == null || settings.limit === '' ? null : Number(settings.limit);
  if (grouping !== 'samostatne' && grouping !== 'spolecne') throw new Error('Neplatný způsob sdružení fakturace.');
  if (['mesicne', 'ctvrtletne', 'rocne', 'dle_limitu'].indexOf(periodicity) < 0) throw new Error('Neplatná periodicita fakturace.');
  if (periodicity === 'dle_limitu' && (!Number.isFinite(limit) || limit <= 0)) throw new Error('Pro fakturaci dle limitu zadejte kladnou částku.');
  if (periodicity !== 'dle_limitu') limit = null;

  return withLock_(function () {
    var memberFile = githubGet_(CFG.membersPath);
    var members = JSON.parse(memberFile.text);
    if (!Array.isArray(members) || !members.some(function (item) { return item.id === memberId; })) {
      throw new Error('Člen s daným ID nebyl nalezen.');
    }
    var file = githubGet_(CFG.billingPath);
    var data = JSON.parse(file.text);
    if (!data || data.schemaVersion !== 1 || !Array.isArray(data.members)) {
      throw new Error('fakturace-nastaveni.json nemá očekávanou strukturu.');
    }
    var record = data.members.find(function (item) { return item.memberId === memberId; });
    if (!record) {
      record = { memberId: memberId };
      data.members.push(record);
    }
    Object.assign(record, { grouping: grouping, periodicity: periodicity, limit: limit });
    data.updatedAt = new Date().toISOString();
    githubPut_(CFG.billingPath, JSON.stringify(data, null, 2) + '\n',
      file.sha, 'Fakturace: nastavení člena ' + memberId);
    return { memberId: memberId, settings: { grouping: grouping, periodicity: periodicity, limit: limit }, updatedAt: data.updatedAt };
  });
}


function saveEconomicPricing_(archive) {
  if (!archive || archive.schemaVersion !== 1 || !Array.isArray(archive.periods)) throw new Error('Neplatná evidence cenových skupin.');
  return withLock_(function () {
    var path='DATA_WEB/EKONOMIKA/cenove-skupiny.json', file=null;
    try { file=githubGet_(path); } catch (e) {}
    var content=JSON.stringify(archive,null,2)+'\n';
    if(file) githubPut_(path,content,file.sha,'Ekonomika: uložení cenových skupin');
    else githubRequest_('put',path,{message:'Ekonomika: vytvoření cenových skupin',content:Utilities.base64Encode(Utilities.newBlob(content,'application/json').getBytes()),branch:CFG.branch});
    return {path:path,savedAt:new Date().toISOString()};
  });
}
function saveEconomicReport_(report) {
  if (!report || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(String(report.period||'')) || !Array.isArray(report.relations) || !report.totals) throw new Error('Neplatná struktura měsíčního reportu.');
  return withLock_(function () {
    var path='DATA_WEB/EKONOMIKA/report-'+report.period+'.json', file=null;
    try { file=githubGet_(path); } catch (e) {}
    if(file) {
      var previous=JSON.parse(file.text);
      if(previous.status==='closed') throw new Error('Uzavřený report nelze přepsat. Pro opravu je nutné vytvořit novou revizi.');
      githubPut_(path,JSON.stringify(report,null,2)+'\n',file.sha,'Ekonomika: uložení reportu '+report.period);
    } else {
      var content=JSON.stringify(report,null,2)+'\n';
      githubRequest_('put',path,{message:'Ekonomika: vytvoření reportu '+report.period,content:Utilities.base64Encode(Utilities.newBlob(content,'application/json').getBytes()),branch:CFG.branch});
    }
    return {path:path,status:report.status,savedAt:new Date().toISOString()};
  });
}
function currentPreferenceMonth_() {
  return Utilities.formatDate(new Date(), 'Europe/Prague', 'yyyy-MM');
}
function normalizePreferenceArchive_(data) {
  if (data && data.schemaVersion === 2 && Array.isArray(data.periods)) return data;
  if (!data || !Array.isArray(data.preferences)) throw new Error('zvyhodneni.json nemá očekávanou strukturu.');
  const now=new Date().toISOString(),period=currentPreferenceMonth_();
  return {schemaVersion:2,currentPeriod:period,allocationMode:data.allocationMode==='zero'?'zero':'active',notes:data.notes&&typeof data.notes==='object'?data.notes:{},periods:[{period,status:'active',createdAt:now,preferences:data.preferences}]};
}
function ensurePreferenceArchive_() {
  return withLock_(function () {
    const file=githubGet_(CFG.preferencesPath),original=JSON.parse(file.text),data=normalizePreferenceArchive_(original),before=JSON.stringify(original),month=currentPreferenceMonth_();
    let active=data.periods.find(function(x){return x.period===data.currentPeriod;});
    if(!active){
      const latest=data.periods.slice().sort(function(a,b){return String(b.period).localeCompare(String(a.period));})[0];
      if(!latest)throw new Error('Archiv zvýhodnění neobsahuje žádné období.');
      latest.status='final';latest.finalizedAt=latest.finalizedAt||new Date().toISOString();
      active={period:month,status:'active',createdAt:new Date().toISOString(),preferences:JSON.parse(JSON.stringify(latest.preferences||[]))};
      data.periods.push(active);data.currentPeriod=month;
    }else if(month>data.currentPeriod){
      active.status='final';active.finalizedAt=new Date().toISOString();
      data.periods.push({period:month,status:'active',createdAt:new Date().toISOString(),preferences:JSON.parse(JSON.stringify(active.preferences||[]))});
      data.currentPeriod=month;
    }
    data.periods.sort(function(a,b){return a.period.localeCompare(b.period);});
    if(JSON.stringify(data)!==before)githubPut_(CFG.preferencesPath,JSON.stringify(data,null,2)+'\n',file.sha,'Kartotéka: archiv zvýhodnění '+data.currentPeriod);
    return {currentPeriod:data.currentPeriod,periods:data.periods.length,allocationMode:data.allocationMode};
  });
}
function setPreferenceMode_(mode) {
  if(mode!=='active'&&mode!=='zero')throw new Error('Neplatná varianta předávaných dat.');
  ensurePreferenceArchive_();
  return withLock_(function(){const file=githubGet_(CFG.preferencesPath),data=normalizePreferenceArchive_(JSON.parse(file.text));data.allocationMode=mode;githubPut_(CFG.preferencesPath,JSON.stringify(data,null,2)+'\n',file.sha,'Kartotéka: předávání '+(mode==='zero'?'nulové':'aktuální')+' varianty');return {allocationMode:mode};});
}
function savePreference_(input) {
  if(!input||typeof input!=='object')throw new Error('Chybí zvýhodňovací relace.');
  const id=requiredString_(input.id,'Chybí ID relace.'),consumerEanId=requiredString_(input.consumerEanId,'Vyber odběrný EAN.'),sourceEanId=requiredString_(input.sourceEanId,'Vyber výrobní EAN.'),relation=String(input.relation||'').trim().slice(0,160),percent=Number(input.percent);
  if(!Number.isFinite(percent)||percent<=0||percent>100)throw new Error('Zvýhodnění musí být větší než 0 % a nejvýše 100 %.');
  if(consumerEanId===sourceEanId)throw new Error('Odběrný a výrobní EAN nemohou být stejné.');
  return withLock_(function(){
    const file=githubGet_(CFG.preferencesPath),data=normalizePreferenceArchive_(JSON.parse(file.text)),active=data.periods.find(function(x){return x.period===data.currentPeriod;});
    if(!active||active.status!=='active')throw new Error('Aktuální období není dostupné pro úpravy.');
    const eans=getEans_(),consumer=eans.find(function(x){return x.id===consumerEanId;}),source=eans.find(function(x){return x.id===sourceEanId;});
    if(!consumer||consumer.direction!=='spotřeba')throw new Error('Vybraný odběrný EAN nebyl nalezen.');
    if(!source||source.direction!=='výroba')throw new Error('Vybraný výrobní EAN nebyl nalezen.');
    if(active.preferences.some(function(x){return x.id!==id&&x.consumerEanId===consumerEanId&&x.sourceEanId===sourceEanId;}))throw new Error('Tato dvojice odběrného a výrobního EAN už má zvýhodnění.');
    const total=active.preferences.reduce(function(sum,x){return sum+(x.sourceEanId===sourceEanId&&x.id!==id?(Number(x.percent)||0):0);},0)+percent;
    if(total>100.000001)throw new Error('Tato FVE by rozdávala '+total.toFixed(2).replace('.',',')+' %. Limit je 100 %.');
    const now=new Date().toISOString();let record=active.preferences.find(function(x){return x.id===id;});
    if(!record){record={id:id,createdAt:now};active.preferences.push(record);}
    Object.assign(record,{consumerEanId:consumerEanId,sourceEanId:sourceEanId,relation:relation,percent:percent,updatedAt:now});
    githubPut_(CFG.preferencesPath,JSON.stringify(data,null,2)+'\n',file.sha,'Kartotéka: úprava zvýhodnění '+id+' pro '+data.currentPeriod);
    return {preference:record,sourceTotal:total,period:data.currentPeriod};
  });
}
function deletePreference_(preferenceId) {
  preferenceId=normalizePreferenceId_(preferenceId);if(!preferenceId)throw new Error('Chybí ID zvýhodnění.');
  return withLock_(function(){const file=githubGet_(CFG.preferencesPath),data=normalizePreferenceArchive_(JSON.parse(file.text)),active=data.periods.find(function(x){return x.period===data.currentPeriod;});
    if(!active||active.status!=='active')throw new Error('Aktuální období není dostupné pro úpravy.');
    const before=active.preferences.length;active.preferences=active.preferences.filter(function(x){return normalizePreferenceId_(x.id)!==preferenceId;});
    if(active.preferences.length===before)throw new Error('Zvýhodnění nebylo nalezeno v aktuálním období.');
    githubPut_(CFG.preferencesPath,JSON.stringify(data,null,2)+'\n',file.sha,'Kartotéka: zrušení zvýhodnění '+preferenceId+' v '+data.currentPeriod);return {deleted:preferenceId,period:data.currentPeriod};});
}
function savePreferenceNote_(eanId,note) {
  eanId=requiredString_(eanId,'Chybí ID EAN.');if(typeof note!=='string'||note.length>5000)throw new Error('Poznámka musí být text do 5 000 znaků.');
  return withLock_(function(){const file=githubGet_(CFG.preferencesPath),data=normalizePreferenceArchive_(JSON.parse(file.text));if(note.trim())data.notes[eanId]=note.trim();else delete data.notes[eanId];githubPut_(CFG.preferencesPath,JSON.stringify(data,null,2)+'\n',file.sha,'Kartotéka: poznámka návazností EAN '+eanId);return {eanId:eanId,note:note.trim()};});
}

function getEans_() {
  const cache=CacheService.getScriptCache(),key='kartoteka_eans_v1',cached=cache.get(key);
  if(cached){try{return JSON.parse(cached);}catch(e){}}
  const eans=JSON.parse(githubGet_('DATA_WEB/CLENOVE/eany.json').text);
  if(!Array.isArray(eans))throw new Error('eany.json nemá očekávanou strukturu pole.');
  cache.put(key,JSON.stringify(eans),21600);
  return eans;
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


/**
 * Diagnostika zápisu kartotéky.
 * Spustit ručně v editoru Apps Script funkcí TEST_kartotekaZapis.
 * Produkční archiv ani EANy nemění; ověří GitHub GET/PUT/GET/DELETE
 * na jednorázovém testovacím souboru a zapíše přesný průběh do Protokolu spuštění.
 */
function TEST_kartotekaZapis() {
  const started = new Date();
  const testPath = 'DATA_WEB/CLENOVE/_diagnostics/kartoteka-test-' +
    Utilities.formatDate(started, 'UTC', 'yyyyMMdd-HHmmss') + '-' +
    String(started.getTime()).slice(-5) + '.json';
  let testFileSha = '';
  const results = [];

  function step_(name, fn) {
    try {
      const value = fn();
      results.push({ step: name, status: 'OK', detail: value || '' });
      Logger.log('TEST OK | ' + name + (value ? ' | ' + value : ''));
      return value;
    } catch (err) {
      const message = String(err && err.message || err);
      results.push({ step: name, status: 'CHYBA', detail: message });
      Logger.log('TEST CHYBA | ' + name + ' | ' + message);
      throw new Error(name + ': ' + message);
    }
  }

  Logger.log('=== TEST KARTOTEKY – ZAČÁTEK ===');
  try {
    step_('GITHUB_TOKEN', function () {
      const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
      if (!token) throw new Error('Chybí Script Property GITHUB_TOKEN.');
      return 'token je nastaven (' + token.length + ' znaků)';
    });

    const archive = step_('ČTENÍ ARCHIVU', function () {
      const file = githubGet_(CFG.preferencesPath);
      const data = JSON.parse(file.text);
      if (!data || data.schemaVersion !== 2 || !Array.isArray(data.periods)) {
        throw new Error('Archiv nemá očekávanou strukturu schemaVersion 2 / periods[].');
      }
      const active = data.periods.find(function (p) { return p.period === data.currentPeriod; });
      if (!active || !Array.isArray(active.preferences)) {
        throw new Error('Aktuální období nebo jeho preferences[] chybí.');
      }
      return { data: data, detail: 'období ' + data.currentPeriod + ', relací ' + active.preferences.length };
    });
    Logger.log('TEST INFO | ČTENÍ ARCHIVU | ' + archive.detail);

    step_('ČTENÍ EANŮ', function () {
      const eans = getEans_();
      const directions = Array.from(new Set(eans.map(function (x) { return x.direction; }))).sort();
      if (!eans.length) throw new Error('Seznam EANů je prázdný.');
      if (directions.indexOf('spotřeba') < 0 || directions.indexOf('výroba') < 0) {
        throw new Error('V seznamu EANů chybí směr spotřeba nebo výroba.');
      }
      return eans.length + ' EANů; směry: ' + directions.join(', ');
    });

    step_('ZÁMEK', function () {
      return withLock_(function () { return 'ScriptLock lze získat a uvolnit.'; });
    });

    const put = step_('ZÁPIS TESTOVACÍHO SOUBORU', function () {
      const payload = {
        message: 'Diagnostika kartotéky – dočasný test zápisu',
        content: Utilities.base64Encode(Utilities.newBlob(JSON.stringify({
          test: true,
          createdAt: new Date().toISOString(),
          archivePeriod: archive.data.currentPeriod
        }, null, 2) + '\n', 'application/json').getBytes()),
        branch: CFG.branch
      };
      const response = githubRequest_('put', testPath, payload);
      if (!response.content || !response.content.sha) {
        throw new Error('GitHub nepotvrdil vytvoření testovacího souboru.');
      }
      testFileSha = response.content.sha;
      return 'GitHub vytvořil dočasný soubor.';
    });

    step_('OVĚŘENÍ ZÁPISU', function () {
      const saved = githubGet_(testPath);
      const parsed = JSON.parse(saved.text);
      if (parsed.test !== true) throw new Error('Obsah testovacího souboru se neshoduje.');
      testFileSha = saved.sha;
      return 'zapsaný obsah byl z GitHubu znovu načten.';
    });

    step_('SMAZÁNÍ TESTOVACÍHO SOUBORU', function () {
      const response = githubRequest_('delete', testPath, {
        message: 'Úklid diagnostiky kartotéky',
        sha: testFileSha,
        branch: CFG.branch
      });
      testFileSha = '';
      return 'dočasný soubor byl odstraněn.';
    });

    Logger.log('=== TEST KARTOTÉKY – VŠECHNY KROKY OK ===');
    return { ok: true, results: results };
  } catch (err) {
    Logger.log('=== TEST KARTOTÉKY – SELHAL: ' + String(err && err.message || err) + ' ===');
    if (testFileSha) {
      try {
        githubRequest_('delete', testPath, {
          message: 'Úklid neúspěšné diagnostiky kartotéky',
          sha: testFileSha,
          branch: CFG.branch
        });
        Logger.log('TEST ÚKLID | dočasný soubor odstraněn.');
      } catch (cleanupErr) {
        Logger.log('TEST ÚKLID CHYBA | ' + String(cleanupErr && cleanupErr.message || cleanupErr));
      }
    }
    throw err;
  }
}


/* ENERKOM – příjem a AI analýza dokumentů
 * Cíl: Můj disk/ENERKOM_DOKUMENTY/Upload
 * Klíč Gemini: Script Properties -> GEMINI_API_KEY
 */
function doGet(e) {
  var callback = String(e && e.parameter && e.parameter.callback || '');
  var jobId = String(e && e.parameter && e.parameter.jobId || '');
  if (!/^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback) || !/^[0-9a-f-]{20,50}$/i.test(jobId)) {
    return ContentService.createTextOutput('/* invalid request */').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  var payload = getDocumentJob_(jobId);
  return ContentService.createTextOutput(callback + '(' + JSON.stringify(payload) + ');')
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function analyzeDocument_(body) {
  var jobId = String(body.jobId || '');
  if (!/^[0-9a-f-]{20,50}$/i.test(jobId)) throw new Error('Neplatné ID úlohy.');
  var name = String(body.name || 'dokument').replace(/[\\\\/:*?"<>|]/g, '_').slice(0, 180);
  var mimeType = String(body.mimeType || '').toLowerCase();
  if (['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].indexOf(mimeType) < 0) {
    throw new Error('První verze podporuje PDF, JPG, PNG a WEBP.');
  }
  var encoded = String(body.base64 || '');
  if (!encoded || encoded.length > 11500000) throw new Error('Soubor je prázdný nebo překračuje limit 8 MB.');
  var bytes = Utilities.base64Decode(encoded);
  if (bytes.length > 8 * 1024 * 1024) throw new Error('Soubor překračuje limit 8 MB.');

  var uploadFolder = getDocumentUploadFolder_();
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
  var original = uploadFolder.createFile(Utilities.newBlob(bytes, mimeType, stamp + '_' + name));
  var statusFile = uploadFolder.createFile('AI-' + jobId + '.json',
    JSON.stringify({ jobId: jobId, status: 'processing', fileName: name, driveFileId: original.getId(), createdAt: new Date().toISOString() }, null, 2),
    MimeType.JSON);

  try {
    var analysis = analyzeWithGemini_(bytes, mimeType, name);
    var members = getDocumentMembers_();
    var matched = members.filter(function (m) { return m.id === String(analysis.memberId || ''); })[0] || null;
    analysis.memberId = matched ? matched.id : null;
    analysis.memberName = matched ? String(matched.aliasName || matched.name || '') : null;
    analysis.status = 'ready';
    analysis.jobId = jobId;
    analysis.fileName = name;
    analysis.driveFileId = original.getId();
    analysis.createdAt = new Date().toISOString();
    statusFile.setContent(JSON.stringify(analysis, null, 2));
    return { jobId: jobId, status: 'ready' };
  } catch (err) {
    statusFile.setContent(JSON.stringify({
      jobId: jobId, status: 'error', fileName: name, driveFileId: original.getId(),
      error: String(err && err.message || err), createdAt: new Date().toISOString()
    }, null, 2));
    throw err;
  }
}

function getDocumentUploadFolder_() {
  var root = DriveApp.getRootFolder();
  var parents = root.getFoldersByName('ENERKOM_DOKUMENTY');
  var parent = parents.hasNext() ? parents.next() : root.createFolder('ENERKOM_DOKUMENTY');
  var uploads = parent.getFoldersByName('Upload');
  return uploads.hasNext() ? uploads.next() : parent.createFolder('Upload');
}

function getDocumentMembers_() {
  var url = 'https://raw.githubusercontent.com/EnerkomJbc/EnerkomJBC/main/DATA_WEB/CLENOVE/clenove.json';
  var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  if (response.getResponseCode() !== 200) throw new Error('Kartotéku členů se nepodařilo načíst.');
  var members = JSON.parse(response.getContentText());
  if (!Array.isArray(members)) throw new Error('Kartotéka členů má neočekávanou strukturu.');
  return members.filter(function (m) { return m && m.id; }).map(function (m) {
    return { id: String(m.id), name: String(m.name || ''), aliasName: String(m.aliasName || ''), active: m.active !== false };
  });
}

function analyzeWithGemini_(bytes, mimeType, fileName) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) throw new Error('Chybí Script Property GEMINI_API_KEY.');
  var members = getDocumentMembers_();
  var compactMembers = members.map(function (m) {
    return { id: m.id, name: m.name, aliasName: m.aliasName, active: m.active };
  });
  var prompt = [
    'Jsi dokumentový asistent ENERKOM Jablonecko. Prohlédni přiložený dokument.',
    'Vrať pouze validní JSON bez markdownu s poli:',
    'documentType (typ dokumentu), summary (stručné shrnutí česky), documentDate (YYYY-MM-DD nebo null),',
    'amount (číslo nebo null), currency (měna nebo null), counterparty (protistrana nebo null),',
    'memberId (ID člena z dodaného seznamu nebo null), confidence (0 až 1),',
    'matchingReason (proč byl člen vybrán), nextStep (doporučený další krok), questions (pole otázek).',
    'Člena vyber pouze tehdy, když jej lze z dokumentu rozumně určit. Nikdy nevymýšlej ID.',
    'Pokud dokument člena neurčuje, vrať memberId null a popiš nejistotu.',
    'Dokument sám o sobě neopravňuje k provedení plateb, změn v evidenci ani kontaktování osob.',
    'Název souboru: ' + fileName,
    'Aktuální seznam členů ENERKOM (ID jsou závazná): ' + JSON.stringify(compactMembers)
  ].join('\\n');
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=' + encodeURIComponent(apiKey);
  var payload = {
    contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: Utilities.base64Encode(bytes) } }] }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
  };
  var response = UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true
  });
  var code = response.getResponseCode();
  var responseText = response.getContentText();
  if (code < 200 || code >= 300) throw new Error('Gemini API vrátilo HTTP ' + code + ': ' + responseText.slice(0, 500));
  var result = JSON.parse(responseText);
  var text = result && result.candidates && result.candidates[0] && result.candidates[0].content &&
    result.candidates[0].content.parts && result.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('');
  if (!text) throw new Error('Gemini nevrátilo textovou analýzu.');
  var parsed = JSON.parse(text);
  parsed.confidence = Math.max(0, Math.min(1, Number(parsed.confidence) || 0));
  if (!Array.isArray(parsed.questions)) parsed.questions = [];
  return parsed;
}

function getDocumentJob_(jobId) {
  var folders = DriveApp.getRootFolder().getFoldersByName('ENERKOM_DOKUMENTY');
  if (!folders.hasNext()) return { jobId: jobId, status: 'waiting' };
  var parents = folders.next().getFoldersByName('Upload');
  if (!parents.hasNext()) return { jobId: jobId, status: 'waiting' };
  var files = parents.next().getFilesByName('AI-' + jobId + '.json');
  if (!files.hasNext()) return { jobId: jobId, status: 'waiting' };
  try { return JSON.parse(files.next().getBlob().getDataAsString('UTF-8')); }
  catch (err) { return { jobId: jobId, status: 'error', error: 'Výsledek analýzy nelze přečíst.' }; }
}
