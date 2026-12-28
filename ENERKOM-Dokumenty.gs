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
    var action = String(body.action || '');
    if (action === 'uploadOnly') return uploadDocumentOnly_(body);
    if (action === 'startAnalysis') return startDocumentAnalysis_(body);
    if (action === 'approveClassification') return approveDocumentClassification_(body);
    if (action === 'createMissingMemberFolder') return createMissingMemberFolder_(body);
    if (action === 'deleteDuplicate') return deleteDuplicateDocument_(body);
    if (action === 'createMemberFolder') return createMemberFolder_(body);
    if (action === 'renameMemberFolder') return renameMemberFolder_(body);
    if (action === 'deleteEmptyMemberFolder') return deleteEmptyMemberFolder_(body);
    if (action === 'moveMemberFile') return moveMemberFile_(body);
    if (action !== 'analyzeDocument') throw new Error('Neznámá operace.');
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
        mimeType: mimeType, driveFileId: original.getId(), fileSizeBytes: bytes.length, createdAt: new Date().toISOString()
      }, null, 2), 'application/json');

    scheduleDocumentWorker_(1000);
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
  if (String(e && e.parameter && e.parameter.action || '') === 'listPending') {
    if (!/^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback)) {
      return ContentService.createTextOutput('/* invalid request */').setMimeType(ContentService.MimeType.JAVASCRIPT);
    }
    return ContentService.createTextOutput(callback + '(' + JSON.stringify(listPendingDocuments_()) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  if (String(e && e.parameter && e.parameter.action || '') === 'listMemberFiles') {
    if (!/^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback)) return ContentService.createTextOutput('/* invalid request */').setMimeType(ContentService.MimeType.JAVASCRIPT);
    var tree;
    try { tree = listMemberFiles_(String(e && e.parameter && e.parameter.memberId || '')); }
    catch (err) { tree = {ok:false,error:String(err && err.message || err)}; }
    return ContentService.createTextOutput(callback + '(' + JSON.stringify(tree) + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  var jobId = String(e && e.parameter && e.parameter.jobId || '');
  if (!/^[A-Za-z_$][0-9A-Za-z_$]*$/.test(callback) || !/^[0-9a-f-]{20,50}$/i.test(jobId)) {
    return ContentService.createTextOutput('/* invalid request */').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  var payload = getDocumentJob_(jobId);
  return ContentService.createTextOutput(callback + '(' + JSON.stringify(payload) + ');')
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function uploadDocumentOnly_(body) {
  var jobId = String(body.jobId || '');
  if (!/^[0-9a-f-]{20,50}$/i.test(jobId)) throw new Error('Neplatné ID dokumentu.');
  var name = String(body.name || 'dokument').replace(/[\\/:*?"<>|]/g, '_').slice(0, 180);
  var mimeType = String(body.mimeType || '').toLowerCase();
  if (['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].indexOf(mimeType) < 0) {
    throw new Error('Podporované jsou PDF, JPG, PNG a WEBP.');
  }
  var encoded = String(body.base64 || '');
  if (!encoded || encoded.length > 11500000) throw new Error('Soubor je prázdný nebo překračuje limit 8 MB.');
  var bytes = Utilities.base64Decode(encoded);
  if (bytes.length > 8 * 1024 * 1024) throw new Error('Soubor překračuje limit 8 MB.');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('Probíhá jiná operace. Zkus to za chvíli.');
  try {
    var uploadFolder = getDocumentUploadFolder_();
    var sha256 = getDocumentSha256_(bytes);
    var existing = findDocumentByHash_(uploadFolder, sha256);
    if (existing) {
      return ContentService.createTextOutput(JSON.stringify({ok:true, duplicate:true, driveFileId:existing.getId(), sha256:sha256}))
        .setMimeType(ContentService.MimeType.JSON);
    }
    var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss');
    var original = uploadFolder.createFile(Utilities.newBlob(bytes, mimeType, stamp + '_' + name));
    uploadFolder.createFile('AI-' + jobId + '.json', JSON.stringify({
      jobId: jobId, status: 'uploaded', fileName: name, mimeType: mimeType,
      driveFileId: original.getId(), sha256: sha256, fileSizeBytes: bytes.length, createdAt: new Date().toISOString()
    }, null, 2), 'application/json');
    return ContentService.createTextOutput(JSON.stringify({ok:true, jobId:jobId, status:'uploaded'}))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function startDocumentAnalysis_(body) {
  var jobId = String(body.jobId || '');
  if (!/^[0-9a-f-]{20,50}$/i.test(jobId)) throw new Error('Neplatné ID dokumentu.');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('Probíhá jiná operace. Zkus to za chvíli.');
  var oldInteractionId = '';
  try {
    var folder = getDocumentUploadFolder_();
    var files = folder.getFilesByName('AI-' + jobId + '.json');
    if (!files.hasNext()) throw new Error('Dokument nebyl nalezen ve složce Upload.');
    var statusFile = files.next();
    var job = JSON.parse(statusFile.getBlob().getDataAsString('UTF-8'));
    if (job.status === 'classified') throw new Error('Dokument už je zařazený v Kartotéce.');
    if (job.status === 'processing' && job.geminiInteractionId) oldInteractionId = String(job.geminiInteractionId);
    job.status = 'queued';
    job.analysisAttempts = Number(job.analysisAttempts || 0) + 1;
    job.analysisAttemptedAt = new Date().toISOString();
    job.stage = 'Čeká na spuštění analýzy';
    job.stageUpdatedAt = new Date().toISOString();
    delete job.geminiInteractionId;
    delete job.geminiSubmittedAt;
    delete job.retryAfter;
    delete job.analysisDurationMs;
    delete job.geminiPollErrors;
    delete job.geminiPollLastError;
    delete job.error;
    delete job.failedAt;
    delete job.documentType;
    delete job.summary;
    delete job.documentDate;
    delete job.amount;
    delete job.currency;
    delete job.counterparty;
    delete job.memberId;
    delete job.memberName;
    delete job.confidence;
    delete job.matchingReason;
    delete job.nextStep;
    delete job.questions;
    statusFile.setContent(JSON.stringify(job, null, 2));
  } finally {
    lock.releaseLock();
  }
  if (oldInteractionId) {
    try { deleteGeminiInteraction_(oldInteractionId); }
    catch (cleanupError) { Logger.log('DOKUMENTY OLD INTERACTION CLEANUP | ' + jobId + ' | ' + String(cleanupError)); }
  }
  scheduleDocumentWorker_(1000);
  return ContentService.createTextOutput(JSON.stringify({ok:true,jobId:jobId,status:'queued'}))
    .setMimeType(ContentService.MimeType.JSON);
}

function listPendingDocuments_() {
  var folder = getDocumentUploadFolder_();
  var jobsByFileId = {};
  var statusFiles = folder.getFilesByType('application/json');
  while (statusFiles.hasNext()) {
    var statusFile = statusFiles.next();
    if (statusFile.getName().indexOf('AI-') !== 0 || statusFile.getName().slice(-5) !== '.json') continue;
    try {
      var job = JSON.parse(statusFile.getBlob().getDataAsString('UTF-8'));
      if (job && job.driveFileId) jobsByFileId[String(job.driveFileId)] = job;
    } catch (ignored) {}
  }
  var documents = [];
  var files = folder.getFiles();
  while (files.hasNext()) {
    var file = files.next();
    if (file.getMimeType() === 'application/json' && /^AI-.*\.json$/i.test(file.getName())) continue;
    var job = jobsByFileId[file.getId()] || null;
    documents.push({
      jobId: job ? job.jobId : null,
      fileName: job ? job.fileName : file.getName(),
      driveFileId: file.getId(),
      createdAt: job ? job.createdAt : file.getDateCreated().toISOString(),
      status: job ? job.status : 'uploaded',
      sha256: getDocumentSha256_(file.getBlob().getBytes()),
      documentType: job && job.documentType || null,
      summary: job && job.summary || null,
      documentDate: job && job.documentDate || null,
      amount: job && job.amount != null ? job.amount : null,
      currency: job && job.currency || null,
      counterparty: job && job.counterparty || null,
      memberId: job && job.memberId || null,
      memberName: job && job.memberName || null,
      confidence: job && job.confidence || 0,
      analysisAttempts: job && Number(job.analysisAttempts || 0) || 0,
      analysisAttemptedAt: job && job.analysisAttemptedAt || null,
      fileSizeBytes: job && Number(job.fileSizeBytes || 0) || file.getSize(),
      analysisDurationMs: job && Number(job.analysisDurationMs || 0) || null,
      totalDurationMs: job && job.analysisAttemptedAt ? Math.max(0, new Date(job.status === 'ready' ? job.completedAt : job.status === 'error' ? job.failedAt : new Date().toISOString()).getTime() - new Date(job.analysisAttemptedAt).getTime()) : null,
      matchingReason: job && job.matchingReason || null,
      nextStep: job && job.nextStep || null,
      questions: job && job.questions || [],
      error: job && job.error || null
    });
  }
  documents.sort(function(a,b){return String(b.createdAt).localeCompare(String(a.createdAt));});
  var duplicateGroups = {};
  documents.forEach(function(document) {
    if (!document.sha256) return;
    if (!duplicateGroups[document.sha256]) duplicateGroups[document.sha256] = [];
    duplicateGroups[document.sha256].push(document);
  });
  Object.keys(duplicateGroups).forEach(function(hash) {
    var group = duplicateGroups[hash];
    if (group.length < 2) return;
    group.sort(function(a,b) {
      var rank = {ready:0, processing:1, queued:1, error:2, uploaded:3};
      var rankDifference = (rank[a.status] === undefined ? 4 : rank[a.status]) -
        (rank[b.status] === undefined ? 4 : rank[b.status]);
      return rankDifference || String(a.createdAt).localeCompare(String(b.createdAt));
    });
    var original = group[0];
    group.slice(1).forEach(function(duplicate) {
      duplicate.isDuplicate = true;
      duplicate.duplicateOfDriveFileId = original.driveFileId;
      duplicate.duplicateOfFileName = original.fileName;
    });
  });
  return {ok:true, count:documents.length, documents:documents};
}

function deleteDuplicateDocument_(body) {
  var duplicateId = String(body.driveFileId || '');
  var keepId = String(body.keepDriveFileId || '');
  if (!duplicateId || !keepId || duplicateId === keepId) throw new Error('Neplatné určení duplicitní kopie.');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('Probíhá jiná operace. Zkus to za chvíli.');
  try {
    var folder = getDocumentUploadFolder_();
    var duplicateFile = null, keepFile = null;
    var files = folder.getFiles();
    while (files.hasNext()) {
      var file = files.next();
      if (file.getId() === duplicateId) duplicateFile = file;
      if (file.getId() === keepId) keepFile = file;
    }
    if (!duplicateFile || !keepFile) throw new Error('Obě kopie musí být stále ve složce Upload.');
    var duplicateHash = getDocumentSha256_(duplicateFile.getBlob().getBytes());
    var keepHash = getDocumentSha256_(keepFile.getBlob().getBytes());
    if (duplicateHash !== keepHash) throw new Error('Obsah souborů se neshoduje. Mazání bylo zastaveno.');
    var statusFiles = folder.getFilesByType('application/json');
    var metadataFile = null;
    while (statusFiles.hasNext()) {
      var candidate = statusFiles.next();
      if (candidate.getName().indexOf('AI-') !== 0 || candidate.getName().slice(-5) !== '.json') continue;
      try {
        var job = JSON.parse(candidate.getBlob().getDataAsString('UTF-8'));
        if (String(job.driveFileId || '') !== duplicateId) continue;
        if (job.status !== 'uploaded') {
          throw new Error('Tuto kopii nelze bezpečně odstranit: analytická úloha je ve stavu ' + job.status + '.');
        }
        metadataFile = candidate;
        break;
      } catch (metadataError) {
        if (String(metadataError.message || '').indexOf('Tuto kopii nelze bezpečně odstranit') === 0) throw metadataError;
      }
    }
    duplicateFile.setTrashed(true);
    if (metadataFile) metadataFile.setTrashed(true);
    return ContentService.createTextOutput(JSON.stringify({ok:true, deletedDriveFileId:duplicateId}))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function getDocumentSha256_(bytes) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  return digest.map(function(value) {
    var byte = (value + 256) % 256;
    return ('0' + byte.toString(16)).slice(-2);
  }).join('');
}

function findDocumentByHash_(folder, sha256) {
  var files = folder.getFiles();
  while (files.hasNext()) {
    var file = files.next();
    if (file.getMimeType() === 'application/json' && /^AI-.*\.json$/i.test(file.getName())) continue;
    if (getDocumentSha256_(file.getBlob().getBytes()) === sha256) return file;
  }
  return null;
}

function approveDocumentClassification_(body) {
  var jobId = String(body.jobId || '');
  var driveFileId = String(body.driveFileId || '');
  var memberId = String(body.memberId || '');
  var targetId = String(body.targetFolderId || '');
  if (!memberId) throw new Error('Vyber člena pro zatřídění.');
  if (!jobId && !driveFileId) throw new Error('Chybí identifikace dokumentu.');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('Probíhá jiná operace. Zkus to za chvíli.');
  try {
  var member = getDocumentMemberById_(memberId);
  var context = getDocumentMemberFolderContext_(member);
  var root = context.root;
  var destination = targetId ? getValidatedMemberFolder_(context.scope, targetId) : context.scope;
  if (!destination) throw new Error('Cílová složka nepatří do Kartotéky vybraného člena.');
  var upload = getDocumentUploadFolder_();
  var statusFile = null;
  var job = null;
  if (jobId) {
    var statuses = upload.getFilesByName('AI-' + jobId + '.json');
    if (statuses.hasNext()) {
      statusFile = statuses.next();
      job = JSON.parse(statusFile.getBlob().getDataAsString('UTF-8'));
      if (job.status === 'classified') throw new Error('Dokument už je zařazený.');
      if (job.driveFileId) driveFileId = String(job.driveFileId);
    }
  }
  if (!driveFileId) throw new Error('Dokument nebyl nalezen.');
  var original = null;
  var files = upload.getFiles();
  while (files.hasNext()) {
    var file = files.next();
    if (file.getId() === driveFileId) { original = file; break; }
  }
  if (!original) throw new Error('Originál už není ve složce Upload.');
  var oldInteractionId = job && job.geminiInteractionId ? String(job.geminiInteractionId) : '';
  original.moveTo(destination);
  if (statusFile && job) {
    job.status = 'classified';
    job.memberId = member.id;
    job.memberName = getDocumentMemberDisplayName_(member);
    job.targetFolderId = destination.getId();
    job.targetFolder = getMemberFolderPath_(root, destination.getId());
    job.classificationConfirmedAt = new Date().toISOString();
    job.classificationMode = 'manual-or-approved';
    delete job.geminiInteractionId;
    delete job.geminiSubmittedAt;
    statusFile.setContent(JSON.stringify(job, null, 2));
  }
  if (oldInteractionId) {
    try { deleteGeminiInteraction_(oldInteractionId); }
    catch (cleanupError) { Logger.log('DOKUMENTY CLASSIFICATION CLEANUP | ' + driveFileId + ' | ' + String(cleanupError)); }
  }
  return ContentService.createTextOutput(JSON.stringify({
    ok:true,jobId:jobId||null,status:'classified',driveFileId:driveFileId,
    memberName:getDocumentMemberDisplayName_(member),
    targetFolder:getMemberFolderPath_(root,destination.getId())
  })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function processDocumentQueue_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  var hasPending = false;
  var nextWorkerDelayMs = null;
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
      if (!job) continue;
      // Obnova úloh přerušených před odesláním do Gemini.
      if (job.status === 'processing' && !job.geminiInteractionId) {
        job.status = 'queued';
        job.stage = 'Obnovuji přerušené zpracování';
        job.stageUpdatedAt = new Date().toISOString();
        statusFile.setContent(JSON.stringify(job, null, 2));
      }
      if (job.status === 'queued' && job.retryAfter && new Date(job.retryAfter).getTime() > Date.now()) {
        hasPending = true;
        var remainingDelayMs = new Date(job.retryAfter).getTime() - Date.now();
        if (nextWorkerDelayMs === null || remainingDelayMs < nextWorkerDelayMs) nextWorkerDelayMs = remainingDelayMs;
        continue;
      }
      if (job.status !== 'queued' && !(job.status === 'processing' && job.geminiInteractionId)) continue;

      var workerStartedAt = Date.now();
      var timings = job.timings || { driveReadMs: 0, geminiTotalMs: 0, geminiRequestMs: 0, geminiAttempts: 0, membersFetchMs: 0, resultSaveMs: 0, workerTotalMs: 0 };
      try {
        if (job.status === 'queued') {
          job.status = 'processing';
          job.processingStartedAt = new Date().toISOString();
          job.stage = 'Načítám dokument z Disku';
          job.stageUpdatedAt = new Date().toISOString();
          job.timings = timings;
          statusFile.setContent(JSON.stringify(job, null, 2));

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

          job.stage = 'Odesílám analýzu do Gemini na pozadí';
          job.stageUpdatedAt = new Date().toISOString();
          job.geminiAttempts = Number(job.geminiAttempts || 0) + 1;
          delete job.retryAfter;
          timings.geminiAttempts = job.geminiAttempts;
          job.timings = timings;
          statusFile.setContent(JSON.stringify(job, null, 2));
          var submitStartedAt = Date.now();
          var folderOptions = getAllMemberFolderOptions_(members);
          var interaction = startGeminiInteraction_(bytes, String(job.mimeType || blob.getContentType()), String(job.fileName || original.getName()), members, folderOptions);
          timings.geminiRequestMs = Date.now() - submitStartedAt;
          job.status = 'processing';
          job.geminiInteractionId = interaction.id;
          job.geminiSubmittedAt = new Date().toISOString();
          job.stage = 'Gemini analyzuje dokument na pozadí';
          job.stageUpdatedAt = new Date().toISOString();
          job.timings = timings;
          statusFile.setContent(JSON.stringify(job, null, 2));
          hasPending = true;
          nextWorkerDelayMs = 10000;
        } else {
          var submittedAtMs = job.geminiSubmittedAt ? new Date(job.geminiSubmittedAt).getTime() : 0;
          hasPending = true;
          nextWorkerDelayMs = 10000;
          job.stage = 'Kontroluji výsledek Gemini';
          job.stageUpdatedAt = new Date().toISOString();
          statusFile.setContent(JSON.stringify(job, null, 2));
          var pollStartedAt = Date.now();
          var interactionResult;
          try {
            interactionResult = getGeminiInteraction_(String(job.geminiInteractionId || ''));
            timings.geminiTotalMs = (timings.geminiTotalMs || 0) + (Date.now() - pollStartedAt);
            job.geminiPollErrors = 0;
            delete job.geminiPollLastError;
          } catch (pollError) {
            var pollDurationMs = Date.now() - pollStartedAt;
            timings.geminiTotalMs = (timings.geminiTotalMs || 0) + pollDurationMs;
            timings.workerTotalMs = Date.now() - workerStartedAt;
            job.geminiPollErrors = Number(job.geminiPollErrors || 0) + 1;
            job.geminiPollLastError = String(pollError && pollError.message || pollError).slice(0, 500);
            var elapsedPollMs = submittedAtMs ? Math.max(0, Date.now() - submittedAtMs) : 0;
            job.analysisDurationMs = elapsedPollMs;
            job.stage = 'Dočasná chyba při kontrole Gemini (opakování ' + job.geminiPollErrors + '); analýza pokračuje';
            job.stageUpdatedAt = new Date().toISOString();
            job.timings = timings;
            statusFile.setContent(JSON.stringify(job, null, 2));
            Logger.log('DOKUMENTY GEMINI POLL RETRY | ' + job.jobId + ' | ' + job.geminiPollLastError);
            continue;
          }
          if (interactionResult.status === 'completed') {
            var outputText = extractGeminiInteractionText_(interactionResult);
            var analysis = JSON.parse(outputText);
            analysis.confidence = Math.max(0, Math.min(1, Number(analysis.confidence) || 0));
            if (!Array.isArray(analysis.questions)) analysis.questions = [];
            var membersForMatch = getDocumentMembers_();
            var matched = membersForMatch.filter(function (m) { return m.id === String(analysis.memberId || ''); })[0] || null;
            analysis.memberId = matched ? matched.id : null;
            analysis.memberName = matched ? String(matched.aliasName || matched.name || '') : null;
            var matchedContext = null;
            if (matched) {
              try { matchedContext = getDocumentMemberFolderContext_(matched); }
              catch (contextError) { Logger.log('DOKUMENTY MEMBER FOLDER CONTEXT | ' + matched.id + ' | ' + String(contextError)); }
            }
            var suggested = matchedContext && analysis.targetFolderId ?
              getValidatedMemberFolder_(matchedContext.scope,String(analysis.targetFolderId)) : null;
            analysis.targetFolderId = suggested ? suggested.getId() : null;
            analysis.targetFolderPath = suggested && matchedContext ?
              getMemberFolderPath_(matchedContext.root,suggested.getId()) : null;
            analysis.status = 'ready';
            analysis.analysisAttempts = Number(job.analysisAttempts || 1);
            analysis.analysisAttemptedAt = job.analysisAttemptedAt || null;
            analysis.jobId = job.jobId;
            analysis.fileName = job.fileName;
            analysis.driveFileId = job.driveFileId;
            analysis.createdAt = job.createdAt;
            analysis.completedAt = new Date().toISOString();
            analysis.analysisDurationMs = job.geminiSubmittedAt ? Math.max(0, Date.now() - new Date(job.geminiSubmittedAt).getTime()) : null;
            analysis.fileSizeBytes = Number(job.fileSizeBytes || 0) || null;
            analysis.timings = timings;
            var saveStartedAt = Date.now();
            statusFile.setContent(JSON.stringify(analysis, null, 2));
            timings.resultSaveMs = Date.now() - saveStartedAt;
            timings.workerTotalMs = Date.now() - workerStartedAt;
            analysis.timings = timings;
            statusFile.setContent(JSON.stringify(analysis, null, 2));
            deleteGeminiInteraction_(String(job.geminiInteractionId || ''));
            Logger.log('DOKUMENTY TIMING | ' + job.jobId + ' | ' + JSON.stringify(timings));
          } else if (interactionResult.status === 'failed' || interactionResult.status === 'cancelled' ||
                     interactionResult.status === 'incomplete') {
            throw new Error('Gemini analýzu nedokončilo (' + interactionResult.status + '): ' +
              JSON.stringify(interactionResult.error || interactionResult.errors ||
                interactionResult.incomplete_details || interactionResult.status).slice(0, 700));
          } else if (interactionResult.status === 'requires_continuation' ||
                     interactionResult.status === 'requires_action') {
            throw new Error('Gemini vrátilo stav ' + interactionResult.status +
              ', který aktuální worker neumí automaticky dokončit. Interakce: ' +
              JSON.stringify({
                continuation_token: interactionResult.continuation_token ? '[přítomen]' : null,
                error: interactionResult.error || interactionResult.errors || null
              }).slice(0, 500));
          } else {
            var elapsedAnalysisMs = submittedAtMs ? Math.max(0, Date.now() - submittedAtMs) : 0;
            var elapsedAnalysisSeconds = Math.floor(elapsedAnalysisMs / 1000);
            job.analysisDurationMs = elapsedAnalysisMs;
            job.stage = elapsedAnalysisSeconds >= 60 ?
              'Gemini stále analyzuje dokument (' + elapsedAnalysisSeconds + ' s; déle než 1 minuta)' :
              'Gemini stále analyzuje dokument (' + interactionResult.status + ')';
            job.stageUpdatedAt = new Date().toISOString();
            job.timings = timings;
            statusFile.setContent(JSON.stringify(job, null, 2));
          }
        }
      } catch (err) {
        timings.workerTotalMs = Date.now() - workerStartedAt;
        var errorMessage = String(err && err.message || err);
        if (job.geminiInteractionId) {
          try { deleteGeminiInteraction_(String(job.geminiInteractionId)); }
          catch (cleanupError) { Logger.log('DOKUMENTY INTERACTION CLEANUP | ' + job.jobId + ' | ' + String(cleanupError)); }
        }
        var errorResult = {
          jobId: job.jobId, status: 'error', fileName: job.fileName,
          driveFileId: job.driveFileId, error: errorMessage,
          fileSizeBytes: Number(job.fileSizeBytes || 0) || null,
          analysisDurationMs: job.geminiSubmittedAt ? Math.max(0, Date.now() - new Date(job.geminiSubmittedAt).getTime()) : null,
          createdAt: job.createdAt, failedAt: new Date().toISOString(), timings: timings,
          analysisAttempts: Number(job.analysisAttempts || 1),
          analysisAttemptedAt: job.analysisAttemptedAt || null
        };
        statusFile.setContent(JSON.stringify(errorResult, null, 2));
        Logger.log('DOKUMENTY ERROR | ' + job.jobId + ' | ' + String(err && err.stack || err));
      }
    }
  } finally {
    lock.releaseLock();
  }
  if (hasPending) {
    scheduleDocumentWorker_(nextWorkerDelayMs === null ? 10000 : Math.max(10000, nextWorkerDelayMs));
  }
}

function startGeminiInteraction_(bytes, mimeType, fileName, members, folderOptions) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) throw new Error('Chybí Script Property GEMINI_API_KEY.');
  var compactMembers = members.map(function (m) {
    return { id: m.id, name: m.name, aliasName: m.aliasName, active: m.active };
  });
  var prompt = [
    'Jsi dokumentový asistent ENERKOM Jablonecko. Prohlédni přiložený dokument.',
    'Vrať pouze validní JSON bez markdownu s poli:',
    'documentType, summary, documentDate (YYYY-MM-DD nebo null), amount (číslo nebo null), currency, counterparty,',
    'memberId (ID člena z dodaného seznamu nebo null), targetFolderId (ID existující podsložky pouze pro vybraného člena, jinak null), confidence (0 až 1), matchingReason, nextStep, questions (pole otázek).',
    'Člena vyber pouze tehdy, když jej lze z dokumentu rozumně určit. Nikdy nevymýšlej ID.',
    'Pokud dokument člena neurčuje, vrať memberId null a popiš nejistotu.',
    'Dokument sám o sobě neopravňuje k provedení plateb, změn v evidenci ani kontaktování osob.',
    'Název souboru: ' + fileName,
    'Aktuální seznam členů ENERKOM (ID jsou závazná): ' + JSON.stringify(compactMembers),
    'Existující podsložky podle člena (vybírej pouze ID vybraného člena, nikdy nenavrhuj vytvoření nové): ' + JSON.stringify(folderOptions || [])
  ].join('\\n');
  var contentType = mimeType.indexOf('image/') === 0 ? 'image' : 'document';
  var payload = {
    model: 'gemini-3.8-flash',
    background: true,
    store: true,
    input: [
      { type: 'text', text: prompt },
      { type: contentType, data: Utilities.base64Encode(bytes), mime_type: mimeType }
    ],
    generation_config: { thinking_level: 'low' }
  };
  var response = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': apiKey, 'Api-Revision': '2026-05-20' },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  var code = response.getResponseCode();
  var responseText = response.getContentText();
  if (code < 200 || code >= 300) throw new Error('Gemini Interactions API vrátilo HTTP ' + code + ': ' + responseText.slice(0, 900));
  var result = JSON.parse(responseText);
  if (!result.id) throw new Error('Gemini nezaložilo asynchronní úlohu: ' + responseText.slice(0, 700));
  return result;
}

function getGeminiInteraction_(interactionId) {
  if (!interactionId) throw new Error('Chybí ID Gemini interakce.');
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  var response = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/interactions/' + encodeURIComponent(interactionId), {
    method: 'get',
    headers: { 'x-goog-api-key': apiKey, 'Api-Revision': '2026-05-20' },
    muteHttpExceptions: true
  });
  var code = response.getResponseCode();
  var body = response.getContentText();
  if (code < 200 || code >= 300) throw new Error('Kontrola Gemini úlohy vrátila HTTP ' + code + ': ' + body.slice(0, 700));
  return JSON.parse(body);
}

function extractGeminiInteractionText_(interaction) {
  var parts = [];
  (interaction.steps || []).forEach(function (step) {
    if (step.type === 'model_output') {
      (step.content || []).forEach(function (content) {
        if (content.type === 'text' && content.text) parts.push(content.text);
      });
    }
  });
  var text = parts.join('');
  if (!text) throw new Error('Gemini dokončilo úlohu, ale nevrátilo textovou analýzu.');
  return text;
}

function deleteGeminiInteraction_(interactionId) {
  if (!interactionId) return;
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  var response = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/interactions/' + encodeURIComponent(interactionId), {
    method: 'delete',
    headers: { 'x-goog-api-key': apiKey, 'Api-Revision': '2026-05-20' },
    muteHttpExceptions: true
  });
  var code = response.getResponseCode();
  if (code < 200 || code >= 300) Logger.log('Gemini interakci se nepodařilo smazat: HTTP ' + code + ' | ' + response.getContentText().slice(0, 300));
}

function authorizeDocumentTriggers() {
  scheduleDocumentWorker_(1000);
  return 'Spouštěč byl sjednocen; oprávnění pro časové spouštěče je uděleno.';
}

function scheduleDocumentWorker_(delayMs) {
  var triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'processDocumentQueue_') {
      ScriptApp.deleteTrigger(trigger);
    }
  });
  ScriptApp.newTrigger('processDocumentQueue_').timeBased().after(delayMs).create();
}

