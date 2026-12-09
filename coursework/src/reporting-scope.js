import {MONTH_PROFILES, STREAMS, monthEnd} from './coursework-dataset.js';

export const REPORT_PAGES = {
  'executive-overview': {title:'Revenue Recovery', label:'Executive overview', audience:'Executive'},
  'review-performance': {title:'Review Performance', label:'Review performance', audience:'Risk'},
  'collections-analysis': {title:'Collections Analysis', label:'Collections analysis', audience:'Finance'},
};
export const FOLLOW_UP_OPTIONS = [0,30,90,180];
export const REVIEW_AGES = ['0-7 days','8-30 days','31-60 days','61+ days'];
export const AGED_REVIEW_FILTER = 'Over 30 days';
export const AGED_REVIEW_BANDS = ['31-60 days','61+ days'];
export const DEBT_AGES = ['Not yet due','1-30 days overdue','31-60 days overdue','61+ days overdue','Missing due date'];
export const REVIEW_STAGES = ['awaiting_review','needs_evidence','ownership_review'];
export const DEFAULT_REPORT = {page:'executive-overview',period:'2026-10',source:'all',followUpDays:0,reviewAge:'all',reviewStage:'all',debtAge:'all'};

export function normaliseReport(input={}) {
  return {
    page: Object.hasOwn(REPORT_PAGES,input.page) ? input.page : DEFAULT_REPORT.page,
    period: Object.hasOwn(MONTH_PROFILES,input.period) ? input.period : DEFAULT_REPORT.period,
    source: input.source==='all' || Object.hasOwn(STREAMS,input.source) ? input.source : 'all',
    followUpDays: FOLLOW_UP_OPTIONS.includes(Number(input.followUpDays)) ? Number(input.followUpDays) : 0,
    reviewAge: input.reviewAge===AGED_REVIEW_FILTER || REVIEW_AGES.includes(input.reviewAge) ? input.reviewAge : 'all',
    reviewStage: REVIEW_STAGES.includes(input.reviewStage) ? input.reviewStage : 'all',
    debtAge: DEBT_AGES.includes(input.debtAge) ? input.debtAge : 'all',
  };
}
export function parseReportHash(hash='') {
  const [page,query] = hash.replace(/^#/,'').split('?');
  return normaliseReport({...Object.fromEntries(new URLSearchParams(query)),page});
}
export function reportHash(input) {
  const {page,...scope}=normaliseReport(input);
  return '#'+page+'?'+new URLSearchParams(scope);
}
export function reportCutoff(input) {
  const {period,followUpDays}=normaliseReport(input);
  return new Date(Date.parse(monthEnd(period))+followUpDays*86400000).toISOString();
}
export function reportScope(input) {
  const {period,source}=normaliseReport(input);
  return {period,source,asOf:reportCutoff(input)};
}
