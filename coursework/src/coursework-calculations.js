import {generateCourseworkDataset, MONTH_PROFILES, STREAMS, monthEnd} from './coursework-dataset.js';
import {prepareDataset, makeRawDataset} from './coursework-preparation.js';

// When the page loads, rebuild the same public scenario in memory. The CSV
// export calls these same functions so reviewers can inspect the inputs.
const generated = generateCourseworkDataset();
export const preparation = prepareDataset(makeRawDataset(generated));
export const courseworkDataset = preparation.data;
const DAY = 86400000;
const bwp = minor => minor / 100;
const round = value => Math.round(value * 10) / 10;
const rate = (part, total) => total > 0 ? round(part / total * 100) : null;
const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);
const pendingStates = new Set(['awaiting_review','needs_evidence','ownership_review']);
const datedBefore = (rows, cutoff) => rows.filter(row => Date.parse(row.occurredAt) <= cutoff);

function latestBy(rows, key) {
  const latest = new Map();
  for (const row of rows) {
    const previous = latest.get(row[key]);
    if (!previous || Date.parse(row.occurredAt) > Date.parse(previous.occurredAt) ||
        row.occurredAt === previous.occurredAt && (row.version ?? 0) > (previous.version ?? 0)) latest.set(row[key], row);
  }
  return latest;
}
const median = values => {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b) => a-b), middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle-1] + sorted[middle]) / 2;
};

// Kaplan–Meier survival estimate with tied events before censoring at that time.
function clearancePercentile(entries) {
  const grouped = new Map();
  for (const row of entries) {
    const group = grouped.get(row.minutes) ?? {events: 0, censored: 0};
    group[row.released ? 'events' : 'censored']++;
    grouped.set(row.minutes, group);
  }
  let atRisk = entries.length, survival = 1;
  for (const [minutes, group] of [...grouped].sort(([a],[b]) => a-b)) {
    survival *= 1 - group.events / atRisk;
    if (survival <= .1 + Number.EPSILON) return round(minutes);
    atRisk -= group.events + group.censored;
  }
  return null;
}

/** Pure aggregation. Ledger and review events are reduced before joining to declarations. */
function resolveCohort(data, {period = '2026-10', source = 'all', asOf = monthEnd(period)} = {}) {
  if (!(period in MONTH_PROFILES) || source !== 'all' && !(source in STREAMS)) throw new Error('Unknown reporting scope');
  const cutoff = Date.parse(asOf);
  if (!Number.isFinite(cutoff)) throw new Error('Invalid reporting cutoff');
  const selected = data.declarations.filter(row => row.eligible && row.cohort === period &&
    Date.parse(row.selectedAt) <= cutoff && (source === 'all' || row.primaryStream === source));
  const ids = new Set(selected.map(row => row.declarationId));
  const events = table => datedBefore(data[table], cutoff).filter(row => ids.has(row.declarationId));
  const reviews = latestBy(events('reviewEvents').filter(row => row.actorRole === 'officer' || pendingStates.has(row.state)), 'declarationId');
  // SYN-005327 illustrates the rule. BWP 7,000 replaces the original 9,000.
  // Count the two receipts once, then deduct the refund from cash.
  const assessmentVersions = latestBy(events('assessmentVersions'), 'assessmentId');
  const appeals = latestBy(events('appealEvents'), 'assessmentId');
  const releases = latestBy(events('releaseEvents'), 'declarationId');
  const invoices = new Map(data.invoices.map(row => [row.declarationId, row]));
  const ledgers = new Map();
  for (const posting of events('ledgerPostings')) {
    // A posting cannot establish a balance before its assessment becomes effective.
    if (!assessmentVersions.has(posting.assessmentId)) continue;
    const current = ledgers.get(posting.assessmentId) ?? {grossMinor: 0, refundsMinor: 0};
    current[posting.kind === 'receipt' ? 'grossMinor' : 'refundsMinor'] += posting.amountMinor;
    ledgers.set(posting.assessmentId, current);
  }
  const balances = new Map();
  for (const assessment of assessmentVersions.values()) {
    const totals = ledgers.get(assessment.assessmentId) ?? {grossMinor: 0, refundsMinor: 0};
    const netMinor = totals.grossMinor - totals.refundsMinor;
    const difference = (assessment.status === 'void' ? 0 : assessment.amountMinor) - netMinor;
    const disputed = appeals.get(assessment.assessmentId)?.status === 'open';
    const stayed = appeals.get(assessment.assessmentId)?.collectionStayed === true;
    const previous = balances.get(assessment.declarationId) ?? {assessedMinor: 0, grossMinor: 0, refundsMinor: 0,
      netMinor: 0, unpaidMinor: 0, creditMinor: 0, disputedMinor: 0, stayedMinor: 0, collectibleMinor: 0};
    const unpaidMinor = Math.max(0, difference);
    balances.set(assessment.declarationId, {...previous,
      assessedMinor: previous.assessedMinor + (assessment.status === 'void' ? 0 : assessment.amountMinor),
      grossMinor: previous.grossMinor + totals.grossMinor, refundsMinor: previous.refundsMinor + totals.refundsMinor,
      netMinor: previous.netMinor + netMinor, unpaidMinor: previous.unpaidMinor + unpaidMinor,
      creditMinor: previous.creditMinor + Math.max(0, -difference),
      disputedMinor: previous.disputedMinor + (disputed ? unpaidMinor : 0),
      stayedMinor: previous.stayedMinor + (stayed ? unpaidMinor : 0),
      collectibleMinor: previous.collectibleMinor + (disputed || stayed ? 0 : unpaidMinor)});
  }
  const rows = selected.map(row => {
    const review = reviews.get(row.declarationId);
    const completed = review?.actorRole === 'officer' && ['validated','no_adjustment'].includes(review.state);
    return {...row, reviewState: completed ? review.state : pendingStates.has(review?.state) ? review.state : 'awaiting_review',
      completed, ageDays: Math.floor((cutoff - Date.parse(row.selectedAt)) / DAY),
      ...(balances.get(row.declarationId) ?? {assessedMinor: 0, grossMinor: 0, refundsMinor: 0, netMinor: 0,
        unpaidMinor: 0, creditMinor: 0, disputedMinor: 0, stayedMinor: 0, collectibleMinor: 0})};
  });
  return {rows, assessmentVersions, ledgers, appeals, releases, invoices, cutoff};
}

