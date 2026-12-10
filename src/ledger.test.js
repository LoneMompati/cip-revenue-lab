import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {honeyTariff,importTax,toBwp,customsValueBwp} from './tax.js';
import {baseCase, applyAction, sumRows, balance, parsePayment, screeningQueue, queues} from './ledger.js';
const input = JSON.parse(fs.readFileSync(new URL('../data/shipments.json', import.meta.url)));
import {indexInvoices,matchDeclaration,referenceKey} from './matching.js';
const fixture=name=>JSON.parse(fs.readFileSync(new URL('../data/'+name+'.json',import.meta.url)));
const index=indexInvoices(input,fixture('invoice-references'));
const rows = input.map(r=>baseCase(matchDeclaration(r,index)));
test('sample, evidence attachments and distinct keys reconcile', () => {
  assert.equal(rows.length,6000);
  assert.equal(new Set(rows.map(r=>r.id)).size,6000);
  const docs=input.filter(r=>r.evidence);
  assert.equal(docs.length, 6000);
  assert.equal(new Set(docs.map(r=>r.evidence.document)).size,6000);
  const packs = new Map();
  for (const {evidence:e} of docs) {
    if(e.batch==null) {
      for(const suffix of ['.png','-page.png']) assert.ok(fs.existsSync(new URL('../public/evidence/'+e.document+suffix,import.meta.url)));
      continue;
    }
    if(!packs.has(e.batch)) packs.set(e.batch,JSON.parse(fs.readFileSync(new URL('../public/evidence-batches/'+e.batch+'.json',import.meta.url))));
    const entry=packs.get(e.batch)[e.document];
    for(const image of e.reason==='no_total' ? [entry.page] : [entry.page,entry.line]) {
      assert.equal(Buffer.from(image,'base64').subarray(1,4).toString(),'PNG');
    }
  }
});
test('unlinked, uncertain and foreign currency cannot generate debt', () => {
  for(const e of [null,{read:50000,currency:'EUR',checked:true},{read:50000,currency:'USD',checked:false}]) {
    const r=baseCase({declared:10000,evidence:e});
    assert.equal(r.potential,null);assert.equal(r.assessed,null);
    assert.equal(applyAction(r,{type:'assess'}),r);
  }
});
test('classed invoice reconciles original duty and VAT, assessment and partial receipts', () => {
  const original=baseCase({declared:10000,taxProfile:honeyTariff.key,evidence:{read:110244,currency:'USD',checked:true}});
  assert.deepEqual(original.declaredTax,{customsValue:134600,duty:29612,vatBase:197859,vat:27700,total:57312});
  assert.deepEqual(original.invoiceTax,{customsValue:1483800,duty:326436,vatBase:1843883,vat:258144,total:584580});
  assert.equal(original.valueGapUsd,100244);
  assert.equal(original.valueGap,1349179);
  assert.equal(original.invoiceBwp,1483769);
  assert.equal(original.potential,527268);
  assert.equal(balance(original),null);
  const assessed=applyAction(original,{type:'assess'});
  assert.equal(assessed.recovered,0);
  assert.equal(applyAction(assessed,{type:'assess'}),assessed);
  const partial=applyAction(assessed,{type:'receive',cents:30000});
  assert.equal(balance(partial),497268);
  assert.equal(partial.status,'partial');
  assert.equal(applyAction(partial,{type:'receive',cents:497269}),partial);
  assert.equal(applyAction(partial,{type:'receive',cents:497268}).status,'paid');
  assert.equal(applyAction(partial,{type:'clear'}),partial);
});

test('reported assessments reconcile and payments reject invalid precision', () => {
  const s=sumRows(rows);assert.equal(s.owed,s.assessed-s.recovered);
  assert.deepEqual(s,{potential:0,assessed:0,recovered:0,owed:0});
  for(const v of ['0','1.001','-5','NaN','1e2']) assert.equal(parsePayment(v),null);
  assert.equal(parsePayment('3.09'),309);
});

