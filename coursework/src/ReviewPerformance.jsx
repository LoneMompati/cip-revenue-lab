import React from 'react';
import {AlertCircle,CheckCheck,Clock3,FileSearch,FolderOpen,ShieldCheck,Timer,RotateCcw} from 'lucide-react';
import {RECOVERY_SOURCES,REVIEW_LABELS} from './recovery-data.js';
import {AGED_REVIEW_FILTER,REVIEW_AGES,REVIEW_STAGES} from './reporting-scope.js';
import {reviewView} from './reporting-model.js';
import {AggregateBars,CohortTrend,DisclosureNote,PageLink,ReportMetric,ReportPanel,count,dateLabel,percentage} from './ReportComponents.jsx';

const signalLabels={vehicle:'Vehicle valuation references',warehouse:'Warehouse / release checks',im4:'Invoice / linked IM4–IM7 checks'};
const nextAction=stage=>stage==='needs_evidence'?'Verify source documents and extracted amounts':stage==='ownership_review'?'Resolve ownership before monetary reporting':'Allocate officer review capacity';

export default function ReviewPerformance({data,report,history,onChange,onNavigate}) {
  const s=data.summary,view=reviewView(data,report);
  const reviewTarget=data.metadata.targets.reviewPercent;
  const below=s.reviewCompletionPercent!==null&&s.reviewCompletionPercent<reviewTarget;
  const largest=view.largest;
  const cutoff=dateLabel(data.scope.asOf);
  const ageNote=s.pendingOver30===null||s.awaitingReview===null
    ? `Age breakdown withheld as of ${cutoff}.`
    : `${count(s.pendingOver30)} of ${count(s.awaitingReview)} pending reviews had waited over 30 days as of ${cutoff}.`;
  return <div className="operational-page review-page">
    <div className={`report-headline ${below?'danger':'neutral'}`} role="status"><AlertCircle size={21}/><div><strong>{s.reviewCompletionPercent===null?'Review progress is protected':below?'Review capacity needs attention':'Review completion is on target'}</strong><span>{count(s.reviewedCount)} of {count(s.candidates)} eligible declarations reviewed · Target {reviewTarget}% · Human decisions only</span></div><PageLink onClick={()=>onNavigate('executive-overview')}>Executive overview</PageLink></div>
    <div className="report-metrics review-metrics">
      <ReportMetric label="Review completion" value={percentage(s.reviewCompletionPercent)} note={`${count(s.reviewedCount)} completed officer decisions`} tone={below?'red':'teal'} icon={CheckCheck}/>
      <ReportMetric label="Pending reviews" value={count(s.awaitingReview)} note="Decision, evidence or ownership pending" tone="amber" icon={FolderOpen}/>
      <ReportMetric label="Pending over 30 days" value={count(s.pendingOver30)} note={ageNote} tone={s.pendingOver30>0?'red':'teal'} icon={Clock3}
        action={<PageLink onClick={()=>onChange({reviewAge:AGED_REVIEW_FILTER})}>Show reviews over 30 days</PageLink>}/>
      <ReportMetric label="Prioritisation time" value={s.prioritisationMinutes===null?'Unavailable':`${s.prioritisationMinutes} min`} note="Median daily allocation · whole monthly queue" icon={Timer}/>
    </div>
    <div className="report-group-controls"><div><strong>Review groups</strong><span>These filters apply to the backlog breakdown.</span></div><label>Pending age<select value={report.reviewAge} onChange={e=>onChange({reviewAge:e.target.value})}><option value="all">All pending ages</option><option>{AGED_REVIEW_FILTER}</option>{REVIEW_AGES.map(age=><option key={age}>{age}</option>)}</select></label><label>Review stage<select value={report.reviewStage} onChange={e=>onChange({reviewStage:e.target.value})}><option value="all">All pending stages</option>{REVIEW_STAGES.map(stage=><option key={stage} value={stage}>{REVIEW_LABELS[stage]}</option>)}</select></label>{view.filtered&&<button className="text-button" onClick={()=>onChange({reviewAge:'all',reviewStage:'all'})}><RotateCcw size={13}/>Clear group filters</button>}</div>
    <div className="report-two-column">
      <ReportPanel title="Pending reviews by age" note="Days since selection · select a bar to focus the groups"><AggregateBars rows={view.ages} label="Pending reviews by age" onSelect={value=>onChange({reviewAge:report.reviewAge===value?'all':value})} selected={report.reviewAge}/></ReportPanel>
      <ReportPanel title="Where reviews are blocked" note="Mutually exclusive pending stages · select to inspect"><AggregateBars rows={view.stages.map(row=>({...row,key:row.label,label:REVIEW_LABELS[row.label]}))} label="Pending review stages" selected={report.reviewStage} onSelect={value=>onChange({reviewStage:report.reviewStage===value?'all':value})}/></ReportPanel>
    </div>
    <ReportPanel title="Review groups and next action" note={`${count(view.count)} pending in these groups · primary stream keeps each declaration in one group`} className="report-group-panel" action={view.filtered?<span className="period-pill">Group filters applied</span>:null}>
      <div className="table-scroll"><table className="report-table"><caption className="sr-only">Pending reviews grouped by recovery stream, stage and age</caption><thead><tr><th scope="col">Recovery stream / check</th><th scope="col">Pending stage</th><th scope="col">Age</th><th scope="col" className="numeric">Pending</th><th scope="col">Next action</th></tr></thead><tbody>{view.groups.length?view.groups.map(row=><tr key={[row.source,row.stage,row.ageBand].join('|')}><td><button className="report-table-link" onClick={()=>onChange({source:row.source,reviewAge:row.ageBand,reviewStage:row.stage})}>{RECOVERY_SOURCES[row.source]}</button><small>{signalLabels[row.source]}</small></td><td><span className="status-badge review">{REVIEW_LABELS[row.stage]}</span></td><td>{row.ageBand}</td><td className="numeric">{count(row.count)}</td><td>{nextAction(row.stage)}</td></tr>):<tr><td colSpan="5" className="report-empty">No pending reviews match these group filters. Clear the filters or choose another follow-up date.</td></tr>}</tbody></table></div>
      <DisclosureNote/>
    </ReportPanel>
    <div className="report-two-column report-bottom-grid">
      <ReportPanel title="Review completion by month" note="Same follow-up age for every declaration cohort"><CohortTrend months={history} kind="reviews" period={report.period} followUpDays={report.followUpDays} onSelect={period=>onChange({period})}/></ReportPanel>
      <ReportPanel title="Operational follow-up" note="Evidence checks and clearance safeguard">
        <div className="report-recommendation"><FileSearch size={18}/><div><strong>{largest?`${RECOVERY_SOURCES[largest.source]} · ${count(largest.count)} pending`:view.count===null?'Group details are protected':'No pending group in this selection'}</strong><p>{largest?`${nextAction(largest.stage)}. This is the largest visible group (${largest.ageBand}); priority still requires an officer decision.`:view.count===null?'Use the protected aggregate totals to plan capacity. Small groups cannot be opened from this dashboard.':'No capacity exception is shown for the selected age and stage.'}</p></div></div>
        <dl className="report-facts"><div><dt>Invoices requiring verification</dt><dd>{count(data.quality.uncertainInvoices)}</dd></div><div><dt>90th percentile clearance</dt><dd>{s.clearanceP90Minutes===null?'Not yet estimable':`${s.clearanceP90Minutes.toLocaleString('en-GB')} min`}</dd></div><div><dt>Entries still awaiting release</dt><dd>{count(s.openClearanceCount)}</dd></div></dl>
        <p className="report-note"><ShieldCheck size={13}/>{s.clearanceP90Minutes===null?'Open entries are included as censored observations. Too few releases support a 90th percentile at this cutoff.':'Clearance includes released and open eligible entries using censored analysis.'}</p>
        <PageLink onClick={()=>onNavigate('collections-analysis')}>Follow assessed debt in Collections</PageLink>
      </ReportPanel>
    </div>
  </div>;
}
