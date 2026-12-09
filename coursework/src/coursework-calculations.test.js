import test from 'node:test';
import assert from 'node:assert/strict';
import {generateCourseworkDataset} from './coursework-dataset.js';
import {prepareDataset,makeRawDataset} from './coursework-preparation.js';
import {courseworkDataset,calculateCohort,recoveryScenario,courseworkPageData,comparableCohorts} from './coursework-calculations.js';
const scope={period:'2026-10'};
const workedId=courseworkDataset.declarations.find(row=>row.cohort==='2026-10'&&row.primaryStream==='im4').declarationId;
function workedDataset(){
  const data=structuredClone(courseworkDataset);
  data.declarations=data.declarations.filter(row=>row.declarationId===workedId);
  for(const [table,rows] of Object.entries(data)) if(Array.isArray(rows)&&!['declarations','queueRuns'].includes(table))data[table]=rows.filter(row=>row.declarationId===workedId);
  return data;
}

test('generation is repeatable, seed-sensitive and has 6000 unique declaration facts',()=>{
  const a=generateCourseworkDataset(),b=generateCourseworkDataset();
  assert.deepEqual(a,b);assert.notDeepEqual(a,generateCourseworkDataset(3010));
  assert.equal(a.declarations.length,6000);assert.equal(new Set(a.declarations.map(row=>row.declarationId)).size,6000);
  assert.ok(a.vehicleReferences.length>500);assert.ok(a.signals.length>a.invoices.length);
});
test('preparation removes seeded duplicates and flags extraction and link issues',()=>{
  const {data,issues}=prepareDataset(makeRawDataset(generateCourseworkDataset()));
  assert.equal(data.declarations.length,6000);
  assert.equal(issues.filter(row=>row.issue==='duplicate_removed').length,2);
  assert.ok(issues.some(row=>row.issue==='invoice_link_missing'));
  assert.ok(issues.some(row=>row.issue==='uncertain_extraction'));
  assert.equal(data.invoices[0].currency,'USD');
});
test('preparation rejects conflicting identities, orphan allocations, money and date defects',()=>{
  for(const mutate of [
    d=>d.declarations.push({...d.declarations[0],eligible:false}),
    d=>d.ledgerPostings[0].declarationId='SYN-NO-SUCH-ENTRY',
    d=>d.ledgerPostings[0].assessmentId='NO-SUCH-ASSESSMENT',
    d=>d.ledgerPostings[0].amountMinor=.5,
    d=>d.reviewEvents[0].occurredAt='yesterday',
    d=>d.ledgerPostings[0].kind='unknown',
  ]){const raw=generateCourseworkDataset();mutate(raw);assert.throws(()=>prepareDataset(raw));}
});
test('all pages derive the October scenario from records and deduplicate multiple signals',()=>{
  const d=calculateCohort(courseworkDataset,scope);
  assert.equal(d.summary.potential,369000000);assert.equal(d.summary.collected,29520000);
  assert.equal(d.summary.assessed,122500000);assert.equal(d.summary.assessedUnpaid,92980000);
  assert.equal(d.summary.candidates,428);assert.equal(d.summary.reviewedCount,60);
  assert.equal(d.summary.awaitingReview,368);assert.equal(d.summary.reviewCompletionPercent,14);
  assert.equal(d.summary.recoveryPercent,8);
  assert.equal(d.summary.grossReceipts-d.summary.refunds,d.summary.collected);
  assert.equal(d.stages.reduce((s,r)=>s+r.count,0),428);
  assert.equal(d.reviewGroups.reduce((s,r)=>s+r.count,0),368);
  assert.equal(d.streams.reduce((s,r)=>s+r.potential,0),369000000);
});
test('worked cloth entry replaces 9000 with 7000 assessment, nets 4000 receipts less 500 refund',()=>{
  const data=workedDataset(),s=calculateCohort(data,scope).summary;
  assert.equal(data.invoices[0].foreignAmountMinor,1000000);
  assert.equal(data.declarations[0].declaredForeignMinor,600000);
  assert.equal(s.potential,10000);assert.equal(s.assessed,7000);
  assert.equal(s.grossReceipts,4000);assert.equal(s.refunds,500);assert.equal(s.collected,3500);
  assert.equal(s.assessedUnpaid,3500);assert.equal(s.recoveryPercent,35);
  assert.equal(calculateCohort(data,{...scope,asOf:'2026-10-10T23:59:59Z'}).summary.assessed,9000);
});
test('cutoff prevents late receipts and refunds changing historic snapshots or frozen potential',()=>{
  const initial=calculateCohort(courseworkDataset,scope).summary;
  const later=calculateCohort(courseworkDataset,{...scope,asOf:'2026-11-11T23:59:59Z'}).summary;
  const refunded=calculateCohort(courseworkDataset,{...scope,asOf:'2026-11-22T23:59:59Z'}).summary;
  assert.equal(later.collected-initial.collected,60000);
  assert.equal(later.collected-refunded.collected,9000);
  assert.equal(later.potential,initial.potential);
  assert.deepEqual(calculateCohort(courseworkDataset,scope).summary,initial);
});
test('refunds may produce negative net cash and overpayments produce separate credits',()=>{
  const data=workedDataset();
  data.ledgerPostings.find(row=>row.kind==='refund').amountMinor=500000;
  let s=calculateCohort(data,scope).summary;
  assert.equal(s.collected,-1000);assert.equal(s.assessedUnpaid,8000);assert.equal(s.recoveryPercent,-10);
  data.ledgerPostings.push({postingId:'OVERPAYMENT',declarationId:workedId,
    assessmentId:data.assessmentVersions[0].assessmentId,kind:'receipt',occurredAt:'2026-10-25T00:00:00Z',amountMinor:1200000});
  s=calculateCohort(data,scope).summary;
  assert.equal(s.assessedUnpaid,0);assert.equal(s.credits,4000);
});
test('only officer decisions complete review and automatic confirmations cannot do so',()=>{
  const data=structuredClone(courseworkDataset);
  const pending=data.reviewEvents.find(row=>row.declarationId.startsWith('SYN-')&&row.state==='awaiting_review'&&data.declarations.some(d=>d.declarationId===row.declarationId&&d.cohort==='2026-10'));
  data.reviewEvents.push({...pending,eventId:'AUTO',occurredAt:'2026-10-30T00:00:00Z',state:'validated',actorRole:'system'});
  const original=calculateCohort(courseworkDataset,scope).summary;
  const after=calculateCohort(data,scope).summary;
  assert.equal(after.reviewedCount,original.reviewedCount);
});
test('scenario excludes disputed debt, respects bounds and leaves ledger unchanged',()=>{
  const data=calculateCohort(courseworkDataset,scope),s=data.summary;
  assert.ok(s.disputed>0);assert.equal(s.collectible+s.disputed,s.assessedUnpaid);
  assert.equal(recoveryScenario(s,0).additionalCash,0);
  assert.equal(recoveryScenario(s,100).additionalCash,s.collectible);
  const ten=recoveryScenario(s,10);
  assert.equal(ten.additionalCash,Math.round(s.collectible*10)/100);
  for(const invalid of [-1,101,NaN,'10'])assert.throws(()=>recoveryScenario(s,invalid));
  assert.equal(calculateCohort(courseworkDataset,scope).summary.collected,29520000);
});
test('review and due-date ages are separate, and clearance includes open entries',()=>{
  const old=calculateCohort(courseworkDataset,scope),later=calculateCohort(courseworkDataset,{...scope,asOf:'2027-01-31T23:59:59Z'});
  assert.equal(old.summary.pendingOver30,0);assert.equal(later.summary.pendingOver30,368);
  assert.ok(old.summary.openClearanceCount>0);assert.equal(old.summary.clearanceP90Minutes,null);
  assert.ok(later.summary.clearanceP90Minutes>0);
  assert.equal(Math.round(old.debtAges.reduce((s,row)=>s+row.amount,0)*100),old.summary.assessedUnpaid*100);
});
test('published page groups suppress small buckets and revealing sibling selections',()=>{
  for(const source of ['all','vehicle','warehouse','im4']){
    const d=courseworkPageData({period:'2026-10',source});
    assert.ok(d.stages.filter(row=>['validated','no_adjustment'].includes(row.state)).every(row=>row.count===null));
    assert.ok(d.stages.filter(row=>['awaiting_review','needs_evidence','ownership_review'].includes(row.state)).every(row=>row.count!==null));
    assert.ok(d.debtGroups.every(row=>row.count===null&&row.amount===null));
    assert.equal(JSON.stringify(d).includes(workedId),false);
  }
  const may=courseworkPageData({period:'2026-05',source:'im4'});
  assert.equal(may.summary.reviewedCount,null);assert.equal(may.summary.reviewCompletionPercent,null);
});
test('matched follow-up comparisons retain the same months and zero-population rates stay unavailable',()=>{
  const history=comparableCohorts({followUpDays:90});assert.equal(history.length,6);
  assert.equal(history.at(-1).potential,369000000);
  assert.ok(history.at(-1).collected>29520000);
  const s=calculateCohort(courseworkDataset,{...scope,asOf:'2026-09-30T23:59:59Z'}).summary;
  assert.equal(s.candidates,0);assert.equal(s.recoveryPercent,null);assert.equal(s.clearanceP90Minutes,null);
  assert.throws(()=>comparableCohorts({followUpDays:-1}));
});