test('screening partitions the whole batch and referrals cannot create money', () => {
  const tally=Object.fromEntries(Object.keys(queues).map(k=>[k,0]));
  for (const r of rows) {
    const key=screeningQueue(r);
    tally[key]++;
    if (key==='currency'||key==='reading'||key==='match') {
      const referred=applyAction(r,{type:'refer'});
      assert.equal(referred.status,'referred');
      assert.equal(screeningQueue(referred),key);
      assert.equal(referred.potential,null);
      assert.equal(applyAction(referred,{type:'assess'}),referred);
      assert.equal(applyAction(referred,{type:'receive',cents:1}),referred);
    }
  }
  assert.equal(Object.values(tally).reduce((a,b)=>a+b),6000);
  assert.ok(Object.values(tally).every(n=>n>0));
  const fresh=baseCase({declared:10000,evidence:{checked:true,currency:'USD',read:20000}});
  assert.equal(fresh.status,'classification');assert.equal(fresh.valueGap,134589);assert.equal(fresh.assessed,null);
});

const scenarios=fixture('matching-declarations').map(d=>baseCase(matchDeclaration(d,index)));

test('lookup uses printed references, preserving punctuation and leading zeros',()=>{
  assert.equal(referenceKey(' inv-001 '),'INV-001');
  const [first]=scenarios;
  assert.equal(first.match.candidates[0].printed,'INV63316293');
  assert.equal(first.evidence.document,'Template22_Instance76');
  assert.equal(matchDeclaration({...first,invoiceRef:'INV-63316293'},index).evidence,null);
  assert.equal(first.valueGap,2018843);
  assert.equal(first.potential,null);
  assert.equal(applyAction(first,{type:'assess'}),first);
});

test('missing, unknown and ambiguous references never receive a comparison or assessment',()=>{
  assert.deepEqual(scenarios.slice(4).map(r=>r.match.status),['not_found','ambiguous','missing']);
  assert.equal(scenarios[5].match.candidates.length,2);
  for(const r of scenarios.slice(4)){
    assert.equal(r.evidence,null);assert.equal(r.potential,null);assert.equal(screeningQueue(r),'match');
    for(const action of [{type:'assess'},{type:'receive',cents:1},{type:'confirm_fx'}]) assert.equal(applyAction(r,action),r);
    assert.equal(applyAction(r,{type:'refer'}).status,'referred');
  }
});
test('currency must be confirmed and converted before assessment; settled example reconciles',()=>{
  const fx=scenarios[1];assert.equal(fx.potential,null);assert.equal(applyAction(fx,{type:'assess'}),fx);
  const checked=applyAction(fx,{type:'confirm_fx'});assert.equal(checked.converted,1503343);
  assert.equal(checked.valueGap,159844);assert.equal(checked.potential,null);assert.equal(checked.assessed,null);
  assert.equal(applyAction(checked,{type:'confirm_fx'}),checked);
  const partial=scenarios[2].openingEvents.reduce(applyAction,scenarios[2]);
  assert.equal(partial.assessed,525978);assert.equal(partial.recovered,80754);assert.equal(balance(partial),445224);
  assert.equal(scenarios[3].valueGap,0);assert.equal(scenarios[3].potential,null);
});

test('main register resolves submitted references before computing recovery',()=>{
  const counts = {};
  for(const r of rows){
    counts[r.match.status]=(counts[r.match.status]??0)+1;
    if (r.match.status!=='matched'){
      assert.equal(r.evidence,null);assert.equal(r.potential,null);assert.equal(r.assessed,null);assert.equal(r.recovered,0);
    } else assert.equal(referenceKey(r.invoiceRef),referenceKey(r.match.candidates[0].printed));
  }
  assert.deepEqual(counts,{matched:5296,missing:702,ambiguous:2});
  const source=input.find(r=>r.id==='SHP004167');
  const rec=rows.find(r=>r.id===source.id);
  assert.equal(rec.match.candidates[0].printed,'INV/40-85/952');
  assert.equal(rec.valueGapUsd,34052);assert.equal(rec.potential,null);assert.equal(balance(rec),null);
  const altered=baseCase(matchDeclaration({...source,invoiceRef:'UNRESOLVED'},index));
  assert.equal(altered.match.status,'not_found');assert.equal(altered.evidence,null);assert.equal(altered.assessed,null);
  assert.equal(applyAction(rec,{type:'receive',cents:1703}),rec);
});

