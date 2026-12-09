import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecoveryProvider,PERIOD_OPTIONS,RECOVERY_SOURCES} from './recovery-data.js';
import {summaryCsv} from './summary-csv.js';
import {executivePerformance} from './performance.js';

test('all filters and CSV history protect small review cells and their complements',async()=>{
  const provider=createRecoveryProvider();
  for(const period of PERIOD_OPTIONS)for(const source of Object.keys(RECOVERY_SOURCES)){
    const d=await provider.load({period,source});
    const csv=summaryCsv(d);
    for(const stage of d.stages)assert.ok(stage.count===null||stage.count===0||stage.count>=5);
    const may=csv.split('\r\n').filter(line=>line.includes('"2026-05"'));
    for(const key of ['casesReviewed','caseReviewPercent']){
      if(source!=='all')assert.ok(may.some(line=>line.startsWith('"monthly.'+key+'","","suppressed"')));
    }
    if(period==='2026-10'){
      for(const state of ['validated','no_adjustment'])assert.equal(d.stages.find(s=>s.state===state).count,null);
    }
    if(period==='2026-05'&&source!=='all'){
      assert.equal(d.summary.awaitingReview.value,null);
      assert.equal(executivePerformance(d).review.gap,null);
      assert.equal(executivePerformance(d).review.actual,null);
      assert.ok(csv.includes('"reviewCompletionPercent","","suppressed"'));
    }
  }
});
