import {MONTH_PROFILES, monthEnd} from './coursework-dataset.js';
import {courseworkPageData} from './coursework-calculations.js';
/** Aggregate-only executive data: no companies, people or declaration IDs. */
export const RECOVERY_SOURCES={all:'All recovery streams',vehicle:'Vehicle recovery',warehouse:'Warehouse release',im4:'IM4 / linked IM7'};
export const REVIEW_LABELS={awaiting_review:'Awaiting decision',needs_evidence:'Evidence needed',validated:'Officer reviewed',no_adjustment:'No adjustment',ownership_review:'Ownership checks'};
export const money=(value,compact=true)=>value===null?'Not verified':new Intl.NumberFormat('en-BW',{style:'currency',currency:'BWP',currencyDisplay:'code',maximumFractionDigits:compact&&Math.abs(value)>=100000?1:2,notation:compact&&Math.abs(value)>=100000?'compact':'standard'}).format(value);
export const monthName=period=>new Date(`${period}-01T12:00:00Z`).toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
export const PERIOD_OPTIONS=Object.keys(MONTH_PROFILES).reverse();
const available=value=>({value,status:'available'});

function buildPresentationSnapshot(period,source,followUpDays=0){
  const asOf=new Date(Date.parse(monthEnd(period))+followUpDays*86400000).toISOString();
  const aggregate=courseworkPageData({period,source,asOf});
  const s=aggregate.summary;
  const reviewMetric=value=>value===null?{value:null,status:'suppressed'}:available(value);
  return {schemaVersion:1,scope:{period,source,asOf},currency:'BWP',
    snapshotId:`coursework-v1-${period}-${source}-${followUpDays}`,generatedAt:asOf,
    sourceUpdatedAt:asOf,dataMode:'demo',collectionReconciled:true,
    summary:{candidates:available(s.candidates),potential:available(s.potential),
      awaitingReview:reviewMetric(s.awaitingReview),validatedPotential:reviewMetric(s.validatedPotential),
      assessedUnpaid:available(s.assessedUnpaid),collected:available(s.collected)},
    stages:aggregate.stages,streams:aggregate.streams,ownershipConflicts:aggregate.stages.find(row=>row.state==='ownership_review').count,
    performance:{reviewedCount:s.reviewedCount,reviewCompletionPercent:s.reviewCompletionPercent,
      targetPercent:80,recoveryTargetPercent:80,status:s.reviewCompletionPercent===null?'suppressed':s.reviewCompletionPercent>=80?'on_track':'below_target'}};
}

// Plan disclosure across sibling filters before publishing any one of them.
function publishedMonth(period,source,followUpDays=0){
  const siblings=Object.keys(RECOVERY_SOURCES).filter(key=>key!=='all')
    .map(key=>buildPresentationSnapshot(period,key,followUpDays));
  const d=buildPresentationSnapshot(period,source,followUpDays);
  const small=n=>n>0&&n<5;
  const hasSmallState=states=>siblings.some(row=>row.stages.some(s=>states.includes(s.state)&&small(s.count)));
  const reviewGroups=source==='all'?[d]:siblings;
  const hideReview=reviewGroups.some(row=>small(row.performance.reviewedCount)||small(row.summary.awaitingReview.value));
  const completed=['validated','no_adjustment'];
  const pending=['awaiting_review','needs_evidence','ownership_review'];
  const hideCompleted=hideReview||hasSmallState(completed);
  const hidePending=hideReview||hasSmallState(pending);
  for(const stage of d.stages){
    if(completed.includes(stage.state)?hideCompleted:hidePending)stage.count=null;
  }
  if(hidePending)d.ownershipConflicts=null;
  const suppressed=()=>({value:null,status:'suppressed'});
  if(hasSmallState(['validated']))d.summary.validatedPotential=suppressed();
  if(hideReview){
    d.summary.awaitingReview=suppressed();
    d.performance.reviewedCount=null;
    d.performance.reviewCompletionPercent=null;
    d.performance.status='suppressed';
  }
  d.disclosureMinimum=5;
  return d;
}

