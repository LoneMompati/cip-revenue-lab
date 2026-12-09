import {AGED_REVIEW_BANDS,AGED_REVIEW_FILTER,REVIEW_AGES,DEBT_AGES,REVIEW_STAGES} from './reporting-scope.js';
import {recoveryScenario} from './coursework-calculations.js';

const sum=(rows,key)=>rows.some(row=>row[key]===null)?null:Math.round(rows.reduce((n,row)=>n+row[key],0)*100)/100;
export function reviewView(data,{reviewAge='all',reviewStage='all'}={}) {
  const hidden=data.reviewGroups.some(row=>row.count===null);
  const total=rows=>hidden?null:sum(rows,'count');
  const ageBands = reviewAge === AGED_REVIEW_FILTER ? AGED_REVIEW_BANDS : [reviewAge];
  const groups = data.reviewGroups.filter(row => {
    const ageMatches = reviewAge === 'all' || ageBands.includes(row.ageBand);
    const stageMatches = reviewStage === 'all' || row.stage === reviewStage;
    return ageMatches && stageMatches;
  });
  const grouped=(field,labels)=>labels.map(label=>({label,count:total(groups.filter(row=>row[field]===label))}));
  const filtered=reviewAge!=='all'||reviewStage!=='all';
  return {groups,filtered,count:total(groups),
    ages:filtered?grouped('ageBand',REVIEW_AGES):data.reviewAges,
    stages:filtered?grouped('stage',REVIEW_STAGES):data.stages.filter(row=>REVIEW_STAGES.includes(row.state)).map(row=>({label:row.state,count:row.count})),
    largest:groups.filter(row=>row.count!==null&&row.count>0).sort((a,b)=>b.count-a.count)[0]??null};
}
export function collectionsView(data,{debtAge='all'}={}) {
  const hiddenCount=data.collectionGroups.some(row=>row.count===null);
  const hiddenAmount=data.collectionGroups.some(row=>row.amount===null);
  const total=(rows,key)=>(key==='count'?hiddenCount:hiddenAmount)?null:sum(rows,key);
  const groups=data.collectionGroups.filter(row=>debtAge==='all'||row.ageBand===debtAge);
  return {groups,filtered:debtAge!=='all',count:total(groups,'count'),amount:total(groups,'amount'),
    ages:debtAge==='all'?data.debtAges:DEBT_AGES.map(label=>{
      const rows=groups.filter(row=>row.ageBand===label);return {label,count:total(rows,'count'),amount:total(rows,'amount')};
    }),
    streams:data.streams.map(stream=>{
      const rows=groups.filter(row=>row.source===stream.source);
      return {...stream,amount:debtAge==='all'?stream.assessedUnpaid:total(rows,'amount')};
    }),
    largest:groups.filter(row=>row.amount!==null&&row.amount>0&&!['Not yet due','Missing due date'].includes(row.ageBand)).sort((a,b)=>b.amount-a.amount)[0]??null};
}

/** Only presentation aggregates are accepted here; never export raw case or ledger tables. */
export function operationalCsv(data,report,{scenarioPercent=10}={}) {
  const review=report.page==='review-performance';
  const rows=[['Section','Measure','Count or value','Status','Cohort month','Recovery stream','As of UTC','Group filter']];
  const filter=review?`${report.reviewAge} / ${report.reviewStage}`:report.debtAge;
  if (!review) rows[0].push('Selected debt age');
  const add=(section,label,value,status)=>{
    const appliedFilter = review || section === 'Group' ? filter : 'All debt ages';
    const row = [section,label,value??'',status??(value===null?'suppressed':'available'),data.scope.period,data.scope.source,data.scope.asOf,appliedFilter];
    if (!review) row.push(filter);
    rows.push(row);
  };
  const keys=review?['candidates','reviewedCount','reviewCompletionPercent','awaitingReview','pendingOver30','prioritisationMinutes','clearanceP90Minutes','openClearanceCount']:
    ['potential','assessed','grossReceipts','refunds','collected','recoveryPercent','assessedUnpaid','credits','disputed','stayed','collectible'];
  for(const key of keys)add('Cohort summary',key,data.summary[key],data.summary[key]===null?(key==='clearanceP90Minutes'||key==='prioritisationMinutes'?'unavailable':'suppressed'):'available');
  const view=review?reviewView(data,report):collectionsView(data,report);
  for(const row of view.groups){
    const label=[row.source,row.ageBand,row.stage].filter(Boolean).join(' / ');
    add('Group',label+' / count',row.count);
    if(!review)add('Group',label+' / BWP',row.amount);
  }
  if(!review){
    const scenario=recoveryScenario(data.summary,scenarioPercent);
    for(const key of ['percent','additionalCash','scenarioNetCash','scenarioRecoveryPercent'])add('Scenario',key,scenario[key],scenario[key]===null?'unavailable':'calculated');
    add('Scenario','Assumptions',scenario.assumptions,'assumption');
  }
  const quote=value=>'"'+String(value).replaceAll('"','""')+'"';
  return rows.map(row=>row.map(quote).join(',')).join('\r\n');
}