// Row-level coursework export uses the same cutoff and allocation rules as the pages.
export function cohortDeclarationRows(data, scope) {
  return resolveCohort(data, scope).rows;
}

// Keep the selected population fixed and include only events by the cutoff.
// October has 60 completed reviews out of 428 eligible declarations. Net cash
// of BWP 29.52m divided by BWP 369m frozen potential gives 8% recovery.
export function calculateCohort(data, {period = '2026-10', source = 'all', asOf = monthEnd(period)} = {}) {
  const {rows, assessmentVersions, ledgers, appeals, releases, invoices, cutoff} = resolveCohort(data, {period, source, asOf});
  const pending = rows.filter(row => !row.completed);
  const reviewed = rows.filter(row => row.completed);
  const potential = sum(rows, 'frozenPotentialMinor');
  const invoiceUncertain = rows.filter(row => invoices.get(row.declarationId)?.extractionState === 'requires_verification').length;
  const clearing = rows.filter(row => Date.parse(row.acceptedAt) <= cutoff).map(row => {
    const release = releases.get(row.declarationId);
    return {minutes: (Date.parse(release?.occurredAt ?? asOf) - Date.parse(row.acceptedAt)) / 60000, released: Boolean(release)};
  });
  const queueDurations = data.queueRuns.filter(row => row.cohort === period && Date.parse(row.assignedAt) <= cutoff && Date.parse(row.openedAt) <= cutoff)
    .map(row => (Date.parse(row.assignedAt) - Date.parse(row.openedAt)) / 60000).filter(value => value >= 0);
  const reviewAges = [[0,7],[8,30],[31,60],[61,Infinity]].map(([from,to]) => ({
    label: to === Infinity ? '61+ days' : `${from}-${to} days`, count: pending.filter(row => row.ageDays >= from && row.ageDays <= to).length}));
  const reviewGroupsMap = new Map();
  for (const row of pending) {
    const ageBand = row.ageDays <= 7 ? '0-7 days' : row.ageDays <= 30 ? '8-30 days' : row.ageDays <= 60 ? '31-60 days' : '61+ days';
    const key = [row.primaryStream,row.reviewState,ageBand].join('|');
    const group = reviewGroupsMap.get(key) ?? {source:row.primaryStream,stage:row.reviewState,ageBand,count:0};
    group.count++; reviewGroupsMap.set(key,group);
  }
  const debtGroupsMap = new Map();
  const collectionGroupsMap = new Map();
  const declarationStreams = new Map(rows.map(row => [row.declarationId,row.primaryStream]));
  const debtAges = new Map(['Not yet due','1-30 days overdue','31-60 days overdue','61+ days overdue','Missing due date'].map(label => [label,{label, count: 0, amountMinor: 0}]));
  for (const assessment of assessmentVersions.values()) {
    const net = ledgers.get(assessment.assessmentId) ?? {grossMinor: 0, refundsMinor: 0};
    const unpaid = Math.max(0, (assessment.status === 'void' ? 0 : assessment.amountMinor) - net.grossMinor + net.refundsMinor);
    if (!unpaid) continue;
    const days = assessment.dueAt ? Math.floor((cutoff - Date.parse(assessment.dueAt)) / DAY) : null;
    const label = days === null ? 'Missing due date' : days <= 0 ? 'Not yet due' : days <= 30 ? '1-30 days overdue' : days <= 60 ? '31-60 days overdue' : '61+ days overdue';
    const group = debtAges.get(label); group.count++; group.amountMinor += unpaid;
    const source = declarationStreams.get(assessment.declarationId);
    const collectionKey = [source,label].join('|');
    const collectionGroup = collectionGroupsMap.get(collectionKey) ?? {source,ageBand:label,count:0,amountMinor:0};
    collectionGroup.count++; collectionGroup.amountMinor += unpaid; collectionGroupsMap.set(collectionKey,collectionGroup);
    const disputeStatus = appeals.get(assessment.assessmentId)?.status === 'open' ? 'disputed' : 'undisputed';
    const key = [source,label,disputeStatus].join('|');
    const debtGroup = debtGroupsMap.get(key) ?? {source,ageBand:label,disputeStatus,count:0,amountMinor:0};
    debtGroup.count++; debtGroup.amountMinor += unpaid; debtGroupsMap.set(key,debtGroup);
  }
  const summary = {candidates: rows.length, reviewedCount: reviewed.length, awaitingReview: pending.length,
    potential: bwp(potential), validatedPotential: bwp(sum(reviewed.filter(row => row.reviewState === 'validated'),'frozenPotentialMinor')),
    collected: bwp(sum(rows,'netMinor')), assessed: bwp(sum(rows,'assessedMinor')), grossReceipts: bwp(sum(rows,'grossMinor')),
    refunds: bwp(sum(rows,'refundsMinor')), assessedUnpaid: bwp(sum(rows,'unpaidMinor')), credits: bwp(sum(rows,'creditMinor')),
    disputed: bwp(sum(rows,'disputedMinor')), stayed: bwp(sum(rows,'stayedMinor')), collectible: bwp(sum(rows,'collectibleMinor')),
    reviewCompletionPercent: rate(reviewed.length,rows.length), recoveryPercent: rate(sum(rows,'netMinor'),potential),
    pendingOver30: pending.filter(row => row.ageDays > 30).length,
    pendingOver30Percent: rate(pending.filter(row => row.ageDays > 30).length,pending.length),
    prioritisationMinutes: median(queueDurations), prioritisationScope: 'whole monthly queue, shared across streams',
    clearanceP90Minutes: clearancePercentile(clearing), openClearanceCount: clearing.filter(row => !row.released).length};
  const stages = ['awaiting_review','needs_evidence','validated','no_adjustment','ownership_review'].map(state => ({state, count: rows.filter(row => row.reviewState === state).length}));
  const streams = Object.entries(STREAMS).filter(([key]) => source === 'all' || key === source).map(([key,label]) => {
    const members = rows.filter(row => row.primaryStream === key);
    return {source:key, label, count:members.length, potential:bwp(sum(members,'frozenPotentialMinor')),
      assessedUnpaid:bwp(sum(members,'unpaidMinor')), collected:bwp(sum(members,'netMinor'))};
  });
  return {scope: {period,source,asOf}, summary, stages, streams, reviewAges,
    reviewGroups:[...reviewGroupsMap.values()],
    debtGroups:[...debtGroupsMap.values()].map(({amountMinor,...row}) => ({...row,amount:bwp(amountMinor)})),
    collectionGroups:[...collectionGroupsMap.values()].map(({amountMinor,...row}) => ({...row,amount:bwp(amountMinor)})),
    debtAges: [...debtAges.values()].map(row => ({label:row.label,count:row.count,amount:bwp(row.amountMinor)})),
    quality: {uncertainInvoices:invoiceUncertain, excludedDeclarations:data.declarations.filter(row => row.cohort===period && !row.eligible).length,
      missingInvoiceLinks:data.declarations.filter(row => row.cohort===period && row.exclusionReason==='missing_invoice_link').length},
    dataMode:'demo', targetBasis:data.metadata.targetBasis};
}

