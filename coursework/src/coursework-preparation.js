/** Deterministic preparation for generated or exported coursework tables. */
const KEYS = {declarations: 'declarationId', invoices: 'invoiceId', warehouseEntries: 'warehouseEntryId', signals: 'signalId',
  reviewEvents: 'eventId', assessmentVersions: 'assessmentId', ledgerPostings: 'postingId', appealEvents: 'eventId', releaseEvents: 'eventId', queueRuns: 'queueId', vehicleReferences: 'referenceId'};
// Keep one copy of identical records, reject conflicting versions of the
// same key and check each link. A doubtful invoice stays visible as an issue.
// This prevents a duplicated receipt from inflating reported collections.
export function prepareDataset(raw) {
  const data = {metadata: structuredClone(raw.metadata)};
  const issues = [];
  for (const [table, key] of Object.entries(KEYS)) {
    const unique = new Map();
    for (const source of raw[table]) {
      const row = Object.fromEntries(Object.entries(source).map(([field, value]) => [field, typeof value === 'string' ? value.trim() : value]));
      const id = table === 'assessmentVersions' ? `${row[key]}:${row.version}` : row[key];
      if (!row[key] || table === 'assessmentVersions' && (!Number.isInteger(row.version) || row.version < 1)) throw new Error(`Missing ${key} in ${table}`);
      for (const [field, value] of Object.entries(row)) {
        if (field.endsWith('Minor') && value !== null && (!Number.isSafeInteger(value) || value < 0)) throw new Error(`Invalid money in ${table}.${field}`);
        if (field.endsWith('At') && value !== null && !Number.isFinite(Date.parse(value))) throw new Error(`Invalid date in ${table}.${field}`);
      }
      if (table === 'ledgerPostings' && !['receipt','refund','reversal'].includes(row.kind)) throw new Error('Unknown ledger posting kind');
      if (table === 'declarations' && typeof row.eligible !== 'boolean') throw new Error('Invalid eligibility flag');
      if (table === 'invoices' && row.extractionState === 'requires_verification') issues.push({table, issue:'uncertain_extraction', key:id});
      if (unique.has(id)) {
        if (JSON.stringify(unique.get(id)) !== JSON.stringify(row)) throw new Error(`Conflicting duplicate in ${table}: ${id}`);
        issues.push({table, issue: 'duplicate_removed', key: id});
      } else unique.set(id, row);
    }
    data[table] = [...unique.values()];
  }
  const ids = new Set(data.declarations.map(row => row.declarationId));
  for (const [table, rows] of Object.entries(data)) {
    if (!Array.isArray(rows) || table === 'declarations') continue;
    for (const row of rows) if (row.declarationId && !ids.has(row.declarationId)) throw new Error(`Orphan declaration in ${table}`);
  }
  const assessmentIds = new Map(data.assessmentVersions.map(row => [row.assessmentId, row.declarationId]));
  for (const row of [...data.ledgerPostings, ...data.appealEvents]) {
    if (assessmentIds.get(row.assessmentId) !== row.declarationId) throw new Error('Assessment allocation mismatch');
  }
  for (const row of data.declarations) {
    if (row.eligible && (!row.selectedAt || !['vehicle','warehouse','im4'].includes(row.primaryStream))) throw new Error('Invalid recovery eligibility');
    if (row.exclusionReason === 'missing_invoice_link') issues.push({table: 'declarations', issue: 'invoice_link_missing', key: row.declarationId});
  }
  return {data, issues};
}

export function makeRawDataset(clean) {
  const raw = structuredClone(clean);
  raw.declarations.push({...raw.declarations[0]});
  raw.ledgerPostings.push({...raw.ledgerPostings[0]});
  raw.invoices[0].currency = ' USD ';
  return raw;
}
