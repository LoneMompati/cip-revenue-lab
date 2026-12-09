const percentage=(part,total)=>part!==null&&total>0?Math.round(part/total*1000)/10:null;
const status=(actual,target)=>actual===null||target===null?'not_benchmarked':actual>=target?'on_track':actual<target*.5?'critical':'below_target';

export function executivePerformance(data){
  if(!data)return null;
  const s=data.summary,p=data.performance;
  const potential=s.potential.status==='available'?s.potential.value:null;
  const cash=s.collected.status==='available'&&data.collectionReconciled?s.collected.value:null;
  const cashPercent=potential!==null&&cash!==null?percentage(cash,potential):null;
  const cashTarget=p.recoveryTargetPercent??null;
  const targetAmount=potential!==null&&cashTarget!==null?potential*cashTarget/100:null;
  const reviewedPercent=percentage(p.reviewedCount,s.candidates.value);
  const targetCases=p.targetPercent!==null?Math.ceil(s.candidates.value*p.targetPercent/100):null;
  const recovery={actual:cashPercent,target:cashTarget,value:cash,targetValue:targetAmount,gap:targetAmount!==null&&cash!==null?Math.max(0,targetAmount-cash):null,status:status(cashPercent,cashTarget)};
  const review={actual:reviewedPercent,target:p.targetPercent,value:p.reviewedCount,targetValue:targetCases,gap:targetCases!==null&&p.reviewedCount!==null?Math.max(0,targetCases-p.reviewedCount):null,status:status(reviewedPercent,p.targetPercent)};
  return {recovery,review,critical:recovery.status==='critical'||review.status==='critical',belowTarget:[recovery.status,review.status].includes('below_target')};
}
