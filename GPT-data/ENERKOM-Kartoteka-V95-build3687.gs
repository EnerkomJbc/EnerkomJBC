/**
 * ENERKOM – Kartotéka
 * DATUM ÚPRAVY: 02.01.2027
 * VERZE ENERKOMU: V95
 * BUILD ENERKOMU: 3687
 */

const CFG = Object.freeze({
  owner: 'EnerkomJbc',
  repo: 'EnerkomJBC',
  branch: 'main',
  membersPath: 'DATA_WEB/CLENOVE/clenove.json',
  permissionsPath: 'DATA_WEB/CLENOVE/opravneni.json',
  preferencesPath: 'DATA_WEB/CLENOVE/zvyhodneni.json',
  economicPricingPath: 'DATA_WEB/EKONOMIKA/cenove-skupiny.json',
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
    } else if (action === 'ensurePreferencePeriod') {
      result = ensurePreferenceArchive_();
    } else if (action === 'syncProvisionalEans') {
      requireRole_(body.role, ['ADMIN']);
      result = syncProvisionalEans_(body.records);
    } else if (action === 'getEconomicPricing') {
      requireRole_(body.role, ['ADMIN']);
      result = getEconomicPricing_();
    } else if (action === 'saveEconomicPricing') {
      requireRole_(body.role, ['ADMIN']);
      result = saveEconomicPricing_(body.archive);
    } else if (action === 'confirmEconomicPricing') {
      requireRole_(body.role, ['ADMIN']);
      result = confirmEconomicPricing_(body.period, body.eanD, body.eanO);
    } else if (action === 'ensureEconomicPricingPeriod') {
      requireRole_(body.role, ['ADMIN']);
      result = ensureEconomicPricingPeriod_(body.period);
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
        content: Utilities.base64Encode(Utilities.newBlob(JSON.stringify(diagnostic, null, 2) + '\\n', 'application/json').getBytes()),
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


/**
 * Synchronizace neznámých EANů z ověřených importů EDC/MARFY.
 * Každý nový EAN dostane vlastní provizorní kartu člena. Existující
 * provizorní kartu druhý zdroj pouze doplní; známé ostré záznamy neměníme.
 * Zápis clenove.json + eany.json proběhne jediným Git commitem.
 *
 * records: [{ean, direction, sources, allocations}]
 * direction: "výroba" | "spotřeba"
 */
function syncProvisionalEans_(records) {
  if (!Array.isArray(records)) throw new Error('records musí být pole.');
  if (records.length > 1000) throw new Error('Dávka obsahuje příliš mnoho EANů.');

  return withLock_(function () {
    const membersFile = githubGet_(CFG.membersPath);
    const eansFile = githubGet_('DATA_WEB/CLENOVE/eany.json');
    const members = JSON.parse(membersFile.text);
    const eans = JSON.parse(eansFile.text);
    if (!Array.isArray(members)) throw new Error('clenove.json nemá očekávanou strukturu pole.');
    if (!Array.isArray(eans)) throw new Error('eany.json nemá očekávanou strukturu pole.');

    const memberById = new Map(members.map(function (x) { return [x.id, x]; }));
    const eanByValue = new Map(eans.map(function (x) { return [String(x.ean || ''), x]; }));
    const now = new Date().toISOString();
    const stats = { created: 0, enriched: 0, existingKnown: 0, unchanged: 0 };
    const normalized = new Map();

    records.forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      const ean = String(raw.ean || '').trim();
      const direction = String(raw.direction || '').trim();
      if (!/^\d{18}$/.test(ean)) throw new Error('Neplatný EAN v synchronizační dávce: ' + ean);
      if (direction !== 'výroba' && direction !== 'spotřeba') throw new Error('Neplatný směr EAN ' + ean + ': ' + direction);
      let item = normalized.get(ean);
      if (!item) {
        item = { ean: ean, direction: direction, sources: [], allocations: [] };
        normalized.set(ean, item);
      } else if (item.direction !== direction) {
        throw new Error('Stejný EAN má v jedné dávce rozporný směr: ' + ean);
      }
      (Array.isArray(raw.sources) ? raw.sources : []).forEach(function (source) {
        const value = String(source || '').trim().toUpperCase();
        if (value && ['EDC', 'MARFY'].indexOf(value) < 0) throw new Error('Neznámý zdroj EAN ' + ean + ': ' + value);
        if (value && item.sources.indexOf(value) < 0) item.sources.push(value);
      });
      (Array.isArray(raw.allocations) ? raw.allocations : []).forEach(function (allocation) {
        if (!allocation || typeof allocation !== 'object') return;
        const clean = {
          consumerEan: String(allocation.consumerEan || '').trim(),
          sourceEan: String(allocation.sourceEan || '').trim(),
          priority: allocation.priority == null ? null : Number(allocation.priority),
          percent: allocation.percent == null ? null : Number(allocation.percent),
          validFrom: String(allocation.validFrom || '').trim() || null,
          validTo: String(allocation.validTo || '').trim() || null,
          source: String(allocation.source || '').trim().toUpperCase()
        };
        if (!/^\d{18}$/.test(clean.consumerEan) || !/^\d{18}$/.test(clean.sourceEan)) {
          throw new Error('Neplatná alokační vazba u EAN ' + ean);
        }
        if (clean.percent != null && !Number.isFinite(clean.percent)) throw new Error('Neplatné procento alokace u EAN ' + ean);
        if (!item.allocations.some(function (x) { return JSON.stringify(x) === JSON.stringify(clean); })) item.allocations.push(clean);
      });
    });

    let changed = false;
    normalized.forEach(function (record) {
      const existing = eanByValue.get(record.ean);
      if (existing) {
        if (existing.provisional !== true) {
          stats.existingKnown++;
          return;
        }
        const before = JSON.stringify({ sources: existing.provisionalSources || [], allocations: existing.provisionalAllocations || [] });
        existing.provisionalSources = mergeUniqueStrings_(existing.provisionalSources, record.sources);
        existing.provisionalAllocations = mergeUniqueObjects_(existing.provisionalAllocations, record.allocations);
        existing.provisionalUpdatedAt = now;
        if (existing.direction !== record.direction) throw new Error('Směr již evidovaného provizorního EAN se změnil: ' + record.ean);
        const after = JSON.stringify({ sources: existing.provisionalSources, allocations: existing.provisionalAllocations });
        if (before !== after) { stats.enriched++; changed = true; }
        else stats.unchanged++;
        return;
      }

      const memberId = 'member-provisional-' + record.ean;
      const eanId = 'ean-' + record.ean;
      if (memberById.has(memberId)) throw new Error('Kolize ID provizorního člena pro EAN ' + record.ean);
      const member = {
        id: memberId,
        kind: 'osoba',
        name: record.ean,
        firstName: null,
        lastName: null,
        companyName: null,
        ico: null,
        dic: null,
        birthDate: null,
        address: null,
        contacts: [],
        customAttributes: [],
        credentials: [],
        aliasName: record.ean,
        active: true,
        showInMainList: true,
        provisional: true,
        provisionalStatus: 'pending',
        provisionalCreatedAt: now,
        provisionalSources: record.sources.slice()
      };
      const eanRecord = {
        id: eanId,
        ean: record.ean,
        direction: record.direction,
        validFrom: null,
        validTo: null,
        memberId: memberId,
        energySiteId: null,
        meteringPointId: null,
        customAttributes: [],
        sourceData: {},
        provisional: true,
        provisionalSources: record.sources.slice(),
        provisionalAllocations: record.allocations.slice(),
        provisionalCreatedAt: now
      };
      members.push(member);
      eans.push(eanRecord);
      memberById.set(memberId, member);
      eanByValue.set(record.ean, eanRecord);
      stats.created++;
      changed = true;
    });

    if (!changed) return { ok: true, ...stats, totalProcessed: normalized.size, changed: false };

    githubPutManyAtomic_([
      { path: CFG.membersPath, content: JSON.stringify(members, null, 2) + '\n', sha: membersFile.sha },
      { path: 'DATA_WEB/CLENOVE/eany.json', content: JSON.stringify(eans, null, 2) + '\n', sha: eansFile.sha }
    ], 'Kartotéka: synchronizace provizorních EANů z EDC/MARFY');

    CacheService.getScriptCache().remove('kartoteka_eans_v1');
    return { ok: true, ...stats, totalProcessed: normalized.size, changed: true };
  });
}