// Finance can change the percentage without creating a receipt. Use only
// eligible balances, excluding open disputes and collection stays.
export function recoveryScenario(summary, percent) {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) throw new Error('Scenario must be between 0 and 100');
  const additionalCash = Math.round(summary.collectible * percent) / 100;
  return {percent, additionalCash, scenarioNetCash: Math.round((summary.collected + additionalCash) * 100) / 100,
    scenarioRecoveryPercent: rate(summary.collected + additionalCash, summary.potential),
    assumptions: 'Collect a share of positive unpaid debt excluding open disputes and stays, with no further refunds.'};
}

// Protect the entire family when any positive bucket is below the disclosure minimum.
export function publishGroups(groups) {
  const withheld = groups.some(row => row.count > 0 && row.count < 5);
  return groups.map(row => withheld ? {...row,count:null,...('amount' in row ? {amount:null} : {}),status:'suppressed'} : {...row,status:'available'});
}

/** Aggregate presentation output. Disclosure decisions are shared across all three pages. */
export function courseworkPageData(scope = {}) {
  const result = calculateCohort(courseworkDataset, scope);
  const siblings = Object.keys(STREAMS).map(source => calculateCohort(courseworkDataset, {...result.scope,source}));
  const family = key => {
    const unsafe = siblings.some(snapshot => snapshot[key].some(row => row.count > 0 && row.count < 5));
    return unsafe ? result[key].map(row => ({...row,count:null,...('amount' in row ? {amount:null} : {}),status:'suppressed'})) : publishGroups(result[key]);
  };
  const reviewHidden = siblings.some(({summary:s}) => [s.reviewedCount,s.awaitingReview].some(count => count>0 && count<5));
  const summary = reviewHidden ? {...result.summary,reviewedCount:null,reviewCompletionPercent:null,
    awaitingReview:null,pendingOver30:null,pendingOver30Percent:null,validatedPotential:null} : result.summary;
  const pendingStageNames = ['awaiting_review','needs_evidence','ownership_review'];
  const stageHidden = states => reviewHidden || siblings.some(snapshot => snapshot.stages.some(row => states.includes(row.state) && row.count>0 && row.count<5));
  const hidePending = stageHidden(pendingStageNames);
  const hideCompleted = stageHidden(['validated','no_adjustment']);
  const stages = result.stages.map(row => (pendingStageNames.includes(row.state)?hidePending:hideCompleted)
    ? {...row,count:null,status:'suppressed'} : {...row,status:'available'});
  const protectReview = key => reviewHidden ? result[key].map(row => ({...row,count:null,status:'suppressed'})) : family(key);
  // Assessment counts can reveal a hidden no-adjustment complement when compared
  // with completed reviews in this model. Protect those counts across pages too.
  const protectDebt = key => family(key).map(row => hideCompleted
    ? {...row,count:null,status:row.amount===null?'suppressed':'count_suppressed'} : row);
  return {...result, summary,stages, reviewAges:protectReview('reviewAges'), reviewGroups:protectReview('reviewGroups'),
    debtAges:protectDebt('debtAges'), debtGroups:protectDebt('debtGroups'), collectionGroups:protectDebt('collectionGroups'),
    quality:{...result.quality,uncertainInvoices:siblings.some(row=>row.quality.uncertainInvoices>0&&row.quality.uncertainInvoices<5)?null:result.quality.uncertainInvoices},
    // Individual stage breakdowns are hidden together across all source selections.
    metadata:{provenance:courseworkDataset.metadata.provenance, generatedAt:courseworkDataset.metadata.generatedAt,
      targets:courseworkDataset.metadata.targets}};
}

/** Compare monthly cohorts after the same elapsed time from their month-end cutoff. */
export function comparableCohorts({source='all',followUpDays=0}={}) {
  if (!Number.isInteger(followUpDays) || followUpDays<0 || followUpDays>180) throw new Error('Follow-up must be 0 to 180 days');
  return Object.keys(MONTH_PROFILES).map(period => {
    const asOf = new Date(Date.parse(monthEnd(period)) + followUpDays*DAY).toISOString();
    const data = courseworkPageData({period,source,asOf});
    return {period,asOf,followUpDays,potential:data.summary.potential,collected:data.summary.collected,
      reviewedCount:data.summary.reviewedCount,candidates:data.summary.candidates,
      recoveryPercent:data.summary.recoveryPercent,reviewCompletionPercent:data.summary.reviewCompletionPercent};
  });
}
