"use client";
import {ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react';
import {useEffect,useState} from 'react';
import {navigationGroups} from '@/lib/navigation';
import {asOfIndex} from '@/lib/observation';
import {useObservation} from './ObservationContext';
import {useBasket} from './BasketData';
import {useMargin} from './MarginPanel';
export function WorkspaceDate({dates:marketDates}:{dates:string[]}){
  const {date,selectDate}=useObservation(),basket=useBasket(),margin=useMargin();
  const dates=[...new Set([...marketDates,...basket.points.map(p=>p.date),...margin.points.map(p=>p.date)])].sort();
  const value=date??dates.at(-1)??'',at=asOfIndex(dates.map(date=>({date})),value);
  const [draft,setDraft]=useState(value);
  useEffect(()=>{setDraft(value);},[value]);
  const commit=(next:string)=>{
    if(/^\d{4}-\d\d-\d\d$/.test(next)&&next>=(dates[0]??'')&&next<=(dates.at(-1)??'')){
      if(next!==value)selectDate(next);return true;
    }
    return false;
  };
  return <div className="workspace-date"><button aria-label="上一交易日" disabled={at<=0} onClick={()=>selectDate(dates[at-1])}><ChevronLeft size={18}/></button><label><span className="sr-only">统一观察日期</span><input aria-label="统一观察日期" type="date" min={dates[0]} max={dates.at(-1)} value={draft} onInput={e=>{setDraft(e.currentTarget.value);commit(e.currentTarget.value);}} onChange={e=>{setDraft(e.currentTarget.value);commit(e.currentTarget.value);}} onBlur={e=>{if(!commit(e.currentTarget.value))setDraft(value);}} onKeyDown={e=>{if(e.key==='Enter')commit(e.currentTarget.value);if(e.key==='Escape')setDraft(value);}}/></label><button aria-label="下一交易日" disabled={at>=dates.length-1} onClick={()=>selectDate(dates[at+1])}><ChevronRight size={18}/></button><button className="date-latest" aria-pressed={date===null} onClick={()=>selectDate(null)}>最新</button></div>;
}
export function WorkspaceRefresh({onRefresh,loading}:{onRefresh:()=>Promise<void>;loading:boolean}){
  const basket=useBasket(),margin=useMargin(),busy=loading||basket.loading||margin.loading;
  return <button onClick={()=>{void onRefresh();void basket.refresh();margin.refresh();document.dispatchEvent(new Event('polaris:refresh'));}} disabled={busy} aria-label="刷新全部观测数据"><RefreshCw size={17} className={busy?'spinning':''}/>刷新</button>;
}
export default function WorkspaceNav({marketDate,phase,marketLoading}:{marketDate?:string;phase:string;marketLoading:boolean}){
  const {view,date,navigate}=useObservation(),basket=useBasket(),margin=useMargin(),marginDate=margin.points[margin.index]?.date;
  const chip=(label:string,actual:string|undefined,loading:boolean,pending:boolean)=><span className={`dataset-chip ${pending?'is-pending':''}`}><b>{label}</b><time>{actual??(loading?'读取中':'待核实')}</time>{pending&&<small>待补采</small>}{date&&actual&&actual!==date&&<small>最近完整日</small>}</span>;
  return <div className="workspace-navigation"><nav className="workspace-tabs" role="tablist" aria-label="观测主题" onKeyDown={e=>{const keys=["ArrowLeft","ArrowRight","Home","End"];if(!keys.includes(e.key))return;e.preventDefault();const index=navigationGroups.findIndex(g=>g.id===view),next=e.key==="Home"?0:e.key==="End"?4:(index+(e.key==="ArrowRight"?1:4))%5;navigate(navigationGroups[next].id);document.getElementById(`tab-${navigationGroups[next].id}`)?.focus();}}>{navigationGroups.map(g=><button key={g.id} id={`tab-${g.id}`} role="tab" tabIndex={view===g.id?0:-1} aria-selected={view===g.id} aria-controls={g.id} onClick={()=>navigate(g.id)}>{g.title}</button>)}</nav><div className="dataset-status" aria-label="各类数据实际统计日">{chip(`行情 · ${phase}`,marketDate,marketLoading,false)}{chip('宽基ETF',basket.focus?.date,basket.loading,!!basket.data?.pending||!!basket.focus&&basket.focus.net===null)}{chip('融资',marginDate,margin.loading,margin.snapshot?.collection?.state==='pending')}<a href="#data-method">数据说明</a></div></div>;
}
