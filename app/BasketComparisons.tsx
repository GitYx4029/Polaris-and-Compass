"use client";
import {memo,useMemo,useState} from 'react';
import {Download} from 'lucide-react';
import {downloadCsv as csv} from '@/lib/downloadCsv';
import {downloadBasket} from '@/lib/basketCsv';
import {basketSeries} from '@/lib/etfBasket';
import {isNewerSnapshot} from '@/lib/dataDelivery';
import {asOfIndex,observationDirection,stageValues,stageWindows,strictSum} from '@/lib/observation';
import {useObservation} from './ObservationContext';
import {useBasket} from './BasketData';
import ExportMenu from './ExportMenu';
import SectionInfo from './SectionInfo';
const amount=(v:number|null)=>v==null?'—':`${v>0?'+':''}${(v/1e8).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
export function BasketPeriods({marketDate,id="overview-periods",showGroup=true}:{marketDate?:string;id?:string;showGroup?:boolean}){
  const {date}=useObservation(),{data,summary,ensureHistory,historyLoading,points,group,setGroup}=useBasket(),cutoff=date??marketDate;
  const summaryCurrent=!!summary&&(!cutoff||cutoff>=summary.asOf)&&(!data||!isNewerSnapshot(data,summary));
  const stages=useMemo(()=>summaryCurrent?summary!.groups[group].stages:stageValues(points,cutoff,p=>p.net),[points,cutoff,summary,group,summaryCurrent]);
  const metadata=summaryCurrent?summary:data;
  const count=summary?.groups[group].count??data?.funds.filter(f=>group==='all'||f.group===group).length;
  const downloadRaw=async(w:typeof stageWindows[number])=>{try{const full=await ensureHistory(),series=basketSeries(full,group).slice(1),past=series.slice(0,asOfIndex(series,cutoff)+1);downloadBasket(full,w.key==='ytd'?past.filter(p=>p.date>=`${(cutoff??full.asOf).slice(0,4)}-01-01`):past.slice(-w.days!),undefined,group);}catch{}};
  return <section id={id} className="panel basket-periods">
    <div className="batch-title">
      <h3>{showGroup?'宽基 ETF 多周期净申赎':'多周期净申赎'}</h3>
      <div className="batch-actions">
        <SectionInfo label="多周期净申赎"><p>按所选日及之前的交易日回溯，年初至今按自然年计算。历史不足或存在缺失时留空。观察组包含 {count??'—'} 只 ETF，金额为全体持有人净申赎估算。</p></SectionInfo>
        <ExportMenu label="下载ETF多周期净申赎">
          <button disabled={!stages.asOf} onClick={()=>csv(`宽基ETF多周期_${stages.asOf}`,['统计日','观察组','周期','净申赎估算(元)','观察池版本','核验时间UTC'],stageWindows.map((w,i)=>[stages.asOf,group,w.label,stages.values[i],metadata?.poolVersion,metadata?.generatedAt]))}>全部周期汇总 CSV</button>
          <small>分周期原始数据</small>
          {stageWindows.map((w,i)=><button key={w.key} aria-label={`下载${w.label}ETF原始数据`} disabled={historyLoading||!stages.asOf||stages.values[i]===null} onClick={()=>void downloadRaw(w)}>{w.label}</button>)}
        </ExportMenu>
      </div>
    </div>
    <div className="batch-meta">
      <span>{stages.asOf??'等待数据'} · 亿元</span>
      {showGroup&&<select aria-label="多周期ETF观察组" value={group} onChange={e=>setGroup(e.target.value as typeof group)}><option value="core">基础23只</option><option value="extended">扩展11只</option><option value="all">全部34只</option></select>}
    </div>
    {cutoff&&stages.asOf&&cutoff!==stages.asOf&&<p className="fine">所选 {cutoff} 尚无完整记录，显示最近统计日。</p>}
    <div className="period-grid">
      {stageWindows.map((w,i)=><div key={w.key} data-direction={observationDirection(stages.values[i])}>
        <span>{w.label}</span><strong>{amount(stages.values[i])}</strong>
      </div>)}
    </div>
    {showGroup&&<div className="batch-links"><a href="#basket-comparison">指数对比 ›</a><a href="#basket-table">逐只明细 ›</a></div>}
  </section>;
}
function BasketComparisons({onCategory}:{onCategory:(name:string)=>void}){
  const {date}=useObservation(),{data,summary,points,group,focus}=useBasket();
  const [span,setSpan]=useState(20);
  const before=points.slice(0,asOfIndex(points,date)+1),asOf=focus?.date;
  const names=[...new Set(data?.funds.filter(f=>group==='all'||f.group===group).map(f=>f.category)??[])];
  const rows=names.map(name=>({name,stages:stageValues(before,asOf,p=>p.groups[name]),value:strictSum(before,span,p=>p.groups[name]),count:data?.funds.filter(f=>f.category===name&&(group==='all'||f.group===group)).length??0})).sort((a,b)=>Math.abs(b.value??0)-Math.abs(a.value??0));
  const max=Math.max(1,...rows.map(r=>Math.abs(r.value??0)));
  const download=()=>csv(`指数申赎对比_${asOf}`,['统计日','观察组','跟踪指数',...stageWindows.map(w=>`${w.label}净申赎(元)`),'观察池版本','核验时间UTC'],rows.map(r=>[asOf,group,r.name,...r.stages.values,data?.poolVersion??summary?.poolVersion,data?.generatedAt??summary?.generatedAt]));
  return <section id="basket-comparison" className="basket-comparison">
    <div className="batch-title"><h3>指数申赎对比</h3>
      <div className="batch-actions"><button className="batch-icon" aria-label="下载指数对比" title="下载指数对比" disabled={!asOf} onClick={download}><Download size={16}/><span>下载</span></button></div>
    </div>
    <div className="batch-meta"><span>{asOf??'等待数据'} · 亿元</span><span>按净额绝对值排序</span></div>
    <div className="chart-range index-periods" role="group" aria-label="指数申赎累计周期">
      {[1,5,20,60,120,250].map(n=><button key={n} aria-label={n===1?'当日':`近${n}日`} aria-pressed={span===n} onClick={()=>setSpan(n)}>{n===1?'当日':`${n}日`}</button>)}
    </div>
    <div className="index-labels"><span>跟踪指数</span><span>只数</span><span>净赎回　｜　净申购</span><span>净额</span></div>
    <div className="index-flow-bars">{rows.map(r=><button key={r.name} data-direction={observationDirection(r.value)} onClick={()=>onCategory(r.name)} aria-label={`查看${r.name}的ETF明细`}>
      <strong>{r.name}</strong><small>{r.count}</small>
      <span className="signed-track" aria-hidden="true"><i style={{width:`${Math.abs(r.value??0)/max*50}%`}}/></span>
      <b>{amount(r.value)}</b>
    </button>)}</div>
  </section>;
}

// Hovering the parent chart does not rebuild a multi-year matrix.
export default memo(BasketComparisons);
