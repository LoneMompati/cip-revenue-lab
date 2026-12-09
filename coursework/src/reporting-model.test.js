import test from 'node:test';
import assert from 'node:assert/strict';
import {AGED_REVIEW_FILTER,DEFAULT_REPORT,parseReportHash,reportHash,reportScope,normaliseReport,FOLLOW_UP_OPTIONS} from './reporting-scope.js';
import {courseworkPageData,recoveryScenario} from './coursework-calculations.js';
import {demoRecovery,checkRecoverySnapshot,RECOVERY_SOURCES,PERIOD_OPTIONS} from './recovery-data.js';
import {reviewView,collectionsView,operationalCsv} from './reporting-model.js';
import {summaryCsv} from './summary-csv.js';

test('shared routes round-trip page, cohort, stream, cutoff and group filters',()=>{
  const state={...DEFAULT_REPORT,page:'review-performance',period:'2026-08',source:'im4',followUpDays:90,reviewAge:'61+ days',reviewStage:'needs_evidence',debtAge:'31-60 days overdue'};
  assert.deepEqual(parseReportHash(reportHash(state)),state);
  const collections=normaliseReport({...state,page:'collections-analysis'});
  assert.deepEqual(reportScope(collections),reportScope(state));
  assert.equal(reportScope(state).asOf,'2026-11-29T23:59:59.000Z');
  assert.deepEqual(parseReportHash('#unknown?period=2026-99&source=__proto__&followUpDays=-1&reviewAge=private'),DEFAULT_REPORT);
  assert.equal(normaliseReport({...state,followUpDays:1.5}).followUpDays,0);
});
test('all three pages use identical protected headline measures at every supported cutoff',()=>{
  for(const followUpDays of FOLLOW_UP_OPTIONS)for(const source of Object.keys(RECOVERY_SOURCES)){
    const report={...DEFAULT_REPORT,source,followUpDays};
    const page=courseworkPageData(reportScope(report));
    const executive=checkRecoverySnapshot(demoRecovery(report.period,source,followUpDays),{period:report.period,source});
    for(const key of ['potential','collected','assessedUnpaid','candidates','awaitingReview','validatedPotential'])assert.equal(executive.summary[key].value,page.summary[key],`${followUpDays}/${source}/${key}`);
    assert.equal(executive.performance.reviewedCount,page.summary.reviewedCount);
    assert.equal(executive.performance.reviewCompletionPercent,page.summary.reviewCompletionPercent);
    assert.equal(executive.scope.asOf,page.scope.asOf);
    assert.equal(executive.history.months.at(-1).collected,page.summary.collected);
  }
  const may=courseworkPageData({period:'2026-05'});
  assert.equal(may.summary.reviewedCount,null);
  assert.equal(demoRecovery('2026-05','all').performance.reviewedCount,null);
});
test('review age and stage intersections reconcile without changing the cohort KPIs',()=>{
  const data=courseworkPageData(reportScope(DEFAULT_REPORT));
  const view=reviewView(data,{reviewAge:'8-30 days',reviewStage:'needs_evidence'});
  assert.equal(view.count,57);assert.equal(view.groups.length,3);
  assert.equal(view.ages.reduce((n,row)=>n+row.count,0),57);
  assert.equal(view.stages.reduce((n,row)=>n+row.count,0),57);
  assert.equal(data.summary.awaitingReview,368);
  assert.equal(reviewView(data,{reviewAge:'61+ days'}).count,0);
  const later=courseworkPageData(reportScope({...DEFAULT_REPORT,followUpDays:90}));
  assert.equal(reviewView(later,{reviewAge:'61+ days'}).count,368);
  assert.equal(later.summary.potential,data.summary.potential);
});
test('coarse collection groups reconcile while small dispute subgroups remain withheld',()=>{
  const data=courseworkPageData(reportScope(DEFAULT_REPORT));
  const view=collectionsView(data);
  assert.equal(view.amount,92980000);assert.equal(view.count,null);
  assert.equal(view.groups.length,3);assert.ok(view.groups.every(row=>row.count===null));
  assert.ok(data.debtAges.every(row=>row.count===null));
  assert.ok(data.debtGroups.every(row=>row.count===null&&row.amount===null));
  assert.equal(collectionsView(data,{debtAge:'1-30 days overdue'}).amount,92980000);
  const empty=collectionsView(data,{debtAge:'61+ days overdue'});
  assert.equal(empty.amount,0);assert.equal(empty.count,null);assert.equal(empty.groups.length,0);assert.equal(empty.streams.reduce((n,row)=>n+row.amount,0),0);
  const scenario=recoveryScenario(data.summary,10);
  assert.equal(scenario.additionalCash,7658394.09);
  assert.equal(scenario.scenarioNetCash,37178394.09);
  assert.equal(scenario.scenarioRecoveryPercent,10.1);
});
test('over-30 filter groups both older age bands and preserves scope and disclosure',()=>{
  const report = {...DEFAULT_REPORT, page:'review-performance', followUpDays:90, reviewAge:AGED_REVIEW_FILTER};
  const restored = parseReportHash(reportHash(report));
  assert.deepEqual(restored, report);

  const data = courseworkPageData(reportScope(report));
  const groups = reviewView(data, restored);
  assert.equal(groups.count, data.summary.pendingOver30);
  assert.match(operationalCsv(data, restored), /"Over 30 days \/ all"/);

  const mixedAges = {...data, reviewGroups:[
    {ageBand:'8-30 days', stage:'awaiting_review', count:7},
    {ageBand:'31-60 days', stage:'awaiting_review', count:9},
    {ageBand:'61+ days', stage:'needs_evidence', count:11},
  ]};
  assert.equal(reviewView(mixedAges, restored).count,20);
  assert.equal(reviewView(mixedAges, {...restored, reviewStage:'needs_evidence'}).count,11);
  mixedAges.reviewGroups[2].count = null;
  assert.equal(reviewView(mixedAges, restored).count,null);
});
test('exports retain cutoff, visible group filters, suppression and scenario assumptions',()=>{
  const report={...DEFAULT_REPORT,page:'review-performance',period:'2026-05',source:'im4',reviewStage:'needs_evidence'};
  const data=courseworkPageData(reportScope(report));
  const csv=operationalCsv(data,report);
  assert.match(csv,/"reviewedCount","","suppressed"/);
  assert.match(csv,/2026-05-31T23:59:59.000Z/);assert.match(csv,/all \/ needs_evidence/);
  for(const token of ['SYN-','declarationId','postingId','company_name'])assert.ok(!csv.includes(token));
  const collections={...DEFAULT_REPORT,page:'collections-analysis',debtAge:'61+ days overdue'};
  const c=operationalCsv(courseworkPageData(reportScope(collections)),collections,{scenarioPercent:0});
  assert.match(c,/"additionalCash","0","calculated"/);assert.match(c,/no further refunds/);
  assert.ok(!c.includes('"Group"'));
  assert.ok(c.split('\r\n').slice(1).every(row=>row.endsWith('"All debt ages","61+ days overdue"')));
  const overdue={...collections,debtAge:'1-30 days overdue'};
  const overdueRows=operationalCsv(courseworkPageData(reportScope(overdue)),overdue).split('\r\n');
  const groups=overdueRows.filter(row=>row.startsWith('"Group"'));
  assert.ok(groups.length>0 && groups.every(row=>row.endsWith('"1-30 days overdue","1-30 days overdue"')));
  const executive=summaryCsv(demoRecovery('2026-10','all',90));
  assert.match(executive,/2027-01-29T23:59:59.000Z/);
  assert.match(executive,/2026-08-29T23:59:59.000Z/);
});
test('presentation and export never replace suppressed groups with visible numeric subtotals',()=>{
  for(const period of PERIOD_OPTIONS)for(const source of Object.keys(RECOVERY_SOURCES)){
    const report={...DEFAULT_REPORT,period,source};
    const data=courseworkPageData(reportScope(report));
    const review=reviewView(data),collections=collectionsView(data);
    if(data.reviewGroups.some(row=>row.count===null)){
      assert.equal(review.count,null);
      assert.equal(review.largest,null);
      assert.equal(reviewView(data,{reviewAge:'61+ days',reviewStage:'ownership_review'}).count,null);
    }
    if(data.collectionGroups.some(row=>row.amount===null))assert.equal(collections.amount,null);
    for(const group of [...data.reviewGroups,...data.collectionGroups])assert.ok(group.count===null||group.count===0||group.count>=5);
    const text=operationalCsv(data,{...report,page:'collections-analysis'});
    if(collections.amount===null)assert.ok(text.includes('"suppressed"'));
  }
});
