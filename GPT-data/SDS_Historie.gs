/**
 * ENERKOM SDS – řízený historický přepočet.
 * Vlož do projektu Enerkom – Historie sdílení.
 * Vyžaduje připojenou knihovnu SDS (identifikátor SDS) a existující
 * pomocné funkce githubApiDavka_(), githubBlobShaDavka_() a sdsSha256_().
 *
 * Funkce čte výhradně hodinové EDC CSV a cenový snapshot z GitHubu.
 * Původní ani hodinové CSV neupravuje. Vytváří/aktualizuje pouze DATA_WEB/SDS.
 */
function SDS_prepoctitHistoriiNaGitHubu() {
  var repo = 'EnerkomJbc/EnerkomJBC';
  var branch = 'main';
  var token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('Chybí GITHUB_TOKEN.');
  if (typeof SDS === 'undefined' ||
      typeof SDS.SDS_buildMonthly !== 'function' ||
      typeof SDS.SDS_validateMonthly !== 'function') {
    throw new Error('Není dostupná knihovna SDS.');
  }

  var api = 'https://api.github.com/repos/' + repo;
  var ref = githubApiDavka_(api + '/git/ref/heads/' + branch, 'get', token);
  var parentSha = ref.object.sha;
  var parent = githubApiDavka_(api + '/git/commits/' + parentSha, 'get', token);
  var treeData = githubApiDavka_(api + '/git/trees/' + parent.tree.sha + '?recursive=1', 'get', token);
  if (treeData.truncated) throw new Error('GitHub vrátil neúplný strom; historický přepočet zastaven.');

  var files = {};
  (treeData.tree || []).forEach(function (entry) {
    if (entry.type === 'blob') files[entry.path] = entry.sha;
  });

  var blobCache = {};
  function readFile(path) {
    if (!files[path]) return null;
    if (blobCache[path]) return blobCache[path];
    var blob = githubApiDavka_(api + '/git/blobs/' + files[path], 'get', token);
    if (!blob || blob.encoding !== 'base64' || !blob.content) {
      throw new Error('Nelze načíst GitHub soubor: ' + path);
    }
    var bytes = Utilities.base64Decode(String(blob.content).replace(/\\s/g, ''));
    var result = {
      content: Utilities.newBlob(bytes).getDataAsString('UTF-8'),
      bytes: bytes,
      sha256: sdsSha256_(bytes),
      gitSha: files[path]
    };
    blobCache[path] = result;
    return result;
  }

  var pricingPath = 'DATA_WEB/EKONOMIKA/cenove-skupiny.json';
  var pricingFile = readFile(pricingPath);
  if (!pricingFile) throw new Error('Chybí ' + pricingPath);
  var pricing = JSON.parse(pricingFile.content);
  if (!pricing || !Array.isArray(pricing.periods)) {
    throw new Error('Cenový snapshot nemá očekávané pole periods.');
  }
  var pricingByPeriod = {};
  pricing.periods.forEach(function (item) {
    if (item && item.period) pricingByPeriod[item.period] = item;
  });

  var periods = {};
  Object.keys(files).forEach(function (path) {
    var match = /^DATA_WEB\\/HOURLY\\/(\\d{4})\\/edc_(vyroba|sdileni)_(\\d{4}-\\d{2})\\.csv$/.exec(path);
    if (match) periods[match[3]] = true;
  });

  var outputFiles = [];
  var summary = [];
  Object.keys(periods).sort().forEach(function (period) {
    var year = Number(period.slice(0, 4));
    var month = Number(period.slice(5, 7));
    var productionPath = 'DATA_WEB/HOURLY/' + year + '/edc_vyroba_' + period + '.csv';
    var sharingPath = 'DATA_WEB/HOURLY/' + year + '/edc_sdileni_' + period + '.csv';
    var productionFile = readFile(productionPath);
    var sharingFile = readFile(sharingPath);
    var oldPath = 'DATA_WEB/SDS/' + year + '/' + period + '.json';
    var oldFile = readFile(oldPath);
    var old = oldFile ? JSON.parse(oldFile.content) : null;

    // Stav nepředpokládáme: přednost má měsíční report, jinak zachováme
    // dosavadní SDS status; u zcela nového měsíce použijeme unknown.
    var reportFile = readFile('DATA_WEB/EKONOMIKA/report-' + period + '.json');
    var status = old && old.status ? old.status : 'unknown';
    if (reportFile) {
      var report = JSON.parse(reportFile.content);
      if (!report || report.period !== period ||
          ['open', 'closed'].indexOf(report.status) < 0) {
        throw new Error('Neplatný stav období v Ekonomika-reportu: ' + period);
      }
      status = report.status;
    }

    var sourceMeta = {};
    if (productionFile) {
      sourceMeta.production = {
        file: productionPath,
        sha256: productionFile.sha256,
        bytes: productionFile.bytes.length
      };
    }
    if (sharingFile) {
      sourceMeta.sharing = {
        file: sharingPath,
        sha256: sharingFile.sha256,
        bytes: sharingFile.bytes.length
      };
    }

    var pricingPeriod = pricingByPeriod[period];
    if (sharingFile && (!pricingPeriod || !Array.isArray(pricingPeriod.pairs))) {
      throw new Error('Pro ' + period + ' chybí cenový snapshot relací.');
    }
    // Starší období bez uložené měsíční sestavy zachovají dosavadní celoměsíční režim.
    // Pokud sestava existuje, musí projít přesnou kontrolou relací proti oběma zdrojům.
    var assemblyFile = sharingFile ? readFile('DATA_WEB/' + year + '/data_edc/edc_sestava_sk-EnerkomJBC_01_' + period + '.csv') : null;

    var relationPeriods = sharingFile && assemblyFile ? sdsParseRelationPeriods_(assemblyFile, period, sharingFile.content, pricingPeriod.pairs) : null;
    var input = {
      year: year,
      month: month,
      status: status,
      productionCsv: productionFile ? productionFile.content : null,
      sharingCsv: sharingFile ? sharingFile.content : null,
      pricingPairs: sharingFile ? pricingPeriod.pairs : undefined,
      relationPeriods: relationPeriods || undefined,
      sources: sourceMeta,
      generatedAt: old && old.generatedAt ? old.generatedAt : new Date().toISOString(),
      requireSourceHashes: true
    };
    var result = SDS.SDS_buildMonthly(input);
    SDS.SDS_validateMonthly(result);

    var json = JSON.stringify(result, null, 2) + '\n';
    var bytes = Utilities.newBlob(json, 'application/json').getBytes();
    var sha = githubBlobShaDavka_(bytes);
    if (!oldFile || oldFile.gitSha !== sha) {
      outputFiles.push({ path: oldPath, bytes: bytes, sha: sha });
    }
    summary.push({
      period: period,
      status: status,
      sharing: sharingFile ? result.monthly.totalSharedKwh : null,
      relations: result.monthly.relations.length,
      edcEans: result.edc.monthly.eans.length,
      relationValidity: sharingFile ? (assemblyFile ? (relationPeriods.diagnostics.reportMatched + ' ze sestavy; ' + relationPeriods.diagnostics.fallbackRelations + ' celoměsíční fallback') : 'bez sestavy – dosavadní celoměsíční režim') : null,
      changed: !oldFile || oldFile.gitSha !== sha
    });
  });

  if (!outputFiles.length) {
    Logger.log('SDS HISTORIE: všechny dostupné měsíce už odpovídají aktuálním zdrojům.');
    Logger.log(JSON.stringify(summary));
    return { ok: true, changed: 0, periods: summary };
  }

  var treeEntries = [];
  outputFiles.forEach(function (file) {
    var blob = githubApiDavka_(api + '/git/blobs', 'post', token, {
      content: Utilities.base64Encode(file.bytes),
      encoding: 'base64'
    });
    if (!blob || blob.sha !== file.sha) {
      throw new Error('GitHub vytvořil jiný blob hash: ' + file.path);
    }
    treeEntries.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
  });

  var newTree = githubApiDavka_(api + '/git/trees', 'post', token, {
    base_tree: parent.tree.sha,
    tree: treeEntries
  });
  var commit = githubApiDavka_(api + '/git/commits', 'post', token, {
    message: 'Doplnění historických měsíčních výstupů SDS',
    tree: newTree.sha,
    parents: [parentSha]
  });
  githubApiDavka_(api + '/git/refs/heads/' + branch, 'patch', token, {
    sha: commit.sha,
    force: false
  });

  var verifiedCommit = githubApiDavka_(api + '/git/commits/' + commit.sha, 'get', token);
  var verifiedTree = githubApiDavka_(api + '/git/trees/' + verifiedCommit.tree.sha + '?recursive=1', 'get', token);
  if (verifiedTree.truncated) throw new Error('Ověřovací GitHub strom je neúplný.');
  var verified = {};
  (verifiedTree.tree || []).forEach(function (entry) {
    if (entry.type === 'blob') verified[entry.path] = entry.sha;
  });
  outputFiles.forEach(function (file) {
    if (verified[file.path] !== file.sha) throw new Error('Po commitu nebyl ověřen soubor SDS: ' + file.path);
  });

  Logger.log('SDS HISTORIE PUBLIKOVÁNA A OVĚŘENA. Změněno souborů: ' + outputFiles.length);
  Logger.log(JSON.stringify(summary));
  return { ok: true, changed: outputFiles.length, commit: commit.sha, periods: summary };
}

