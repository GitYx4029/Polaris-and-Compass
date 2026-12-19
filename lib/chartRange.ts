// Calendar windows change only the visible rows, never the trading-day metrics.
export const chartPeriods = [
  {key:'1m',label:'近1个月',months:1},
  {key:'3m',label:'近1季度',months:3},
  {key:'6m',label:'近半年',months:6},
  {key:'1y',label:'近1年',months:12},
  {key:'3y',label:'近3年',months:36},
  {key:'all',label:'已归档全部',months:0},
] as const;

export const longerPeriods=[
  {key:'5y',label:'近5年',months:60},
  {key:'10y',label:'近10年',months:120},
  {key:'20y',label:'近20年',months:240},
] as const;

export function calendarMonthsBefore(end:string,months:number):string {
  const date=new Date(`${end}T00:00:00Z`),day=date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth()-months);
  const lastDay=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
  date.setUTCDate(Math.min(day,lastDay));
  return date.toISOString().slice(0,10);
}

export type ChartWindow<T>={points:T[];start?:string;end?:string;label:string;partial:boolean};
export function selectChartRange<T extends {date:string}>(rows:readonly T[],key:string,start?:string,end?:string):ChartWindow<T> {
  const period=[...chartPeriods,...longerPeriods].find(p=>p.key===key),last=end??rows.at(-1)?.date;
  const label=key==='custom'?'自选区间':key==='10d'?'近10日':period?.label??'已归档全部';
  if(!last)return {points:[],start,end:last,label,partial:false};
  const first=start??(period?.months?calendarMonthsBefore(last,period.months):rows[0]?.date);
  let points=rows.filter(p=>(!first||p.date>=first)&&p.date<=last);
  if(key==='10d')points=points.slice(-10);
  // A normal weekend/holiday at the window boundary is not a short-history warning.
  const partial=key==='10d'?points.length<10:!!(first&&rows[0]&&Date.parse(rows[0].date)-Date.parse(first)>7*86400000);
  return {points,start:first,end:last,label,partial};
}
