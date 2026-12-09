import React,{useState} from 'react';
import {TrendingUp,TrendingDown,Minus,CalendarDays} from 'lucide-react';
import {money,monthName,RECOVERY_SOURCES} from './recovery-data';
import {trendValue,compareMonths,chartMaximum} from './monthly-trends';

const shortMonth=period=>monthName(period).split(' ')[0].slice(0,3);
const number=value=>value===null?'Unavailable':value.toLocaleString('en-GB');
const format=(value,kind,view)=>value===null?'Unavailable':view==='rates'?`${value}%`:kind==='cash'?money(value):number(value);
const chartW=360,chartH=144,left=42,right=18,top=12,bottom=26;

function TrendChart({months,kind,view,selectedPeriod,activePeriod,onSelect,onHover,onFocus,maximum}){
  const latest=months.at(-1),active=months.find(row=>row.period===activePeriod)||latest;
  const comparison=compareMonths(months,kind,view,active.period);
  const Icon=comparison.direction==='improving'?TrendingUp:comparison.direction==='declining'?TrendingDown:Minus;
  const values=months.map(row=>trendValue(row,kind,view));
  const max=maximum??chartMaximum(values,view);
  const dateIndex=row=>Number(row.period.slice(0,4))*12+Number(row.period.slice(5,7));
  const first=dateIndex(months[0]),last=dateIndex(latest);
  const x=row=>last===first?chartW/2:left+(dateIndex(row)-first)/(last-first)*(chartW-left-right);
  const y=value=>top+(1-value/max)*(chartH-top-bottom);
  const points=months.map((row,i)=>({...row,value:values[i],x:x(row),y:values[i]===null?null:y(values[i])}));
  // Start a new segment across missing observations or missing calendar months.
  let previous=null;
  const path=points.map(point=>{if(point.value===null){previous=null;return ''}const continuous=previous&&dateIndex(point)-dateIndex(previous)===1;const part=`${continuous?'L':'M'}${point.x},${point.y}`;previous=point;return part}).join(' ');
  const delta=comparison.delta;
  const direction=comparison.direction==='unknown'?'Comparison unavailable':comparison.direction==='improving'?'Improving':comparison.direction==='declining'?'Declining':'Unchanged';
  const change=delta===null?'Comparison unavailable':view==='rates'?`${Math.abs(delta)} pp ${delta>0?'up':delta<0?'down':'change'}`:comparison.percentChange===null?(delta>0?'Up from zero':'No change'):`${Math.abs(comparison.percentChange)}% ${delta>0?'up':delta<0?'down':'change'}`;
  const detail=kind==='cash'?`${money(active.collected)} · ${format(trendValue(active,kind),'cash','rates')} of potential`:`${number(active.reviewedCount)} / ${number(active.candidates)} reviewed · ${format(trendValue(active,kind),kind,'rates')}`;
  return <article className={`monthly-trend monthly-trend-${kind}`} aria-label={`${kind==='cash'?'Cash recovery':'Case review'} monthly trend`}>
    <div className="trend-title"><h3>{kind==='cash'?'Cash recovery':'Case reviews'}</h3><span className={`trend-direction ${comparison.direction}`}><Icon size={14}/>{direction}</span></div>
    <div className="trend-current">
      <strong>{format(trendValue(active,kind,view),kind,view)}</strong>
      {delta!==null&&<span className={`trend-change ${comparison.direction}`}>{change} vs {shortMonth(comparison.previous)}</span>}
    </div>
    <p className="trend-unit">{view==='rates'?(kind==='cash'?'Cash as % of recovery potential':'Reviewed as % of recovery cases'):(kind==='cash'?'Cash recovered · BWP':'Completed case reviews')}</p>
    <div className="monthly-chart"><svg viewBox={`0 0 ${chartW} ${chartH}`} role="img" aria-label={`${kind==='cash'?'Cash recovery':'Case reviews'} from ${monthName(months[0].period)} to ${monthName(latest.period)}.`}>
      {[0,1,2,3,4].map(tick=>{const value=max*tick/4;return <g key={tick}><line className="trend-gridline" x1={left} y1={y(value)} x2={chartW-right} y2={y(value)}/><text className="trend-axis" x={left-10} y={y(value)+4} textAnchor="end">{view==='rates'?`${Math.round(value*10)/10}%`:kind==='cash'?`${Math.round(value/1e6*10)/10}M`:Math.round(value*10)/10}</text></g>})}
      {active&&<line className="trend-active-guide" x1={x(active)} x2={x(active)} y1={top} y2={chartH-bottom}/>}
      <path className="trend-line" d={path}/>
      {points.filter(point=>point.value!==null).map(point=><circle key={point.period} className={`trend-dot ${point.period===active.period?'active':''}`} cx={point.x} cy={point.y} r={point.period===active.period?5:3.5}/>)}
      {points.map(point=><text key={point.period} className={`trend-axis trend-month ${point.period===active.period?'active':''}`} x={point.x} y={chartH-12} textAnchor="middle">{shortMonth(point.period)}</text>)}
    </svg>{points.filter(point=>point.value!==null).map(point=><button type="button" className="trend-point-button" key={point.period} style={{left:`${point.x/chartW*100}%`,top:`${point.y/chartH*100}%`}} aria-label={`Inspect ${kind==='cash'?'cash recovery':'case reviews'} for ${monthName(point.period)}: ${format(point.value,kind,view)}`} aria-pressed={point.period===selectedPeriod}
      onMouseEnter={()=>onHover(point.period)} onMouseLeave={()=>onHover(null)}
      onFocus={()=>onFocus(point.period)} onBlur={()=>onFocus(null)}
      onClick={()=>onSelect(point.period)}/>)}</div>
    <div className="trend-detail" aria-live="polite"><span>{active.period===selectedPeriod?'':'Preview · '}{monthName(active.period)}</span><strong>{detail}</strong></div>
  </article>;
}

