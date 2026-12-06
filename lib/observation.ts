// Display aggregations only. Collection, units and verified raw values are unchanged.
export function asOfIndex<T extends {date:string}>(rows:readonly T[],date?:string|null):number {
  if(!date)return rows.length-1;
  let lo=0,hi=rows.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(rows[mid].date<=date)lo=mid+1;else hi=mid;}
  return lo-1;
}
export function nearestObservationIndex<T extends {date:string}>(rows:readonly T[],date?:string|null):number {
  if(!rows.length)return -1;
  if(!date)return rows.length-1;
  return Math.max(0,Math.min(rows.length-1,asOfIndex(rows,date)));
}
export function strictSum<T>(rows:readonly T[],count:number|undefined,value:(row:T)=>number|null|undefined):number|null {
  const selected=count===undefined?rows:rows.slice(-count);
  if(!selected.length||count!==undefined&&selected.length<count)return null;
  let total=0;
  for(const row of selected){const v=value(row);if(v==null||!Number.isFinite(v))return null;total+=v;}
  return total;
}
export const stageWindows=[{key:'day',label:'当日',days:1},{key:'5',label:'近5日',days:5},{key:'20',label:'近20日',days:20},{key:'60',label:'近60日',days:60},{key:'120',label:'近120日',days:120},{key:'250',label:'近250日',days:250},{key:'ytd',label:'年初至今',days:undefined}] as const;
export function stageValues<T extends {date:string}>(rows:readonly T[],date:string|undefined|null,value:(row:T)=>number|null|undefined){
  const index=asOfIndex(rows,date),past=rows.slice(0,index+1),asOf=past.at(-1)?.date;
  return {asOf,values:stageWindows.map(w=>{
    if(w.key!=='ytd')return strictSum(past,w.days,value);
    if(!asOf)return null;
    const first=(date??asOf).slice(0,4)+'-01-01';
    if(!past.some(p=>p.date<first))return null;
    return strictSum(past.filter(p=>p.date>=first),undefined,value);
  })};
}
export function observationDirection(v:number|null|undefined){return v==null?'missing':v>0?'positive':v<0?'negative':'neutral';}
