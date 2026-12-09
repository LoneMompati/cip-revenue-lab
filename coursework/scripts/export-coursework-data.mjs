import {mkdir, readFile, writeFile, rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {generateCourseworkDataset, MONTH_PROFILES, monthEnd} from '../src/coursework-dataset.js';
import {makeRawDataset, prepareDataset} from '../src/coursework-preparation.js';
import {calculateCohort, cohortDeclarationRows} from '../src/coursework-calculations.js';

const root = fileURLToPath(new URL('../data/coursework/',import.meta.url));
const raw = makeRawDataset(generateCourseworkDataset());
const {data,issues} = prepareDataset(raw);
const tables = Object.keys(data).filter(key => Array.isArray(data[key]));
const quote = value => '"' + String(value ?? '').replaceAll('"','""') + '"';
const csv = rows => {
  const fields = Object.keys(rows[0]);
  return [fields,...rows.map(row=>fields.map(field=>row[field]))].map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
};
async function save(relative, content) {
  const destination = path.join(root,relative);
  await mkdir(path.dirname(destination),{recursive:true});
  await writeFile(destination+'.tmp',content);
  await rename(destination+'.tmp',destination);
}
for (const table of tables) {
  await save(`raw/${table}.csv`,csv(raw[table]));
  await save(`prepared/${table}.csv`,csv(data[table]));
}
await save('preparation-issues.json',JSON.stringify(issues,null,2)+'\n');
const reconciliation = Object.keys(MONTH_PROFILES).map(period=>calculateCohort(data,{period}));
await save('reconciliation.json',JSON.stringify(reconciliation,null,2)+'\n');
const {rows: sourceRows, columns, ...kaggle} = JSON.parse(await readFile(path.join(root, 'source/kaggle-sample.json'), 'utf8'));
const shipments = new Map(sourceRows.map(values => {
  const shipment = Object.fromEntries(columns.map((column, index) => [column, values[index]]));
  return [shipment.Shipment_ID, shipment];
}));
const snapshots = new Map(Object.keys(MONTH_PROFILES).flatMap(period =>
  cohortDeclarationRows(data, {period}).map(row => [row.declarationId, row])));
const joined = data.declarations.map(row => {
  const source = shipments.get(row.sourceShipmentId);
  if (!source || source.Commodity_Type !== row.commodity || source.Declared_Value_USD !== row.sourceDeclaredUsd)
    throw new Error('Shipment index disagrees with source sample');
  const snapshot = snapshots.get(row.declarationId);
  if (row.eligible !== Boolean(snapshot)) throw new Error('Missing eligible declaration snapshot');
  return {...source, CIP_Declaration_ID: row.declarationId, CIP_Cohort: row.cohort,
    CIP_Cutoff: monthEnd(row.cohort), CIP_Eligible: row.eligible, CIP_Stream: row.primaryStream,
    CIP_Review_State: snapshot?.reviewState ?? 'outside_recovery_cohort',
    CIP_Reviewed: snapshot?.completed ?? null, CIP_Potential_BWP: row.frozenPotentialMinor / 100,
    CIP_Assessed_BWP: (snapshot?.assessedMinor ?? 0) / 100,
    CIP_Receipts_BWP: (snapshot?.grossMinor ?? 0) / 100,
    CIP_Refunds_And_Reversals_BWP: (snapshot?.refundsMinor ?? 0) / 100,
    CIP_Net_Collected_BWP: (snapshot?.netMinor ?? 0) / 100,
    CIP_Unpaid_BWP: (snapshot?.unpaidMinor ?? 0) / 100};
});
if (new Set(joined.map(row => row.Shipment_ID)).size !== 6000 || joined.length !== 6000)
  throw new Error('Expected exactly 6,000 uniquely linked shipments');
await save('cip-6000-shipments.csv', csv(joined));
const dictionary = {
  declarations: 'One declaration. Primary key declarationId. cohort selects submission month. eligible selects recovery population. frozenPotentialMinor is additional-tax potential fixed at selection.',
  invoices: 'One fictional supporting invoice per eligible declaration. Amounts in foreign-currency cents. exchangeRate is BWP per foreign-currency unit. Extraction confidence is a signal, not officer review.',
  warehouseEntries: 'One related IM7 entry per eligible non-vehicle declaration, for linked value comparison. All values are fictional and version 1.',
  vehicleReferences: 'One fictional vehicle-class/year valuation comparison per vehicle declaration. Asking values are context for investigation, not assessed tax.',
  signals: 'One signal kind per declaration per detection. Multiple signals do not multiply declaration counts or frozen potential.',
  reviewEvents: 'One state event per declaration and timestamp. Only an officer validated/no_adjustment event completes review.',
  assessmentVersions: 'One version per assessmentId/version. Each version replaces prior liability at its effective timestamp. All amounts represent additional customs assessments.',
  ledgerPostings: 'One postingId per receipt, refund or reversal. Positive BWP cents, signed by kind. Allocated by assessmentId and declarationId.',
  appealEvents: 'One appeal status event per assessment and timestamp. Open or stayed balances are excluded from recovery scenarios.',
  releaseEvents: 'One release event per released declaration. No event before cutoff means right-censored at cutoff.',
  queueRuns: 'One daily whole-cohort review-allocation queue. Times are monthly shared context, not specific to a recovery stream.',
};
await save('manifest.json',JSON.stringify({...data.metadata,
  kaggle, licence:'Kaggle shipment fields: CC0 1.0. CIP additions: locally simulated coursework data.',
  combinedFile:'cip-6000-shipments.csv',
  fieldProvenance:{source:columns, scenario:'CIP_ columns and linked events are simulated. CIP_Cohort and CIP_Cutoff are scenario dates. Original shipment dates remain in Shipment_Date. CIP financial fields are additional-tax scenario amounts in BWP. They are independent of Declared_Value_USD.'},
  scope:'Curated adverse recovery scenario across six monthly cohorts. Not a representative sample of national trade or evidence of actual BURS performance.',
  dates:'Contains hypothetical future follow-up events. Each calculation includes events only through its explicit asOf cutoff.',
  rows:Object.fromEntries(tables.map(table=>[table,{raw:raw[table].length,prepared:data[table].length}])),
  dictionary,model:{declarationRelations:tables.filter(table=>!['declarations','queueRuns'].includes(table)),
    ledgerRelations:'ledgerPostings -> assessmentVersions by assessmentId, reduced to effective version before join',
    commonDimensions:['cohort month','primaryStream','asOf cutoff','commodity'],
    aggregation:'Review events, assessment versions, allocations, appeals and releases are reduced before combining with declaration grain.'},
  regeneration:'node scripts/export-coursework-data.mjs',
  expectedOctober:{potentialBwp:369000000,netCashBwp:29520000,currentAssessmentsBwp:122500000,
    unpaidBwp:92980000,eligibleDeclarations:428,reviewedDeclarations:60,reviewPercentRounded:14,recoveryPercent:8},
  preparation:{duplicatesRemoved:issues.filter(row=>row.issue==='duplicate_removed').length,
    notes:'Currency whitespace trimmed. Missing invoice links remain excluded. Uncertain extractions remain flagged for officer verification.'}},null,2)+'\n');
console.log(`Exported ${tables.length} related tables with ${data.declarations.length} prepared declarations to ${root}`);