export default function MonthlyTrends({data}){
  const [view,setView]=useState('rates');
  const [pinnedPeriod,setPinnedPeriod]=useState(null);
  const [hoveredPeriod,setHoveredPeriod]=useState(null);
  const [focusedPeriod,setFocusedPeriod]=useState(null);
  const months=data.history?.months||[];
  if(!months.length)return <section className="panel monthly-trends"><h2>Monthly performance</h2><p className="monthly-history-unavailable">Monthly history is not available for this selection.</p></section>;
  const selected=months.find(row=>row.period===pinnedPeriod)?.period??months.at(-1).period;
  const previewPeriod=hoveredPeriod??focusedPeriod;
  const active=months.some(row=>row.period===previewPeriod)?previewPeriod:selected;
  function pinPeriod(period){
    setPinnedPeriod(period);
    setHoveredPeriod(null);
    setFocusedPeriod(null);
  }
  const maximum=view==='rates'?chartMaximum(months.flatMap(row=>[trendValue(row,'cash'),trendValue(row,'reviews')])):null;
  return (
    <section className="panel monthly-trends" aria-label="Monthly performance trends">
      <div className="monthly-trend-heading">
        <div>
          <h2><CalendarDays size={17}/>Monthly performance</h2>
          <p>{shortMonth(months[0].period)}–{shortMonth(months.at(-1).period)} {months.at(-1).period.slice(0,4)} · {RECOVERY_SOURCES[data.scope.source]} · Month-end{data.history.followUpDays?` + ${data.history.followUpDays} days`:''}</p>
        </div>
        <div className="trend-controls">
          <label className="trend-inspection">
            <span>Inspect month</span>
            <select value={selected} onChange={event=>pinPeriod(event.target.value)}>
              {months.map(({period})=><option key={period} value={period}>{monthName(period)}</option>)}
            </select>
          </label>
          <div className="trend-view-switch" role="group" aria-label="Trend measure">
            <button aria-pressed={view==='rates'} onClick={()=>setView('rates')}>Rates (%)</button>
            <button aria-pressed={view==='totals'} onClick={()=>setView('totals')}>Totals</button>
          </div>
        </div>
      </div>
      <div className="monthly-trend-grid">
        {['cash','reviews'].map(kind=>(
          <TrendChart key={kind} months={months} kind={kind} view={view} maximum={maximum}
            selectedPeriod={selected} activePeriod={active} onSelect={pinPeriod}
            onHover={setHoveredPeriod} onFocus={setFocusedPeriod}/>
        ))}
      </div>
      <p className="monthly-trend-note">Both charts use the same follow-up age. The dashboard totals above use the declaration month in the main filters.</p>
    </section>
  );
}
