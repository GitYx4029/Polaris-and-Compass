// One deterministic projection shared by collection delivery and the static build.
// Compute using the full verified history BEFORE trimming the chart preview.
import {basketSeries,validateBasket,basketAssert,basketDate,type BasketSnapshot} from './etfBasket.ts';
import {marginSeries,validateMargin,type MarginSnapshot,type MarginPoint} from './margin.ts';
import {stageValues} from './observation.ts';
export const summaryRows=80;
export type BasketGroup='core'|'extended'|'all';
export type Coverage={start:string;end:string;sessions:number};
export type BasketPreview={date:string;net:number|null;scale:number|null;expected:number;valid:number};
export type BasketSummary={schemaVersion:1;kind:'basket-summary';asOf:string;generatedAt:string;poolVersion:string;
  coverage:Coverage;pending?:BasketSnapshot['pending'];
  groups:Record<BasketGroup,{count:number;points:BasketPreview[];stages:{asOf?:string;values:(number|null)[]}}>};
export type MarginSummary={schemaVersion:1;kind:'margin-summary';asOf:string;generatedAt:string;
  coverage:Coverage;collection?:MarginSnapshot['collection'];latest:MarginPoint;points:{date:string;net:number}[]};

export function createBasketSummary(snapshot:BasketSnapshot):BasketSummary {
  validateBasket(snapshot);
  const groups={} as BasketSummary['groups'];
  for(const group of ['core','extended','all'] as const){
    const series=basketSeries(snapshot,group).slice(1);
    groups[group]={count:snapshot.funds.filter(f=>group==='all'||f.group===group).length,
      stages:stageValues(series,snapshot.asOf,p=>p.net),
      points:series.slice(-summaryRows).map(({date,net,scale,expected,valid})=>({date,net,scale,expected,valid}))};
  }
  return {schemaVersion:1,kind:'basket-summary',asOf:snapshot.asOf,generatedAt:snapshot.generatedAt,poolVersion:snapshot.poolVersion,
    coverage:{start:snapshot.rows[1][0],end:snapshot.asOf,sessions:snapshot.rows.length-1},pending:snapshot.pending,groups};
}
export function createMarginSummary(snapshot:MarginSnapshot):MarginSummary {
  validateMargin(snapshot);const points=marginSeries(snapshot.history);
  return {schemaVersion:1,kind:'margin-summary',asOf:snapshot.asOf,generatedAt:snapshot.generatedAt,
    coverage:{start:points[0].date,end:snapshot.asOf,sessions:points.length},collection:snapshot.collection,
    latest:points.at(-1)!,points:points.slice(-summaryRows).map(({date,net})=>({date,net}))};
}
function metadata(value:any,kind:string){
  const today=new Date(Date.now()+8*3600_000).toISOString().slice(0,10);
  basketAssert(value?.schemaVersion===1&&value.kind===kind&&basketDate(value.asOf)&&value.asOf<=today,'摘要版本或统计日异常');
  basketAssert(Number.isFinite(Date.parse(value.generatedAt))&&Date.parse(value.generatedAt)<=Date.now()+300_000,'摘要核验时间异常');
  basketAssert(basketDate(value.coverage?.start)&&value.coverage.end===value.asOf&&value.coverage.start<=value.asOf&&Number.isInteger(value.coverage.sessions)&&value.coverage.sessions>0,'摘要历史覆盖异常');
}
function points(rows:{date:string}[],asOf:string){
  basketAssert(Array.isArray(rows)&&rows.length>0&&rows.length<=summaryRows,'摘要点数异常');
  basketAssert(rows.every((r,i)=>basketDate(r.date)&&r.date<=asOf&&(!i||r.date>rows[i-1].date))&&rows.at(-1)!.date===asOf,'摘要日期异常');
}
const finite=(v:unknown)=>typeof v==='number'&&Number.isFinite(v);
export function validateBasketSummary(value:unknown):asserts value is BasketSummary {
  const x=value as BasketSummary;metadata(x,'basket-summary');
  basketAssert(typeof x.poolVersion==='string'&&!!x.poolVersion,'摘要观察池版本缺失');
  for(const group of ['core','extended','all'] as const){
    const g=x.groups?.[group];basketAssert(g&&Number.isInteger(g.count)&&g.count>=0,'摘要观察池缺失');points(g.points,x.asOf);
    basketAssert(g.points.every(p=>(p.net===null||finite(p.net))&&(p.scale===null||finite(p.scale)&&p.scale>=0)&&Number.isInteger(p.expected)&&Number.isInteger(p.valid)&&p.valid<=p.expected),'摘要金额或覆盖异常');
    basketAssert(g.stages?.asOf===x.asOf&&g.stages.values.length===7&&g.stages.values.every(v=>v===null||finite(v))&&g.stages.values[0]===g.points.at(-1)!.net,'摘要周期数据异常');
  }
  basketAssert(x.groups.all.count===x.groups.core.count+x.groups.extended.count,'摘要观察池合计异常');
}
export function validateMarginSummary(value:unknown):asserts value is MarginSummary {
  const x=value as MarginSummary;metadata(x,'margin-summary');points(x.points,x.asOf);
  basketAssert(x.points.every(p=>finite(p.net))&&x.latest?.date===x.asOf&&finite(x.latest.net)&&Number.isInteger(x.latest.streak)&&x.latest.net===x.points.at(-1)!.net,'融资摘要金额异常');
}
