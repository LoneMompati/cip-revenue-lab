import React from 'react';
import {AlertCircle,Banknote,FileCheck2,Wallet,Undo2,Target,ShieldCheck,RotateCcw,SlidersHorizontal} from 'lucide-react';
import {RECOVERY_SOURCES,money} from './recovery-data.js';
import {DEBT_AGES} from './reporting-scope.js';
import {collectionsView} from './reporting-model.js';
import {recoveryScenario} from './coursework-calculations.js';
import {AggregateBars,DisclosureNote,PageLink,ReportMetric,ReportPanel,count,amount,percentage} from './ReportComponents.jsx';

export default function CollectionsAnalysis({data,report,onChange,onNavigate,scenarioPercent,onScenarioChange}) {
  const s=data.summary,view=collectionsView(data,report),scenario=recoveryScenario(s,scenarioPercent);
  const target=data.metadata.targets.recoveryPercent;
  const below=s.recoveryPercent!==null&&s.recoveryPercent<target;
  const largest=view.largest;
  const changePercent=e=>{const value=Number(e.target.value);if(Number.isFinite(value))onScenarioChange(Math.min(100,Math.max(0,value)))};
  const share=value=>value===null||view.amount===null||view.amount<=0?'Share unavailable':`${Math.round(value/view.amount*1000)/10}% of selected debt`;
  return <div className="operational-page collections-page">
    <div className={`report-headline ${below?'danger':'neutral'}`} role="status"><AlertCircle size={21}/><div><strong>{s.recoveryPercent===null?'Recovery rate is unavailable':below?'Cash recovery is below target':'Cash recovery is on target'}</strong><span>{percentage(s.recoveryPercent)} of {money(s.potential)} frozen potential recovered · Target {target}% · Net receipts after refunds</span></div><PageLink onClick={()=>onNavigate('review-performance')}>View review progress</PageLink></div>
    <div className="report-metrics collections-metrics">
      <ReportMetric label="Current assessments" value={amount(s.assessed)} note="Effective assessment versions at cutoff" icon={FileCheck2}/>
      <ReportMetric label="Gross receipts" value={amount(s.grossReceipts)} note="Posted and allocated to this cohort" tone="green" icon={Banknote}/>
      <ReportMetric label="Refunds / reversals" value={amount(s.refunds)} note="Deducted from gross receipts" tone="amber" icon={Undo2}/>
      <ReportMetric label="Net cash recovered" value={amount(s.collected)} note={`${percentage(s.recoveryPercent)} of frozen recovery potential`} tone="green" icon={Banknote}/>
      <ReportMetric label="Assessed and unpaid" value={amount(s.assessedUnpaid)} note="Positive assessment balances still due" tone="red" icon={Wallet}/>
      <ReportMetric label="Scenario-eligible debt" value={amount(s.collectible)} note="Excludes open disputes and stays" tone="amber" icon={Target}/>
    </div>
    <div className="collections-exceptions"><span>Disputed debt <strong>{amount(s.disputed)}</strong></span><span>Collection stays <strong>{amount(s.stayed)}</strong></span><span>Credits / overpayments <strong>{amount(s.credits)}</strong></span><span className="exceptions-note">Disputes and stays can overlap; both are excluded once.</span></div>
    <div className="report-group-controls"><div><strong>Debt groups</strong><span>Due-date age filters the breakdowns; cohort totals and scenario stay in scope.</span></div><label>Debt age<select value={report.debtAge} onChange={e=>onChange({debtAge:e.target.value})}><option value="all">All due-date ages</option>{DEBT_AGES.map(age=><option key={age}>{age}</option>)}</select></label>{view.filtered&&<button className="text-button" onClick={()=>onChange({debtAge:'all'})}><RotateCcw size={13}/>Clear debt filter</button>}</div>
    <div className="report-two-column">
      <ReportPanel title="Unpaid debt by due-date age" note="BWP · age begins at payment due date, not review selection"><AggregateBars rows={view.ages} field="amount" format={amount} tone="red" label="Unpaid assessed debt by due-date age" selected={report.debtAge} onSelect={value=>onChange({debtAge:report.debtAge===value?'all':value})}/></ReportPanel>
      <ReportPanel title="Where unpaid debt is concentrated" note="BWP · select a recovery stream to update all pages"><AggregateBars rows={view.streams.map(row=>({key:row.source,label:row.label,amount:row.amount}))} field="amount" format={amount} tone="red" label="Unpaid assessed debt by recovery stream" selected={report.source} onSelect={source=>onChange({source:report.source===source?'all':source})}/><div className="debt-share-list">{view.streams.map(row=><span key={row.source}>{row.label}<strong>{share(row.amount)}</strong></span>)}</div></ReportPanel>
    </div>
    <div className="report-two-column collections-lower-grid">
      <ReportPanel title="What-if recovery" note="Collect a share of scenario-eligible assessed debt" className="scenario-panel" action={<SlidersHorizontal size={17}/> }>
        <div className="scenario-control"><label htmlFor="recovery-scenario">Collect share of eligible debt</label><div><input id="recovery-scenario" type="range" min="0" max="100" step="1" value={scenarioPercent} onChange={changePercent}/><label className="scenario-number"><span className="sr-only">Recovery scenario percentage</span><input type="number" aria-label="Recovery scenario percentage" min="0" max="100" step="1" value={scenarioPercent} onChange={changePercent}/><span>%</span></label></div><div className="scenario-range-labels"><span>0% · no additional collection</span><span>100%</span></div></div>
        <div className="scenario-comparison" aria-live="polite">
          <p className="scenario-gain"><span>{scenarioPercent}% of {amount(s.collectible)} eligible debt across all debt ages</span><strong>≈ {amount(scenario.additionalCash)} extra cash</strong></p>
          <table aria-label="Recorded and projected recovery">
            <thead><tr><th scope="col">Measure</th><th scope="col">Recorded</th><th scope="col">{scenarioPercent}% scenario</th></tr></thead>
            <tbody>
              <tr><th scope="row">Net cash</th><td>{amount(s.collected)}</td><td>{amount(scenario.scenarioNetCash)}</td></tr>
              <tr><th scope="row">Recovery rate</th><td>{percentage(s.recoveryPercent)}</td><td>{percentage(scenario.scenarioRecoveryPercent)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="report-note"><ShieldCheck size={13}/> The model applies to the full month and stream selection, including eligible debt still within its payment term. It excludes disputed and stayed balances and assumes no further refunds.</p>
      </ReportPanel>
      <ReportPanel title="Debt groups and collection follow-up" note={`${amount(view.amount)} unpaid in these groups · counts are assessments`} className="report-group-panel">
        <div className="table-scroll"><table className="report-table"><caption className="sr-only">Outstanding assessments grouped by recovery stream and due-date age</caption><thead><tr><th scope="col">Stream / due-date age</th><th scope="col" className="numeric">Assessments</th><th scope="col" className="numeric">Unpaid · BWP</th></tr></thead><tbody>{view.groups.length?view.groups.map(row=><tr key={[row.source,row.ageBand].join('|')}><td><button className="report-table-link" onClick={()=>onChange({source:row.source,debtAge:row.ageBand})}>{RECOVERY_SOURCES[row.source]}</button><small>{row.ageBand}</small></td><td className="numeric">{count(row.count)}</td><td className="numeric debt-value">{amount(row.amount)}</td></tr>):<tr><td colSpan="3" className="report-empty">No unpaid assessments match this due-date age.</td></tr>}</tbody></table></div>
        <p className="report-follow-up">{largest?`${RECOVERY_SOURCES[largest.source]} has the largest visible overdue group (${amount(largest.amount)}). Confirm dispute and stay status in the authorised case system before collection.`:view.amount===null?'Group amounts are protected. Follow up using the aggregate balance and authorised case system.':'No visible overdue debt group matches this selection.'}</p><DisclosureNote/>
      </ReportPanel>
    </div>
    <ReportPanel title="Reconcile the financial position" note="Potential is an estimate; assessment is liability; net cash is money received after refunds" className="reconciliation-panel">
      <div className="reconciliation-equation"><span>Gross receipts<strong>{money(s.grossReceipts,false)}</strong></span><b aria-hidden="true">−</b><span>Refunds / reversals<strong>{money(s.refunds,false)}</strong></span><b aria-hidden="true">=</b><span className="net">Net cash<strong>{money(s.collected,false)}</strong></span></div>
      <p className="report-note">Current assessments ({money(s.assessed,false)}) − net cash ({money(s.collected,false)}) = unpaid balances ({money(s.assessedUnpaid,false)}) − credits ({money(s.credits,false)}). Revisions replace earlier assessment versions; potential remains {money(s.potential,false)}.</p>
    </ReportPanel>
  </div>;
}
