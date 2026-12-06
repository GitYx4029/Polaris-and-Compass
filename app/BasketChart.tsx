"use client";
import {memo,useMemo,useState,type CSSProperties} from 'react';
import {Download,LockKeyhole,Unlock,ChevronLeft,ChevronRight} from 'lucide-react';
import {basketCumulative,type BasketPoint,type BasketSnapshot} from '@/lib/etfBasket';
import {downloadBasket} from '@/lib/basketCsv';
import {useObservation} from './ObservationContext';
import {nearestObservationIndex} from '@/lib/observation';
import TimeSeriesPlot from './TimeSeriesPlot';

const amount=(v:number|null)=>v===null?'—':`${v>0?'+':''}${(v/1e8).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
function BasketChart({points,data,group,selectedDate,mode,onModeChange:setMode}:{points:BasketPoint[];data:BasketSnapshot;group:'core'|'extended'|'all';selectedDate?:string;mode:'flow'|'scale';onModeChange:(mode:'flow'|'scale')=>void}){
  const {selectDate}=useObservation();
  const [hover,setHover]=useState<number|null>(null),[pinned,setPinned]=useState<string|null>(null);
  const series=useMemo(()=>({dates:points.map(p=>p.date),cumulative:basketCumulative(points)}),[points]);
  const lines=useMemo(()=>mode==='flow'?[{key:'cumulative',label:'区间累计净申赎',color:'#87c6ee',values:series.cumulative.map(v=>v===null?null:v/1e8)}]:[{key:'scale',label:'基金总规模',color:'#b8b4e8',values:points.map(p=>p.scale===null?null:p.scale/1e8)}],[points,series,mode]);
  const bars=useMemo(()=>mode==='flow'?{label:'每日净申赎',values:points.map(p=>p.net===null?null:p.net/1e8)}:undefined,[points,mode]);
  const pinIndex=points.findIndex(p=>p.date===pinned),selected=nearestObservationIndex(points,selectedDate);
  const validHover=hover!==null&&points[hover]?hover:null;
  const locked=pinIndex>=0,active=locked?pinIndex:validHover??selected,focus=points[active];
  const clear=()=>{setPinned(null);setHover(null);};
  const pin=(i:number)=>{if(points[i]){setPinned(points[i].date);setHover(null);}};
  return <div className="etf-chart-workspace" id={mode==='scale'?'basket-scale':'basket-trend'}>
    <div className="etf-chart-heading"><div className="segmented" role="group" aria-label="宽基ETF图表指标"><button aria-pressed={mode==='flow'} onClick={()=>setMode('flow')}>净申赎与累计</button><button aria-pressed={mode==='scale'} onClick={()=>setMode('scale')}>基金总规模</button></div><span className="etf-hover-hint">悬停看数 · 点击锁定</span></div>
    <div className="chart-focus-readout" role="status">{focus?<><strong>{focus.date}</strong><span>每日净申赎 <b>{amount(focus.net)} 亿元</b></span><span>区间累计 <b>{amount(series.cumulative[active])} 亿元</b></span><span>基金总规模 <b>{focus.scale===null?'—':(focus.scale/1e8).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})} 亿元</b></span><small>有效 {focus.valid}/{focus.expected} 只</small></>:<span>当前区间内尚未选择交易日</span>}</div>
    {mode==='flow'&&<div className="combined-legend"><span><i/>区间累计</span><span className="bar-key"><i/>每日净申赎</span></div>}
    <TimeSeriesPlot dates={series.dates} lines={lines} bars={bars} leftLabel={mode==='flow'?'左轴：区间累计 · 亿元':'基金总规模 · 亿元'} rightLabel="右轴：每日净申赎 · 亿元" label={mode==='flow'?'ETF每日净申赎与区间累计':'ETF篮子基金总规模趋势'} includeZero={mode==='flow'} height={260} active={active} onHover={setHover} onSelect={pin} tooltipUnit="亿元" locked={locked} onClear={clear}/>
    {!!points.length&&<><div className="etf-chart-actions"><div className="etf-day-step"><button aria-label="ETF图表前一交易日" disabled={active<=0} onClick={()=>pin(active-1)}><ChevronLeft size={16}/></button><span>{locked?<><LockKeyhole size={13}/>已锁定 {focus.date}</>:focus?.date??'选择交易日'}</span><button aria-label="ETF图表后一交易日" disabled={active<0||active>=points.length-1} onClick={()=>pin(active+1)}><ChevronRight size={16}/></button></div><div className="flow-actions">{locked&&<><button className="data-export" onClick={clear}><Unlock size={14}/>解除锁定</button><button className="data-export etf-apply-date" onClick={()=>selectDate(focus.date)}>以此日查看全页</button></>}<button className="data-export icon-only" aria-label="下载图表当前交易日数据" disabled={!focus} onClick={()=>focus&&downloadBasket(data,[focus],undefined,group)}><Download size={15}/></button></div></div>
    <label className="chart-scrubber etf-quiet-scrubber"><span>拖动精调交易日</span><input type="range" min={0} max={points.length-1} step={1} value={Math.max(0,active)} onChange={e=>pin(Number(e.target.value))} style={{'--scrub-progress':`${Math.max(0,active)/Math.max(1,points.length-1)*100}%`} as CSSProperties} aria-label="选择ETF篮子交易日"/><strong>{focus?.date??'—'}</strong></label></>}
  </div>;
}
export default memo(BasketChart);