/** Platnosti relací čte z měsíční EDC sestavy podle názvů sloupců. */

function sdsParseRelationPeriods_(file,period,sharingCsv,pricingPairs){
 if(!file||typeof file.content!=='string')throw new Error('Pro '+period+' chybí měsíční EDC sestava skupiny sdílení.');
 var lines=file.content.replace(/^\uFEFF/,'').split(/\r?\n/).filter(function(x){return x!=='';});if(lines.length<2)throw new Error('EDC sestava '+period+' neobsahuje datové řádky.');
 var h=lines[0].split(';');function col(n){var i=h.indexOf(n);if(i<0)throw new Error('EDC sestava '+period+': chybí sloupec '+n+'.');return i;}
 var io=col('EANo'),ia=col('DatumOd'),ib=col('DatumDo'),dc=[1,2,3,4,5].map(function(n){return col('EANd'+n);}),report=Object.create(null);
 function date(v){var m=/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(String(v||'').trim());if(!m)throw new Error('EDC sestava '+period+': neplatné datum '+v+'.');var d=+m[1],mo=+m[2],y=+m[3],dt=new Date(Date.UTC(y,mo-1,d));if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==mo-1||dt.getUTCDate()!==d)throw new Error('EDC sestava '+period+': neplatné datum '+v+'.');return y+'-'+('0'+mo).slice(-2)+'-'+('0'+d).slice(-2);}
 lines.slice(1).forEach(function(line,ri){var cells=line.split(';');if(cells.length!==h.length)throw new Error('EDC sestava '+period+': chybný počet sloupců na řádku '+(ri+2)+'.');var eo=String(cells[io]||'').trim();if(!/^\d{18}$/.test(eo))throw new Error('EDC sestava '+period+': neplatný EANo.');var from=date(cells[ia]),to=date(cells[ib]);if(from>to)throw new Error('EDC sestava '+period+': DatumOd je po DatumDo.');dc.forEach(function(ix){var ed=String(cells[ix]||'').trim();if(!ed)return;if(!/^\d{18}$/.test(ed))throw new Error('EDC sestava '+period+': neplatný EANd.');var key=ed+'-'+eo;if(report[key])throw new Error('EDC sestava '+period+': duplicitní relace '+key+'.');report[key]={eanD:ed,eanO:eo,dateFrom:from,dateTo:to};});});
 var sharing=sharingCsv.split(/\r?\n/)[0].replace(/^\uFEFF/,'').split(';').slice(4),sharingSet=Object.create(null),pricingSet=Object.create(null);
 sharing.forEach(function(k){sharingSet[k]=true;});(pricingPairs||[]).forEach(function(p){pricingSet[p.eanD+'-'+p.eanO]=true;});
 var sharingKeys=Object.keys(sharingSet),pricingKeys=Object.keys(pricingSet);
 if(sharingKeys.length!==pricingKeys.length||sharingKeys.some(function(k){return !pricingSet[k];})||pricingKeys.some(function(k){return !sharingSet[k];}))throw new Error('Hodinové sdílení a cenový snapshot mají rozdílné relace pro '+period+'.');
 var monthStart=period+'-01',parts=period.split('-'),last=new Date(Date.UTC(+parts[0],+parts[1],0)).getUTCDate(),monthEnd=period+'-'+('0'+last).slice(-2);
 var matched=0,fallback=0,reportOnly=0;
 Object.keys(report).forEach(function(k){if(!sharingSet[k])reportOnly++;});
 var result=sharingKeys.map(function(k){
   if(report[k]){matched++;return report[k];}
   fallback++;var p=k.split('-');return{eanD:p[0],eanO:p[1],dateFrom:monthStart,dateTo:monthEnd};
 });
 result.diagnostics={reportMatched:matched,fallbackRelations:fallback,reportOnly:reportOnly};
 if(fallback||reportOnly)Logger.log('SDS '+period+': EDC sestava '+matched+' relací, '+fallback+' relací bez záznamu převzalo celoměsíční platnost, '+reportOnly+' relací ze sestavy nemá hodinový sloupec.');
 return result;
}