function mergeUniqueStrings_(current, incoming) {
  const out = Array.isArray(current) ? current.slice() : [];
  (Array.isArray(incoming) ? incoming : []).forEach(function (value) {
    if (out.indexOf(value) < 0) out.push(value);
  });
  return out;
}

function mergeUniqueObjects_(current, incoming) {
  const out = Array.isArray(current) ? current.slice() : [];
  (Array.isArray(incoming) ? incoming : []).forEach(function (value) {
    const key = JSON.stringify(value);
    if (!out.some(function (item) { return JSON.stringify(item) === key; })) out.push(value);
  });
  return out;
}

/** Vytvoří jeden Git commit pro více souborů pomocí Git Data API. */
function githubPutManyAtomic_(files, message) {
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('V Apps Script chybí Script Property GITHUB_TOKEN.');
  const api = CFG.api + '/repos/' + CFG.owner + '/' + CFG.repo;
  const ref = githubApiRequest_(api + '/git/ref/heads/' + CFG.branch, 'get', token);
  const parentSha = ref.object.sha;
  const parent = githubApiRequest_(api + '/git/commits/' + parentSha, 'get', token);
  const baseTree = parent.tree.sha;
  const entries = files.map(function (file) {
    const blob = githubApiRequest_(api + '/git/blobs', 'post', token, {
      content: Utilities.base64Encode(Utilities.newBlob(file.content, 'application/json').getBytes()),
      encoding: 'base64'
    });
    return { path: file.path, mode: '100644', type: 'blob', sha: blob.sha };
  });
  const tree = githubApiRequest_(api + '/git/trees', 'post', token, {
    base_tree: baseTree,
    tree: entries
  });
  const commit = githubApiRequest_(api + '/git/commits', 'post', token, {
    message: message,
    tree: tree.sha,
    parents: [parentSha]
  });
  githubApiRequest_(api + '/git/refs/heads/' + CFG.branch, 'patch', token, { sha: commit.sha, force: false });
  return { commit: commit.sha, files: files.map(function (x) { return x.path; }) };
}