test('manual currency confirmation unlocks a value comparison but still requires tax classification',()=>{
  const r=rows.find(row=>row.id==='SHP008851');
  assert.equal(r.match.status,'matched');assert.equal(r.invoiceRef,'9Y1M1d-764');
  assert.equal(r.original,null);assert.equal(r.fx.reference,'Bank of Botswana · 30 October 2026');
  assert.equal(r.potential,null);assert.equal(r.assessed,null);assert.equal(r.recovered,0);
  assert.equal(applyAction(r,{type:'assess'}),r);
  const converted=applyAction(r,{type:'confirm_fx'});
  assert.equal(converted.converted,2442289);assert.equal(converted.valueGap,converted.converted-r.declaredBwp);
  assert.equal(converted.potential,null);assert.equal(balance(converted),null);
  assert.equal(converted.status,'classification');assert.equal(screeningQueue(converted),'currency');
  assert.equal(applyAction(converted,{type:'assess'}),converted);
  assert.equal(applyAction(converted,{type:'receive',cents:2000}),converted);
  const negative=rows.find(row=>row.id==='SHP004352');
  assert.equal(applyAction(negative,{type:'confirm_fx'}).status,'no_gap');
  for(const held of rows.filter(row=>row.match.status!=='matched'||!row.evidence?.checked)){
    assert.equal(held.fx,undefined);assert.equal(applyAction(held,{type:'confirm_fx'}),held);
  }
});

import {measures,contributingRows} from './executive.js';
test('each executive total reconciles to contributing declarations before and after payment',()=>{
  const register=commercialRegister(input.map(r=>matchDeclaration(r,index)));
  const original=register.find(r=>r.id==='SHP000302');
  const assessed=applyAction(original,{type:'assess'});
  const paid=applyAction(assessed,{type:'receive',cents:30000});
  for(const r of [original,assessed,paid]){
    const batch=register.map(other=>other.id===r.id?r:other);
    const totals=sumRows(batch);
    for(const m of measures){
      const contributors=contributingRows(batch,m.key);
      assert.equal(totals[m.key],contributors.reduce((total,item)=>total+m.amount(item),0));
      assert.equal(contributors.includes(r),m.amount(r)>0);
      assert.ok(contributors.every(item=>item.match.status==='matched' && item.tariff));
    }
  }
});

