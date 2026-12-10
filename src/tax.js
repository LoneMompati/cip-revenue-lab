// The 30 October observation is the last business day of the October snapshot.
// The Bank quotes foreign currency per pula. Divide the original amount by the
// quote, then round once to thebe. This is a coursework valuation date.
export const exchangeSource='https://www.bankofbotswana.bw/exchange-rates/30-october-2026';
export const exchangeQuotes=Object.freeze({USD:743,EUR:664});
export function toBwp(sourceCents,currency) {
  const quote=exchangeQuotes[currency];
  if (!Number.isSafeInteger(sourceCents) || !quote) return null;
  return Math.round(sourceCents*10000/quote);
}

// Customs Act ss 338 and 325B(4): round the foreign customs value to a
// whole pula, with half a pula rounded down and a minimum of one pula.
// Start from the unrounded currency fraction so, e.g., P12.5001 and
// P12.4999 can never become the same half-pula tie via a thebe conversion.
export function customsValueBwp(sourceCents,currency) {
  const quote=exchangeQuotes[currency];
  if (!Number.isSafeInteger(sourceCents) || sourceCents<0 || !quote) return null;
  const pula=Math.ceil((2*sourceCents*100-quote)/(2*quote));
  return 100*Math.max(1,pula);
}

// October 2026 Botswana coursework case. FATURA supplies only the printed
// total. The product, origin, customs value and clearance terms are stipulated
// in the declaration exercise, not inferred from invoice OCR or a broad category.
export const honeyTariff = Object.freeze({
  key:'BW-2026-10-0409-US', hs:'0409.00', goods:'Retail natural honey', origin:'United States',
  dutyPercent:22, vatPercent:14, freightUsd:2000, insuranceUsd:500,
  freight:toBwp(2000,'USD'), insurance:toBwp(500,'USD'),
  customsSource:'https://elaws.gov.bw/principal-legislation/customs/',
  tariffSource:'https://www.burs.org.bw/index.php/customsexcisemain/customs-and-exercise-downloads?download=947%3Atarif-volume-i-april-2026#page=78',
  vatSource:'https://burs.org.bw/index.php/tax/tax-laws-2026?download=958%3Avalue-added-tax-act-2026',
});

// All valuation and tax components below are integer thebe. For this import,
// the goods value excludes freight and insurance, and no other charges apply.
// No concession, preference or rebate applies. VAT Act 2026 ss 7 and 30.
export function importTax(goodsValue, tariff) {
  if (!tariff || !Number.isSafeInteger(goodsValue)) return null;
  const duty = Math.round(goodsValue * tariff.dutyPercent / 100);
  const vatBase = goodsValue + duty + tariff.freight + tariff.insurance;
  const vat = Math.round(vatBase * tariff.vatPercent / 100);
  return {customsValue:goodsValue, duty, vatBase, vat, total:duty+vat};
}
