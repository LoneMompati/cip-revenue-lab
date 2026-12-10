import shipmentIndex from '../data/coursework/source/shipment-index.json' with {type: 'json'};

/** One public shipment per declaration, with simulated CIP case and ledger events. */
// These are scenario inputs. We generate records to illustrate a problem:
// reviews improve while cash recovery falls. The dashboard calculates the
// displayed percentages from those records, not from observed customs results.
export const MONTH_PROFILES = {
  '2026-05': {scale: .54, cash: 18, review: 6},
  '2026-06': {scale: .62, cash: 16, review: 8},
  '2026-07': {scale: .70, cash: 14, review: 9},
  '2026-08': {scale: .79, cash: 13, review: 10},
  '2026-09': {scale: .88, cash: 10, review: 12},
  '2026-10': {scale: 1, cash: 8, review: 14},
};
export const STREAMS = {vehicle: 'Vehicle recovery', warehouse: 'Warehouse release', im4: 'IM4 / linked IM7'};
const PROFILES = {
  vehicle: {count: 180, validated: 20, noAdjustment: 5, evidence: 23, potential: 169000000, validatedPotential: 74000000, assessed: 56000000},
  warehouse: {count: 146, validated: 15, noAdjustment: 5, evidence: 21, potential: 124000000, validatedPotential: 48000000, assessed: 44000000},
  im4: {count: 102, validated: 11, noAdjustment: 4, evidence: 13, potential: 76000000, validatedPotential: 23200000, assessed: 22500000},
};
export const monthEnd = period => {
  const [year, month] = period.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0, 23, 59, 59)).toISOString();
};
const atDay = (period, day, hour = 8) => `${period}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00.000Z`;
const daysAfter = (date, days) => new Date(Date.parse(date) + days * 86400000).toISOString();
const scaledMinor = (amount, scale) => Math.round(amount * scale) * 100;

// Allocate every cent using positive deterministic weights and largest remainders.
function allocate(totalMinor, count, random) {
  const weights = Array.from({length: count}, () => 1 + Math.floor(random() * 15));
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
  const amounts = weights.map(weight => Math.floor(totalMinor * weight / weightTotal));
  let remaining = totalMinor - amounts.reduce((sum, amount) => sum + amount, 0);
  for (let index = 0; remaining > 0; index++, remaining--) amounts[index % count]++;
  return amounts;
}

