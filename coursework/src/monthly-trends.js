const percent=(value,total)=>value===null||total===null||total<=0?null:Math.round(value/total*1000)/10;
export function trendValue(row,kind,view='rates'){
  if(!row)return null;
  if(view==='totals')return kind==='cash'?row.collected:row.reviewedCount;
  return kind==='cash'?percent(row.collected,row.potential):percent(row.reviewedCount,row.candidates);
}
export function compareMonths(months,kind,view='rates',period=months.at(-1)?.period){
  const index=months.findIndex(row=>row.period===period);
  const current=months[index],previous=months[index-1];
  const value=trendValue(current,kind,view),prior=trendValue(previous,kind,view);
  // A missing month is not a month-on-month comparison.
  const contiguous=previous&&new Date(`${current.period}-01T00:00:00Z`).getTime()===Date.UTC(Number(previous.period.slice(0,4)),Number(previous.period.slice(5,7)),1);
  if(value===null||prior===null||!contiguous)return {direction:'unknown',delta:null,percentChange:null,previous:previous?.period};
  const delta=Math.round((value-prior)*10)/10;
  return {direction:delta>0?'improving':delta<0?'declining':'unchanged',delta,percentChange:prior===0?null:Math.round(delta/prior*1000)/10,previous:previous.period};
}
export function chartMaximum(values,view='rates'){
  const max=Math.max(0,...values.filter(value=>value!==null));
  if(view==='rates')return Math.max(20,Math.ceil(max/5)*5);
  if(!max)return 1;
  const magnitude=10**Math.floor(Math.log10(max/4));
  const unit=(max/4)/magnitude;
  const step=(unit<=1?1:unit<=2?2:unit<=5?5:10)*magnitude;
  return Math.ceil(max/step)*step;
}
