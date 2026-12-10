import React,{useEffect,useMemo,useState} from 'react';
import ReviewPerformance from './ReviewPerformance';
import CollectionsAnalysis from './CollectionsAnalysis';
import useReportingScope from './useReportingScope';
import {REPORT_PAGES,FOLLOW_UP_OPTIONS,reportScope} from './reporting-scope';
import {courseworkPageData,comparableCohorts} from './coursework-calculations';
import {operationalCsv} from './reporting-model';
import {dateLabel} from './ReportComponents';
import PerformanceGauge from './PerformanceGauge';
import MonthlyTrends from './MonthlyTrends';
import {compareMonths,trendValue} from './monthly-trends';
import {summaryCsv} from './summary-csv';
import {executivePerformance} from './performance';
import {ArrowRight,ArrowUpRight,AlertCircle,CheckCheck,ChevronDown,ChevronRight,Download,FileSearch,FolderOpen,Layers3,Menu,Search,ShieldCheck,Wallet,Banknote,CalendarDays,Filter,RotateCw,LockKeyhole,Target,Info,ClipboardCheck,ChartNoAxesCombined,Clock3,RotateCcw} from 'lucide-react';
import {createRecoveryProvider,RECOVERY_SOURCES,REVIEW_LABELS,PERIOD_OPTIONS,money,monthName} from './recovery-data';

const mode=document.querySelector('meta[name="cip-recovery-mode"]')?.content||'demo';
const provider=createRecoveryProvider({mode});
const metricText=(metric,currency=false)=>metric.status==='available'?(currency?money(metric.value):metric.value.toLocaleString('en-GB')):metric.status==='suppressed'?'Withheld':metric.status==='not_verified'?'Not verified':'Unavailable';

function ExecutiveHeadline({performance,reviewWithheld,noCandidates,data}){
  const {recovery,review,critical,belowTarget}=performance;
  const months=data.history?.months??[];
  const period=data.scope.period;
  const priorMonth=months[months.findIndex(month=>month.period===period)-1];
  const changes=[];
  for(const [label,kind,metric] of [['Cash recovery','cash',recovery],['Case reviews','reviews',review]]){
    const comparison=compareMonths(months,kind,'rates',period);
    if(comparison.delta===null||metric.actual===null)continue;
    const prior=trendValue(priorMonth,kind);
    const change=metric.actual===prior?`stayed at ${prior}%`:`${metric.actual>prior?'rose':'fell'} from ${prior}% to ${metric.actual}%`;
    changes.push(`${label} ${change}.`);
  }
  const onTrack=recovery.status==='on_track'&&review.status==='on_track';
  let title='Performance assessment incomplete';
  let badge='Check measures';
  if(noCandidates){
    title='No recovery candidates in this selection';
    badge='No cases';
  }else if(critical){
    title='Critical underperformance';
    badge='Immediate action required';
  }else if(belowTarget){
    title='Performance below target';
    badge='Needs attention';
  }else if(onTrack){
    title='Recovery and review targets achieved';
    badge='On target';
  }
  const appearance=noCandidates?'all-clear':critical?'executive-critical':onTrack?'executive-on-track':'';
  const measures=[
    {label:'Cash recovery',metric:recovery,unavailable:'Unavailable'},
    {label:'Case reviews',metric:review,unavailable:reviewWithheld?'Withheld':'Unavailable'},
  ];
  return (
    <div className={`attention-banner recovery-attention executive-headline ${appearance}`} role="status">
      <div className="attention-icon">{onTrack?<ShieldCheck size={23}/>:<AlertCircle size={23}/>}</div>
      <div>
        <strong>{title}</strong>
        {!noCandidates&&<div className="executive-benchmarks">
          {measures.map(({label,metric,unavailable})=>(
            <span key={label}>
              {label} <b>{metric.actual===null?unavailable:`${metric.actual}%`}</b>
              {metric.target===null?' · Target not set':` · Target ${metric.target}%`}
            </span>
          ))}
        </div>}
        {!noCandidates&&changes.length>0&&<p className="executive-month-change">Since {monthName(priorMonth.period)} · {changes.join(' ')}</p>}
      </div>
      {(!changes.length||noCandidates)&&<span className={`executive-health-badge ${critical?'critical':onTrack?'healthy':'attention'}`}>{badge}</span>}
    </div>
  );
}

