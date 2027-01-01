/**
 * ENERKOM SDS – výpočetní knihovna (návrh, bez publikace a bez přístupu k úložišti).
 * Vstup: obsah hodinových CSV výroby a sdílení + metadata zdrojů.
 * Výstup: kompletní měsíční SDS JSON. Funkce nemají vedlejší účinky.
 *
 * Veřejné API:
 *   SDS_buildMonthly({year, month, productionCsv, sharingCsv, pricingPairs, relationPeriods, sources, generatedAt})
 *   relationPeriods: [{eanD, eanO, dateFrom, dateTo}] – aktivní období relací EANd–EANo;
 *   neuvedené relace se při historickém fallbacku považují za platné celý měsíc.
 *   SDS_validateMonthly(result)
 */
var SDS = (function () {
  'use strict';

  var EXPECTED_INTERVALS_PER_HOUR = 4;
  var MICRO = 1000000;
  var WORK_RATE_PER_KWH = 0.25;
  var MARFY_RATE_PER_KWH = 0.20;

  function fail(message) { throw new Error('SDS: ' + message); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function isoDate(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }
  function round2(n) { return Math.round((n + 1e-9) * 100) / 100; }
  function sumExact(values) {
    // Hodnoty z CSV převádíme na celé mikro-kWh; nezaokrouhlujeme průběžně.
    return values.reduce(function (a, v) { return a + Math.round(v * MICRO); }, 0) / MICRO;
  }
  function parseNumber(value) {
    if (value === '' || value === null || value === undefined) return null;
    var s = String(value).trim().replace(/\s/g, '').replace(',', '.');
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) fail('Nečíselná hodnota CSV: ' + value);
    var n = Number(s);
    if (!isFinite(n)) fail('Neplatná číselná hodnota CSV: ' + value);
    return n;
  }

  // CSV parser respektující uvozovky, oddělovač středník a escapované uvozovky.
  function parseCsv(text) {
    if (typeof text !== 'string' || !text.length) fail('CSV zdroj je prázdný nebo chybí.');
    var rows = [], row = [], cell = '', quoted = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (quoted) {
        if (ch === '"' && text.charAt(i + 1) === '"') { cell += '"'; i++; }
        else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ';') { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (quoted) fail('Neuzavřená uvozovka v CSV.');
    if (cell.length || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
    while (rows.length && rows[rows.length - 1].every(function (v) { return v === ''; })) rows.pop();
    if (rows.length < 2) fail('CSV neobsahuje datové řádky.');
    var header = rows.shift();
    if (header.length < 5) fail('CSV nemá očekávané čtyři časové sloupce a datové sloupce.');
    var seen = Object.create(null);
    header.forEach(function (h) {
      if (!h) fail('CSV obsahuje prázdný název sloupce.');
      if (seen[h]) fail('CSV obsahuje duplicitní sloupec: ' + h);
      seen[h] = true;
    });
    rows.forEach(function (r, index) {
      if (r.length !== header.length) fail('Nesouhlasí počet sloupců v CSV na datovém řádku ' + (index + 2) + '.');
    });
    return { header: header, rows: rows };
  }

  function parseDate(value) {
    var m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(value));
    if (!m) fail('Neplatné Datum v hodinovém CSV: ' + value);
    var d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
    var check = new Date(Date.UTC(y, mo - 1, d));
    if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) fail('Neplatné kalendářní datum: ' + value);
    return { year: y, month: mo, day: d, iso: isoDate(y, mo, d) };
  }

  function lastSunday(year, monthOneBased) {
    var last = new Date(Date.UTC(year, monthOneBased, 0));
    return last.getUTCDate() - last.getUTCDay();
  }
  function expectedKeys(year, month) {
    var days = new Date(Date.UTC(year, month, 0)).getUTCDate(), result = [], byDate = Object.create(null);
    for (var d = 1; d <= days; d++) {
      var iso = isoDate(year, month, d), hours = [];
      var springDay = month === 3 && d === lastSunday(year, 3);
      var autumnDay = month === 10 && d === lastSunday(year, 10);
      for (var h = 0; h < 24; h++) {
        if (springDay && h === 2) continue;
        if (autumnDay && h === 2) {
          hours.push({ hour: 2, order: 1 });
          hours.push({ hour: 2, order: 2 });
        } else hours.push({ hour: h, order: 1 });
      }
      byDate[iso] = [];
      hours.forEach(function (x) {
        var key = [iso, x.hour, x.order, EXPECTED_INTERVALS_PER_HOUR].join('|');
        result.push(key); byDate[iso].push(key);
      });
    }
    return { all: result, byDate: byDate };
  }

  function normalizeHourly(parsed, year, month, label) {
    var h = parsed.header;
    if (h[0] !== 'Datum' || h[1] !== 'Hodina' || h[2] !== 'Poradi' || h[3] !== 'Intervalu') {
      fail(label + ': neočekávaná časová hlavička.');
    }
    var columns = h.slice(4), index = Object.create(null);
    columns.forEach(function (name, i) { index[name] = i + 4; });
    var records = Object.create(null), dates = Object.create(null);
    parsed.rows.forEach(function (row, ri) {
      var date = parseDate(row[0]);
      if (date.year !== year || date.month !== month) fail(label + ': řádek mimo požadované období (' + date.iso + ').');
      var hour = Number(row[1]), order = Number(row[2]), intervals = Number(row[3]);
      if (!Number.isInteger(hour) || hour < 0 || hour > 23) fail(label + ': neplatná Hodina na řádku ' + (ri + 2) + '.');
      if (!Number.isInteger(order) || order < 1) fail(label + ': neplatné Poradi na řádku ' + (ri + 2) + '.');
      if (intervals !== EXPECTED_INTERVALS_PER_HOUR) fail(label + ': Intervalu=' + row[3] + ', očekáváno 4.');
      var key = [date.iso, hour, order, intervals].join('|');
      if (records[key]) fail(label + ': duplicitní časový klíč ' + key + '.');
      records[key] = row; dates[date.iso] = true;
    });
    return { columns: columns, index: index, records: records, rowCount: parsed.rows.length, dates: dates };
  }

  function sourceCoverage(source, expected, columnName) {
    if (!source) return { available: false, columnPresent: false, expectedRows: expected.length, presentRows: null, missingRows: null, availableCells: null, missingCells: null, complete: false, kwh: null };
    var columnPresent = Object.prototype.hasOwnProperty.call(source.index, columnName);
    var presentRows = 0, availableCells = 0, missingCells = 0, values = [];
    expected.forEach(function (key) {
      var row = source.records[key];
      if (!row) return;
      presentRows++;
      if (!columnPresent) return;
      var value = parseNumber(row[source.index[columnName]]);
      if (value === null) missingCells++;
      else { availableCells++; values.push(value); }
    });
    var missingRows = expected.length - presentRows;
    var available = columnPresent;
    var kwh = availableCells === 0 ? null : sumExact(values);
    return {
      available: available,
      columnPresent: columnPresent,
      expectedRows: expected.length,
      presentRows: presentRows,
      missingRows: missingRows,
      availableCells: availableCells,
      missingCells: missingCells,
      complete: columnPresent && missingRows === 0 && missingCells === 0,
      kwh: kwh
    };
  }

  function validateExpectedKeys(source, expected, label) {
    if (!source) return;
    var allowed = Object.create(null);
    expected.all.forEach(function (key) { allowed[key] = true; });
    Object.keys(source.records).forEach(function (key) {
      if (!allowed[key]) fail(label + ': časový klíč neodpovídá kalendáři Europe/Prague: ' + key);
    });
  }


  function normalizeRelationPeriods(input,sharingParsed,year,month){
    var map=Object.create(null),names=sharingParsed?sharingParsed.header.slice(4):[];
    if(!Array.isArray(input)||!input.length){names.forEach(function(n){var m=/^(\d{18})-(\d{18})$/.exec(n);map[n]={eanD:m[1],eanO:m[2],dateFrom:isoDate(year,month,1),dateTo:isoDate(year,month,new Date(Date.UTC(year,month,0)).getUTCDate())};});return map;}
    input.forEach(function(x){if(!x||!/^\d{18}$/.test(String(x.eanD||''))||!/^\d{18}$/.test(String(x.eanO||'')))fail('Neplatná relace v metadatech platnosti.');var k=x.eanD+'-'+x.eanO;if(map[k])fail('Duplicitní platnost relace '+k+'.');if(!/^\d{4}-\d{2}-\d{2}$/.test(String(x.dateFrom||''))||!/^\d{4}-\d{2}-\d{2}$/.test(String(x.dateTo||''))||x.dateFrom>x.dateTo)fail('Neplatný interval platnosti relace '+k+'.');map[k]={eanD:x.eanD,eanO:x.eanO,dateFrom:x.dateFrom,dateTo:x.dateTo};});
    if(names.length!==Object.keys(map).length)fail('Počet relací v EDC sestavě nesouhlasí s hodinovým CSV sdílení.');
    names.forEach(function(n){if(!map[n])fail('V EDC sestavě chybí platnost relace '+n+'.');});Object.keys(map).forEach(function(n){if(names.indexOf(n)<0)fail('EDC sestava obsahuje relaci mimo hodinové CSV: '+n+'.');});return map;
  }
  function activeKeysForRelation(keys,r){return keys.filter(function(k){var d=k.slice(0,10);return d>=r.dateFrom&&d<=r.dateTo;});}
  function activeKeysForEan(keys,ean,role,periods){if(role==='D')return keys.slice();var a=Object.create(null);Object.keys(periods).forEach(function(k){var r=periods[k];if(r.eanO===ean)activeKeysForRelation(keys,r).forEach(function(t){a[t]=true;});});return keys.filter(function(k){return!!a[k];});}


  function buildSharing(parsed,source,expected,relationPeriods){
    var names=parsed?parsed.header.slice(4):[];
    function aggregate(keys){var relations=[],eans=Object.create(null),missingCells=0;
      names.forEach(function(n,ci){var m=relationPeriods[n],active=activeKeysForRelation(keys,m);
        if(!active.length){relations.push({eanD:m.eanD,eanO:m.eanO,kwh:null,missingIntervals:0,active:false,status:'notApplicable'});return;}
        var values=[],missing=0,available=0;active.forEach(function(k){var row=source&&source.records[k];if(!row)return;var v=parseNumber(row[ci+4]);if(v===null){missing++;missingCells++;}else{available++;if(v>0)values.push(v);}});
        var sum=available?round2(sumExact(values)):null;relations.push({eanD:m.eanD,eanO:m.eanO,kwh:sum,missingIntervals:missing,active:true,status:'active'});
        [m.eanD,m.eanO].forEach(function(e){if(!eans[e])eans[e]={sum:0,available:false};if(sum!==null){eans[e].sum+=sum;eans[e].available=true;}});
      });
      var er=Object.keys(eans).map(function(e){var producer=names.some(function(n){return relationPeriods[n].eanD===e;});return{ean:e,direction:producer?'výroba':'spotřeba',kwh:eans[e].available?round2(eans[e].sum):null};});
      return{relations:relations,eans:er,missingCells:missingCells};
    }
    var monthly=aggregate(expected.all),daily=Object.keys(expected.byDate).map(function(d){var a=aggregate(expected.byDate[d]);return{date:d,missingCells:a.missingCells,relations:a.relations,eans:a.eans};});
    return{monthly:{totalSharedKwh:source&&monthly.relations.some(function(r){return r.active&&r.kwh!==null;})?round2(monthly.relations.reduce(function(a,r){return a+(r.kwh===null?0:r.kwh);},0)):null,relations:monthly.relations,eans:monthly.eans},daily:daily.map(function(d){if(!source)d.missingCells=null;return d;}),missingCells:source?monthly.missingCells:null,relationCount:names.length};
  }

  function buildEdc(production, sharing, expected, relationPeriods) {
    var eanRoles = Object.create(null), productionEans = [];
    function registerEan(ean, role) {
      if (!eanRoles[ean]) { eanRoles[ean] = role; productionEans.push(ean); }
      else if (eanRoles[ean] !== role) fail('EAN se vyskytuje současně jako EANd i EANo: ' + ean);
    }
    if (production) production.columns.forEach(function (name) {
      var m = /^(IN|OUT)-(\d{18})-([DO])$/.exec(name);
      if (!m) fail('Neplatný sloupec výrobního/odběrného EDC CSV: ' + name);
      registerEan(m[2], m[3]);
    });
    if (sharing) sharing.columns.forEach(function (name) {
      var m = /^(\d{18})-(\d{18})$/.exec(name);
      if (!m) fail('Neplatný sloupec relace ve sdílení: ' + name);
      registerEan(m[1], 'D'); registerEan(m[2], 'O');
    });
    /*
     * Význam dvojice IN/OUT v původním EDC exportu (pro každý EAN):
     *
     *   IN-D  = naměřená dodávka výrobního EANd před odečtením sdílení.
     *   OUT-D = zbytková dodávka EANd do sítě po vyhodnocení sdílení.
     *   IN-O  = naměřený odběr spotřebního EANo před zohledněním sdílení.
     *   OUT-O = zbytkový odběr EANo ze sítě po zohlednění sdílení.
     *
     * IN a OUT nejsou dvě znaménkové strany jednoho toku. Jsou to dvě
     * hodnoty pro tentýž EAN před/po zohlednění sdílení. EDC používá
     * záporné znaménko pro odběr a kladné pro dodávku.
     *
     * Kontrola proti běžícímu webu: hourly-graph.js používá IN-D jako
     * výrobu, IN-O jako spotřebu a sdílení načítá samostatně z relací
     * EANd-EANo. SDS proto zachovává IN/OUT odděleně:
     *   EANd: IN-D - OUT-D = součet sdílení z EANd
     *   EANo: abs(IN-O) - abs(OUT-O) = součet sdílení do EANo
     * Tyto bilance platí při shodné verzi a pokrytí obou EDC exportů.
     * Odchylka se nesmí automaticky tolerovat ani nahrazovat nulou;
     * musí se dohledat konkrétní zdrojová revize nebo chybějící interval.
     *
     * Poznámka k původu definice: veřejný manuál EDC popisuje naměřené
     * a sdílením upravené hodnoty i jejich znaménka, ale explicitní
     * slovníček hlaviček IN/OUT neuvádí. Výše uvedené přiřazení je proto
     * doloženo strukturou exportu, bilanční shodou na datech a návazností
     * na živý web; neodvozovat ho pouze z názvů sloupců.
     */
    var metrics = [
      { key: 'production', direction: 'výroba', col: function (e) { return 'IN-' + e + '-D'; }, transform: function (v) { return v; } },
      { key: 'export', direction: 'výroba', col: function (e) { return 'OUT-' + e + '-D'; }, transform: function (v) { return v; } },
      { key: 'consumption', direction: 'spotřeba', col: function (e) { return 'IN-' + e + '-O'; }, transform: function (v) { return Math.abs(v); } },
      { key: 'import', direction: 'spotřeba', col: function (e) { return 'OUT-' + e + '-O'; }, transform: function (v) { return Math.abs(v); } }
    ];
    function metricValue(ean, role, metric, keys) {
      var expectedKeys = activeKeysForEan(keys,ean,role,relationPeriods), cov = sourceCoverage(production, expectedKeys, metric.col(ean));
      if (cov.available) {
        var values = [];
        expectedKeys.forEach(function (key) {
          var row = production.records[key];
          if (!row) return;
          var v = parseNumber(row[production.index[metric.col(ean)]]);
          if (v !== null) values.push(metric.transform(v));
        });
        cov.kwh = values.length ? sumExact(values) : null;
      }
      return cov;
    }
    var monthlyEans = productionEans.map(function (ean) {
      var role = eanRoles[ean], item = { ean: ean, direction: role === 'D' ? 'výroba' : 'spotřeba' };
      metrics.filter(function (metric) { return role === 'D' ? (metric.key === 'production' || metric.key === 'export') : (metric.key === 'consumption' || metric.key === 'import'); })
        .forEach(function (metric) { item[metric.key] = metricValue(ean,role,metric,expected.all); });
      return item;
    });
    var daily = Object.keys(expected.byDate).map(function (date) {
      var dayEans = productionEans.map(function (ean) {
        var role = eanRoles[ean], item = { ean: ean, direction: role === 'D' ? 'výroba' : 'spotřeba' };
        metrics.filter(function (metric) { return role === 'D' ? (metric.key === 'production' || metric.key === 'export') : (metric.key === 'consumption' || metric.key === 'import'); })
          .forEach(function (metric) { item[metric.key] = metricValue(ean,role,metric,expected.byDate[date]); });
        return item;
      });
      return { date: date, eans: dayEans };
    });
    var productionPresent = !!production, sharingPresent = !!sharing;
    return {
      sources: {
        production: sourceMeta(productionPresent, production),
        sharing: sourceMeta(sharingPresent, sharing)
      },
      coverage: {
        production: sourceLevelCoverage(production, expected),
        sharing: sourceLevelCoverage(sharing, expected)
      },
      keyAlignment: keyAlignment(production, sharing),
      monthly: { eans: monthlyEans },
      daily: daily
    };
  }


  function attachBalances(edc,shared,sharingSource,expected,relationPeriods){
    function findEan(list,e){for(var i=0;i<list.length;i++)if(list[i].ean===e)return list[i];return null;}
    function balanceFor(item,period,source,keys){var e=item.ean;if(!source)return{status:'incomplete',edcKwh:null,sharedKwh:null,deltaKwh:null};
      var rels=period.relations.filter(function(r){return(r.eanD===e||r.eanO===e)&&r.active!==false;});if(!rels.length)return{status:'notApplicable',edcKwh:null,sharedKwh:null,deltaKwh:null};
      var role=item.direction==='výroba'?'D':'O',active=activeKeysForEan(keys.all,e,role,relationPeriods);if(!active.length)return{status:'notApplicable',edcKwh:null,sharedKwh:null,deltaKwh:null};
      var se=findEan(period.eans,e),a=role==='D'?item.production:item.consumption,b=role==='D'?item.export:item.import;
      var rows=sourceLevelCoverage(source,{all:active}).complete,complete=rels.every(function(r){return r.missingIntervals===0;});
      if(!a||!b||!a.complete||!b.complete||!rows||!complete||!se||se.kwh===null)return{status:'incomplete',edcKwh:a&&b&&a.kwh!==null&&b.kwh!==null?sumExact([a.kwh,-b.kwh]):null,sharedKwh:se?se.kwh:null,deltaKwh:null};
      var v=sumExact([a.kwh,-b.kwh]),delta=sumExact([v,-se.kwh]);return{status:Math.abs(delta)<=0.000001?'valid':'invalid',edcKwh:v,sharedKwh:se.kwh,deltaKwh:delta};
    }
    edc.monthly.eans.forEach(function(e){e.balance=balanceFor(e,shared.monthly,sharingSource,expected);});
    edc.daily.forEach(function(d){var sd=null;for(var i=0;i<shared.daily.length;i++)if(shared.daily[i].date===d.date){sd=shared.daily[i];break;}d.eans.forEach(function(e){e.balance=sd?balanceFor(e,sd,sharingSource,{all:expected.byDate[d.date]}):{status:'incomplete',edcKwh:null,sharedKwh:null,deltaKwh:null};});});
  }

  function keyAlignment(production, sharing) {
    if (!production || !sharing) return { available: false, matchedRows: null, productionOnlyRows: null, sharingOnlyRows: null };
    var p = Object.keys(production.records), s = Object.keys(sharing.records), pSet = Object.create(null), sSet = Object.create(null);
    p.forEach(function (k) { pSet[k] = true; });
    s.forEach(function (k) { sSet[k] = true; });
    return {
      available: true,
      matchedRows: p.filter(function (k) { return !!sSet[k]; }).length,
      productionOnlyRows: p.filter(function (k) { return !sSet[k]; }).length,
      sharingOnlyRows: s.filter(function (k) { return !pSet[k]; }).length
    };
  }

  function sourceMeta(available, source) {
    var meta = source && source._meta ? source._meta : {};
    return {
      available: available,
      file: meta.file || null,
      sha256: meta.sha256 || null,
      bytes: meta.bytes || null,
      dateFrom: sourceDateRange(source).from,
      dateTo: sourceDateRange(source).to,
      intervals: source ? source.rowCount * EXPECTED_INTERVALS_PER_HOUR : null,
      rows: source ? source.rowCount : null,
      columns: source ? source.columns.length + 4 : null
    };
  }
  function sourceDateRange(source) {
    if (!source || !Object.keys(source.records).length) return { from: null, to: null };
    var keys = Object.keys(source.records).sort();
    return { from: keys[0].slice(0, 10), to: keys[keys.length - 1].slice(0, 10) };
  }
  function sourceLevelCoverage(source, expected) {
    if (!source) return { available: false, expectedRows: expected.all.length, presentRows: null, missingRows: null, complete: false };
    var present = expected.all.filter(function (k) { return !!source.records[k]; }).length;
    return { available: true, expectedRows: expected.all.length, presentRows: present, missingRows: expected.all.length - present, complete: present === expected.all.length };
  }


  function buildEconomy(shared, pricingPairs, sharingParsed, sharingSource, expected, relationPeriods) {
    if (!shared || !shared.monthly || !Array.isArray(shared.monthly.relations)) return null;
    if (!Array.isArray(pricingPairs)) fail('Chybí měsíční cenový snapshot pricingPairs.');
    var rates = Object.create(null);
    pricingPairs.forEach(function (pair) {
      if (!pair || !/^\d{18}$/.test(String(pair.eanD || '')) || !/^\d{18}$/.test(String(pair.eanO || ''))) fail('Neplatná dvojice EAN v cenovém snapshotu.');
      var key = pair.eanD + '-' + pair.eanO;
      if (Object.prototype.hasOwnProperty.call(rates, key)) fail('Duplicitní cenové pravidlo pro relaci ' + key + '.');
      var sourceRate = Number(pair.sourceRate), consumerRate = Number(pair.consumerRate);
      if (!isFinite(sourceRate) || !isFinite(consumerRate) || sourceRate < 0 || consumerRate < 0) fail('Neplatná sazba pro relaci ' + key + '.');
      rates[key] = { sourceRate: sourceRate, consumerRate: consumerRate };
    });
    function aggregate(relations) {
      var relationRows = [], eanMap = Object.create(null);
      var groups = {
        positiveMargin: { relations: 0, kwh: 0, sourceAmount: 0, consumerAmount: 0, margin: 0, workKwh: 0, workAmount: 0, marfyAmount: 0 },
        zeroMargin: { relations: 0, kwh: 0, sourceAmount: 0, consumerAmount: 0, margin: 0, workKwh: 0, workAmount: 0, marfyAmount: 0 },
        negativeMargin: { relations: 0, kwh: 0, sourceAmount: 0, consumerAmount: 0, margin: 0, workKwh: 0, workAmount: 0, marfyAmount: 0 },
        incomplete: { relations: 0, kwh: 0, sourceAmount: 0, consumerAmount: 0, margin: 0, workKwh: 0, workAmount: 0, marfyAmount: 0 }
      };
      var total = { relations: 0, kwh: 0, sourceAmount: 0, consumerAmount: 0, margin: 0, workKwh: 0, workAmount: 0, marfyAmount: 0 };
      relations.forEach(function (relation) {
        var key = relation.eanD + '-' + relation.eanO, rate = rates[key];
        if (!rate) fail('Chybí cenové pravidlo pro relaci ' + key + '.');
        if(relation.active===false){relationRows.push({eanD:relation.eanD,eanO:relation.eanO,kwh:null,sourceRate:rate.sourceRate,consumerRate:rate.consumerRate,sourceAmount:null,consumerAmount:null,margin:null,workKwh:null,workAmount:null,marfyAmount:null,marginGroup:'notApplicable',missingIntervals:0,active:false,status:'notApplicable'});return;}
        var kwh = relation.kwh;
        var sourceAmount = kwh === null ? null : kwh * rate.sourceRate;
        var consumerAmount = kwh === null ? null : kwh * rate.consumerRate;
        var margin = kwh === null ? null : consumerAmount - sourceAmount;
        var workKwh = kwh === null ? null : (margin > 0 ? kwh : 0);
        var workAmount = workKwh === null ? null : workKwh * WORK_RATE_PER_KWH;
        var marfyAmount = kwh === null ? null : kwh * MARFY_RATE_PER_KWH;
        var group = margin === null ? 'incomplete' : (margin > 0 ? 'positiveMargin' : (margin < 0 ? 'negativeMargin' : 'zeroMargin'));
        relationRows.push({ eanD: relation.eanD, eanO: relation.eanO, kwh: kwh, sourceRate: rate.sourceRate, consumerRate: rate.consumerRate, sourceAmount: sourceAmount, consumerAmount: consumerAmount, margin: margin, workKwh: workKwh, workAmount: workAmount, marfyAmount: marfyAmount, marginGroup: group, missingIntervals: relation.missingIntervals, active:true, status:'active' });
        total.relations++;
        if (kwh !== null) { total.kwh += kwh; total.sourceAmount += sourceAmount; total.consumerAmount += consumerAmount; total.margin += margin; total.workKwh += workKwh; total.workAmount += workAmount; total.marfyAmount += marfyAmount; }
        var bucket = groups[group]; bucket.relations++;
        if (kwh !== null) { bucket.kwh += kwh; bucket.sourceAmount += sourceAmount; bucket.consumerAmount += consumerAmount; bucket.margin += margin; bucket.workKwh += workKwh; bucket.workAmount += workAmount; bucket.marfyAmount += marfyAmount; }
        [[relation.eanD, 'source'], [relation.eanO, 'consumer']].forEach(function (entry) {
          var ean = entry[0], side = entry[1];
          if (!eanMap[ean]) eanMap[ean] = { ean: ean, source: { relations: 0, kwh: 0, amount: 0 }, consumer: { relations: 0, kwh: 0, amount: 0 } };
          eanMap[ean][side].relations++;
          if (kwh !== null) { eanMap[ean][side].kwh += kwh; eanMap[ean][side].amount += side === 'source' ? sourceAmount : consumerAmount; }
        });
      });
      return { total: total, rates: { workPerKwh: WORK_RATE_PER_KWH, marfyPerKwh: MARFY_RATE_PER_KWH }, marginGroups: groups, relations: relationRows, eans: Object.keys(eanMap).map(function (ean) { return eanMap[ean]; }) };
    }
    function allRelationsForKeys(keys) {
      var names = sharingParsed.header.slice(4);
      return names.map(function (name, colIndex) {
        var meta=relationPeriods[name],active=activeKeysForRelation(keys,meta);
        if(!active.length)return{eanD:meta.eanD,eanO:meta.eanO,kwh:null,missingIntervals:0,active:false,status:'notApplicable'};
        var values = [], missing = 0, available = 0;
        active.forEach(function (key) {
          var row = sharingSource.records[key];
          if (!row) return;
          var value = parseNumber(row[colIndex + 4]);
          if (value === null) missing++;
          else { available++; if (value > 0) values.push(value); }
        });
        var match = /^(\d{18})-(\d{18})$/.exec(name);
        return {eanD:match[1],eanO:match[2],kwh:available?sumExact(values):null,missingIntervals:missing,active:true,status:'active'};
      });
    }
    return {
      monthly: aggregate(allRelationsForKeys(expected.all)),
      daily: Object.keys(expected.byDate).map(function (date) {
        var item = aggregate(allRelationsForKeys(expected.byDate[date]));
        return { date: date, total: item.total, marginGroups: item.marginGroups, relations: item.relations, eans: item.eans };
      })
    };
  }

  function build(input) {
    if (!input || !Number.isInteger(Number(input.year)) || !Number.isInteger(Number(input.month))) fail('Chybí platné year/month.');
    if (!input.status) fail('Chybí původní stav období; status se nesmí odhadovat.');
    if (input.requireSourceHashes) {
      [['production', input.productionCsv], ['sharing', input.sharingCsv]].forEach(function (entry) {
        if (!entry[1]) return;
        var meta = input.sources && input.sources[entry[0]];
        if (!meta || !meta.file || !/^[a-f0-9]{64}$/i.test(String(meta.sha256 || ''))) fail('Chybí platná cesta nebo SHA-256 zdroje ' + entry[0] + '.');
      });
    }
    var year = Number(input.year), month = Number(input.month);
    if (month < 1 || month > 12) fail('Neplatný měsíc.');
    var period = year + '-' + pad2(month), expected = expectedKeys(year, month);
    var productionParsed = input.productionCsv ? parseCsv(input.productionCsv) : null;
    var sharingParsed = input.sharingCsv ? parseCsv(input.sharingCsv) : null;
    var production = productionParsed ? normalizeHourly(productionParsed, year, month, 'Výroba') : null;
    var sharing = sharingParsed ? normalizeHourly(sharingParsed, year, month, 'Sdílení') : null;
    if (production && input.sources && input.sources.production) production._meta = input.sources.production;
    if (sharing && input.sources && input.sources.sharing) sharing._meta = input.sources.sharing;
    validateExpectedKeys(production, expected, 'Výroba');
    validateExpectedKeys(sharing, expected, 'Sdílení');

    if (sharing && !Array.isArray(input.pricingPairs)) fail('Pro SDS je nutný měsíční cenový snapshot pricingPairs.');
    var relationPeriods=normalizeRelationPeriods(input.relationPeriods,sharingParsed,year,month);
    var shared=buildSharing(sharingParsed,sharing,expected,relationPeriods);
    var economy=sharing?buildEconomy(shared,input.pricingPairs,sharingParsed,sharing,expected,relationPeriods):null;
    var edc=buildEdc(production,sharing,expected,relationPeriods);
    attachBalances(edc,shared,sharing,expected,relationPeriods);
    var result = {
      schemaVersion: 1,
      period: period,
      status: input.status || null,
      granularity: ['day', 'month'],
      source: {
        system: 'EDC',
        file: sharing && sharing._meta ? sharing._meta.file || null : null,
        rows: sharing ? sharing.rowCount : null,
        bytes: sharing && sharing._meta ? sharing._meta.bytes || null : null,
        dateFrom: sourceDateRange(sharing).from,
        dateTo: sourceDateRange(sharing).to,
        intervals: sharing ? sharing.rowCount * EXPECTED_INTERVALS_PER_HOUR : null,
        columns: sharing ? sharing.columns.length + 4 : null
      },
      generatedAt: input.generatedAt || new Date().toISOString(),
      coverage: {
        days: sharing ? Object.keys(sharing.dates).length : 0,
        expectedDays: expectedKeys(year, month).all.length ? new Date(Date.UTC(year, month, 0)).getUTCDate() : 0,
        missingCells: shared.missingCells,
        complete: !!sharing && sourceLevelCoverage(sharing, expected).complete && shared.missingCells === 0
      },
      monthly: shared.monthly,
      daily: shared.daily,
      economy: economy,
      edc: edc
    };
    SDS_validateMonthly(result);
    return result;
  }

  function validate(result) {
    if (!result || result.schemaVersion !== 1 || !/^\d{4}-\d{2}$/.test(result.period)) fail('Výstup nemá platné základní schéma.');
    if (!result.monthly || !Array.isArray(result.monthly.relations) || !Array.isArray(result.monthly.eans) || !Array.isArray(result.daily)) fail('Chybí kompatibilní větev monthly/daily.');
    if (!result.edc || !result.edc.sources || !result.edc.monthly || !Array.isArray(result.edc.monthly.eans) || !Array.isArray(result.edc.daily) || !result.edc.coverage || !result.edc.keyAlignment) fail('Chybí větev edc.');
    if (result.edc.keyAlignment.available) {
      var alignment = result.edc.keyAlignment;
      if (alignment.matchedRows + alignment.productionOnlyRows !== result.edc.sources.production.rows || alignment.matchedRows + alignment.sharingOnlyRows !== result.edc.sources.sharing.rows) fail('Počty spárovaných časových klíčů nesouhlasí s počty řádků zdrojů.');
    }
    if (result.monthly.totalSharedKwh !== null) {
      var relationSum = sumExact(result.monthly.relations.map(function (r) { return Number(r.kwh); }));
      if (Math.abs(round2(relationSum) - Number(result.monthly.totalSharedKwh)) > 0.000001) fail('Měsíční totalSharedKwh nesouhlasí se součtem relací.');
      var daySum = sumExact(result.daily.map(function (d) { return d.relations.reduce(function (a, r) { return a + Number(r.kwh); }, 0); }));
      if (Math.abs(round2(daySum) - Number(result.monthly.totalSharedKwh)) > 0.000001) fail('Denní součty nesouhlasí s měsíčním sdílením.');
      result.monthly.relations.forEach(function (monthlyRelation) {
        var dailyRelationSum = 0;
        result.daily.forEach(function (day) { day.relations.forEach(function (r) { if (r.eanD === monthlyRelation.eanD && r.eanO === monthlyRelation.eanO && r.kwh !== null) dailyRelationSum += r.kwh; }); });
        if (monthlyRelation.kwh !== null && Math.abs(round2(dailyRelationSum) - monthlyRelation.kwh) > 0.000001) fail('Denní a měsíční součet relace nesouhlasí: ' + monthlyRelation.eanD + '/' + monthlyRelation.eanO + '.');
      });
      result.monthly.eans.forEach(function (monthlyEan) {
        var dailyEanSum = 0;
        result.daily.forEach(function (day) { day.eans.forEach(function (e) { if (e.ean === monthlyEan.ean && e.kwh !== null) dailyEanSum += e.kwh; }); });
        if (monthlyEan.kwh !== null && Math.abs(round2(dailyEanSum) - monthlyEan.kwh) > 0.000001) fail('Denní a měsíční součet EAN sdílení nesouhlasí: ' + monthlyEan.ean + '.');
      });
    }
    if (result.economy) {
      if (!result.economy.monthly || !Array.isArray(result.economy.monthly.relations) || !Array.isArray(result.economy.daily)) fail('Neplatná ekonomická agregace SDS.');
      var dailyKwh = 0, dailySource = 0, dailyConsumer = 0, dailyMargin = 0, dailyWork = 0, dailyMarfy = 0;
      result.economy.daily.forEach(function (day) {
        if (!day.total || !day.marginGroups || !Array.isArray(day.relations)) fail('Neplatná denní ekonomická agregace ' + day.date + '.');
        dailyKwh += day.total.kwh; dailySource += day.total.sourceAmount; dailyConsumer += day.total.consumerAmount; dailyMargin += day.total.margin; dailyWork += day.total.workAmount; dailyMarfy += day.total.marfyAmount;
      });
      var em = result.economy.monthly.total;
      if (!em || Math.abs(round2(dailyKwh) - round2(em.kwh)) > 0.000001 || Math.abs(round2(dailySource) - round2(em.sourceAmount)) > 0.000001 || Math.abs(round2(dailyConsumer) - round2(em.consumerAmount)) > 0.000001 || Math.abs(round2(dailyMargin) - round2(em.margin)) > 0.000001 || Math.abs(round2(dailyWork) - round2(em.workAmount)) > 0.000001 || Math.abs(round2(dailyMarfy) - round2(em.marfyAmount)) > 0.000001) fail('Denní a měsíční ekonomické součty nesouhlasí.');
      result.economy.monthly.relations.forEach(function (mr) {
        var k = 0, s = 0, c = 0, m = 0, w = 0, f = 0;
        result.economy.daily.forEach(function (day) { day.relations.forEach(function (r) { if (r.eanD === mr.eanD && r.eanO === mr.eanO && r.kwh !== null) { k += r.kwh; s += r.sourceAmount; c += r.consumerAmount; m += r.margin; w += r.workAmount; f += r.marfyAmount; } }); });
        if (mr.kwh !== null) {
          var diagnostic = {
            kWh: { daily: round2(k), monthly: round2(mr.kwh), diff: round2(k) - round2(mr.kwh) },
            sourceAmount: { daily: round2(s), monthly: round2(mr.sourceAmount), diff: round2(s) - round2(mr.sourceAmount) },
            consumerAmount: { daily: round2(c), monthly: round2(mr.consumerAmount), diff: round2(c) - round2(mr.consumerAmount) },
            margin: { daily: round2(m), monthly: round2(mr.margin), diff: round2(m) - round2(mr.margin) },
            workAmount: { daily: round2(w), monthly: round2(mr.workAmount), diff: round2(w) - round2(mr.workAmount) },
            marfyAmount: { daily: round2(f), monthly: round2(mr.marfyAmount), diff: round2(f) - round2(mr.marfyAmount) }
          };
          var relationMismatch = Object.keys(diagnostic).some(function (key) { return Math.abs(diagnostic[key].diff) > 0.000001; });
          if (relationMismatch) fail('Denní a měsíční ekonomická relace nesouhlasí: ' + mr.eanD + '/' + mr.eanO + ' | ' + JSON.stringify(diagnostic));
        }
      });
    }
    result.edc.monthly.eans.forEach(function (e) {
      var metricKeys = e.direction === 'výroba' ? ['production', 'export'] : ['consumption', 'import'];
      metricKeys.forEach(function (k) {
        var m = e[k];
        if (!m || typeof m.available !== 'boolean' || (m.kwh !== null && typeof m.kwh !== 'number') || (!m.available && m.kwh !== null) || (m.available && typeof m.columnPresent !== 'boolean')) fail('Neplatný stav EDC veličiny ' + e.ean + '/' + k + '.');
      });
      if (!e.balance || ['valid', 'invalid', 'incomplete', 'notApplicable'].indexOf(e.balance.status) < 0) fail('Neplatný stav bilance EAN ' + e.ean + '.');
      // Bilance invalid se uloží jako diagnostický stav; nesmí zablokovat agregaci SDS.
    });
    result.edc.daily.forEach(function (day) {
      day.eans.forEach(function (e) {
        if (!e.balance || ['valid', 'invalid', 'incomplete', 'notApplicable'].indexOf(e.balance.status) < 0) fail('Neplatná denní bilance EAN ' + e.ean + ' dne ' + day.date + '.');
      });
    });
    result.edc.monthly.eans.forEach(function (monthlyEan) {
      var metricKeys = monthlyEan.direction === 'výroba' ? ['production', 'export'] : ['consumption', 'import'];
      metricKeys.forEach(function (metricKey) {
        var monthlyMetric = monthlyEan[metricKey];
        if (!monthlyMetric || !monthlyMetric.complete || monthlyMetric.kwh === null) return;
        var dailyValues = [];
        result.edc.daily.forEach(function (day) {
          var dailyEan = null;
          for (var i = 0; i < day.eans.length; i++) if (day.eans[i].ean === monthlyEan.ean) { dailyEan = day.eans[i]; break; }
          if (!dailyEan || !dailyEan[metricKey]) fail('Měsíční veličina je úplná, ale denní hodnota chybí: ' + monthlyEan.ean + '/' + metricKey + '.');
          if (dailyEan[metricKey].expectedRows === 0) return;
          if (!dailyEan[metricKey].complete || dailyEan[metricKey].kwh === null) fail('Měsíční veličina je úplná, ale denní hodnota chybí: ' + monthlyEan.ean + '/' + metricKey + '.');
          dailyValues.push(dailyEan[metricKey].kwh);
        });
        if (Math.abs(sumExact(dailyValues) - monthlyMetric.kwh) > 0.000001) fail('Denní a měsíční EDC součty nesouhlasí: ' + monthlyEan.ean + '/' + metricKey + '.');
      });
    });
    return { valid: true, period: result.period, relationCount: result.monthly.relations.length, edcEanCount: result.edc.monthly.eans.length };
  }

  return { buildMonthly: build, validateMonthly: validate, parseCsv: parseCsv };
})();

function SDS_buildMonthly(input) { return SDS.buildMonthly(input); }
function SDS_validateMonthly(result) { return SDS.validateMonthly(result); }