export function demoRecovery(period='2026-10',source='all',followUpDays=0){
  if(![0,30,90,180].includes(followUpDays))throw new Error('Unsupported follow-up interval');
  const snapshot=publishedMonth(period,source,followUpDays);
  snapshot.history={source,followUpDays,months:Object.keys(MONTH_PROFILES).filter(month=>month<=period).slice(-6).map(month=>{
    const d=publishedMonth(month,source,followUpDays);
    return {period:month,candidates:d.summary.candidates.value,reviewedCount:d.performance.reviewedCount,potential:d.summary.potential.value,collected:d.summary.collected.value};
  })};
  return snapshot;
}

export class RecoveryRequestError extends Error{constructor(code,message){super(message);this.name='RecoveryRequestError';this.code=code;}}
const reject=(code,message)=>{throw new RecoveryRequestError(code,message)};
const sensitiveKeys=new Set(['rows','items','importer','importer_name','company','company_name','agent','clearing_agent','reviewedBy','reviewed_by','declarationNumber','declaration_number','declaration_id','evidenceUrl','reviewUrl','user_email']);
function rejectIdentifiers(value){if(!value||typeof value!=='object')return;for(const [key,child]of Object.entries(value)){if(sensitiveKeys.has(key))reject('privacy_contract','The executive response contains fields outside its aggregate-only contract.');rejectIdentifiers(child)}}
export function checkRecoverySnapshot(data,{period,source}){
  rejectIdentifiers(data);
  if(data?.schemaVersion!==1||data.currency!=='BWP'||data.scope?.period!==period||data.scope?.source!==source||typeof data.snapshotId!=='string'||!['live','demo'].includes(data.dataMode))reject('scope_mismatch','Recovery totals do not match the selected reporting scope.');
  for(const key of ['candidates','potential','awaitingReview','validatedPotential','assessedUnpaid','collected']){
    const metric=data.summary?.[key];
    if(!metric||!['available','not_verified','unavailable','suppressed'].includes(metric.status))reject('invalid_response','A recovery measure is missing.');
    if(metric.status==='available'&&(typeof metric.value!=='number'||!Number.isFinite(metric.value)||metric.value<0)||metric.status!=='available'&&metric.value!==null)reject('invalid_response','An unavailable recovery measure must not appear as zero.');
    if(['candidates','awaitingReview'].includes(key)&&metric.value!==null&&!Number.isInteger(metric.value))reject('invalid_response','A recovery count is invalid.');
  }
  if(data.summary.collected.status==='available'&&data.collectionReconciled!==true)reject('unreconciled_cash','Cash receipts have not been reconciled.');
  if(data.disclosureMinimum!==5)reject('privacy_contract','The source has not applied executive disclosure controls.');
  const countOK=n=>Number.isInteger(n)&&(n===0||n>=5);
  const stages=data.stages;
  if(!Array.isArray(stages)||!Array.isArray(data.streams)||stages.length!==Object.keys(REVIEW_LABELS).length||
     new Set(stages.map(s=>s.state)).size!==stages.length||stages.some(s=>!(s.state in REVIEW_LABELS)||(s.count!==null&&!countOK(s.count)))||
     stages.every(s=>s.count!==null)&&stages.reduce((sum,s)=>sum+s.count,0)!==data.summary.candidates.value||
     data.streams.some(s=>!countOK(s.count))||!countOK(data.summary.candidates.value))
    reject('invalid_response','Invalid or unsafe executive counts.');
  const p=data.performance;
  const groupCounts=states=>stages.filter(s=>states.includes(s.state)).map(s=>s.count);
  const completed=groupCounts(['validated','no_adjustment']);
  const pending=groupCounts(['awaiting_review','needs_evidence','ownership_review']);
  if([completed,pending].some(group=>group.some(n=>n===null)&&group.some(n=>n!==null))||
     data.ownershipConflicts!==stages.find(s=>s.state==='ownership_review').count)
    reject('invalid_response','Incomplete disclosure controls.');
  const partitionTotal=counts=>counts.reduce((total,count)=>total+count,0);
  if(completed.every(n=>n!==null)&&partitionTotal(completed)!==p?.reviewedCount||
     pending.every(n=>n!==null)&&partitionTotal(pending)!==data.summary.awaitingReview.value)
    reject('invalid_response','The visible review totals do not reconcile.');
  const hidden=p?.status==='suppressed';
  const waiting=data.summary.awaitingReview;
  if(!p||(hidden?(p.reviewedCount!==null||p.reviewCompletionPercent!==null||waiting.status!=='suppressed'||stages.some(s=>s.count!==null)):
    (!countOK(p.reviewedCount)||!countOK(waiting.value)||p.reviewedCount+waiting.value!==data.summary.candidates.value||
     !Number.isFinite(p.reviewCompletionPercent)||p.reviewCompletionPercent<0||p.reviewCompletionPercent>100))||
     p.targetPercent!==null&&(!Number.isFinite(p.targetPercent)||p.targetPercent<0||p.targetPercent>100))
    reject('invalid_response','Review performance measures are invalid.');
  if(p.recoveryTargetPercent!==undefined&&p.recoveryTargetPercent!==null&&(typeof p.recoveryTargetPercent!=='number'||!Number.isFinite(p.recoveryTargetPercent)||p.recoveryTargetPercent<0||p.recoveryTargetPercent>100))reject('invalid_response','The cash recovery target is invalid.');
  if(!hidden&&p.targetPercent===null&&p.status!=='not_benchmarked')reject('invalid_response','Performance cannot be rated without a configured target.');
  if(data.history!==undefined){
    const history=data.history;
    if(history?.source!==source||!Array.isArray(history.months)||history.months.length>12)reject('invalid_response','Monthly history does not match the selected scope.');
    let previous='';
    for(const row of history.months){
      if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(row.period)||row.period<=previous||row.period>period||!countOK(row.candidates)||row.reviewedCount!==null&&(!countOK(row.reviewedCount)||!countOK(row.candidates-row.reviewedCount))||![row.potential,row.collected].every(value=>value===null||typeof value==='number'&&Number.isFinite(value)&&value>=0))reject('invalid_response','Monthly history contains invalid or out-of-order figures.');
      previous=row.period;
    }
    const latest=history.months.at(-1);
    if(latest&&(latest.period!==period||latest.candidates!==data.summary.candidates.value||latest.reviewedCount!==p.reviewedCount||latest.potential!==data.summary.potential.value||latest.collected!==data.summary.collected.value))reject('invalid_response','Monthly history does not reconcile to the current headline figures.');
  }
  return data;
}
export function createRecoveryProvider({mode='demo',fetchImpl=globalThis.fetch}={}){
  if(!['live','demo'].includes(mode))reject('invalid_mode','Unsupported recovery data mode.');
  return {mode,async load(scope,{signal}={}){
    if(mode==='demo')return checkRecoverySnapshot(demoRecovery(scope.period,scope.source,scope.followUpDays??0),scope);
    let response;
    try{response=await fetchImpl(`/api/revenue-recovery/overview?${new URLSearchParams(scope)}`,{method:'GET',credentials:'same-origin',headers:{Accept:'application/json'},redirect:'error',signal})}catch(error){if(error.name==='AbortError')throw error;reject('unavailable','The recovery source could not be reached. Try again.');}
    if(response.status===401)reject('authentication_required','Sign in to CIP to view the executive recovery overview.');
    if(response.status===403)reject('access_denied','This account has not been granted executive overview access.');
    if(response.status===422)reject('suppressed','Figures for this month are withheld to protect small groups.');
    if(response.status===404)reject('not_enabled','The executive overview has not been enabled in this environment.');
    if(!response.ok)reject('unavailable','Recovery totals are unavailable. Try again shortly.');
    if(!response.headers.get('content-type')?.includes('application/json'))reject('invalid_response','The platform returned an unexpected response.');
    let data;try{data=await response.json()}catch{reject('invalid_response','The platform returned invalid recovery totals.')}
    if(data.dataMode!=='live')reject('invalid_response','The response does not match the active data source.');
    return checkRecoverySnapshot(data,scope);
  }};
}
