import test from 'node:test';
import assert from 'node:assert/strict';
import {demoRecovery,checkRecoverySnapshot,PERIOD_OPTIONS,RECOVERY_SOURCES} from './recovery-data.js';
import {trendValue,compareMonths,chartMaximum} from './monthly-trends.js';

test('six-month history reconciles to the selected month and source, without future months',()=>{
  for(const period of PERIOD_OPTIONS)for(const source of Object.keys(RECOVERY_SOURCES)){
    const d=checkRecoverySnapshot(demoRecovery(period,source),{period,source});
    const months=d.history.months,latest=months.at(-1);
    assert.equal(latest.period,period);
    assert.equal(latest.collected,d.summary.collected.value);
    assert.equal(latest.reviewedCount,d.performance.reviewedCount);
    assert.equal(latest.candidates,d.summary.candidates.value);
    assert.equal(latest.potential,d.summary.potential.value);
    assert.ok(months.every(row=>row.period<=period));
  }
  assert.equal(demoRecovery().history.months.length,6);
});
test('cash recovery declines while case review improves without hiding critical current performance',()=>{
  const months=demoRecovery().history.months;
  assert.equal(trendValue(months.at(-1),'cash'),8);
  assert.equal(trendValue(months.at(-1),'reviews'),14);
  assert.deepEqual(compareMonths(months,'cash'),{direction:'declining',delta:-2,percentChange:-20,previous:'2026-09'});
  assert.deepEqual(compareMonths(months,'reviews'),{direction:'improving',delta:2,percentChange:16.7,previous:'2026-09'});
  assert.equal(trendValue(months.at(-1),'cash','totals'),29520000);
  assert.equal(trendValue(months.at(-1),'reviews','totals'),60);
  assert.equal(compareMonths(months,'cash','totals').percentChange,-9.1);
});
test('missing history, calendar gaps and zero denominators do not invent a direction',()=>{
  const months=demoRecovery().history.months;
  assert.equal(compareMonths([months[0]],'cash').direction,'unknown');
  assert.equal(compareMonths([months[0],months[2]],'cash').direction,'unknown');
  assert.equal(trendValue({...months[0],potential:0},'cash'),null);
  assert.equal(trendValue({...months[0],collected:null},'cash'),null);
  assert.equal(chartMaximum([0,null],'totals'),1);
});
test('an inspected month compares against its own previous month in both trend views',()=>{
  const months=demoRecovery().history.months;
  const september='2026-09';
  assert.equal(compareMonths(months,'cash','rates',september).delta,-3);
  assert.equal(compareMonths(months,'reviews','rates',september).delta,1.9);
  assert.equal(compareMonths(months,'cash','totals',september).previous,'2026-08');
  assert.equal(compareMonths(months,'cash','rates','2026-05').direction,'unknown');
  assert.equal(compareMonths(months,'cash','rates','2026-12').direction,'unknown');
});
test('out-of-scope, out-of-order, private or unreconciled history is rejected',()=>{
  const scope={period:'2026-10',source:'all'};
  for(const mutate of [d=>d.history.source='vehicle',d=>d.history.months.reverse(),d=>d.history.months.at(-1).collected++,d=>d.history.months[0].reviewedCount=999]){
    const d=demoRecovery();mutate(d);
    assert.throws(()=>checkRecoverySnapshot(d,scope),{code:'invalid_response'});
  }
  const d=demoRecovery();d.history.months[0].company_name='private';
  assert.throws(()=>checkRecoverySnapshot(d,scope),{code:'privacy_contract'});
  const withoutHistory=demoRecovery();delete withoutHistory.history;
  assert.equal(checkRecoverySnapshot(withoutHistory,scope),withoutHistory);
});