// Seed 3009 keeps the case histories reproducible. The source shipment ID
// connects to the Kaggle row. declarationId connects the eleven CIP tables.
// Cohort dates and BWP events are generated separately from the declaration register.
export function generateCourseworkDataset(seed = 3009) {
  let state = seed >>> 0;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const data = {metadata: {schemaVersion: 2, seed, sourceAccessDate: '2026-11-24',
    provenance: '6,000 simulated Kaggle shipments with locally simulated CIP case and financial records. Source and scenario dates and values are distinct.',
    moneyUnit: 'integer BWP cents', receiptAmounts: 'positive cents; kind determines ledger sign',
    defaultCutoff: 'each cohort month end', targets: {recoveryPercent: 80, reviewPercent: 80, pendingDays: 30},
    targetBasis: 'Illustrative coursework benchmarks, pending business validation'},
    declarations: [], invoices: [], warehouseEntries: [], signals: [], reviewEvents: [],
    assessmentVersions: [], ledgerPostings: [], appealEvents: [], releaseEvents: [], queueRuns: [], vehicleReferences: []};
  let serial = 0;
  for (const [period, config] of Object.entries(MONTH_PROFILES)) {
    let monthlyCount = 0;
    for (const [stream, profile] of Object.entries(PROFILES)) {
      const count = Math.round(profile.count * config.scale);
      const completed = period === '2026-10' ? profile.validated + profile.noAdjustment : Math.round(count * config.review / 100);
      const validated = period === '2026-10' ? profile.validated : Math.round(completed * profile.validated / (profile.validated + profile.noAdjustment));
      const evidence = Math.round(profile.evidence * config.scale);
      const validationBudget = scaledMinor(profile.validatedPotential, config.scale);
      const validatedAmounts = allocate(validationBudget, validated, random);
      const noAdjustmentBudget = Math.round(scaledMinor(profile.potential, config.scale) * .01);
      const noAdjustmentAmounts = allocate(noAdjustmentBudget, completed - validated, random);
      const pendingAmounts = allocate(scaledMinor(profile.potential, config.scale) - validationBudget - noAdjustmentBudget, count - completed, random);
      const assessments = allocate(scaledMinor(profile.assessed, config.scale), validated, random);
      // Same proportion on each current assessment keeps partial payments below liability.
      const netBudget = scaledMinor(profile.potential * config.cash / 100, config.scale);
      const totalAssessed = assessments.reduce((sum, amount) => sum + amount, 0);
      const netAmounts = assessments.map(amount => Math.floor(amount * netBudget / totalAssessed));
      let residue = netBudget - netAmounts.reduce((sum, amount) => sum + amount, 0);
      for (let i = 0; residue > 0; i++, residue--) netAmounts[i % validated]++;
      if (period === '2026-10' && stream === 'im4') {
        // Small worked textile case while preserving every stream budget.
        for (const [amounts, value] of [[validatedAmounts,1000000],[assessments,700000],[netAmounts,350000]]) {
          amounts[amounts.length-1] += amounts[0] - value;
          amounts[0] = value;
        }
      }
      for (let i = 0; i < count; i++) {
        serial++; monthlyCount++;
        const id = `SYN-${String(serial).padStart(6, '0')}`;
        const selectedAt = atDay(period, 1 + (i % 12));
        const potentialMinor = i < validated ? validatedAmounts[i] : i < completed ? noAdjustmentAmounts[i - validated] : pendingAmounts[i - completed];
        const amountMismatch = stream !== 'vehicle' && i % 3 !== 1;
        const signals = stream === 'vehicle' ? ['vehicle_valuation'] : stream === 'warehouse' ? ['warehouse_release'] : ['invoice_amount'];
        if (i % 3 === 0 && !signals.includes('invoice_amount')) signals.push('invoice_amount');
        if (i % 7 === 0) signals.push('invoice_currency');
        const invoiceMinor = Math.max(1000000, potentialMinor * (5 + i % 6));
        const exchangeRate = i % 2 ? 13.5 : 14.2;
        const workedExample = period === '2026-10' && stream === 'im4' && i === 0;
        const foreignMinor = workedExample ? 1000000 : Math.round(invoiceMinor / exchangeRate);
        data.declarations.push({declarationId: id, cohort: period, primaryStream: stream, eligible: true,
          selectedAt, acceptedAt: selectedAt, submittedAt: selectedAt,
          quantity: stream === 'vehicle' ? 20 + i % 80 : 100 + i % 900, currency: i % 7 === 0 ? 'BWP' : 'USD',
          declaredForeignMinor: workedExample ? 600000 : amountMismatch ? Math.round(foreignMinor * .65) : foreignMinor,
          frozenPotentialMinor: potentialMinor, exclusionReason: null});
        if (stream === 'vehicle') data.vehicleReferences.push({referenceId: `VAL-${id}`, declarationId: id,
          vehicleClass: ['Passenger fleet','Commercial fleet','Heavy goods vehicles'][i % 3], modelYear: 2020 + i % 6,
          referenceDate: selectedAt, declaredUnitValueMinor: 3500000 + i * 100000,
          cmsUnitReferenceMinor: 6000000 + i * 150000, askingUnitReferenceMinor: 6500000 + i * 160000,
          basis: 'Fictional value signals for equivalent class and year; officer verification required'});
        const uncertain = i >= completed && i < completed + evidence;
        data.invoices.push({invoiceId: `INV-${id}`, declarationId: id, currency: 'USD',
          foreignAmountMinor: foreignMinor, exchangeRate, freightMinor: Math.round(invoiceMinor * .035),
          extractionConfidence: uncertain ? .55 : .94 + random() * .05, sourcePage: 1,
          extractionState: uncertain ? 'requires_verification' : 'available'});
        if (stream !== 'vehicle') data.warehouseEntries.push({warehouseEntryId: `IM7-${id}`, declarationId: id,
          regime: 'IM7', currency: 'USD', warehouseValueMinor: foreignMinor,
          releaseForeignMinor: Math.round(foreignMinor * (stream === 'warehouse' ? .7 : .92))});
        for (const kind of signals) data.signals.push({signalId: `${id}-${kind}`, declarationId: id,
          kind, detectedAt: selectedAt, estimatedPotentialMinor: null});
        const reviewState = i < validated ? 'validated' : i < completed ? 'no_adjustment' : uncertain ? 'needs_evidence' : 'awaiting_review';
        data.reviewEvents.push({eventId: `OPEN-${id}`, declarationId: id, occurredAt: selectedAt,
          state: uncertain ? 'needs_evidence' : 'awaiting_review', actorRole: 'system'});
        if (i < completed) data.reviewEvents.push({eventId: `DEC-${id}`, declarationId: id,
          occurredAt: daysAfter(selectedAt, 3 + i % 4), state: reviewState, actorRole: 'officer'});
        if (i < validated) {
          const assessedAt = daysAfter(selectedAt, 8);
          const base = {assessmentId: `ASM-${id}`, declarationId: id, occurredAt: assessedAt,
            dueAt: daysAfter(selectedAt, 15), status: 'effective'};
          // A revised version replaces the initial liability, including after an appeal.
          data.assessmentVersions.push({...base, version: 1, amountMinor: workedExample ? 900000 : i % 4 === 0 ? Math.round(assessments[i] * 1.2) : assessments[i]});
          if (i % 4 === 0) data.assessmentVersions.push({...base, version: 2,
            occurredAt: daysAfter(selectedAt, 10), amountMinor: assessments[i]});
          const refund = workedExample ? 50000 : i % 5 === 0 ? Math.round(netAmounts[i] * .04) : 0;
          const gross = netAmounts[i] + refund;
          const firstPayment = Math.floor(gross * .6);
          for (const [suffix, amountMinor, day] of [['A', firstPayment, 12], ['B', gross - firstPayment, 14]]) {
            data.ledgerPostings.push({postingId: `${id}-${suffix}`, declarationId: id, assessmentId: base.assessmentId,
              occurredAt: daysAfter(selectedAt, day), kind: 'receipt', amountMinor});
          }
          if (refund) data.ledgerPostings.push({postingId: `${id}-RF`, declarationId: id, assessmentId: base.assessmentId,
            occurredAt: daysAfter(selectedAt, 16), kind: 'refund', amountMinor: refund});
          if (i % 6 === 0) {
            data.appealEvents.push({eventId: `${id}-AP`, assessmentId: base.assessmentId, declarationId: id,
              occurredAt: daysAfter(selectedAt, 17), status: 'open', collectionStayed: true});
            data.appealEvents.push({eventId: `${id}-RES`, assessmentId: base.assessmentId, declarationId: id,
              occurredAt: daysAfter(selectedAt, 75), status: 'resolved', collectionStayed: false});
          }
          if (i === 1) {
            data.ledgerPostings.push({postingId: `${id}-LATE`, declarationId: id, assessmentId: base.assessmentId,
              occurredAt: daysAfter(monthEnd(period), 10), kind: 'receipt', amountMinor: 2000000});
            data.ledgerPostings.push({postingId: `${id}-LATER-RF`, declarationId: id, assessmentId: base.assessmentId,
              occurredAt: daysAfter(monthEnd(period), 20), kind: 'refund', amountMinor: 300000});
          }
        }
        if (i % 8 === 0 && i % 32 !== 0) data.releaseEvents.push({eventId: `${id}-DELAYED-RELEASE`, declarationId: id,
          occurredAt: daysAfter(selectedAt, 60), kind: 'released'});
        if (i % 8 !== 0) data.releaseEvents.push({eventId: `${id}-RELEASE`, declarationId: id,
          occurredAt: daysAfter(selectedAt, i % 9 === 0 ? 45 : 1 + i % 5), kind: 'released'});
      }
    }
    // Retain ordinary declarations so the fact table is larger than the targeted cohort.
    for (let i = monthlyCount; i < 1000; i++) {
      serial++;
      const id = `SYN-${String(serial).padStart(6, '0')}`;
      data.declarations.push({declarationId: id, cohort: period, primaryStream: null, eligible: false,
        selectedAt: null, acceptedAt: atDay(period, 1 + i % 27), submittedAt: atDay(period, 1 + i % 27),
        quantity: 1 + i % 300, currency: 'BWP',
        declaredForeignMinor: 100000 + i * 1000, frozenPotentialMinor: 0,
        exclusionReason: i % 17 === 0 ? 'missing_invoice_link' : i % 13 === 0 ? 'cancelled' : 'no_recovery_signal'});
    }
    for (let day = 1; day <= 20; day++) data.queueRuns.push({queueId: `${period}-${day}`, cohort: period,
      openedAt: atDay(period, day, 6), assignedAt: new Date(Date.parse(atDay(period, day, 6)) + (18 + Math.floor(random() * 32)) * 60000).toISOString()});
  }
  // Reserve matching shipments for the vehicle stream and the worked textile case.
  // Fill the other slots in sample order, consuming each source shipment once.
  const vehicles = shipmentIndex.filter(([, commodity]) => commodity === 'Automotive');
  const textile = shipmentIndex.find(([, commodity]) => commodity === 'Textiles');
  const vehicleCount = data.declarations.filter(row => row.primaryStream === 'vehicle').length;
  if (!textile || vehicles.length < vehicleCount || shipmentIndex.length !== data.declarations.length)
    throw new Error('Shipment sample cannot cover the CIP scenario');
  const reserved = new Set([textile, ...vehicles.slice(0, vehicleCount)]);
  const remaining = shipmentIndex.filter(row => !reserved.has(row));
  const worked = data.declarations.find(row => row.cohort === '2026-10' && row.primaryStream === 'im4');
  let nextVehicle = 0;
  let nextOther = 0;
  for (const row of data.declarations) {
    let shipment;
    if (row === worked) shipment = textile;
    else if (row.primaryStream === 'vehicle') shipment = vehicles[nextVehicle++];
    else shipment = remaining[nextOther++];
    const [sourceShipmentId, commodity, sourceDeclaredUsd] = shipment;
    Object.assign(row, {sourceShipmentId, commodity, sourceDeclaredUsd});
  }
  return data;
}
