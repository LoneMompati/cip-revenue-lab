import {baseCase,applyAction} from './ledger.js';
import {honeyTariff} from './tax.js';
import openingLedger from '../data/collection-openings.json' with {type:'json'};

export const featured = ['SHP004167', 'SHP000302'];
export const account = 'Account HV01';

// These coursework assessment and receipt entries are keyed to both shipment
// and printed invoice. The assessments must reconcile to CIP's tax calculation.
const collectionOpenings = new Map(openingLedger.cases.map(entry=>[entry.shipment,entry]));

export function commercialRegister(matched) {
  // Retain the existing cohort, repeated account and reference/currency exceptions.
  // The exercise chooses the 40% frequency; it is not an observed incidence rate.
  const eligible = matched.filter(r => r.match.status==='matched' && r.evidence?.checked &&
    ['USD','EUR'].includes(r.evidence.currency) && r.evidence.read>0 &&
    !['SHP008851','SHP003456'].includes(r.id))
    .sort((a,b)=>Number(b.evidence.currency==='USD')-Number(a.evidence.currency==='USD') || a.id.localeCompare(b.id,'en'));
  const cohort = eligible.slice(0,2400);
  const group = new Set([...featured,...cohort.filter(r=>r.commodity==='Food' && r.evidence.currency==='USD' &&
    !featured.includes(r.id) && r.evidence.read>=90000).slice(0,10).map(r=>r.id)]);
  const positions = new Map(cohort.map((r,i)=>[r.id,i]));
  if (positions.size!==2400 || group.size!==12 || [...group].some(id=>!positions.has(id)))
    throw Error('Printed-invoice scenario needs a new source validation.');
  for (const [id,entry] of collectionOpenings) {
    const selected = cohort[positions.get(id)];
    if (!selected || group.has(id) || selected.commodity!=='Food' || selected.evidence.currency!=='USD' ||
        selected.evidence.document!==entry.invoice)
      throw Error('Verify the matched invoice and coursework tax treatment for '+id+'.');
  }

  return matched.map(source=>{
    if (!positions.has(source.id)) return baseCase(source);
    const position=positions.get(source.id);
    const isEuro=source.evidence.currency==='EUR';
    // These pre-existing USD declaration inputs stay fixed when the valuation
    // currency changes. The original scenario set non-featured USD documents
    // at a tenth of the printed number and EUR documents at roughly 12%.
    // The ledger independently values each source using the October BoB quote.
    const scenarioBasis=isEuro ? Math.round(source.evidence.read*120/100) : source.evidence.read;
    const declared=featured.includes(source.id) ? 10000 : Math.floor(scenarioBasis/10);
    const accountAlias=group.has(source.id) ? account : 'Account T'+String(100+Number(source.id.slice(3))%640);
    const opening=collectionOpenings.get(source.id);
    let row=baseCase({...source, scenario:'printed-invoice', sourceDeclared:source.declared,
      declared, account:accountAlias, taxProfile:group.has(source.id) ? honeyTariff.key : opening ? openingLedger.taxProfile : null});
    // This subset has a documented opening FX confirmation. The separate
    // currency-review cases require the officer to confirm the October reference rate.
    if (isEuro) row=applyAction(row,{type:'confirm_fx'});
    if (opening) {
      const {assessmentThebe,receiptThebe}=opening;
      if (row.potential!==assessmentThebe || !(assessmentThebe>0) || !Number.isSafeInteger(receiptThebe) ||
          receiptThebe<0 || receiptThebe>assessmentThebe)
        throw Error('Opening assessment or receipt does not reconcile for '+source.id+'.');
      row=applyAction(row,{type:'assess'});
      return receiptThebe ? applyAction(row,{type:'receive',cents:receiptThebe}) : row;
    }
    if (!row.tariff || featured.includes(source.id) || position%5<3) return row;
    row=applyAction(row,{type:'assess'});
    if (position%5===3) return row;
    return applyAction(row,{type:'receive',cents:position%2 ? Math.floor(row.assessed/2):row.assessed});
  });
}
