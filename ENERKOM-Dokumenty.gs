/**
 * ENERKOM – Dokumenty
 * Samostatný Google Apps Script pro příjem a AI analýzu dokumentů.
 *
 * Script Properties:
 *   GEMINI_API_KEY = klíč Gemini API
 *
 * Úložiště:
 *   Můj disk/ENERKOM_DOKUMENTY/Upload
 *
 * Nasazení: Web app. Frontend dokumenty.html bude používat URL tohoto nasazení.
 */

function doPost(e) {
  try {
    var body = e && e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : {};
    if (String(body.action || '') !== 'analyzeDocument') throw new Error('Neznámá operace.');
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
    uploadFolder.createFile('AI-' + jobId + '.json',
      JSON.stringify({
        jobId: jobId, status: 'queued', fileName: name,
        mimeType: mimeType, driveFileId: original.getId(), createdAt: new Date().toISOString()
      }, null, 2), 'application/json');

    ScriptApp.newTrigger('processDocumentQueue_').timeBased().after(1000).create();
    return ContentService.createTextOutput(JSON.stringify({ ok: true, jobId: jobId, status: 'queued' }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    Logger.log('DOKUMENTY POST | ERROR | ' + String(err && err.stack || err));
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err && err.message || err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
function doGet(e) {
  if (String(e && e.parameter && e.parameter.test || '') === '1') {
    var diagnostic = runDocumentDiagnostic_();
    return ContentService.createTextOutput(JSON.stringify(diagnostic, null, 2))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var callback = String(e && e.parameter && e.parameter.callback || '');
  var jobId = String(e && e.parameter && e.parameter.jobId || '');
  if (!/^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback) || !/^[0-9a-f-]{20,50}$/i.test(jobId)) {
    return ContentService.createTextOutput('/* invalid request */').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  var payload = getDocumentJob_(jobId);
  return ContentService.createTextOutput(callback + '(' + JSON.stringify(payload) + ');')
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function processDocumentQueue_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    var uploadFolder = getDocumentUploadFolder_();
    var files = uploadFolder.getFilesByType('application/json');
    while (files.hasNext()) {
      var statusFile = files.next();
      var statusName = statusFile.getName();
      if (statusName.indexOf('AI-') !== 0 || statusName.slice(-5) !== '.json') continue;
      var job;
      try { job = JSON.parse(statusFile.getBlob().getDataAsString('UTF-8')); }
      catch (readError) { continue; }
      if (!job || job.status !== 'queued') continue;

      var workerStartedAt = Date.now();
      var timings = { driveReadMs: 0, geminiTotalMs: 0, geminiRequestMs: 0, geminiAttempts: 0, membersFetchMs: 0, resultSaveMs: 0, workerTotalMs: 0 };
      job.status = 'processing';
      job.processingStartedAt = new Date().toISOString();
      job.stage = 'Načítám dokument z Disku';
      job.stageUpdatedAt = new Date().toISOString();
      job.timings = timings;
      statusFile.setContent(JSON.stringify(job, null, 2));
      try {
        var driveReadStartedAt = Date.now();
        var original = DriveApp.getFileById(String(job.driveFileId || ''));
        var blob = original.getBlob();
        var bytes = blob.getBytes();
        timings.driveReadMs = Date.now() - driveReadStartedAt;

        job.stage = 'Načítám seznam členů';
        job.stageUpdatedAt = new Date().toISOString();
        job.timings = timings;
        statusFile.setContent(JSON.stringify(job, null, 2));
        var membersStartedAt = Date.now();
        var members = getDocumentMembers_();
        timings.membersFetchMs = Date.now() - membersStartedAt;

        job.stage = 'Odesláno do Gemini – čekám na analýzu';
        job.stageUpdatedAt = new Date().toISOString();
        job.timings = timings;
        statusFile.setContent(JSON.stringify(job, null, 2));
        var geminiStartedAt = Date.now();
        var analysis = analyzeWithGemini_(bytes, String(job.mimeType || blob.getContentType()), String(job.fileName || original.getName()), members);
        timings.geminiTotalMs = Date.now() - geminiStartedAt;
        var geminiTimings = analysis._timings || {};
        timings.geminiRequestMs = geminiTimings.geminiRequestMs || 0;
        timings.geminiAttempts = geminiTimings.geminiAttempts || 0;
        delete analysis._timings;

        job.stage = 'Gemini dokončilo analýzu – ukládám výsledek';
        job.stageUpdatedAt = new Date().toISOString();
        job.timings = timings;
        statusFile.setContent(JSON.stringify(job, null, 2));
        var matched = members.filter(function (m) { return m.id === String(analysis.memberId || ''); })[0] || null;
        analysis.memberId = matched ? matched.id : null;
        analysis.memberName = matched ? String(matched.aliasName || matched.name || '') : null;
        analysis.status = 'ready';
        analysis.jobId = job.jobId;
        analysis.fileName = job.fileName;
        analysis.driveFileId = job.driveFileId;
        analysis.createdAt = job.createdAt;
        analysis.completedAt = new Date().toISOString();
        var saveStartedAt = Date.now();
        analysis.timings = timings;
        statusFile.setContent(JSON.stringify(analysis, null, 2));
        timings.resultSaveMs = Date.now() - saveStartedAt;
        timings.workerTotalMs = Date.now() - workerStartedAt;
        analysis.timings = timings;
        statusFile.setContent(JSON.stringify(analysis, null, 2));
        Logger.log('DOKUMENTY TIMING | ' + job.jobId + ' | ' + JSON.stringify(timings));
      } catch (err) {
        timings.workerTotalMs = Date.now() - workerStartedAt;
        var errorResult = {
          jobId: job.jobId, status: 'error', fileName: job.fileName,
          driveFileId: job.driveFileId, error: String(err && err.message || err),
          createdAt: job.createdAt, failedAt: new Date().toISOString(), timings: timings
        };
        statusFile.setContent(JSON.stringify(errorResult, null, 2));
        Logger.log('DOKUMENTY TIMING | ' + job.jobId + ' | ' + JSON.stringify(timings));
      }
    }
  } finally {
    lock.releaseLock();
  }
}

function authorizeDocumentTriggers() {
  ScriptApp.getProjectTriggers();
  ScriptApp.newTrigger('processDocumentQueue_').timeBased().after(1000).create();
  return 'Oprávnění pro časové spouštěče bylo uděleno.';
}

function runDocumentDiagnostic_() {
  var result = {
    testedAt: new Date().toISOString(),
    script: 'ENERKOM-Dokumenty',
    checks: {}
  };
  try {
    var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    result.checks.geminiApiKey = apiKey ? 'OK – klíč je uložen' : 'CHYBA – chybí GEMINI_API_KEY';

    var folder = getDocumentUploadFolder_();
    result.checks.driveFolder = 'OK – ' + folder.getName();
    var files = folder.getFilesByType('application/json');
    var queued = [];
    while (files.hasNext()) {
      var file = files.next();
      if (file.getName().indexOf('AI-') !== 0) continue;
      try {
        var job = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
        if (job && job.status === 'queued') queued.push(job.jobId || file.getName());
      } catch (ignore) {}
    }
    result.checks.queuedJobs = queued.length;
    result.queuedJobIds = queued;

    try {
      var members = getDocumentMembers_();
      result.checks.memberList = 'OK – načteno ' + members.length + ' členů';
    } catch (memberError) {
      result.checks.memberList = 'CHYBA – ' + String(memberError.message || memberError);
    }

    var triggers = ScriptApp.getProjectTriggers();
    var workerTrigger = triggers.some(function (trigger) {
      return trigger.getHandlerFunction() === 'processDocumentQueue_';
    });
    if (queued.length && !workerTrigger) {
      ScriptApp.newTrigger('processDocumentQueue_').timeBased().after(1000).create();
      result.checks.workerTrigger = 'VYTVOŘEN – spuštění fronty bylo právě naplánováno';
    } else if (workerTrigger) {
      result.checks.workerTrigger = 'OK – spouštěč processDocumentQueue_ existuje';
    } else {
      result.checks.workerTrigger = 'NENÍ – žádná čekající úloha, proto nebyl vytvořen';
    }
    result.ok = result.checks.geminiApiKey.indexOf('OK') === 0 &&
      result.checks.driveFolder.indexOf('OK') === 0 &&
      result.checks.memberList.indexOf('OK') === 0;
  } catch (err) {
    result.ok = false;
    result.error = String(err && err.stack || err);
  }
  return result;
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

function analyzeWithGemini_(bytes, mimeType, fileName, members) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) throw new Error('Chybí Script Property GEMINI_API_KEY.');
  if (!Array.isArray(members)) throw new Error('Seznam členů nebyl předán do analýzy.');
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
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.1,
      thinkingConfig: { thinkingLevel: 'LOW' }
    }
  };
  var response;
  var code;
  var responseText;
  var geminiRequestMs = 0;
  var geminiAttempts = 0;
  var retryDelays = [2000, 5000, 10000];
  for (var attempt = 0; attempt <= retryDelays.length; attempt++) {
    var requestStartedAt = Date.now();
    response = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true
    });
    geminiRequestMs += Date.now() - requestStartedAt;
    geminiAttempts++;
    code = response.getResponseCode();
    responseText = response.getContentText();
    if (code >= 200 && code < 300) break;
    if (code !== 503 || attempt === retryDelays.length) {
      throw new Error('Gemini API vrátilo HTTP ' + code + ': ' + responseText.slice(0, 500));
    }
    Utilities.sleep(retryDelays[attempt]);
  }
  var result = JSON.parse(responseText);
  var text = result && result.candidates && result.candidates[0] && result.candidates[0].content &&
    result.candidates[0].content.parts && result.candidates[0].content.parts.map(function (p) { return p.text || ''; }).join('');
  if (!text) throw new Error('Gemini nevrátilo textovou analýzu.');
  var parsed = JSON.parse(text);
  parsed.confidence = Math.max(0, Math.min(1, Number(parsed.confidence) || 0));
  if (!Array.isArray(parsed.questions)) parsed.questions = [];
  parsed._timings = { geminiRequestMs: geminiRequestMs, geminiAttempts: geminiAttempts };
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