import {commercialRegister,account} from './commercial.js';
test('each selected declaration compares directly with its printed invoice and preserves the source trade value',()=>{
  const batch=commercialRegister(input.map(r=>matchDeclaration(r,index)));
  const cases=batch.filter(r=>r.scenario==='printed-invoice');
  const originals=new Map(input.map(r=>[r.id,r]));
  assert.equal(batch.length,6000);
  assert.equal(cases.length,2400);
  assert.equal(new Set(cases.map(r=>r.evidence.document)).size,2400);
  assert.equal(batch.filter(r=>screeningQueue(r)==='gap').length,2400);
  for(const r of batch) {
    const source=originals.get(r.id);
    if(r.scenario==='printed-invoice'){
      assert.equal(r.match.status,'matched');
      assert.equal(r.evidence.checked,true);
      assert.equal(r.sourceDeclared,source.declared);
      assert.equal(r.evidence.read,source.evidence.read);
      assert.equal(r.evidence.currency,source.evidence.currency);
      assert.equal(r.evidence.document,source.evidence.document);
      assert.ok(r.valueGap>0);
    } else assert.equal(r.declared,source.declared);
    assert.equal(r.declaredBwp,toBwp(r.declared,'USD'));
    assert.equal(r.original,importTax(customsValueBwp(r.declared,'USD'),r.tariff)?.total??null);
    if(r.valueGap===null){
      assert.equal(r.invoiceDuty,null);
      assert.equal(r.potential,null);
      assert.equal(balance(r),null);
      continue;
    }
    const expectedBwp=toBwp(r.evidence.read,r.evidence.currency);
    if(r.evidence.currency==='EUR') assert.equal(r.converted,expectedBwp);
    assert.equal(r.invoiceBwp,expectedBwp);
    assert.equal(r.valueGap,expectedBwp-r.declaredBwp);
    if (!r.tariff) {
      assert.equal(r.invoiceTax,null);assert.equal(r.potential,null);
      assert.equal(applyAction(r,{type:'assess'}),r);
      continue;
    }
    assert.deepEqual(r.invoiceTax,importTax(customsValueBwp(r.evidence.read,r.evidence.currency),r.tariff));
    assert.equal(r.potential,Math.max(0,r.invoiceTax.total-r.declaredTax.total));
  }
  const group=cases.filter(r=>r.account===account);
  assert.equal(group.length,12);
  assert.equal(batch.filter(r=>r.tariff).length,129);
  assert.equal(cases.filter(r=>r.status==='classification').length,2271);
  assert.ok(group.every(r=>r.commodity==='Food'));
  assert.deepEqual(sumRows(group),{potential:6476456,assessed:1359632,recovered:490102,owed:869530});
  const small=group.find(r=>r.id==='SHP004167');
  assert.deepEqual([small.declared,small.evidence.read,small.valueGap,small.original,small.invoiceDuty,small.potential],[10000,135557,1689865,57312,401390,660413]);
  const i=batch.findIndex(r=>r.id==='SHP000302'),featuredRow=batch[i];
  assert.deepEqual([featuredRow.declared,featuredRow.evidence.read,featuredRow.valueGap,featuredRow.original,featuredRow.invoiceDuty,featuredRow.potential],[10000,110244,1349179,57312,326436,527268]);
  assert.equal(balance(featuredRow),null);
  const before=sumRows(batch);
  assert.deepEqual(before,{potential:39581474,assessed:34464650,recovered:18477796,owed:15986854});
  batch[i]=applyAction(featuredRow,{type:'assess'});
  assert.equal(sumRows(batch).recovered,before.recovered);
  assert.equal(balance(batch[i]),527268);
  batch[i]=applyAction(batch[i],{type:'receive',cents:30000});
  assert.equal(balance(batch[i]),497268);
  assert.deepEqual(sumRows(batch),{potential:before.potential,assessed:before.assessed+527268,recovered:before.recovered+30000,owed:before.owed+497268});
  assert.equal(applyAction(batch[i],{type:'receive',cents:497269}),batch[i]);
});

test('opening collection cases have distinct matched invoices and reconciled receipts',()=>{
  const register=commercialRegister(input.map(r=>matchDeclaration(r,index)));
  const byId=new Map(register.map(row=>[row.id,row]));
  const entries=fixture('collection-openings').cases;
  assert.equal(entries.length,117);
  assert.equal(new Set(entries.map(entry=>entry.shipment)).size,117);
  assert.equal(new Set(entries.map(entry=>entry.invoice)).size,117);
  for(const entry of entries) {
    const row=byId.get(entry.shipment);
    assert.equal(row.match.status,'matched');
    assert.equal(row.evidence.document,entry.invoice);
    assert.equal(row.potential,entry.assessmentThebe);
    assert.equal(row.assessed,entry.assessmentThebe);
    assert.equal(row.recovered,entry.receiptThebe);
    assert.equal(balance(row),entry.assessmentThebe-entry.receiptThebe);
  }
  const counts=Object.fromEntries(['paid','partial','unpaid','review'].map(key=>[key,register.filter(r=>r.status===key).length]));
  assert.deepEqual(counts,{paid:50,partial:30,unpaid:40,review:9});
  const top=register.filter(r=>r.assessed>0).sort((a,b)=>b.assessed-a.assessed).slice(0,3);
  assert.deepEqual(top.map(r=>[r.id,r.status,r.recovered,balance(r)]),[
    ['SHP004696','paid',708559,0],['SHP004582','partial',250000,428585],['SHP003589','unpaid',0,672684]
  ]);
  const partial=top[1];
  const settled=applyAction(partial,{type:'receive',cents:balance(partial)});
  assert.equal(settled.status,'paid');
  assert.equal(balance(settled),0);
  assert.equal(settled.recovered,settled.assessed);
});

