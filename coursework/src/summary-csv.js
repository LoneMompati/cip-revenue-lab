import {RECOVERY_SOURCES} from './recovery-data.js';
import {trendValue} from './monthly-trends.js';
import {executivePerformance} from './performance.js';
import {monthEnd} from './coursework-dataset.js';

export function summaryCsv(data){
  const {period,source}=data.scope;
  const label=RECOVERY_SOURCES[source];
  const performance=executivePerformance(data);
  const rows=[['Metric','Value','Status','Declaration month','Recovery stream','As of UTC','Follow-up days']];
  function add(metric,value,status,month=period){
    const followUpDays=data.history?.followUpDays??0;
    const asOf=data.dataMode==='demo'?new Date(Date.parse(monthEnd(month))+followUpDays*86400000).toISOString():data.sourceUpdatedAt;
    rows.push([metric,value??'',status,month,label,asOf,followUpDays]);
  }
  for(const [key,metric] of Object.entries(data.summary)){
    add(key,metric.value,metric.status);
  }
  const review=data.performance;
  add('reviewCompletionPercent',review.reviewCompletionPercent,review.status==='suppressed'?'suppressed':'available');
  add('reviewTargetPercent',review.targetPercent,review.targetPercent===null?'not_set':'configured');
  add('recoveryPercentOfPotential',performance.recovery.actual,performance.recovery.actual===null?'not_verified':'available');
  add('recoveryTargetPercent',performance.recovery.target,performance.recovery.target===null?'not_set':'configured');
  for(const row of data.history?.months??[]){
    const measures={cashRecovered:row.collected,recoveryPotential:row.potential,cases:row.candidates,
      casesReviewed:row.reviewedCount,cashRecoveryPercent:trendValue(row,'cash'),caseReviewPercent:trendValue(row,'reviews')};
    for(const [key,value] of Object.entries(measures)){
      const withheld=row.reviewedCount===null&&['casesReviewed','caseReviewPercent'].includes(key);
      const status=withheld?'suppressed':value===null?'unavailable':'available';
      add('monthly.'+key,value,status,row.period);
    }
  }
  const quote=value=>'"'+String(value).replaceAll('"','""')+'"';
  return rows.map(row=>row.map(quote).join(',')).join('\r\n');
}
