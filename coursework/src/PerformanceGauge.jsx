import React from 'react';
import {Target,AlertCircle} from 'lucide-react';
import {money} from './recovery-data';

const point=(value,r=100)=>{const angle=Math.PI*(1-value/100);return [150+r*Math.cos(angle),120-r*Math.sin(angle)]};
const arc=(start,end,r=100)=>{const a=point(start,r),b=point(end,r);return `M ${a[0]} ${a[1]} A ${r} ${r} 0 ${end-start>100?1:0} 1 ${b[0]} ${b[1]}`};
const clamp=value=>Math.max(0,Math.min(100,value));

export default function PerformanceGauge({kind,metric,total}){
  const cash=kind==='recovery';
  const title=cash?'Cash recovery':'Case review';
  const actual=metric.actual===null?null:clamp(metric.actual);
  const target=metric.target===null?null:clamp(metric.target);
  const targetPoint=target===null?null:point(target,116);
  const needle=actual===null?null:point(actual,79);
  const critical=metric.status==='critical';
  const healthy=metric.status==='on_track';
  const format=value=>value===null?'Not available':cash?money(value):value.toLocaleString('en-GB');
  const gapPercent=metric.actual!==null&&metric.target!==null?Math.max(0,Math.round((metric.target-metric.actual)*10)/10):null;
  return <section className={`panel performance-gauge ${metric.status==='not_benchmarked'?'gauge-unrated':critical?'gauge-critical':healthy?'gauge-healthy':'gauge-warning'}`} aria-label={`${title} performance`}>
    <div className="gauge-heading"><div><h2>{title}</h2><p>{cash?`Against ${money(total)} recovery potential`:'Officer decisions completed'}</p></div><span className="gauge-status">{critical?'Critical':healthy?'On target':metric.status==='not_benchmarked'?'Not benchmarked':'Below target'}</span></div>
    <div className="gauge-body"><svg viewBox="0 0 300 190" role="img" aria-label={`${title}: ${metric.actual??'unavailable'} percent. Target ${metric.target??'not set'} percent.`}>
      <path className="gauge-track" d={arc(0,100)}/>
      {target!==null?<><path className="gauge-zone critical-zone" d={arc(0,target*.5)}/><path className="gauge-zone warning-zone" d={arc(target*.5,target)}/><path className="gauge-zone healthy-zone" d={arc(target,100)}/></>:null}
      {[0,25,50,75,100].map(value=>{const a=point(value,87),b=point(value,81);return <line className="gauge-tick" key={value} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]}/>})}
      {targetPoint&&<><line className="gauge-target" x1={point(target,87)[0]} y1={point(target,87)[1]} x2={targetPoint[0]} y2={targetPoint[1]}/><circle className="gauge-target-dot" cx={targetPoint[0]} cy={targetPoint[1]} r="3"/><text className="gauge-target-label" x={targetPoint[0]-3} y={targetPoint[1]-12} textAnchor="end">TARGET {target}%</text></>}
      {needle&&<><line className="gauge-needle" x1="150" y1="120" x2={needle[0]} y2={needle[1]}/><circle className="gauge-hub" cx="150" cy="120" r="7"/><circle className="gauge-hub-inner" cx="150" cy="120" r="3"/></>}
      <text className="gauge-scale" x="50" y="145" textAnchor="middle">0%</text><text className="gauge-scale" x="250" y="145" textAnchor="middle">100%</text>
      <text className="gauge-value" x="150" y="170" textAnchor="middle">{metric.actual===null?'—':`${metric.actual}%`}</text>
    </svg><div className="gauge-readout"><span className="gauge-comparison"><Target size={14}/>{target===null?'Target not set':metric.actual===null?'Performance not available':healthy?`${Math.round((metric.actual-metric.target)*10)/10} percentage points above target`:`${gapPercent} percentage points below target`}</span><div className="gauge-actual-target"><div><span>{cash?'Cash recovered':'Cases reviewed'}</span><strong>{format(metric.value)}</strong></div><div><span>{target===null?'Target':`Target · ${metric.target}%`}</span><strong>{format(metric.targetValue)}</strong></div></div><div className="gauge-shortfall"><AlertCircle size={15}/><span>{metric.value===null&&metric.target!==null?'Performance unavailable':metric.gap===null?'Benchmark required':metric.gap===0?'Target achieved':cash?`${money(metric.gap)} short of target`:`${format(metric.gap)} more reviews needed`}</span></div></div></div>
  </section>;
}