export default function RecoveryApp(){
  const [report,updateReport]=useReportingScope();
  const {page,period,source}=report;
  const followUpDays=mode==='live'?0:report.followUpDays;
  const scope=useMemo(()=>reportScope({...report,followUpDays}),[period,source,followUpDays]);
  const pageMeta=REPORT_PAGES[page];
  const isExecutive=page==='executive-overview';
  const [scenarioPercent,setScenarioPercent]=useState(10);
  const [dataDetails,setDataDetails]=useState(false);
  // On GitHub Pages the three roles read the same cohort. The URL keeps the
  // month, stream and cutoff as users move between pages. No live API is used.
  const pageData=useMemo(()=>mode==='demo'?courseworkPageData(scope):null,[scope]);
  const history=useMemo(()=>mode==='demo'?comparableCohorts({source,followUpDays}):[],[source,followUpDays]);
  const [refresh,setRefresh]=useState(0);
  const [state,setState]=useState({status:'loading',data:null});
  const [mobile,setMobile]=useState(false);
  const [definitions,setDefinitions]=useState(false);
  const [toast,setToast]=useState('');
  useEffect(()=>{const controller=new AbortController();let cancelled=false;setState({status:'loading',data:null});provider.load(mode==='demo'?{period,source,followUpDays}:{period,source},{signal:controller.signal}).then(data=>{if(!cancelled)setState({status:'ready',data})}).catch(error=>{if(!cancelled&&error.name!=='AbortError')setState({status:'error',error,data:null})});return()=>{cancelled=true;controller.abort()}},[period,source,followUpDays,refresh]);
  useEffect(()=>{if(!toast)return;const id=setTimeout(()=>setToast(''),3500);return()=>clearTimeout(id)},[toast]);
  useEffect(()=>{if(!mobile)return;document.querySelector('.sidebar .nav-item')?.focus();const close=e=>{if(e.key==='Escape'){setMobile(false);document.querySelector('.mobile-toggle')?.focus()}};document.addEventListener('keydown',close);return()=>document.removeEventListener('keydown',close)},[mobile]);
  useEffect(()=>{document.title=`CIP · ${pageMeta.label}`},[pageMeta.label]);
  const ready=state.status==='ready'&&state.data.scope.period===period&&state.data.scope.source===source&&(mode==='live'||state.data.scope.asOf===scope.asOf);
  const d=ready?state.data:null;
  const performance=executivePerformance(d);
  const evidenceNeeded=d?.stages.find(s=>s.state==='needs_evidence')?.count??'Withheld';
  function selectSource(value){updateReport({source:value});setMobile(false)}
  function navigate(page,patch={}){updateReport({page,...patch});setMobile(false);window.scrollTo({top:0,behavior:'instant'});requestAnimationFrame(()=>document.getElementById('main-content')?.focus({preventScroll:true}))}
  function exportSummary(){
    const csv=isExecutive?summaryCsv(d):operationalCsv(pageData,report,{scenarioPercent});
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    const a=document.createElement('a');a.href=url;a.download=`CIP-${page}-${period}-${source}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setToast('Summary exported · aggregate figures only');
  }
  const cards=d?[
    {key:'potential',label:'Potential recovery',note:'Estimated opportunity · BWP',icon:FileSearch,tone:'teal',currency:true},
    {key:'collected',label:'Cash recovered',note:d.summary.collected.status==='available'?`${performance.recovery.actual}% of potential`:'Verified receipts and refunds not connected',icon:Banknote,tone:'green',currency:true},
    {key:'assessedUnpaid',label:'Assessed and unpaid',note:d.summary.assessedUnpaid.status==='available'?'Outstanding assessed debt':'Assessment and recovery linkage pending',icon:Wallet,tone:'red',currency:true},
    {key:'candidates',label:'Recovery candidates',note:'Unique declarations',icon:FolderOpen,tone:'teal'},
    {key:'awaitingReview',label:'Awaiting review',note:'Decision or evidence pending',icon:Search,tone:'amber'},
    {key:'validatedPotential',label:'Validated potential',note:'Included in potential · BWP',icon:CheckCheck,tone:'teal',currency:true},
  ]:[];
  return <div className={`app-shell recovery-app executive-app ${isExecutive?'':'cip-operational-app'}`}>
    <a className="skip-link" href="#main-content" onClick={e=>{e.preventDefault();document.getElementById('main-content').focus()}}>Skip to dashboard content</a>
    {mobile&&<button className="nav-scrim" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}
    <aside className={`sidebar ${mobile?'is-open':''}`}>
      <a className="brand" href="#executive-overview" onClick={e=>{e.preventDefault();navigate('executive-overview')}} aria-label="Customs Intelligence Platform overview"><img src={`${import.meta.env.BASE_URL}cip-logo.svg`} alt="CIP — Customs Intelligence Platform"/></a>
      <div className="brand-description">CUSTOMS INTELLIGENCE<br/>PLATFORM</div><div className="nav-label">REVENUE INTELLIGENCE</div>
      <nav aria-label="CIP dashboards">{Object.entries(REPORT_PAGES).map(([key,meta])=>{const Icon=key==='executive-overview'?Layers3:key==='review-performance'?ClipboardCheck:ChartNoAxesCombined;return <button className={`nav-item ${page===key?'active':''}`} key={key} aria-current={page===key?'page':undefined} onClick={()=>navigate(key)}><Icon size={17}/><span>{meta.label}</span>{page===key&&<i className="nav-dot"/>}</button>})}{mode==='demo' && <a className="nav-item recovery-lab-link" href="https://lonemompati.github.io/cip-revenue-lab/" target="_blank" rel="noreferrer"><FileSearch size={17}/><span>Declaration recovery lab</span><ArrowUpRight size={14}/></a>}<div className="executive-nav-group">RECOVERY STREAMS</div>{Object.entries(RECOVERY_SOURCES).map(([key,label])=><button className={`nav-item stream-nav-item ${source===key?'active':''}`} key={key} aria-pressed={source===key} onClick={()=>selectSource(key)}><ChevronRight size={14}/><span>{label}</span></button>)}</nav>
      <div className="sidebar-bottom"><div className="sidebar-insight"><ShieldCheck size={19}/><p>One clear picture.<br/><strong>Executive decisions.</strong></p><span>Aggregate recovery figures.<br/>Review progress. Verified outcomes.</span></div><div className="workspace-user"><span className="avatar"><ShieldCheck size={15}/></span><div><strong>{pageMeta.audience} dashboard</strong><span>Revenue intelligence</span></div></div></div>
    </aside>
    <div className="workspace"><header className="topbar"><div className="breadcrumb"><button className="icon-button mobile-toggle" aria-label="Open navigation" onClick={()=>setMobile(true)}><Menu size={20}/></button><span>{pageMeta.audience}</span><ChevronRight size={13}/><strong>{pageMeta.label}</strong></div><div className="topbar-right"><span className={`demo-indicator ${mode==='live'?'live-mode':''}`}><span/>Shared recovery reporting</span></div></header>
      <main id="main-content" tabIndex="-1">
        <div className="executive-toolbar"><div className="page-heading"><div><p className="eyebrow">{pageMeta.audience.toUpperCase()} VIEW</p><h1>{pageMeta.title}</h1></div>{isExecutive && mode==='demo' && <a className="secondary-button recovery-lab-link" href="https://lonemompati.github.io/cip-revenue-lab/#executive">Open live register overview · BWP <ArrowUpRight size={15}/></a>}</div>
        <div className="filter-row"><div className="filters"><label className="select-control"><CalendarDays size={16}/><span className="sr-only">Declaration month</span><select value={period} onChange={e=>updateReport({period:e.target.value})}>{PERIOD_OPTIONS.map(p=><option key={p} value={p}>{monthName(p)}</option>)}</select><ChevronDown size={13}/></label><label className="select-control"><Filter size={16}/><span className="sr-only">Recovery stream</span><select value={source} onChange={e=>selectSource(e.target.value)}>{Object.entries(RECOVERY_SOURCES).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select><ChevronDown size={13}/></label><label className="select-control follow-up-control"><Clock3 size={15}/><span className="sr-only">Reporting follow-up</span><select value={followUpDays} disabled={mode==='live'} onChange={e=>updateReport({followUpDays:Number(e.target.value)})}>{FOLLOW_UP_OPTIONS.map(days=><option key={days} value={days}>{days===0?'Month-end':`Month-end + ${days} days`}</option>)}</select><ChevronDown size={13}/></label></div><span className="snapshot-label">Declarations submitted in this month</span></div><button className="secondary-button export-button" onClick={exportSummary} disabled={!ready||!isExecutive&&mode!=='demo'}><Download size={16}/> Export summary</button></div>
        <div className="report-context"><span><CalendarDays size={13}/> Cohort: {monthName(period)} · As of {dateLabel(scope.asOf)}{followUpDays>0?` · ${followUpDays}-day follow-up`:''}</span><div><button className="text-button" onClick={()=>setDataDetails(v=>!v)} aria-expanded={dataDetails}><Info size={13}/>Data status</button><button className="text-button" onClick={()=>updateReport({source:'all',followUpDays:0,reviewAge:'all',reviewStage:'all',debtAge:'all'})}><RotateCcw size={13}/>Reset filters</button></div></div>
        {dataDetails&&<section className="panel data-status-panel"><h2>Data status and reporting rules</h2><p>Reporting cutoff: {dateLabel(scope.asOf)} UTC. Each month uses its own declaration cohort; monthly comparisons use the same follow-up interval. Potential remains frozen at selection.</p>{mode==='demo'?<p>{pageData.quality.excludedDeclarations} incoming declarations excluded from this month's recovery population; {pageData.quality.missingInvoiceLinks} have no invoice link. Records with uncertain extraction require officer verification. Cash is reconciled to allocated receipt and refund events.</p>:<p>The executive dashboard uses its authenticated aggregate source. Operational reporting is unavailable until its source is connected.</p>}<p>Values marked Withheld and revealing complements remain protected across filters and exports. Page navigation does not grant case access.</p></section>}
        {!isExecutive&&(mode==='demo'?page==='review-performance'?<ReviewPerformance data={pageData} report={report} history={history.filter(row=>row.period<=period)} onChange={updateReport} onNavigate={navigate}/>:<CollectionsAnalysis data={pageData} report={report} onChange={updateReport} onNavigate={navigate} scenarioPercent={scenarioPercent} onScenarioChange={setScenarioPercent}/>:<section className="panel recovery-error" role="alert"><AlertCircle size={24}/><h2>Operational reporting is not connected</h2><p>This page needs an authorised aggregate source. No local figures are displayed in live mode.</p></section>)}
        {isExecutive&&(!ready&&state.status!=='error')&&<div className="recovery-loading" role="status"><RotateCw size={20}/><span>Loading executive recovery totals…</span></div>}
        {isExecutive&&state.status==='error'&&<section className="recovery-error panel" role="alert"><AlertCircle size={28}/><h2>Recovery totals are unavailable</h2><p>{state.error.message}</p><div>{mode==='live'&&state.error.code==='authentication_required'&&<a className="primary-button" href="/login?next=%2Frecovery-overview">Sign in to CIP <ArrowRight size={15}/></a>}<button className="secondary-button" onClick={()=>setRefresh(n=>n+1)}><RotateCw size={15}/>Try again</button></div><span>No figures are displayed until the source is available.</span></section>}
        {isExecutive&&ready&&<>
          <ExecutiveHeadline data={d} performance={performance} reviewWithheld={d.performance.status==='suppressed'} noCandidates={d.summary.candidates.value===0}/>
          <div className="metric-grid executive-metrics">{cards.map(card=>{const metric=d.summary[card.key];return <section key={card.key} className={`metric-card tone-${card.tone} ${metric.value===null?'unlinked-metric':''}`} aria-label={card.label}><div className="metric-top"><span>{card.label}</span><span className="metric-icon"><card.icon size={18}/></span></div><strong className={`metric-value ${card.currency?'is-money':''}`}>{metricText(metric,card.currency)}</strong><div className="metric-bottom"><span>{metric.status==='suppressed'?'Small-group protection':metric.status==='unavailable'?'Ownership checks must be resolved':card.note}</span>{metric.value===null&&<LockKeyhole size={13}/>}</div></section>})}</div>
          <div className="performance-gauge-grid"><PerformanceGauge kind="recovery" metric={performance.recovery} total={d.summary.potential.value}/><PerformanceGauge kind="review" metric={performance.review}/></div>
          <div className="executive-page-links"><button className="secondary-button" onClick={()=>navigate('review-performance')}><ClipboardCheck size={15}/>View review performance<ArrowRight size={14}/></button><button className="secondary-button" onClick={()=>navigate('collections-analysis')}><ChartNoAxesCombined size={15}/>Analyse collections<ArrowRight size={14}/></button></div>
          <MonthlyTrends data={d}/>

          <section className="panel stream-summary-panel"><div className="panel-heading"><div><h2>Potential by recovery stream</h2><p>Aggregate estimated opportunity · BWP</p></div><span className="period-pill">Current selection</span></div><div className="recovery-streams">{d.streams.map(stream=>{const max=Math.max(1,...d.streams.map(s=>s.potential||0));return <button className="recovery-stream" key={stream.source} onClick={()=>selectSource(stream.source)} aria-label={`View ${stream.label} summary`}><div><span>{stream.label}<small>{stream.count} declarations</small></span><strong>{stream.potential===null?'Unavailable':money(stream.potential)}</strong></div><span className="recovery-track"><i style={{width:`${stream.potential===null?0:stream.potential/max*100}%`}}/></span></button>})}</div><p className="panel-footnote">Officer-validated potential is part of the headline estimate, not an additional amount.</p></section>
          <section className="panel executive-attention"><div className="panel-heading"><div><h2>What needs executive attention</h2><p>The exceptions that affect progress and confidence in the figures</p></div></div><div className="executive-attention-grid"><div><span className="executive-action-icon amber"><FileSearch size={19}/></span><span className="executive-action-label">Review backlog</span><strong>{metricText(d.summary.awaitingReview)}</strong><p>Declarations still requiring an officer decision.</p><button className="text-button" onClick={()=>navigate('review-performance',{reviewAge:'all',reviewStage:'all'})}>View backlog <ArrowRight size={13}/></button></div><div><span className="executive-action-icon amber"><Search size={19}/></span><span className="executive-action-label">Evidence follow-up</span><strong>{evidenceNeeded}</strong><p>Declarations classified as needing further evidence.</p><button className="text-button" onClick={()=>navigate('review-performance',{reviewAge:'all',reviewStage:'needs_evidence'})}>Inspect evidence stage <ArrowRight size={13}/></button></div><div><span className="executive-action-icon danger"><Wallet size={19}/></span><span className="executive-action-label">Outstanding assessments</span><strong className="executive-debt">{metricText(d.summary.assessedUnpaid,true)}</strong><p>{d.summary.assessedUnpaid.status==='available'?'Unpaid assessed revenue requiring collection follow-up.':'Assessments and receipts must be linked before debt can be reported.'}</p><button className="text-button" onClick={()=>navigate('collections-analysis')}>View assessed debt <ArrowRight size={13}/></button></div></div>{d.ownershipConflicts>0&&<p className="drawer-note">{d.ownershipConflicts} declaration ownership conflicts are blocking monetary totals.</p>}</section>
          <div className="executive-footnote"><Info size={14}/><span>Potential is an estimate. Officer validation is not an assessment or cash receipt.</span><button className="text-button" onClick={()=>setDefinitions(v=>!v)} aria-expanded={definitions}>Definitions <ChevronDown size={13}/></button></div>
          {definitions&&<section className="panel executive-definitions"><h2>Metric definitions</h2><dl><dt>Recovery candidates</dt><dd>Unique declarations in the selected month and recovery stream. No company, person or declaration details are returned to this dashboard.</dd><dt>Review completion</dt><dd>Explicit officer decisions, including no-adjustment decisions, divided by candidates. Automated confirmations are not counted as officer review.</dd><dt>Performance status</dt><dd>Cash recovery is receipts divided by estimated potential; case review is completed decisions divided by candidates. Each gauge marks its target. Critical means less than half the target rate; amber means below target; green means the target is met. An unset target is not rated.</dd><dt>Recovery shortfall / unpaid debt</dt><dd>The recovery shortfall is the gap to the target share of estimated potential. It is not assessed debt. Outstanding assessments show formally assessed revenue still unpaid. Unavailable values remain distinct from genuine zero.</dd><dt>Monthly trends</dt><dd>Each point uses that month’s declaration cohort. Cash recovery rates divide collected cash by potential; review rates divide completed decisions by case count. Month-on-month badges compare consecutive reporting months. Totals show amounts and counts, while rates account for changing populations.</dd><dt>Reporting period</dt><dd>The month selects declarations by submission date. Collection figures reflect receipts allocated to the selected recovery population.</dd></dl></section>}
          <footer className="page-footer"><span>Customs Intelligence Platform · Executive reporting</span><span><ShieldCheck size={12}/> Executive summary only</span></footer>
        </>}
        {!isExecutive&&<footer className="page-footer"><span>Customs Intelligence Platform · {pageMeta.label}</span><span><ShieldCheck size={12}/> Aggregate reporting only</span></footer>}
      </main>
    </div>
    {toast&&<div className="toast" role="status"><CheckCheck size={17}/>{toast}</div>}
  </div>;
}
