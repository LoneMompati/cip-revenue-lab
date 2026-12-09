import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecoveryProvider,demoRecovery,checkRecoverySnapshot} from './recovery-data.js';
const scope={period:'2026-10',source:'all'};
const response=data=>({ok:true,status:200,headers:{get:()=> 'application/json'},json:async()=>data});

test('executive response contains only aggregates, never records or identities',()=>{
  const snapshot=demoRecovery();
  const text=JSON.stringify(snapshot);
  for(const name of ['importer','company','clearing_agent','reviewed_by','declaration_number','user_email','"rows"','"items"'])assert.ok(!text.includes(name),name);
  assert.equal(snapshot.summary.candidates.value,428);
  assert.equal(snapshot.summary.awaitingReview.value,368);
  assert.equal(snapshot.performance.reviewedCount+snapshot.summary.awaitingReview.value,428);
  assert.equal(snapshot.streams.reduce((sum,stream)=>sum+stream.potential,0),snapshot.summary.potential.value);
  assert.equal(snapshot.summary.collected.value,29520000);
  assert.equal(snapshot.summary.assessedUnpaid.value,92980000);
  assert.equal(snapshot.summary.collected.value+snapshot.summary.assessedUnpaid.value,122500000);
});
test('source filter changes the complete aggregate population',()=>{
  const snapshot=demoRecovery('2026-10','vehicle');
  assert.equal(snapshot.summary.candidates.value,180);
  assert.equal(snapshot.summary.awaitingReview.value,155);
  assert.equal(snapshot.streams.length,1);
  assert.equal(snapshot.performance.reviewedCount,25);
});
test('performance without a target cannot be rated on track or below target',()=>{
  const data=demoRecovery();data.performance.targetPercent=null;data.performance.status='not_benchmarked';
  assert.equal(checkRecoverySnapshot(data,scope).performance.status,'not_benchmarked');
  data.performance.status='on_track';
  assert.throws(()=>checkRecoverySnapshot(data,scope),{code:'invalid_response'});
});
test('sensitive fields are rejected even when nested inside an otherwise aggregate response',()=>{
  for(const field of ['company_name','reviewedBy','declaration_number','rows']){
    const data=demoRecovery();data.extra={nested:{[field]:'private'}};
    assert.throws(()=>checkRecoverySnapshot(data,scope),{code:'privacy_contract'});
  }
});
test('unavailable financial measures cannot become assumed zero; receipts require reconciliation',()=>{
  const data=demoRecovery();data.summary.collected.status='not_verified';data.summary.collected.value=0;
  assert.throws(()=>checkRecoverySnapshot(data,scope),{code:'invalid_response'});
  data.summary.collected.status='available';
  data.collectionReconciled=false;
  assert.throws(()=>checkRecoverySnapshot(data,scope),{code:'unreconciled_cash'});
});
test('authentication failure never falls back to demonstration data',async()=>{
  const provider=createRecoveryProvider({mode:'live',fetchImpl:async()=>({ok:false,status:401})});
  await assert.rejects(provider.load(scope),{code:'authentication_required'});
});
test('live mode makes one aggregate GET request using the existing same-origin session',async()=>{
  const data={...demoRecovery(),dataMode:'live'};let call;
  const provider=createRecoveryProvider({mode:'live',fetchImpl:async(url,options)=>{call={url,options};return response(data)}});
  const result=await provider.load(scope);
  assert.equal(result.summary.candidates.value,428);
  assert.equal(call.url,'/api/revenue-recovery/overview?period=2026-10&source=all');
  assert.equal(call.options.method,'GET');
  assert.equal(call.options.credentials,'same-origin');
  assert.equal(call.options.headers.Authorization,undefined);
});
test('a mismatched source scope or invalid aggregate breakdown cannot appear on screen',()=>{
  const data=demoRecovery();data.scope.source='vehicle';
  assert.throws(()=>checkRecoverySnapshot(data,scope),{code:'scope_mismatch'});
  data.scope.source='all';data.stages[0].count=2;
  assert.throws(()=>checkRecoverySnapshot(data,scope),{code:'invalid_response'});
});
