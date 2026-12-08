"use client";
import type {ReactNode} from 'react';
import {chartPeriods,type ChartWindow} from '@/lib/chartRange';

const shortLabels:Record<string,string>={'1m':'1月','3m':'1季','6m':'半年','1y':'1年','3y':'3年',all:'全部','10d':'10日'};
export default function ChartRange({label,value,onChange,extra=[],children}:{label:string;value:string;onChange:(value:string)=>void;extra?:readonly {key:string;label:string}[];children?:ReactNode}){
  return <div className="chart-range" role="group" aria-label={label}>
    {[...extra,...chartPeriods].map(p=><button key={p.key} aria-label={p.label} title={p.label} aria-pressed={value===p.key} onClick={()=>onChange(p.key)}><span className="range-full-label">{p.label}</span><span className="range-short-label" aria-hidden="true">{shortLabels[p.key]??p.label}</span></button>)}
    {children}
  </div>;
}
export function RangeCoverage({selection}:{selection:ChartWindow<{date:string}>}){
  const first=selection.points[0]?.date,last=selection.points.at(-1)?.date;
  return <p className="chart-range-coverage"><span>{selection.label} · {first?`${first} — ${last} · ${selection.points.length} 个交易日`:'所选范围暂无已核验记录'}</span>
    {selection.partial&&<span className="range-limited">历史不足所选尺度，展示已核验区间</span>}
  </p>;
}
