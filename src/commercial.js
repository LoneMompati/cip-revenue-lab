import {baseCase,duty,applyAction} from './ledger.js';

export const featured = ['SHP004167', 'SHP000302'];
export const account = 'Account HV01';

// Keep the two unrelated source datasets intact. One printed total prices one
// hypothetical lot. Neither the lot count nor the trader comes from FATURA.
export function commercialRegister(matched) {
  const eligible = matched.filter(r => r.match.status==='matched' && r.evidence?.checked &&
    ['USD','EUR'].includes(r.evidence.currency) && r.evidence.read>0 &&
    !['SHP008851','SHP003456'].includes(r.id))
    .sort((a,b)=>Number(b.evidence.currency==='USD')-Number(a.evidence.currency==='USD') || a.id.localeCompare(b.id,'en'));
  // Order eligible USD invoices first, then EUR. The first 2,400 make up the
  // chosen 40% teaching scenario. This is not a measured fraud rate.
  const cohort = eligible.slice(0,2400);
  const group = new Set([...featured,...cohort.filter(r=>r.commodity==='Food' && r.evidence.currency==='USD' &&
    !featured.includes(r.id) && r.evidence.read>=90000).slice(0,10).map(r=>r.id)]);
  const positions = new Map(cohort.map((r,i)=>[r.id,i]));
  if (positions.size!==2400 || group.size!==12 || [...group].some(id=>!positions.has(id)))
    throw Error('Commercial scenario needs a new source validation.');
  return matched.map(r=>{
    if (!positions.has(r.id)) return baseCase(r);
    const i=positions.get(r.id), seed=Number(r.id.slice(3)), e=r.evidence;
    const eur=e.currency==='EUR';
    // The featured shipments use 8 and 940 lots. For the rest, the ID sets
    // a repeatable value gap and we round up to whole lots. No invoice image
    // supplies these quantities. Only the price input comes from its total.
    const lots=r.id===featured[0]?8:r.id===featured[1]?940:
      Math.ceil((r.declared+((group.has(r.id)||seed%10===0)?10000000+seed%8000*1000:500000+seed%1700*1000))/(e.read*(eur?1.2:1)));
    // Multiply in source cents, convert the whole EUR amount once, then
    // subtract duty already paid. The price difference itself is not tax.
    const total=lots*e.read;
    const converted=eur?Math.round(total*120/100):total;
    const original=duty(r.declared), potential=duty(converted)-original;
    const alias=group.has(r.id)?account:'Account T'+String(100+seed%640);
    let row={...r,account:alias,trade:{lots,total},converted,original,potential,assessed:null,recovered:0,status:'review'};
    if (featured.includes(r.id) || i%5<3) return row;
    row=applyAction(row,{type:'assess'});
    if (i%5===3) return row;
    return applyAction(row,{type:'receive',cents:i%2 ? Math.floor(potential/2):potential});
  });
}
