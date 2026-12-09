import React from 'react';
import {ArrowRight,LockKeyhole,Info} from 'lucide-react';
import {money,monthName} from './recovery-data.js';

export const count=value=>value===null?'Withheld':value.toLocaleString('en-GB');
export const amount=value=>value===null?'Withheld':money(value);
export const percentage=value=>value===null?'Withheld':`${value}%`;
export const dateLabel=value=>new Date(value).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});

export function ReportMetric({label,value,note,tone='teal',icon:Icon,action}) {
  return <section className={`metric-card tone-${tone}`} aria-label={label}><div className="metric-top"><span>{label}</span>{Icon&&<span className="metric-icon"><Icon size={17}/></span>}</div><strong className="metric-value">{value}</strong><div className="metric-bottom"><span>{note}</span></div>{action}</section>;
}
export function ReportPanel({title,note,action,children,className=''}) {
  return <section className={`panel report-panel ${className}`}><div className="panel-heading"><div><h2>{title}</h2>{note&&<p>{note}</p>}</div>{action}</div>{children}</section>;
}
export function AggregateBars({rows,field='count',format=count,onSelect,selected='all',tone='amber',label}) {
  const max=Math.max(1,...rows.map(row=>row[field]??0));
  return <div className={`aggregate-bars bars-${tone}`} role="group" aria-label={label}>{rows.map(row=>{
    const value=row[field],body=<><span className="aggregate-bar-label">{row.label}</span><strong>{format(value)}</strong><span className="aggregate-bar-track" aria-hidden="true"><i style={{width:`${value===null?0:Math.max(0,value/max*100)}%`}}/></span></>;
    return onSelect?<button key={row.key??row.label} className="aggregate-bar" onClick={()=>onSelect(row.key??row.label)} aria-pressed={selected===(row.key??row.label)}>{body}</button>:<div className="aggregate-bar" key={row.key??row.label}>{body}</div>;
  })}</div>;
}
export function DisclosureNote(){return <p className="report-note"><LockKeyhole size={13}/> Withheld means small-group protection. Related values stay hidden in charts and exports.</p>}
export function PageLink({onClick,children}){return <button className="text-button report-page-link" onClick={onClick}>{children}<ArrowRight size={14}/></button>}

export function CohortTrend({months,kind,onSelect,period,followUpDays}) {
  const reviews=kind==='reviews',field=reviews?'reviewCompletionPercent':'recoveryPercent';
  const values=months.map(row=>row[field]);
  const max=Math.max(20,...values.filter(value=>value!==null));
  const x=i=>32+i*296/Math.max(1,months.length-1),y=value=>104-Math.max(0,value)/max*82;
  let connected=false;
  const path=values.map((value,i)=>{if(value===null){connected=false;return ''}const d=`${connected?'L':'M'}${x(i)},${y(value)}`;connected=true;return d}).join(' ');
  return <><div className={`cohort-trend ${reviews?'reviews':'cash'}`}><svg viewBox="0 0 360 132" role="img" aria-label={`${reviews?'Review completion':'Cash recovery'} by declaration cohort. Values are listed below.`}>
    {[0,.5,1].map(r=><g key={r}><line x1="32" x2="328" y1={y(max*r)} y2={y(max*r)}/><text x="26" y={y(max*r)+4} textAnchor="end">{Math.round(max*r)}%</text></g>)}
    <path d={path}/>{months.map((row,i)=><g key={row.period}>{values[i]!==null&&<circle cx={x(i)} cy={y(values[i])} r={row.period===period?5:3}/>}<text x={x(i)} y="125" textAnchor="middle">{monthName(row.period).slice(0,3)}</text></g>)}
  </svg></div><div className="cohort-trend-values" aria-label="Monthly trend data">{months.map(row=><button key={row.period} onClick={()=>onSelect(row.period)} aria-pressed={row.period===period} aria-label={`Select ${monthName(row.period)}: ${percentage(row[field])}`}><span>{monthName(row.period).slice(0,3)}</span><strong>{percentage(row[field])}</strong></button>)}</div><p className="report-note"><Info size={13}/> Each cohort measured at month-end{followUpDays?` + ${followUpDays} days`:''}. Select a month to update all pages.</p></>;
}
