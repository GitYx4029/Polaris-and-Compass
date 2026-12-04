"use client";
import {memo,useMemo,useState,type CSSProperties} from 'react';
import {Download} from 'lucide-react';
import {downloadCsv as csv} from '@/lib/downloadCsv';
import {downloadBasket} from '@/lib/basketCsv';
import {asOfIndex,observationDirection,stageValues,stageWindows,strictSum} from '@/lib/observation';
import {useObservation} from './ObservationContext';
import {useBasket} from './BasketData';
import {selectChartRange} from '@/lib/chartRange';
import ChartRange,{RangeCoverage} from './ChartRange';
import SectionInfo from './SectionInfo';
const amount=(v:number|null)=>v==null?'—':`${v>0?'+':''}${(v/1e8).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
export function BasketPeriods({marketDate,id="overview-periods"}:{marketDate?:string;id?:string}){
  const {date}=useObservation(),{data,points,group,setGroup}=useBasket(),cutoff=date??marketDate;
  const stages=useMemo(()=>stageValues(points,cutoff,p=>p.net),[points,cutoff]);
  const past=points.slice(0,asOfIndex(points,cutoff)+1);
  const count=data?.funds.filter(f=>group==='all'||f.group===group).length;
  return <section id={id} className="panel basket-periods"><div className="panel-header"><div><h3>关联宽基ETF · 多周期净申赎</h3><p className="fine">截至 {stages.asOf??'等待数据'}{cutoff&&stages.asOf&&cutoff!==stages.asOf?` · 所选 ${cutoff} 尚无完整记录`:''} · 单位：亿元</p></div><div className="flow-actions"><SectionInfo label="多周期净申赎"><p>按所选日前的有效交易日回溯；日数均指交易日。历史不足或存在缺失时保留空值，年度累计按选定日所在自然年计算。</p></SectionInfo><select aria-label={id==="basket-periods"?"选择ETF观察组":"多周期ETF观察组"} value={group} onChange={e=>setGroup(e.target.value as typeof group)}><option value="core">基础23只</option><option value="extended">扩展11只</option><option value="all">全部34只</option></select><button className="data-export icon-only" aria-label="下载ETF多周期净申赎" disabled={!stages.asOf} onClick={()=>csv(`宽基ETF多周期_${stages.asOf}`,['统计日','观察组','周期','净申赎估算(元)','观察池版本','核验时间UTC'],stageWindows.map((w,i)=>[stages.asOf,group,w.label,stages.values[i],data?.poolVersion,data?.generatedAt]))}><Download size={15}/></button></div></div><div className="period-grid">{stageWindows.map((w,i)=><div key={w.key} data-direction={observationDirection(stages.values[i])}><span>{w.label}<button className="period-raw-download" aria-label={`下载${w.label}ETF原始数据`} disabled={!data||!past.length||w.key==='ytd'&&stages.asOf?.slice(0,4)!==(cutoff??stages.asOf)?.slice(0,4)} onClick={()=>{if(data)downloadBasket(data,w.key==='ytd'?past.filter(p=>p.date>=`${(cutoff??stages.asOf)?.slice(0,4)}-01-01`):past.slice(-w.days!),undefined,group);}}><Download size={13}/></button></span><strong>{amount(stages.values[i])}</strong></div>)}</div><div className="period-footnote"><span>{count??'—'}只观察池</span><a href="#etf-basket">查看指数与逐只明细</a></div></section>;
}
function BasketComparisons({onCategory}:{onCategory:(name:string)=>void}){
  const {date,selectDate}=useObservation(),{data,points,group,focus}=useBasket();
  const [span,setSpan]=useState(20),[expanded,setExpanded]=useState(false),[matrixPeriod,setMatrixPeriod]=useState('10d');
  const before=points.slice(0,asOfIndex(points,date)+1),matrixSelection=selectChartRange(before,matrixPeriod),recent=matrixSelection.points,asOf=focus?.date;
  const names=[...new Set(data?.funds.filter(f=>group==='all'||f.group===group).map(f=>f.category)??[])];
  const rows=names.map(name=>({name,stages:stageValues(before,asOf,p=>p.groups[name]),value:strictSum(before,span,p=>p.groups[name]),count:data?.funds.filter(f=>f.category===name&&(group==='all'||f.group===group)).length??0})).sort((a,b)=>Math.abs(b.value??0)-Math.abs(a.value??0));
  const max=Math.max(1,...rows.map(r=>Math.abs(r.value??0))),matrixMax=Math.max(1,...recent.flatMap(p=>names.map(n=>Math.abs(p.groups[n]??0))));
  const download=()=>csv(`指数申赎对比_${asOf}`,['统计日','观察组','跟踪指数',...stageWindows.map(w=>`${w.label}净申赎(元)`),'观察池版本','核验时间UTC'],rows.map(r=>[asOf,group,r.name,...r.stages.values,data?.poolVersion,data?.generatedAt]));
  return <><section id="basket-comparison" className="basket-comparison"><div className="panel-header"><div><h3>指数申赎对比</h3><p className="fine">截至 {asOf??'等待数据'} · 按绝对金额排序 · 单位：亿元</p></div><button className="data-export" disabled={!asOf} onClick={download}><Download size={14}/>下载指数对比</button></div><div className="segmented" role="group" aria-label="指数申赎累计周期">{[1,5,20,60,120,250].map(n=><button key={n} aria-pressed={span===n} onClick={()=>setSpan(n)}>{n===1?'当日':`近${n}日`}</button>)}</div><div className="index-flow-bars">{rows.map(r=><button key={r.name} data-direction={observationDirection(r.value)} onClick={()=>onCategory(r.name)} aria-label={`查看${r.name}的ETF明细`}><span><strong>{r.name}</strong><small>{r.count}只</small></span><span className="index-bar-track"><i style={{width:`${Math.abs(r.value??0)/max*100}%`}}/></span><b>{amount(r.value)}</b></button>)}</div></section>
    <details id="basket-matrix" className="compact-note basket-matrix" open={expanded} onToggle={e=>setExpanded(e.currentTarget.open)}><summary>逐日申赎矩阵 · 按指数查看</summary><div className="panel-header"><p className="fine">截至 {asOf??'—'} · 单位：亿元；“—”表示缺失或尚无可比记录。</p><button className="data-export" disabled={!asOf} onClick={()=>csv(`指数逐日申赎_${asOf}`,['交易日','观察组','跟踪指数','净申赎估算(元)','观察池版本','核验时间UTC'],recent.flatMap(p=>names.map(n=>[p.date,group,n,p.groups[n],data?.poolVersion,data?.generatedAt])))}><Download size={14}/>下载矩阵</button></div><ChartRange label="申赎矩阵时间尺度" value={matrixPeriod} extra={[{key:"10d",label:"近10日"}]} onChange={setMatrixPeriod}/><RangeCoverage selection={matrixSelection}/>{expanded&&<div className="matrix-scroll" tabIndex={0} aria-label="可横向滚动的指数逐日净申赎表"><table style={{width:Math.max(980,122+recent.length*100)}}><thead><tr><th>跟踪指数</th>{recent.map(p=><th key={p.date}><button onClick={()=>selectDate(p.date)} aria-label={`观察${p.date}`}>{p.date}</button></th>)}</tr></thead><tbody>{names.map(n=><tr key={n}><th><button onClick={()=>onCategory(n)}>{n}</button></th>{recent.map(p=>{const v=p.groups[n]??null;return <td key={p.date} data-direction={observationDirection(v)} style={{'--cell-opacity':v==null?0:Math.max(.08,Math.abs(v)/matrixMax*.55)} as CSSProperties}><button onClick={()=>selectDate(p.date)} aria-label={`${p.date} ${n}净申赎${amount(v)}亿元`}>{amount(v)}</button></td>;})}</tr>)}</tbody></table></div>}<p className="fine">矩阵按选定日前已有记录回溯。颜色表示申赎方向与金额强弱，不代表收益；ETF份额折算沿用已核实的可比基准。</p></details></>;
}

// Hovering the parent chart does not rebuild a multi-year matrix.
export default memo(BasketComparisons);
