// Run with node scripts/trace.mjs. This script never writes to browser storage.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {preparation,courseworkDataset as data,calculateCohort,recoveryScenario} from '../coursework/src/coursework-calculations.js';
import {matchDeclaration,indexInvoices} from '../src/matching.js';
import {commercialRegister} from '../src/commercial.js';
import {applyAction,sumRows,balance,screeningQueue} from '../src/ledger.js';

const read=name=>JSON.parse(fs.readFileSync(new URL('../data/'+name+'.json',import.meta.url)));
const shipments=read('shipments');
const ids=new Set(data.declarations.map(r=>r.sourceShipmentId));
assert.equal(ids.size,6000);
assert.equal(shipments.length,6000);
assert.ok(shipments.every(r=>ids.has(r.id)));
console.log('Same 6,000 shipment IDs in both views. The financial events are separate.');
const counts=(rows,key)=>Object.fromEntries(Object.entries(Object.groupBy(rows,key)).map(([k,v])=>[k,v.length]));
console.log('BWP preparation checks',counts(preparation.issues,r=>r.issue));
const textile='SYN-005327';
for (const table of ['assessmentVersions','ledgerPostings']) {
  console.table(data[table].filter(r=>r.declarationId===textile).map(r=>({declaration:r.declarationId, date:r.occurredAt.slice(0,10),event:r.kind??'Assessment v'+r.version,BWP:r.amountMinor/100})));
}
const october=calculateCohort(data,{period:'2026-10'}).summary;
assert.deepEqual([october.reviewedCount,october.candidates,october.collected,october.potential],[60,428,29520000,369000000]);
console.log('October BWP', {reviews:october.reviewCompletionPercent,recovery:october.recoveryPercent,netCash:october.collected,eligibleDebt:october.collectible,forecastAt20Percent:recoveryScenario(october,20).scenarioNetCash});

const index=indexInvoices(shipments,read('invoice-references'));
const rows=commercialRegister(shipments.map(r=>matchDeclaration(r,index)));
console.log('Recovery lab screening queues',counts(rows,screeningQueue));
const amount=n=>(n/100).toFixed(2);
const examples=['SHP004696','SHP004582','SHP003589'].map(id=>rows.find(row=>row.id===id));
console.table(examples.map(row=>({
  declaration:row.id, invoice:row.invoiceRef, assessedBWP:amount(row.assessed),
  receivedBWP:amount(row.recovered), outstandingBWP:amount(balance(row))
})));
for (const id of ['SHP004167','SHP000302']) {
  const r=rows.find(x=>x.id===id);
  console.log(id,r.account,r.invoiceRef,{
    declaredUSD:amount(r.declared), printedUSD:amount(r.evidence.read),
    declaredBWP:amount(r.declaredBwp), invoiceBWP:amount(r.invoiceBwp), goodsGapBWP:amount(r.valueGap),
    declaredCustomsValueBWP:amount(r.declaredTax.customsValue), correctedCustomsValueBWP:amount(r.invoiceTax.customsValue),
    customsDutyPaidBWP:amount(r.declaredTax.duty), importVatPaidBWP:amount(r.declaredTax.vat),
    taxAlreadyPaidBWP:amount(r.declaredTax.total), taxOnInvoiceBWP:amount(r.invoiceTax.total),
    additionalImportTaxBWP:amount(r.potential)
  });
}
const i=rows.findIndex(r=>r.id==='SHP000302');
const snapshot=step=>({step,...Object.fromEntries(Object.entries(sumRows(rows)).map(([k,v])=>[k,amount(v)]))});
const log=[snapshot('Opening BWP recovery register')];
rows[i]=applyAction(rows[i],{type:'assess'});
log.push(snapshot('After assessment'));
rows[i]=applyAction(rows[i],{type:'receive',cents:30000});
log.push(snapshot('After BWP 300 receipt'));
assert.equal(balance(rows[i]),497268);
console.table(log);
console.log('Outstanding on SHP000302 alone: BWP',amount(balance(rows[i])));
