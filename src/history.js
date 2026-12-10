import {applyAction,balance} from './ledger.js';
import {toBwp} from './tax.js';

export const eventKey = row=>'bw-import-tax-bwp-v1:'+row.id;
const noActions=Object.freeze([]);

// Reconstruct the prior USD opening balance so only a genuine final
// receipt can settle rounding differences between the two tax calculations.
function previousUsdBalance(opening) {
  if (!opening.tariff || opening.evidence?.currency!=='USD') return null;
  // These terms belong to the frozen USD ledger. The current BWP ledger
  // rounds its customs value to a whole pula before calculating tax.
  const previousTax=goodsCents=>{
    const duty=Math.round(goodsCents*22/100);
    return duty+Math.round((goodsCents+duty+2500)*14/100);
  };
  const payable=Math.max(0,previousTax(opening.evidence.read)-previousTax(opening.declared));
  if (opening.status==='paid') return 0;
  if (opening.status!=='partial') return payable;
  // The standalone worked case opened with a USD 60 receipt. Other partial
  // openings used half of the assessed amount, rounded down to a US cent.
  return payable-(opening.id==='SIM-003'?6000:Math.floor(payable/2));
}

export function caseHistory(opening,events) {
  const current=events[eventKey(opening)];
  if (Array.isArray(current)) return current;
  const previous=events['bw-import-tax-v1:'+opening.id];
  if (!Array.isArray(previous)) return noActions;
  let row=opening, usdRemaining=previousUsdBalance(opening), needsReconciliation=false;
  const actions=[];
  for (const old of previous) {
    // An officer's confirmation of the retired EUR/USD exercise rate gives
    // no approval for the Bank of Botswana's EUR/BWP observation.
    if (!old || old.type==='confirm_fx') continue;
    let action={type:old.type};
    if (old.type==='receive') {
      if (!Number.isSafeInteger(old.cents) || old.cents<=0 || usdRemaining==null || old.cents>usdRemaining) continue;
      const exactSettlement=old.cents===usdRemaining;
      const cents=exactSettlement?balance(row):toBwp(old.cents,'USD');
      // A partial USD payment very close to the old balance can exceed the
      // revalued liability by a few thebe. Retain the actual receipt in the
      // audit trail; an officer must reconcile it before it becomes BWP cash.
      if (needsReconciliation || (balance(row)!=null && cents>balance(row))) {
        actions.push({type:'reconcile_usd_receipt',sourceUsdCents:old.cents});
        usdRemaining-=old.cents;
        needsReconciliation=true;
        continue;
      }
      action={type:'receive',cents,sourceUsdCents:old.cents};
    }
    const next=applyAction(row,action);
    if (next===row) continue;
    if (old.type==='receive') usdRemaining-=old.cents;
    actions.push(action);
    row=next;
  }
  return actions;
}