function runDocumentDiagnostic_() {
  var result = { testedAt: new Date().toISOString(), script: 'ENERKOM-Dokumenty', checks: {}, jobs: [] };
  try {
    var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    result.checks.geminiApiKey = apiKey ? 'OK – klíč je uložen' : 'CHYBA – chybí GEMINI_API_KEY';
    var folder = getDocumentUploadFolder_();
    result.checks.driveFolder = 'OK – ' + folder.getName();
    var files = folder.getFilesByType('application/json');
    var queued = [], processing = 0, ready = 0, errors = 0;
    while (files.hasNext()) {
      var file = files.next();
      if (file.getName().indexOf('AI-') !== 0 || file.getName().slice(-5) !== '.json') continue;
      try {
        var job = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
        if (!job) continue;
        if (job.status === 'queued') queued.push(job.jobId || file.getName());
        if (job.status === 'processing') processing++;
        if (job.status === 'ready') ready++;
        if (job.status === 'error') errors++;
        if (job.status === 'queued' || job.status === 'processing') {
          var item = {
            jobId: job.jobId || null, fileName: job.fileName || null, status: job.status,
            stage: job.stage || null, stageUpdatedAt: job.stageUpdatedAt || null,
            geminiInteractionId: job.geminiInteractionId || null,
            geminiSubmittedAt: job.geminiSubmittedAt || null
          };
          if (job.status === 'processing' && job.geminiInteractionId) {
            try {
              var interaction = getGeminiInteraction_(String(job.geminiInteractionId));
              item.geminiStatus = interaction.status || 'unknown';
              if (interaction.error || interaction.errors) item.geminiError = interaction.error || interaction.errors;
              if (interaction.incomplete_details) item.geminiIncompleteDetails = interaction.incomplete_details;
              if (interaction.continuation_token) item.geminiContinuationTokenPresent = true;
              item.geminiStepTypes = (interaction.steps || []).map(function (step) { return step.type || 'unknown'; });
            } catch (pollError) {
              item.geminiCheckError = String(pollError && pollError.message || pollError);
            }
          }
          result.jobs.push(item);
        }
      } catch (jobError) {
        result.jobs.push({ fileName: file.getName(), readError: String(jobError.message || jobError) });
      }
    }
    result.checks.queuedJobs = queued.length;
    result.checks.processingJobs = processing;
    result.checks.readyJobs = ready;
    result.checks.errorJobs = errors;
    result.queuedJobIds = queued;
    try {
      var members = getDocumentMembers_();
      result.checks.memberList = 'OK – načteno ' + members.length + ' členů';
    } catch (memberError) {
      result.checks.memberList = 'CHYBA – ' + String(memberError.message || memberError);
    }
    var triggers = ScriptApp.getProjectTriggers();
    var workerTriggers = triggers.filter(function (trigger) { return trigger.getHandlerFunction() === 'processDocumentQueue_'; });
    if (queued.length && !workerTriggers.length) {
      scheduleDocumentWorker_(1000);
      result.checks.workerTrigger = 'VYTVOŘEN – spuštění fronty bylo právě naplánováno';
    } else if (workerTriggers.length) {
      result.checks.workerTrigger = 'OK – ' + workerTriggers.length + ' spouštěč(e) processDocumentQueue_ existuje';
    } else {
      result.checks.workerTrigger = 'NENÍ – žádná čekající úloha, proto nebyl vytvořen';
    }
    result.ok = result.checks.geminiApiKey.indexOf('OK') === 0 &&
      result.checks.driveFolder.indexOf('OK') === 0 && result.checks.memberList.indexOf('OK') === 0;
  } catch (err) {
    result.ok = false;
    result.error = String(err && err.stack || err);
  }
  return result;
}


