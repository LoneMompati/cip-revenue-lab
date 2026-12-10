import {balance} from './ledger.js';

export const measures = [
  {key:'potential',label:'Potential tax to recover',note:'Estimated additional duty and VAT',amount:r=>r.potential},
  {key:'assessed',label:'Additional tax assessed',note:'Recorded assessments',amount:r=>r.assessed},
  {key:'recovered',label:'Cash recovered',note:'Payments against additional tax',amount:r=>r.recovered},
  {key:'owed',label:'Still owed',note:'Assessed less recovered',amount:balance}
];

export function contributingRows(rows, key) {
  const measure = measures.find(m=>m.key===key);
  if (!measure) return rows;
  return rows.filter(r=>measure.amount(r)>0);
}
