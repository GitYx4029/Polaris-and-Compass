"use client";
import useUrlState from './useUrlState';
import {rangeKeys} from '@/lib/observationUrl';

import {useEffect,useMemo,useState,type CSSProperties} from 'react';
import type {Day} from '@/lib/market';
import {useObservation} from './ObservationContext';
import {useBasket} from './BasketData';
import {useMargin} from './MarginPanel';
import {downloadCsv} from '@/lib/downloadCsv';
import {selectChartRange} from '@/lib/chartRange';
import ChartRange,{RangeCoverage} from './ChartRange';
import {nearestObservationIndex} from '@/lib/observation';
import TimeSeriesPlot from './TimeSeriesPlot';
import SectionInfo from './SectionInfo';
const num=(v:number,d=2)=>v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
export default function OverviewChart({days,provisional,onDownload}:{days:Day[];provisional:string|null;onDownload:()=>void}){
  const {date,selectDate}=useObservation(),basket=useBasket(),margin=useMargin();
  const [period,setPeriod]=useUrlState<string>('overviewRange','3m',rangeKeys),[mode,setMode]=useState<'baseline'|'basket'|'margin'>('baseline'),[hover,setHover]=useState<number|null>(null);
  const selection=selectChartRange(days,period),pts=selection.points;
  useEffect(()=>{
    if(!['6m','1y','3y','all'].includes(period))return;
    if(mode==='basket')void basket.ensureHistory().catch(()=>{});
    if(mode==='margin')void margin.ensureHistory().catch(()=>{});
  },[period,mode,basket.ensureHistory,margin.ensureHistory,basket.summary,margin.summary]);
  const basketByDate=useMemo(()=>new Map([...basket.points,...(basket.summary?.groups[basket.group].points??[])].map(p=>[p.date,p.net])),[basket.points,basket.summary,basket.group]);
  const marginByDate=useMemo(()=>new Map([...margin.points,...(margin.summary?.points??[])].map(p=>[p.date,p.net])),[margin.points,margin.summary]);
  const valueAt=(d:string)=>mode==='basket'?basketByDate.get(d):marginByDate.get(d);
  const selected=nearestObservationIndex(pts,date),active=hover??selected,focus=pts[active],flowLabel=mode==='basket'?'宽基ETF净申赎':'融资净买入';
  return <section id="overview-trend" className="panel overview-chart"><div className="panel-header"><h3>成交与资金观察</h3><div className="flow-actions"><button className="data-export" onClick={onDownload} disabled={!days.length}>下载成交历史</button>{mode!=='baseline'&&<button className="data-export" disabled={!pts.length} onClick={()=>downloadCsv(`成交资金联动_${pts[0]?.date}_${pts.at(-1)?.date}`,['交易日','沪深成交额(亿元)','20日均额(亿元)','关联指标','净申赎或净买入(元)','ETF观察组','ETF观察池版本','ETF核验时间UTC','融资核验时间UTC'],pts.map(p=>[p.date,p.total,p.date===provisional?null:p.avg20,mode==='basket'?'关联宽基ETF净申赎估算':'融资净买入',valueAt(p.date),mode==='basket'?basket.group:'',basket.data?.poolVersion,basket.data?.generatedAt,margin.snapshot?.generatedAt]))}>下载联动数据</button>}<SectionInfo label="成交与资金观察"><p>选择交易日可同步全页数据。线图为沪深成交额和20日均额；关联指标以柱图叠加，共用日期，采用独立纵轴。</p><p>缺失记录留空，盘中不计算完整20日均额。关联宽基ETF是所选观察池的全市场净申赎估算，不能据此断定国家队当天买卖；融资按沪深共同统计日展示。</p></SectionInfo></div></div>
    <div className="overview-chart-controls"><div className="segmented" role="group" aria-label="总览关联指标">{([['baseline','成交与均量'],['basket','宽基ETF申赎'],['margin','融资净买入']] as const).map(([key,label])=><button key={key} aria-pressed={mode===key} onClick={()=>{setMode(key);setHover(null);}}>{label}</button>)}</div><ChartRange label="总览时间尺度" value={period} onChange={key=>{setPeriod(key);setHover(null);}}/></div>
    <div className="overview-legend"><span><i/>沪深成交额</span><span className="mean"><i/>20日均额</span>{mode!=='baseline'&&<span className="bar-key">柱：{flowLabel}</span>}</div>
    <RangeCoverage selection={selection}/>
    <div className="overview-chart-readout chart-focus-readout" role="status">{focus?<><strong>{focus.date}</strong><span>成交额 <b>{num(focus.total/10000)} 万亿</b></span><span>20日均额 <b className={focus.date===provisional||focus.avg20===undefined?"is-unavailable":undefined}>{focus.date===provisional?'待收盘':focus.avg20!==undefined?`${num(focus.avg20/10000)} 万亿`:'未满20日'}</b></span>{mode!=='baseline'&&<span>{flowLabel} <b className={valueAt(focus.date)==null?"is-unavailable":undefined}>{valueAt(focus.date)==null?'同日待齐':`${valueAt(focus.date)!>0?'+':''}${num(valueAt(focus.date)!/1e8)} 亿元`}</b></span>}{hover===null&&date&&date!==focus.date&&<span className="readout-date-note">当前窗口未包含所选 {date}，已定位窗口内可用交易日</span>}</>:<span>所选日不在当前区间</span>}</div>
    <TimeSeriesPlot dates={pts.map(p=>p.date)} lines={[{key:'total',label:'沪深成交额',color:'#75e4cd',values:pts.map(p=>p.total/10000)},{key:'avg20',label:'20日均额',color:'#d6bc80',dashed:true,values:pts.map(p=>p.date===provisional||p.avg20===undefined?null:p.avg20/10000)}]} bars={mode==='baseline'?undefined:{label:flowLabel,values:pts.map(p=>{const value=valueAt(p.date);return value==null?null:value/1e8;})}} leftLabel={mode==='baseline'?'成交额 / 均额 · 万亿元':'左轴：成交额 · 万亿元'} rightLabel={`右轴：${flowLabel} · 亿元`} label="成交额与资金同日联动图" active={active} onHover={setHover} onSelect={i=>selectDate(pts[i].date)}/>
    {!!pts.length&&<label className="chart-scrubber"><span>拖动核对交易日</span><input type="range" aria-label="总览联动交易日" min={0} max={pts.length-1} value={Math.max(0,selected)} style={{'--scrub-progress':`${Math.max(0,selected)/Math.max(1,pts.length-1)*100}%`} as CSSProperties} onChange={e=>{setHover(null);selectDate(pts[Number(e.target.value)].date);}}/><strong>{focus?.date??date??days.at(-1)?.date}</strong></label>}
  </section>;
}
