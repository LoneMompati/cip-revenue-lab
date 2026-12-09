import test from 'node:test';
import assert from 'node:assert/strict';
import {demoRecovery,PERIOD_OPTIONS,RECOVERY_SOURCES,checkRecoverySnapshot} from './recovery-data.js';
import {executivePerformance} from './performance.js';

test('recovery gauge uses potential as denominator and separates the target gap from debt',()=>{
  const data=demoRecovery();
  const p=executivePerformance(data);
  assert.equal(data.summary.potential.value,369000000);
  assert.equal(p.recovery.value,29520000);
  assert.equal(p.recovery.actual,8);
  assert.equal(p.recovery.target,80);
  assert.equal(p.recovery.targetValue,295200000);
  assert.equal(p.recovery.gap,265680000);
  assert.notEqual(p.recovery.gap,data.summary.assessedUnpaid.value);
  assert.equal(p.review.actual,14);
  assert.equal(p.review.targetValue,343);
  assert.equal(p.review.gap,283);
  assert.equal(p.critical,true);
});
test('filtered populations reconcile and remain below target',()=>{
  for(const period of PERIOD_OPTIONS)for(const source of Object.keys(RECOVERY_SOURCES)){
    const data=checkRecoverySnapshot(demoRecovery(period,source),{period,source});
    const p=executivePerformance(data);
    if(period==='2026-10')assert.equal(p.recovery.actual,8);
    if(period==='2026-05'){
      assert.equal(p.review.status,'not_benchmarked');
      assert.equal(data.summary.awaitingReview.value,null);
    }else{
      assert.equal(p.review.status,'critical');
      assert.equal(data.summary.awaitingReview.value+data.performance.reviewedCount,data.summary.candidates.value);
    }
    assert.equal(data.streams.reduce((total,s)=>total+s.potential,0),data.summary.potential.value);
  }
});
test('unavailable cash and unset benchmarks never produce invented gauge values or success',()=>{
  const data=demoRecovery();
  data.summary.collected={value:null,status:'not_verified'};
  data.performance.recoveryTargetPercent=null;
  data.performance.targetPercent=null;
  const p=executivePerformance(data);
  assert.equal(p.recovery.actual,null);
  assert.equal(p.recovery.gap,null);
  assert.equal(p.recovery.status,'not_benchmarked');
  assert.equal(p.review.status,'not_benchmarked');
  assert.equal(p.critical,false);
});
test('an invalid recovery benchmark is rejected before a gauge can rate performance',()=>{
  for(const target of [-1,101,NaN,Infinity,'80']){
    const data=demoRecovery();data.performance.recoveryTargetPercent=target;
    assert.throws(()=>checkRecoverySnapshot(data,{period:'2026-10',source:'all'}),{code:'invalid_response'});
  }
});
