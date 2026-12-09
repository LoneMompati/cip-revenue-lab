// Monetary amounts are integer cents. The demonstration uses a flat 10% duty.
const trainingEuroRate = Object.freeze({
  from:'EUR', to:'USD', numerator:120, denominator:100, reference:'Training rate FX-01'
});

export const duty = cents => Math.round(cents / 10);
export const statusText = {
  referred: 'Referred', no_gap: 'No positive gap', unlinked: 'No invoice', check: 'Check evidence', review: 'To review', clear: 'No extra duty',
  unpaid: 'Payment due', partial: 'Part paid', paid: 'Recovered'
};

export function baseCase(row) {
  const e = row.evidence;
  const base = { ...row, original: e ? duty(row.declared) : null, potential: null, assessed: null, recovered: 0 };
  if (!e) return { ...base, status: row.match ? 'check' : 'unlinked' };
  if (e.checked && e.currency==='EUR' && row.match?.status==='matched') {
    return { ...base, fx:trainingEuroRate, status:'check' };
  }
  if (!e.checked || e.currency !== 'USD') return { ...base, status: 'check' };
  const potential = Math.max(0, duty(e.read) - base.original);
  if (row.example == null) return { ...base, potential, status: potential ? 'review' : 'no_gap' };
  if (!potential) return { ...base, potential, assessed: 0, status: 'clear' };
  // Deterministic opening examples of officer decisions and posted payments.
  const phase = row.example % 4;
  const assessed = phase === 0 ? null : potential;
  const recovered = phase === 2 ? Math.floor(potential / 2) : phase === 3 ? potential : 0;
  return { ...base, potential, assessed, recovered,
    status: ['review','unpaid','partial','paid'][phase] };
}

// Only an assessment creates debt. A receipt reduces that debt and raises
// cash by the same amount. Return the unchanged row for invalid actions,
// including a second assessment or a payment above the remaining balance.
export function applyAction(row, action) {
  if (action?.type === 'confirm_fx' && ['check','referred'].includes(row.status) && row.match?.status==='matched'
      && row.evidence?.checked && row.fx?.from===row.evidence.currency && row.fx?.to==='USD'
      && Number.isSafeInteger(row.fx.numerator) && row.fx.numerator>0
      && Number.isSafeInteger(row.fx.denominator) && row.fx.denominator>0) {
    const converted = Math.round(row.evidence.read * row.fx.numerator / row.fx.denominator);
    const potential = Math.max(0, duty(converted)-row.original);
    return {...row,converted,potential,status:potential?'review':'no_gap'};
  }
  if (action?.type === 'refer' && row.status === 'check')
    return { ...row, status: 'referred' };
  if (action?.type === 'assess' && row.status === 'review')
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
// the filtered rows. Both use the same arithmetic in integer cents.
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
  gap: 'Positive duty gap',
  no_gap: 'No positive gap',
  currency: 'Check currency',
  reading: 'Check document'
};
export function screeningQueue(row) {
  if(row.trade) return 'gap';
  if (row.match && row.match.status!=='matched') return 'match';
  const e = row.evidence;
  if (e?.reason === 'ambiguous_currency' || (e?.checked && e.currency !== 'USD')) return 'currency';
  if (!e?.checked) return 'reading';
  return row.potential > 0 ? 'gap' : 'no_gap';
}
export function screeningReason(row) {
  if(row.trade) return 'Check that the invoice covers the same shipment, goods, quantity and currency. The printed total is the source for one lot only.';
  const e = row.evidence;
  if (row.match && row.match.status!=='matched') return 'The reference has not identified one invoice. Amount comparison and assessment are on hold.';
  if (row.converted!=null) return 'The officer confirmed the training exchange rate. The converted invoice and the declaration can now be compared in USD.';
  if (!e) return 'No supporting invoice is attached.';
  if (e.reason === 'no_total') return 'The public annotation has no final-total region for the reader. An officer needs to locate the payable amount.';
  if (e.reason === 'ambiguous_currency') return 'The total uses a dollar sign without a currency code. An officer must confirm which dollar the invoice uses.';
  if (!e.checked) return 'The reader could not verify the amount and currency against the source label. An officer must check the document.';
  if (e.currency !== 'USD') return 'The invoice is in '+e.currency+' and the declaration is in USD. A documented exchange rate is needed before comparing them.';
  return row.potential > 0 ? 'The verified USD invoice gives a higher duty amount at the illustrative rate. Check the basis of valuation before assessing the difference.' : 'At the illustrative rate the verified USD invoice gives no positive duty gap for this pair.';
}
