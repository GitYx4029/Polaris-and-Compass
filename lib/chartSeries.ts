import type {Day} from './market';

export const turnoverSeries = [
  {key:'total',label:'沪深合计',color:'var(--plot-jade)'},
  {key:'sh',label:'沪市',color:'var(--plot-shanghai)'},
  {key:'sz',label:'深市',color:'var(--plot-shenzhen)'},
  {key:'star',label:'科创板',color:'var(--plot-star)'},
  {key:'etf',label:'沪深ETF',color:'var(--plot-fund)'},
  {key:'etf510300',label:'510300',color:'var(--plot-cyan)'},
  {key:'avg20',label:'20日均额',color:'var(--plot-olive)',dashed:true},
] as const;
export type TurnoverKey=typeof turnoverSeries[number]['key'];
export type TurnoverDetail={date:string;star?:number;starSource?:string;etf?:number;etf510300?:number|null;etfSource?:string;etfReferenceUrl?:string};
export type TurnoverPoint={date:string;values:Record<TurnoverKey,number|null>;starSource?:string;etfSource?:string;etfReferenceUrl?:string};
const amount=(value:unknown):number|null=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;

// All seven lines use the existing verified RMB 100 million values and exact dates.
export function turnoverComparison(days:readonly Day[],details:readonly TurnoverDetail[],fund?:ReadonlyMap<string,number>|null,provisional?:string|null):TurnoverPoint[]{
  const byDate=new Map(details.map(d=>[d.date,d]));
  return days.map(d=>{const extra=byDate.get(d.date);return {date:d.date,values:{
    total:amount(d.total),sh:amount(d.sh),sz:amount(d.sz),star:amount(extra?.star),etf:amount(extra?.etf),
    etf510300:amount(fund?.get(d.date)??extra?.etf510300),avg20:d.date===provisional?null:amount(d.avg20),
  },starSource:extra?.starSource,etfSource:extra?.etfSource,etfReferenceUrl:extra?.etfReferenceUrl};});
}

export function seriesPath(values:readonly (number|null|undefined)[],x:(index:number)=>number,y:(value:number)=>number):string {
  let path='',gap=true;
  values.forEach((value,i)=>{if(value==null||!Number.isFinite(value)){gap=true;return;}path+=`${gap?'M':'L'}${x(i)},${y(value)} `;gap=false;});
  return path.trim();
}
export function axisBounds(values:readonly (number|null|undefined)[],includeZero=true){
  const valid=values.filter((v):v is number=>v!=null&&Number.isFinite(v));
  if(!valid.length)return {min:0,max:1};
  let min=Math.min(...valid),max=Math.max(...valid);
  if(min===0&&max===0)return {min:0,max:1};
  if(includeZero){min=Math.min(0,min);max=Math.max(0,max);}
  const padding=(max-min||Math.abs(max)*.05||1)*.08;
  return {min:min>=0&&includeZero?0:min-padding,max:max<=0&&includeZero?0:max+padding};
}
