/** Testy bez síťových, Drive, Sheets a GitHub operací. */
function SDS_testRunAll() {
  var results = [];
  results.push(SDS_testDstSpring_());
  results.push(SDS_testDstAutumn_());
  results.push(SDS_testMissingDay_());
  results.push(SDS_testBlankCells_());
  results.push(SDS_testMissingSharingSource_());
  results.push(SDS_testBalanceValid_());
  results.push(SDS_testBalanceInvalid_());
  results.push(SDS_testZeroCells_());
  results.push(SDS_testZeroSharing_());
  results.push(SDS_testBlankSharing_());
  results.push(SDS_testEconomyPositiveMargin_());
  results.push(SDS_testEconomyZeroMargin_());
  results.forEach(function (x) {
    Logger.log((x.passed ? 'PASS' : 'FAIL') + ' | ' + x.name);
  });
  var passed = results.every(function (x) { return x.passed; });
  Logger.log('SDS TESTS: ' + results.filter(function (x) { return x.passed; }).length + '/' + results.length + ' passed');
  if (!passed) {
    var failed = results.filter(function (x) { return !x.passed; }).map(function (x) { return x.name; });
    throw new Error('SDS testy selhaly: ' + failed.join('; '));
  }
  return { passed: true, tests: results };
}

function SDS_testDstSpring_() {
  var csv = SDS_testCsv_(2026, 3, 'production');
  var result = SDS_buildMonthly({ year: 2026, month: 3, status: 'closed', productionCsv: csv, sharingCsv: null });
  return { name: 'DST jaro – 743 hodin', passed: result.edc.coverage.production.presentRows === 743 && result.edc.coverage.production.expectedRows === 743 };
}
function SDS_testDstAutumn_() {
  var csv = SDS_testCsv_(2026, 10, 'production');
  var result = SDS_buildMonthly({ year: 2026, month: 10, status: 'closed', productionCsv: csv, sharingCsv: null });
  return { name: 'DST podzim – 745 hodin', passed: result.edc.coverage.production.presentRows === 745 && result.edc.coverage.production.expectedRows === 745 };
}
function SDS_testMissingDay_() {
  var csv = SDS_testCsv_(2026, 11, 'production', 30);
  var result = SDS_buildMonthly({ year: 2026, month: 11, status: 'closed', productionCsv: csv, sharingCsv: null });
  return { name: 'Chybějící den – 24 chybějících řádků', passed: result.edc.coverage.production.missingRows === 24 && !result.edc.coverage.production.complete };
}
function SDS_testBlankCells_() {
  var csv = SDS_testCsv_(2026, 11, 'production', null, true);
  var result = SDS_buildMonthly({ year: 2026, month: 11, status: 'closed', productionCsv: csv, sharingCsv: null });
  var metric = result.edc.monthly.eans[0].production;
  return { name: 'Prázdné buňky – null, nikoli nula', passed: metric.available && metric.kwh === null && metric.availableCells === 0 && metric.missingCells === 720 };
}
function SDS_testMissingSharingSource_() {
  var csv = SDS_testCsv_(2026, 11, 'production');
  var result = SDS_buildMonthly({ year: 2026, month: 11, status: 'closed', productionCsv: csv, sharingCsv: null });
  return { name: 'Chybějící zdroj sdílení – null, nikoli nula', passed: result.monthly.totalSharedKwh === null && result.coverage.missingCells === null && !result.edc.sources.sharing.available };
}
function SDS_testCsv_(year, month, kind, omitDay, blank) {
  var header = ['Datum', 'Hodina', 'Poradi', 'Intervalu'];
  if (kind === 'production') header = header.concat(['IN-859182400407773137-D', 'OUT-859182400407773137-D']);
  else header.push('859182400407773137-859182400400035621');
  var rows = [header.join(';')], days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  var lastSunday = function (m) { var d = new Date(Date.UTC(year, m, 0)); return d.getUTCDate() - d.getUTCDay(); };
  for (var day = 1; day <= days; day++) {
    if (day === omitDay) continue;
    var spring = month === 3 && day === lastSunday(3), autumn = month === 10 && day === lastSunday(10);
    for (var hour = 0; hour < 24; hour++) {
      if (spring && hour === 2) continue;
      var orders = autumn && hour === 2 ? [1, 2] : [1];
      orders.forEach(function (order) {
        var row = [SDS_testPad_(day) + '.' + SDS_testPad_(month) + '.' + year, hour, order, 4];
        if (kind === 'production') row.push(blank ? '' : '0.01', blank ? '' : '0.01');
        else row.push(blank ? '' : '0.01');
        rows.push(row.join(';'));
      });
    }
  }
  return rows.join('\n');
}
function SDS_testPad_(n) { return String(n).padStart(2, '0'); }