function githubApiRequest_(url, method, token, payload) {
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
  if (code < 200 || code >= 300) throw new Error('GitHub Git API odmítlo operaci (HTTP ' + code + '): ' + text.slice(0, 500));
  return text ? JSON.parse(text) : {};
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

// ======================================================
// EKONOMICKÉ CENOVÉ RELACE
// Samostatný archiv sazeb; množství energie se zde nepočítá.
// ======================================================

function getEconomicPricing_() {
  const file = githubGet_(CFG.economicPricingPath);
  const archive = JSON.parse(file.text);
  validateEconomicPricingArchive_(archive);
  return { archive: archive, path: CFG.economicPricingPath, sha: file.sha };
}

function saveEconomicPricing_(input) {
  if (!input || typeof input !== 'object') throw new Error('Chybí cenová evidence.');
  return withLock_(function () {
    const file = githubGet_(CFG.economicPricingPath);
    const current = JSON.parse(file.text);
    validateEconomicPricingArchive_(current);
    const archive = JSON.parse(JSON.stringify(input));
    if (archive.schemaVersion !== 2 || !Array.isArray(archive.periods)) {
      throw new Error('Cenová evidence musí používat schemaVersion 2 a periods[].');
    }

    const oldPairs = new Map();
    current.periods.forEach(function (period) {
      (period.pairs || []).forEach(function (pair) {
        oldPairs.set(period.period + '|' + pair.eanD + '|' + pair.eanO, pair);
      });
    });
    const now = new Date().toISOString();
    archive.periods.forEach(function (period) {
      (period.pairs || []).forEach(function (pair) {
        const key = period.period + '|' + pair.eanD + '|' + pair.eanO;
        const previous = oldPairs.get(key);
        if (previous) {
          // Metadata potvrzení a původního přiřazení nesmí zmizet jen proto,
          // že je starší klient neposlal zpět.
          ['createdAt', 'assignedAt', 'confirmationStatus', 'confirmedAt',
           'confirmationOrigin', 'validFrom', 'validTo'].forEach(function (field) {
            if (pair[field] === undefined && previous[field] !== undefined) pair[field] = previous[field];
          });
          if (pair.confirmationStatus === undefined) pair.confirmationStatus = previous.confirmationStatus || 'confirmed';
        } else {
          pair.createdAt = pair.createdAt || now;
          pair.assignedAt = pair.assignedAt || now;
          pair.confirmationStatus = 'pending';
          pair.confirmedAt = null;
          if (!pair.sourceGroupId) pair.sourceGroupId = economicGroupIdForRate_(archive.rateDefinitions.source, pair.sourceRate);
          if (!pair.consumerGroupId) pair.consumerGroupId = economicGroupIdForRate_(archive.rateDefinitions.consumer, pair.consumerRate);
        }
      });
    });

    validateEconomicPricingArchive_(archive);
    const response = githubPut_(CFG.economicPricingPath,
      JSON.stringify(archive, null, 2) + '\n', file.sha,
      'Ekonomika: uložení cenových relací');
    return {
      path: CFG.economicPricingPath,
      commit: response.commit && response.commit.sha ? response.commit.sha : null,
      periods: archive.periods.length,
      pairs: archive.periods.reduce(function (sum, p) { return sum + p.pairs.length; }, 0)
    };
  });
}

function confirmEconomicPricing_(periodValue, eanDValue, eanOValue) {
  const period = normalizeEconomicPeriod_(periodValue);
  const eanD = normalizeEconomicEan_(eanDValue, 'EANd');
  const eanO = normalizeEconomicEan_(eanOValue, 'EANo');
  return withLock_(function () {
    const file = githubGet_(CFG.economicPricingPath);
    const archive = JSON.parse(file.text);
    validateEconomicPricingArchive_(archive);
    const month = archive.periods.find(function (x) { return x.period === period; });
    if (!month) throw new Error('Cenové období ' + period + ' nebylo nalezeno.');
    const pair = month.pairs.find(function (x) { return x.eanD === eanD && x.eanO === eanO; });
    if (!pair) throw new Error('Cenová relace EANd → EANo nebyla nalezena.');
    if (pair.confirmationStatus === 'confirmed') {
      return { period: period, eanD: eanD, eanO: eanO, confirmationStatus: 'confirmed', unchanged: true };
    }
    if (pair.confirmationStatus !== 'pending') throw new Error('Relace nemá stav pending a nelze ji potvrdit.');
    pair.confirmationStatus = 'confirmed';
    pair.confirmedAt = new Date().toISOString();
    const response = githubPut_(CFG.economicPricingPath,
      JSON.stringify(archive, null, 2) + '\n', file.sha,
      'Ekonomika: potvrzení cenové relace ' + eanD + ' → ' + eanO + ' (' + period + ')');
    return {
      period: period, eanD: eanD, eanO: eanO,
      confirmationStatus: pair.confirmationStatus,
      confirmedAt: pair.confirmedAt,
      commit: response.commit && response.commit.sha ? response.commit.sha : null
    };
  });
}

function ensureEconomicPricingPeriod_(periodValue) {
  const period = normalizeEconomicPeriod_(periodValue);
  return withLock_(function () {
    const file = githubGet_(CFG.economicPricingPath);
    const archive = JSON.parse(file.text);
    validateEconomicPricingArchive_(archive);
    const existing = archive.periods.find(function (x) { return x.period === period; });
    if (existing) return { period: period, created: false, pairs: existing.pairs.length };

    const previous = archive.periods.filter(function (x) { return x.period < period; })
      .sort(function (a, b) { return b.period.localeCompare(a.period); })[0];
    const now = new Date().toISOString();
    const pairs = previous ? JSON.parse(JSON.stringify(previous.pairs || [])) : [];
    pairs.forEach(function (pair) {
      // Platnost je pro nové období vždy znovu načtena z EDC sestavy.
      pair.validFrom = null;
      pair.validTo = null;
      // Sazby, skupiny, datum přiřazení i stav potvrzení se přenášejí beze změny.
    });
    archive.periods.push({ period: period, status: 'open', createdAt: now, pairs: pairs });
    archive.periods.sort(function (a, b) { return a.period.localeCompare(b.period); });
    const response = githubPut_(CFG.economicPricingPath,
      JSON.stringify(archive, null, 2) + '\n', file.sha,
      'Ekonomika: založení cenového období ' + period);
    return {
      period: period, created: true, copiedFrom: previous ? previous.period : null,
      pairs: pairs.length,
      commit: response.commit && response.commit.sha ? response.commit.sha : null
    };
  });
}

function validateEconomicPricingArchive_(archive) {
  if (!archive || archive.schemaVersion !== 2 || !Array.isArray(archive.periods) ||
      !archive.rateDefinitions || !Array.isArray(archive.rateDefinitions.source) ||
      !Array.isArray(archive.rateDefinitions.consumer)) {
    throw new Error('cenove-skupiny.json nemá očekávané schéma v2.');
  }
  validateEconomicRateGroups_(archive.rateDefinitions.source, 'source');
  validateEconomicRateGroups_(archive.rateDefinitions.consumer, 'consumer');
  const periodSet = new Set();
  archive.periods.forEach(function (period) {
    normalizeEconomicPeriod_(period.period);
    if (periodSet.has(period.period)) throw new Error('Duplicitní cenové období: ' + period.period);
    periodSet.add(period.period);
    if (!Array.isArray(period.pairs)) throw new Error('Období ' + period.period + ' nemá pairs[].');
    const pairSet = new Set();
    period.pairs.forEach(function (pair) {
      const eanD = normalizeEconomicEan_(pair.eanD, 'EANd');
      const eanO = normalizeEconomicEan_(pair.eanO, 'EANo');
      const key = eanD + '|' + eanO;
      if (pairSet.has(key)) throw new Error('Duplicitní cenová relace v období ' + period.period + ': ' + key);
      pairSet.add(key);
      if (!economicGroupExists_(archive.rateDefinitions.source, pair.sourceGroupId)) {
        throw new Error('Neznámá skupina zdroje u relace ' + key + '.');
      }
      if (!economicGroupExists_(archive.rateDefinitions.consumer, pair.consumerGroupId)) {
        throw new Error('Neznámá skupina odběratele u relace ' + key + '.');
      }
      ['sourceRate', 'consumerRate'].forEach(function (field) {
        const rate = Number(pair[field]);
        if (!Number.isFinite(rate) || rate < 0 || rate > 1000) throw new Error('Neplatná sazba ' + field + ' u relace ' + key + '.');
      });
      if (['pending', 'confirmed'].indexOf(pair.confirmationStatus) < 0) {
        throw new Error('Neplatný stav potvrzení u relace ' + key + '.');
      }
      ['validFrom', 'validTo', 'createdAt', 'assignedAt', 'confirmedAt'].forEach(function (field) {
        if (pair[field] != null && typeof pair[field] !== 'string') throw new Error('Neplatné metadata ' + field + ' u relace ' + key + '.');
      });
      if (pair.confirmationStatus === 'pending' && pair.confirmedAt != null) {
        throw new Error('Čekající relace nesmí mít confirmedAt: ' + key);
      }
      if (pair.confirmationStatus === 'confirmed' && pair.confirmedAt == null &&
          pair.confirmationOrigin !== 'legacy-migration') {
        throw new Error('Potvrzená nová relace musí mít confirmedAt: ' + key);
      }
    });
  });
  return true;
}

function validateEconomicRateGroups_(groups, kind) {
  const ids = new Set();
  groups.forEach(function (group) {
    const id = requiredString_(group && group.id, 'Skupina ' + kind + ' nemá ID.');
    if (ids.has(id)) throw new Error('Duplicitní ID cenové skupiny ' + kind + ': ' + id);
    ids.add(id);
    requiredString_(group.label, 'Cenová skupina ' + id + ' nemá název.');
    const rate = Number(group.rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 1000) throw new Error('Neplatná sazba cenové skupiny ' + id + '.');
  });
}

function economicGroupExists_(groups, id) {
  return typeof id === 'string' && groups.some(function (group) { return group.id === id; });
}

function economicGroupIdForRate_(groups, rateValue) {
  const rate = Number(rateValue);
  const match = groups.find(function (group) { return Math.abs(Number(group.rate) - rate) < 0.0000001; });
  if (!match) throw new Error('Sazba ' + rate + ' nemá odpovídající cenovou skupinu.');
  return match.id;
}

function normalizeEconomicPeriod_(value) {
  const period = String(value || '').trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new Error('Cenové období musí mít formát YYYY-MM.');
  return period;
}

function normalizeEconomicEan_(value, label) {
  const ean = String(value || '').trim();
  if (!/^\d{18}$/.test(ean)) throw new Error(label + ' musí obsahovat přesně 18 číslic.');
  return ean;
}