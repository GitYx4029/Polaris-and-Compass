"use client";
import FloatingToc from './FloatingToc';
import {ChevronLeft,ChevronRight,ChevronDown,RefreshCw,LayoutDashboard,ChartNoAxesCombined,ChartColumnIncreasing,Layers3,BookOpen} from 'lucide-react';
import {useEffect,useState} from 'react';
import {navigationGroups} from '@/lib/navigation';
import {asOfIndex} from '@/lib/observation';
import {isNewerSnapshot} from '@/lib/dataDelivery';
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
  return <div className="workspace-date"><button aria-label="上一交易日" disabled={at<=0} onClick={()=>selectDate(dates[at-1])}><ChevronLeft size={18}/></button><label><span className="sr-only">统一观察日期</span><input aria-label="统一观察日期" type="date" min={dates[0]} max={dates.at(-1)} value={draft} onInput={e=>{setDraft(e.currentTarget.value);commit(e.currentTarget.value);}} onChange={e=>{setDraft(e.currentTarget.value);commit(e.currentTarget.value);}} onBlur={e=>{if(!commit(e.currentTarget.value))setDraft(value);}} onKeyDown={e=>{if(e.key==='Enter')commit(e.currentTarget.value);if(e.key==='Escape')setDraft(value);}}/></label><button aria-label="下一交易日" disabled={at>=dates.length-1} onClick={()=>selectDate(dates[at+1])}><ChevronRight size={18}/></button><button className="date-latest" aria-pressed={date===null||value===dates.at(-1)} onClick={()=>selectDate(null)}>最新</button></div>;
}
export function WorkspaceRefresh({onRefresh,loading}:{onRefresh:()=>Promise<void>;loading:boolean}){
  const basket=useBasket(),margin=useMargin(),[flowsLoading,setFlowsLoading]=useState(false),
    busy=loading||basket.loading||basket.historyLoading||margin.loading||margin.historyLoading||flowsLoading;
  useEffect(()=>{
    const status=(event:Event)=>setFlowsLoading(Boolean((event as CustomEvent<boolean>).detail));
    document.addEventListener('polaris:etf-flows-status',status);
    return()=>document.removeEventListener('polaris:etf-flows-status',status);
  },[]);
  return <button onClick={()=>{void onRefresh();void basket.refresh();margin.refresh();document.dispatchEvent(new Event('polaris:refresh'));}} disabled={busy} aria-label="刷新全部观测数据"><RefreshCw size={17} className={busy?'spinning':''}/><span className="refresh-label">刷新</span></button>;
}
export default function WorkspaceNav({marketDate,phase,marketLoading}:{marketDate?:string;phase:string;marketLoading:boolean}){
  const {view,date,navigate}=useObservation(),basket=useBasket(),margin=useMargin(),marginSummaryCurrent=!!margin.summary&&(!date||date>=margin.summary.asOf)&&(!margin.snapshot||isNewerSnapshot(margin.summary,margin.snapshot)),basketSummaryCurrent=!!basket.summary&&(!date||date>=basket.summary.asOf)&&(!basket.data||isNewerSnapshot(basket.summary,basket.data)),marginDate=marginSummaryCurrent?margin.summary?.asOf:margin.points[margin.index]?.date,basketDate=basketSummaryCurrent?basket.summary?.asOf:basket.focus?.date;
  const [statusOpen,setStatusOpen]=useState(false);
  useEffect(()=>{const media=window.matchMedia('(min-width:651px)');const sync=()=>setStatusOpen(media.matches);sync();media.addEventListener('change',sync);return()=>media.removeEventListener('change',sync);},[]);
  useEffect(()=>{if(window.matchMedia('(max-width:650px)').matches)setStatusOpen(false);},[view]);
  const relevant=view==='etf'?{label:'宽基ETF',actual:basketDate,loading:basket.loading,pending:!!(basket.summary?.pending??basket.data?.pending)||!!basket.focus&&basket.focus.net===null}:view==='finance'?{label:'融资统计',actual:marginDate,loading:margin.loading,pending:(margin.summary?.collection??margin.snapshot?.collection)?.state==='pending'}:{label:`行情 · ${phase}`,actual:marketDate,loading:marketLoading,pending:false};
  const icons=[LayoutDashboard,ChartNoAxesCombined,ChartColumnIncreasing,Layers3,BookOpen],shortTitles=['总览','市场','ETF','融资','参考'];
  const chip=(label:string,actual:string|undefined,loading:boolean,pending:boolean)=><span className={`dataset-chip ${pending?'is-pending':''}`}><b>{label}</b><time>{actual??(loading?'读取中':'待核实')}</time>{pending&&<small>待更新</small>}{date&&actual&&actual!==date&&<small>最近完整日</small>}</span>;
  return <div className="workspace-navigation"><nav className="workspace-tabs" role="tablist" aria-label="观测主题" onKeyDown={e=>{const keys=["ArrowLeft","ArrowRight","Home","End"];if(!keys.includes(e.key))return;e.preventDefault();const index=navigationGroups.findIndex(g=>g.id===view),next=e.key==="Home"?0:e.key==="End"?4:(index+(e.key==="ArrowRight"?1:4))%5;navigate(navigationGroups[next].id);document.getElementById(`tab-${navigationGroups[next].id}`)?.focus();}}>{navigationGroups.map((g,i)=>{const Icon=icons[i];return <button key={g.id} id={`tab-${g.id}`} role="tab" tabIndex={view===g.id?0:-1} aria-label={g.title} aria-selected={view===g.id} aria-controls={g.id} onClick={()=>navigate(g.id)}><Icon size={20} aria-hidden="true"/><span className="nav-long">{g.title}</span><span className="nav-short" aria-hidden="true">{shortTitles[i]}</span></button>;})}</nav><FloatingToc/><details className="dataset-disclosure" open={statusOpen} onToggle={e=>setStatusOpen(e.currentTarget.open)}><summary aria-label="展开或收起数据日期与更新状态"><span>{relevant.label} <time>{relevant.actual??(relevant.loading?'读取中':'待核实')}</time>{relevant.pending&&<em>待更新</em>}</span><span>数据状态<ChevronDown size={14}/></span></summary><div className="dataset-status" aria-label="各类数据实际统计日">{chip(`行情 · ${phase}`,marketDate,marketLoading,false)}{chip('宽基ETF',basketDate,basket.loading,!!(basket.summary?.pending??basket.data?.pending)||!!basket.focus&&basket.focus.net===null)}{chip('融资',marginDate,margin.loading,(margin.summary?.collection??margin.snapshot?.collection)?.state==='pending')}<a href="#reference">指标解读与口径</a></div></details></div>;
}