function SDS_testBalanceValid_() {
  var pair = SDS_testBalancedCsv_(2026, 11, 0.005);
  var result = SDS_buildMonthly({ year: 2026, month: 11, status: 'closed', productionCsv: pair.production, sharingCsv: pair.sharing, pricingPairs: SDS_testPricingPairs_() });
  var statuses = result.edc.monthly.eans.map(function (e) { return e.balance.status; });
  return { name: 'Bilance výroby i spotřeby – valid', passed: statuses.length === 2 && statuses.every(function (s) { return s === 'valid'; }) };
}
function SDS_testBalanceInvalid_() {
  var pair = SDS_testBalancedCsv_(2026, 11, 0.01), blocked = false;
  try { SDS_buildMonthly({ year: 2026, month: 11, status: 'closed', productionCsv: pair.production, sharingCsv: pair.sharing, pricingPairs: SDS_testPricingPairs_() }); }
  catch (error) { blocked = String(error.message).indexOf('Nesouhlasí energetická bilance') >= 0; }
  return { name: 'Odchylka bilance – kritická validace blokuje výstup', passed: blocked };
}
function SDS_testBalancedCsv_(year, month, sharedKwh) {
  var productionHeader = ['Datum', 'Hodina', 'Poradi', 'Intervalu', 'IN-859182400407773137-D', 'OUT-859182400407773137-D', 'IN-859182400400035621-O', 'OUT-859182400400035621-O'];
  var sharingHeader = ['Datum', 'Hodina', 'Poradi', 'Intervalu', '859182400407773137-859182400400035621'];
  var production = [productionHeader.join(';')], sharing = [sharingHeader.join(';')];
  var days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  for (var day = 1; day <= days; day++) {
    for (var hour = 0; hour < 24; hour++) {
      var date = SDS_testPad_(day) + '.' + SDS_testPad_(month) + '.' + year;
      production.push([date, hour, 1, 4, '0,01', '0,005', '-0,02', '-0,015'].join(';'));
      sharing.push([date, hour, 1, 4, String(sharedKwh).replace('.', ',')].join(';'));
    }
  }
  return { production: production.join('\n'), sharing: sharing.join('\n') };
}
function SDS_testZeroCells_() {
  var csv = SDS_testCsv_(2026, 11, 'production').replace(/0\.01/g, '0.00');
  var result = SDS_buildMonthly({ year: 2026, month: 11, status: 'closed', productionCsv: csv, sharingCsv: null });
  var metric = result.edc.monthly.eans[0].production;
  return { name: 'Naměřená nula – 0 kWh, úplná data', passed: metric.available && metric.kwh === 0 && metric.complete && metric.missingCells === 0 };
}
function SDS_testZeroSharing_() {
  var csv = SDS_testSharingCsv_(2026, 11, '0.00');
  var result = SDS_buildMonthly({ year: 2026, month: 11, status: 'closed', productionCsv: null, sharingCsv: csv, pricingPairs: SDS_testPricingPairs_() });
  return { name: 'Sdílení s naměřenou nulou – 0 kWh', passed: result.monthly.totalSharedKwh === 0 && result.monthly.relations[0].kwh === 0 && result.monthly.relations[0].missingIntervals === 0 };
}
function SDS_testBlankSharing_() {
  var csv = SDS_testSharingCsv_(2026, 11, '');
  var result = SDS_buildMonthly({ year: 2026, month: 11, status: 'closed', productionCsv: null, sharingCsv: csv, pricingPairs: SDS_testPricingPairs_() });
  return { name: 'Sdílení se samými prázdnými buňkami – null', passed: result.monthly.totalSharedKwh === null && result.monthly.relations[0].kwh === null && result.coverage.missingCells === 720 };
}
function SDS_testSharingCsv_(year, month, value) {
  var rows = [['Datum', 'Hodina', 'Poradi', 'Intervalu', '859182400407773137-859182400400035621'].join(';')];
  var days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  for (var day = 1; day <= days; day++) for (var hour = 0; hour < 24; hour++) {
    rows.push([SDS_testPad_(day) + '.' + SDS_testPad_(month) + '.' + year, hour, 1, 4, value].join(';'));
  }
  return rows.join('\n');
}

function SDS_testEconomyPositiveMargin_() {
  var csv = SDS_testSharingCsv_(2026, 11, '1.00');
  var result = SDS_buildMonthly({ year: 2026, month: 11, status: 'closed', productionCsv: null, sharingCsv: csv, pricingPairs: [{ eanD: '859182400407773137', eanO: '859182400400035621', sourceRate: 0.8, consumerRate: 1.8 }] });
  var m = result.economy.monthly;
  return { name: 'Ekonomika – celkový a denní součet kladné marže', passed: m.total.kwh === 720 && Math.abs(m.total.sourceAmount - 576) < 1e-8 && Math.abs(m.total.consumerAmount - 1296) < 1e-8 && Math.abs(m.total.margin - 720) < 1e-8 && Math.abs(m.total.workAmount - 180) < 1e-8 && Math.abs(m.total.marfyAmount - 144) < 1e-8 && m.marginGroups.positiveMargin.relations === 1 && result.economy.daily.length === 30 && Math.abs(result.economy.daily.reduce(function (a, d) { return a + d.total.margin; }, 0) - 720) < 1e-8 };
}
function SDS_testEconomyZeroMargin_() {
  var csv = SDS_testSharingCsv_(2026, 11, '1.00');
  var result = SDS_buildMonthly({ year: 2026, month: 11, status: 'closed', productionCsv: null, sharingCsv: csv, pricingPairs: [{ eanD: '859182400407773137', eanO: '859182400400035621', sourceRate: 0.8, consumerRate: 0.8 }] });
  var m = result.economy.monthly;
  return { name: 'Ekonomika – nulová marže je oceněná relace', passed: m.total.kwh === 720 && m.total.sourceAmount === 576 && m.total.consumerAmount === 576 && m.total.margin === 0 && m.total.workAmount === 0 && m.total.marfyAmount === 144 && m.marginGroups.zeroMargin.relations === 1 && m.marginGroups.positiveMargin.relations === 0 && result.economy.daily.every(function (d) { return d.marginGroups.zeroMargin.relations === 1 && d.relations.length === 1; }) };
}

function SDS_testPricingPairs_() { return [{ eanD: '859182400407773137', eanO: '859182400400035621', sourceRate: 0.8, consumerRate: 1.8 }]; }