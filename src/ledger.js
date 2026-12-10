import {honeyTariff,importTax,toBwp,customsValueBwp,exchangeQuotes} from './tax.js';

const euroRate = Object.freeze({
  from:'EUR', to:'BWP', numerator:10000, denominator:exchangeQuotes.EUR, reference:'Bank of Botswana · 30 October 2026'
});

// First calculate the value discrepancy. Assessable tax additionally needs a
// tariff treatment and comparable customs values. Unresolved amounts stay null.
function compareInvoice(row, invoiceBwp) {
  const valueGap = invoiceBwp-row.declaredBwp;
  const valueGapUsd = row.evidence.currency==='USD' ? row.evidence.read-row.declared : null;
  const invoiceTax = importTax(customsValueBwp(row.evidence.read,row.evidence.currency),row.tariff);
  const potential = invoiceTax ? Math.max(0,invoiceTax.total-row.declaredTax.total) : null;
  let status = 'no_gap';
  if (valueGap>0 && !invoiceTax) status='classification';
  if (potential>0) status='review';
  return {...row,invoiceBwp,valueGap,valueGapUsd,invoiceTax,invoiceDuty:invoiceTax?.duty??null,potential,status};
}

export const statusText = {
  classification:'HS / origin needed', referred: 'Referred', no_gap: 'No positive gap', unlinked: 'No invoice', check: 'Check evidence', review: 'To review', clear: 'No extra tax',
  unpaid: 'Payment due', partial: 'Part paid', paid: 'Recovered'
};

export function baseCase(row) {
  const e = row.evidence;
  const tariff = row.taxProfile===honeyTariff.key ? honeyTariff : null;
  const declaredBwp = toBwp(row.declared,'USD');
  const declaredTax = importTax(customsValueBwp(row.declared,'USD'),tariff);
  const base = { ...row, tariff, declaredBwp, invoiceBwp:null, valueGapUsd:null, declaredTax, original:declaredTax?.total??null, valueGap:null,
    invoiceTax:null, invoiceDuty:null, potential:null, assessed:null, recovered:0 };
  if (!e) return { ...base, status: row.match ? 'check' : 'unlinked' };
  if (e.checked && e.currency==='EUR' && row.match?.status==='matched') {
    return { ...base, fx:euroRate, status:'check' };
  }
  if (!e.checked || e.currency !== 'USD') return { ...base, status: 'check' };
  return compareInvoice(base,toBwp(e.read,'USD'));
}

// Only an assessment creates debt. A receipt reduces that debt and raises
// cash by the same amount. Return the unchanged row for invalid actions,
// including a second assessment or a payment above the remaining balance.
export function applyAction(row, action) {
  if (action?.type === 'confirm_fx' && ['check','referred'].includes(row.status) && row.match?.status==='matched'
      && row.evidence?.checked && row.fx?.from===row.evidence.currency && row.fx?.to==='BWP'
      && Number.isSafeInteger(row.fx.numerator) && row.fx.numerator>0
      && Number.isSafeInteger(row.fx.denominator) && row.fx.denominator>0) {
    const converted = toBwp(row.evidence.read,row.evidence.currency);
    return compareInvoice({...row,converted},converted);
  }
  if (action?.type === 'refer' && row.status === 'check')
    return { ...row, status: 'referred' };
  if (action?.type === 'assess' && row.status === 'review' && row.potential>0)
    return { ...row, assessed: row.potential, status: 'unpaid' };
  if (action?.type === 'clear' && row.status === 'review')
    return { ...row, assessed: 0, status: 'clear' };
  if (action?.type === 'receive' && row.assessed > 0 && Number.isSafeInteger(action.cents)
      && action.cents > 0 && action.cents <= row.assessed - row.recovered) {
    const recovered = row.recovered + action.cents;
    return { ...row, recovered, status: recovered === row.assessed ? 'paid' : 'partial' };
  }
  return row;
}
export const balance = r => r.assessed === null ? null : r.assessed - r.recovered;
// The executive page passes the full register. The results table passes
// the filtered rows. Both use the same arithmetic in integer thebe.
export function sumRows(rows) {
  return rows.reduce((s,r) => ({
    potential:s.potential+(r.potential??0), assessed:s.assessed+(r.assessed??0),
    recovered:s.recovered+r.recovered, owed:s.owed+(balance(r)??0)
  }), {potential:0,assessed:0,recovered:0,owed:0});
}
export function parsePayment(text) {
  if (!/^\d+(\.\d{1,2})?$/.test(text.trim())) return null;
  const [whole, fraction=''] = text.trim().split('.');
  const value = Number(whole)*100 + Number(fraction.padEnd(2,'0'));
  return Number.isSafeInteger(value) && value>0 ? value : null;
}

// A screening outcome stays fixed when an officer assesses the case or records a payment.
export const queues = {
  match: 'Check reference',
  gap: 'Positive value gap',
  no_gap: 'No positive gap',
  currency: 'Check currency',
  reading: 'Check document'
};
export function screeningQueue(row) {
  if(row.scenario==='printed-invoice' && row.valueGap>0) return 'gap';
  if (row.match && row.match.status!=='matched') return 'match';
  const e = row.evidence;
  if (e?.reason === 'ambiguous_currency' || (e?.checked && e.currency !== 'USD')) return 'currency';
  if (!e?.checked) return 'reading';
  return row.valueGap > 0 ? 'gap' : 'no_gap';
}
export function screeningReason(row) {
  if(row.status==='classification') return 'The invoice shows a higher goods value. Confirm the product classification, origin and import charges to calculate the tax to recover.';
  if(row.scenario==='printed-invoice') return 'Compare both goods values, then use the customs duty and import VAT breakdown to review the tax to recover.';
  const e = row.evidence;
  if (row.match && row.match.status!=='matched') return 'The reference has not identified one invoice. Amount comparison and assessment are on hold.';
  if (row.converted!=null) return 'The officer confirmed the October reference rate. The invoice and the declaration can now be compared in pula.';
  if (!e) return 'No supporting invoice is attached.';
  if (e.reason === 'no_total') return 'The public annotation has no final-total region for the reader. An officer needs to locate the payable amount.';
  if (e.reason === 'ambiguous_currency') return 'The total uses a dollar sign without a currency code. An officer must confirm which dollar the invoice uses.';
  if (!e.checked) return 'The reader could not verify the amount and currency against the source label. An officer must check the document.';
  if (e.currency !== 'USD') return 'The invoice is in '+e.currency+' and the declaration is in USD. A documented exchange rate is needed before comparing them.';
  return row.valueGap > 0 ? 'The printed invoice shows a higher goods value. Check the basis of valuation and the applicable import treatment.' : 'The printed invoice gives no positive goods-value gap for this pair.';
}