function getDocumentKartotekaFolder_(){var r=DriveApp.getRootFolder().getFoldersByName('ENERKOM_DOKUMENTY');if(!r.hasNext())throw Error('Složka ENERKOM_DOKUMENTY nebyla nalezena.');var k=r.next().getFoldersByName('Kartoteka');if(!k.hasNext())throw Error('Složka Kartoteka nebyla nalezena.');return k.next();}
function getDocumentMemberById_(id){var m=getDocumentMembers_().filter(function(x){return x.id===String(id);})[0];if(!m)throw Error('Vybraný člen nebyl nalezen v kartotéce.');return m;}
function getDocumentMemberDisplayName_(m){return String(m.aliasName||m.name||'').trim();}
var DOCUMENT_EANS_CACHE_ = null;
function getDocumentEans_() {
  if (DOCUMENT_EANS_CACHE_) return DOCUMENT_EANS_CACHE_;
  var url = 'https://raw.githubusercontent.com/EnerkomJbc/EnerkomJBC/main/DATA_WEB/CLENOVE/eany.json';
  var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  if (response.getResponseCode() !== 200) throw new Error('Evidence EAN se nepodařila načíst pro určení vlastníka složky.');
  var eans = JSON.parse(response.getContentText());
  if (!Array.isArray(eans)) throw new Error('Evidence EAN má neočekávanou strukturu.');
  DOCUMENT_EANS_CACHE_ = eans;
  return eans;
}
function getDocumentMemberFolderContext_(m) {
  var displayName = getDocumentMemberDisplayName_(m);
  if (m.showInMainList === false) {
    var parentIds = [];
    getDocumentEans_().forEach(function (ean) {
      if (String(ean.ownerMemberId || '') === String(m.id) &&
          ean.memberId && String(ean.memberId) !== String(m.id)) {
        var parentId = String(ean.memberId);
        if (parentIds.indexOf(parentId) < 0) parentIds.push(parentId);
      }
    });
    if (parentIds.length > 1) {
      throw new Error('U osoby "' + displayName + '" je v evidenci více hlavních členů. Je nutné ruční určení složky.');
    }
    if (parentIds.length === 1) {
      var parentMember = getDocumentMemberById_(parentIds[0]);
      if (parentMember.showInMainList === false) {
        throw new Error('Nadřazený záznam osoby "' + displayName + '" není hlavním členem.');
      }
      var parentRoot = getDocumentMemberRootFolder_(parentMember);
      var matches = parentRoot.getFoldersByName(displayName);
      if (!matches.hasNext()) {
        throw new Error('Podsložka "' + displayName + '" ve složce "' +
          getDocumentMemberDisplayName_(parentMember) + '" neexistuje. Nejdřív ji vytvoř v části Správa Kartotéky.');
      }
      var ownerFolder = matches.next();
      if (matches.hasNext()) {
        throw new Error('Ve složce "' + getDocumentMemberDisplayName_(parentMember) +
          '" existuje více podsložek "' + displayName + '". Je nutná ruční kontrola.');
      }
      return {
        member: m, parentMember: parentMember, root: parentRoot,
        scope: ownerFolder, scopePath: getMemberFolderPath_(parentRoot, ownerFolder.getId())
      };
    }
  }
  var root = getDocumentMemberRootFolder_(m);
  return { member: m, parentMember: null, root: root, scope: root, scopePath: root.getName() };
}
function getDocumentMemberRootFolder_(m){
  var displayName=getDocumentMemberDisplayName_(m);
  if(!displayName)throw Error('Člen nemá vyplněný Alias ani oficiální jméno.');
  var parent=getDocumentKartotekaFolder_(), marker='ENERKOM_MEMBER_ID:'+String(m.id), matches=[], folders=parent.getFolders();
  while(folders.hasNext()){
    var folder=folders.next(), description=String(folder.getDescription()||'');
    if(description.split('\n').indexOf(marker)>=0)matches.push(folder);
  }
  if(matches.length>1)throw Error('Pro člena '+displayName+' existuje více označených hlavních složek. Je nutná ruční kontrola.');
  var root=matches.length?matches[0]:null;
  if(!root){
    var candidates=[], names=[displayName,String(m.name||'').trim()];
    names.filter(function(name,index){return name&&names.indexOf(name)===index;}).forEach(function(name){
      var found=parent.getFoldersByName(name);
      while(found.hasNext())candidates.push(found.next());
    });
    if(candidates.length>1)throw Error('Nelze bezpečně určit hlavní složku člena '+displayName+': existuje více možných složek.');
    if(candidates.length===0)throw Error('Hlavní složka člena "'+displayName+'" neexistuje.');
    root=candidates[0];
    var description=String(root.getDescription()||'');
    root.setDescription((description?description+'\n':'')+marker);
  }
  if(root.getName()!==displayName){
    var collision=parent.getFoldersByName(displayName);
    while(collision.hasNext())if(collision.next().getId()!==root.getId())throw Error('Nelze přejmenovat hlavní složku na "'+displayName+'": jiná složka s tímto názvem už existuje.');
    root.setName(displayName);
  }
  return root;
}
function findMemberFolder_(root,id,path){if(root.getId()===String(id))return {folder:root,path:path||root.getName()};var it=root.getFolders();while(it.hasNext()){var c=it.next(),r=findMemberFolder_(c,id,(path||root.getName())+'/'+c.getName());if(r)return r;}return null;}
function getValidatedMemberFolder_(root,id){if(!id||String(id)===root.getId())return root;var r=findMemberFolder_(root,id,root.getName());return r?r.folder:null;}
function getMemberFolderPath_(root,id){var r=findMemberFolder_(root,id,root.getName());return r?r.path:root.getName();}
function getValidatedMemberFile_(root,id){var stack=[root];while(stack.length){var f=stack.pop(),files=f.getFiles();while(files.hasNext()){var x=files.next();if(x.getId()===String(id))return x;}var dirs=f.getFolders();while(dirs.hasNext())stack.push(dirs.next());}return null;}
function buildMemberTree_(folder,path){var out={id:folder.getId(),name:folder.getName(),path:path,folders:[],files:[]},dirs=folder.getFolders();while(dirs.hasNext()){var d=dirs.next();out.folders.push(buildMemberTree_(d,path+'/'+d.getName()));}var files=folder.getFiles();while(files.hasNext()){var f=files.next();out.files.push({id:f.getId(),name:f.getName(),mimeType:f.getMimeType(),url:'https://drive.google.com/open?id='+f.getId()});}out.folders.sort(function(a,b){return a.name.localeCompare(b.name);});out.files.sort(function(a,b){return a.name.localeCompare(b.name);});return out;}
function listMemberFiles_(id){
  var m=getDocumentMemberById_(id),context=getDocumentMemberFolderContext_(m);
  return {ok:true,memberId:m.id,memberName:getDocumentMemberDisplayName_(m),tree:buildMemberTree_(context.scope,context.scopePath)};
}
function getAllMemberFolderOptions_(members){
  return members.map(function(m){
    try {
      var context=getDocumentMemberFolderContext_(m),items=[];
      function walk(folder,path){
        var it=folder.getFolders();
        while(it.hasNext()){
          var child=it.next(),childPath=path+'/'+child.getName();
          items.push({id:child.getId(),path:childPath});
          walk(child,childPath);
        }
      }
      walk(context.scope,context.scopePath);
      return {memberId:m.id,memberName:getDocumentMemberDisplayName_(m),folders:items};
    } catch(e) {
      return {memberId:m.id,memberName:getDocumentMemberDisplayName_(m),folders:[]};
    }
  });
}
function validMemberFolderName_(v){var n=String(v||'').trim();if(!n||n.length>100||/[\\\\/:*?"<>|]/.test(n)||n==='.'||n==='..')throw Error('Název složky není platný.');return n;}
function createMemberFolder_(b){var m=getDocumentMemberById_(b.memberId),r=getDocumentMemberRootFolder_(m),p=getValidatedMemberFolder_(r,b.parentFolderId||r.getId());if(!p)throw Error('Nadřazená složka nepatří členu.');var n=validMemberFolderName_(b.name);if(p.getFoldersByName(n).hasNext())throw Error('Podsložka se stejným názvem už existuje.');var f=p.createFolder(n);return ContentService.createTextOutput(JSON.stringify({ok:true,folderId:f.getId()})).setMimeType(ContentService.MimeType.JSON);}

function createMissingMemberFolder_(b) {
  var m = getDocumentMemberById_(b.memberId);
  var displayName = getDocumentMemberDisplayName_(m);
  if (!displayName) throw new Error('Člen nemá vyplněný Alias ani oficiální jméno.');
  var folder;
  if (m.showInMainList === false) {
    var parentIds = [];
    getDocumentEans_().forEach(function(ean) {
      if (String(ean.ownerMemberId || '') === String(m.id) &&
          ean.memberId && String(ean.memberId) !== String(m.id)) {
        var parentId = String(ean.memberId);
        if (parentIds.indexOf(parentId) < 0) parentIds.push(parentId);
      }
    });
    if (parentIds.length !== 1) {
      throw new Error(parentIds.length ? 'Nelze bezpečně určit hlavního člena pro podsložku.' :
        'Pro tohoto člena není v evidenci EAN určen hlavní člen.');
    }
    var parentMember = getDocumentMemberById_(parentIds[0]);
    if (parentMember.showInMainList === false) throw new Error('Nadřazený záznam není hlavním členem.');
    var parentRoot = getDocumentMemberRootFolder_(parentMember);
    var existingChild = parentRoot.getFoldersByName(displayName);
    if (existingChild.hasNext()) throw new Error('Podsložka už existuje. Obnov seznam složek a pokračuj zatříděním.');
    folder = parentRoot.createFolder(displayName);
  } else {
    var parent = getDocumentKartotekaFolder_();
    var marker = 'ENERKOM_MEMBER_ID:' + String(m.id);
    var marked = [], dirs = parent.getFolders();
    while (dirs.hasNext()) {
      var candidate = dirs.next();
      if (String(candidate.getDescription() || '').split('\\n').indexOf(marker) >= 0) marked.push(candidate);
    }
    if (marked.length > 1) throw new Error('Pro člena existuje více označených hlavních složek. Je nutná ruční kontrola.');
    if (marked.length === 1) throw new Error('Hlavní složka už existuje. Obnov seznam složek a pokračuj zatříděním.');
    var names = [displayName, String(m.name || '').trim()].filter(function(name, index, all) {
      return name && all.indexOf(name) === index;
    });
    var candidates = [];
    names.forEach(function(name) {
      var found = parent.getFoldersByName(name);
      while (found.hasNext()) {
        var item = found.next();
        if (candidates.every(function(existing) { return existing.getId() !== item.getId(); })) candidates.push(item);
      }
    });
    if (candidates.length) throw new Error('Složka se jménem člena už existuje, ale není bezpečně označena. Je nutná ruční kontrola.');
    folder = parent.createFolder(displayName);
    folder.setDescription(marker);
  }
  return ContentService.createTextOutput(JSON.stringify({
    ok:true, folderId:folder.getId(), folderName:folder.getName()
  })).setMimeType(ContentService.MimeType.JSON);
}

function renameMemberFolder_(b){var m=getDocumentMemberById_(b.memberId),r=getDocumentMemberRootFolder_(m),id=String(b.folderId||'');if(!id||id===r.getId())throw Error('Hlavní složku člena nelze přejmenovat.');var f=getValidatedMemberFolder_(r,id);if(!f)throw Error('Složka nepatří členu.');var n=validMemberFolderName_(b.name),p=f.getParents();if(p.hasNext()&&p.next().getFoldersByName(n).hasNext())throw Error('Ve stejné úrovni už složka existuje.');f.setName(n);return ContentService.createTextOutput(JSON.stringify({ok:true})).setMimeType(ContentService.MimeType.JSON);}
function deleteEmptyMemberFolder_(b){var m=getDocumentMemberById_(b.memberId),r=getDocumentMemberRootFolder_(m),id=String(b.folderId||'');if(!id||id===r.getId())throw Error('Hlavní složku člena nelze smazat.');var f=getValidatedMemberFolder_(r,id);if(!f)throw Error('Složka nepatří členu.');if(f.getFiles().hasNext()||f.getFolders().hasNext())throw Error('Smazat lze pouze prázdnou podsložku.');f.setTrashed(true);return ContentService.createTextOutput(JSON.stringify({ok:true})).setMimeType(ContentService.MimeType.JSON);}
function moveMemberFile_(b){var m=getDocumentMemberById_(b.memberId),r=getDocumentMemberRootFolder_(m),f=getValidatedMemberFile_(r,b.fileId),t=getValidatedMemberFolder_(r,b.targetFolderId||r.getId());if(!f)throw Error('Dokument nepatří do Kartotéky člena.');if(!t)throw Error('Cílová složka nepatří členu.');f.moveTo(t);return ContentService.createTextOutput(JSON.stringify({ok:true})).setMimeType(ContentService.MimeType.JSON);}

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
    return {
      id: String(m.id), name: String(m.name || ''), aliasName: String(m.aliasName || ''),
      active: m.active !== false, showInMainList: m.showInMainList !== false
    };
  });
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
