// October 2026 Botswana coursework case. FATURA supplies only the printed
// total. The product, origin, customs value and clearance terms are stipulated
// in the declaration exercise, not inferred from invoice OCR or a broad category.
export const honeyTariff = Object.freeze({
  key:'BW-2026-10-0409-US', hs:'0409.00', goods:'Retail natural honey', origin:'United States',
  dutyPercent:22, vatPercent:14, freight:2000, insurance:500,
  tariffSource:'https://www.burs.org.bw/index.php/customsexcisemain/customs-and-exercise-downloads?download=947%3Atarif-volume-i-april-2026#page=78',
  vatSource:'https://burs.org.bw/index.php/tax/tax-laws-2026?download=958%3Avalue-added-tax-act-2026',
});

// All values are USD-equivalent cents for the comparison. For this import,
// the goods value excludes freight and insurance, and no other charges apply.
// No concession, preference or rebate applies. VAT Act 2026 ss 7 and 30.
export function importTax(goodsValue, tariff) {
  if (!tariff) return null;
  const duty = Math.round(goodsValue * tariff.dutyPercent / 100);
  const vatBase = goodsValue + duty + tariff.freight + tariff.insurance;
  const vat = Math.round(vatBase * tariff.vatPercent / 100);
  return {duty, vatBase, vat, total:duty+vat};
}