test('rounds each tax component before subtraction and preserves a negative value difference',()=>{
  const compare=(declared,read)=>baseCase({declared,taxProfile:honeyTariff.key,evidence:{currency:'USD',checked:true,read}});
  const rounded=compare(10000,10000);
  assert.deepEqual([rounded.valueGap,rounded.original,rounded.invoiceTax.total,rounded.potential],[0,57312,57312,0]);
  const lower=compare(10000,9000);
  assert.deepEqual([lower.valueGap,lower.potential,lower.assessed],[-13459,0,null]);
  assert.equal(applyAction(lower,{type:'assess'}),lower);
});

test('whole-pula customs valuation uses the raw foreign value, rounds ties down and enforces the minimum',()=>{
  assert.equal(toBwp(83,'EUR'),1250);
  assert.equal(customsValueBwp(83,'EUR'),1200);
  // USD 5.61 is P75.50471…; rounding to thebe first would give a false tie.
  assert.equal(toBwp(561,'USD'),7550);
  assert.equal(customsValueBwp(561,'USD'),7600);
  assert.equal(customsValueBwp(1,'USD'),100);
  assert.equal(customsValueBwp(100,'unknown'),null);
});

import {caseHistory,eventKey} from './history.js';
test('previous USD receipts migrate once and only an exact settlement clears the BWP balance',()=>{
  const batch=commercialRegister(input.map(r=>matchDeclaration(r,index)));
  const row=batch.find(r=>r.id==='SHP000302');
  const prior=cents=>({'bw-import-tax-v1:SHP000302':[{type:'assess'},{type:'receive',cents}]});
  const priorPayment=prior(2500);
  const converted=caseHistory(row,priorPayment);
  assert.deepEqual(converted,[{type:'assess'},{type:'receive',cents:33647,sourceUsdCents:2500}]);
  const current=[...converted,{type:'receive',cents:30000}];
  assert.equal(caseHistory(row,{...priorPayment,[eventKey(row)]:current}).reduce(applyAction,row).recovered,63647);
  assert.equal(balance(caseHistory(row,prior(39176)).reduce(applyAction,row)),0);
  assert.ok(balance(caseHistory(row,prior(39175)).reduce(applyAction,row))>0);
  const euro=batch.find(r=>r.id==='SHP008851');
  assert.deepEqual(caseHistory(euro,{['bw-import-tax-v1:'+euro.id]:[{type:'confirm_fx'}]}),[]);
});

test('keeps near-settlement USD receipts that exceed the revalued balance visible for reconciliation',()=>{
  const batch=commercialRegister(input.map(r=>matchDeclaration(r,index)));
  const row=batch.find(r=>r.id==='SHP000088');
  const oldTerms={...row.tariff,freight:2000,insurance:500};
  const formerDue=importTax(row.evidence.read,oldTerms).total-importTax(row.declared,oldTerms).total;
  const log=caseHistory(row,{['bw-import-tax-v1:'+row.id]:[{type:'receive',cents:formerDue-1}]});
  assert.deepEqual(log,[{type:'reconcile_usd_receipt',sourceUsdCents:formerDue-1}]);
  assert.equal(log.reduce(applyAction,row).recovered,row.recovered);
});
