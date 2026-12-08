"use client";
import useChartFocus from './useChartFocus';
import ChartSelectionActions from './ChartSelectionActions';

import useUrlState from './useUrlState';
import {rangeKeys} from '@/lib/observationUrl';

import {useMemo,useState,type CSSProperties,type ReactNode} from 'react';
import {Download} from 'lucide-react';
import type {Day} from '@/lib/market';
import {turnoverComparison,turnoverSeries,type TurnoverKey,type TurnoverDetail} from '@/lib/chartSeries';
import {selectChartRange} from '@/lib/chartRange';
import {nearestObservationIndex} from '@/lib/observation';
import {downloadCsv} from '@/lib/downloadCsv';
import ChartRange,{RangeCoverage} from './ChartRange';
import TimeSeriesPlot from './TimeSeriesPlot';
import SectionInfo from './SectionInfo';
import {useObservation} from './ObservationContext';

const number=(v:number|null)=>v==null?'—':v.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
type Props={days:Day[];details:readonly TurnoverDetail[];fund?:ReadonlyMap<string,number>|null;provisional:string|null;source?:string;checkedAt?:string;download:(key:TurnoverKey)=>ReactNode};
export default function MarketComparison({days,details,fund,provisional,source,checkedAt,download}:Props){
  const {date,selectDate}=useObservation();
  const [period,setPeriod]=useUrlState<string>('marketRange','1y',rangeKeys),[visible,setVisible]=useState<TurnoverKey[]>(turnoverSeries.map(s=>s.key));
  const all=useMemo(()=>turnoverComparison(days,details,fund,provisional),[days,details,fund,provisional]);
  const selection=useMemo(()=>selectChartRange(all,period,undefined,date??undefined),[all,period,date]),points=selection.points;
  const {active,hover,locked,focus,pin,clear,onHover}=useChartFocus(points,date);
  const shown=useMemo(()=>turnoverSeries.filter(s=>visible.includes(s.key)),[visible]),sources=points.filter(p=>p.etfReferenceUrl);
  const plot=useMemo(()=>({dates:points.map(p=>p.date),lines:shown.map(s=>({key:s.key,label:s.label,color:s.color,dashed:s.key==='avg20',values:points.map(p=>p.values[s.key])}))}),[points,shown]);
  const toggle=(key:TurnoverKey)=>setVisible(v=>v.includes(key)?v.length>1?v.filter(k=>k!==key):v:[...v,key]);
  const save=()=>downloadCsv(`成交额多指标对比_${points[0]?.date}_${points.at(-1)?.date}`,['交易日',...shown.map(s=>`${s.label}(亿元)`),'数据阶段','科创来源','ETF来源','ETF核验链接','沪深来源','核验时间UTC'],points.map(p=>[p.date,...shown.map(s=>p.values[s.key]),p.date===provisional?'盘中暂计':'收盘/历史',p.starSource,p.etfSource,p.etfReferenceUrl,source,checkedAt]));
  return <section id="market-trends" className="panel multi-trend"><div className="panel-header"><h3>成交额趋势对比</h3><div className="flow-actions"><button className="data-export" disabled={!points.length} onClick={save}><Download size={14}/>下载对比 CSV</button><SectionInfo label="成交额趋势对比"><p>同一图中以亿元比较逐日成交额；科创板竞价补采记录保留“参考”标记，待交易所分类口径核对。点击图例显示或隐藏曲线，悬停或拖动滑轨在上方读取同一交易日的数值。</p><p>科创板包含在沪市内，510300 包含在沪深 ETF 内，细分项不应相加。510300 为沪深300ETF华泰柏瑞。20日均额仅使用完整交易日，盘中值留空；缺失记录不补零、不跨缺口连线。</p>{provisional&&<p>{provisional} 为盘中暂计。</p>}{sources.length>0&&<details><summary>ETF 历史补录出处 · {sources.length} 日</summary>{sources.map(p=><p key={p.date}><a href={p.etfReferenceUrl} target="_blank" rel="noreferrer">{p.date} · {p.etfSource??'财闻 ETF 日报'} · {number(p.values.etf)} 亿元</a></p>)}</details>}</SectionInfo></div></div>
    <div className="chart-focus-readout" role="status">{focus?<><strong>{focus.date}{focus.date===provisional?' · 盘中':''}</strong><div className="comparison-values">{shown.map(s=><div className="comparison-value" key={s.key} style={{'--series-color':s.color} as CSSProperties}><span><i aria-hidden="true"/>{s.label}{s.key==='star'&&focus.values.star!=null&&focus.starSource?.includes('浏览器补采')&&<small className="series-source-flag">参考</small>}</span><b className={focus.values[s.key]==null?'is-unavailable':undefined}>{number(focus.values[s.key])}</b><small>亿元</small>{download(s.key)}</div>)}</div>{!locked&&hover===null&&date&&date!==focus.date&&<span className="readout-date-note">当前窗口未包含所选 {date}，已定位窗口内可用交易日</span>}</>:<span>所选日不在当前区间。</span>}</div>
    <div className="comparison-head"><ChartRange label="成交额趋势时间尺度" value={period} onChange={key=>{setPeriod(key);clear();}}/><div className="comparison-presets" role="group" aria-label="对比图快速视图"><button onClick={()=>setVisible(turnoverSeries.map(s=>s.key))}>全部曲线</button><button onClick={()=>setVisible(['star','etf','etf510300'])}>只看细分</button></div></div>
    <div className="comparison-legend" role="group" aria-label="成交额对比图例">{turnoverSeries.map(s=><button key={s.key} className={s.key==='avg20'?'dashed':''} style={{'--series-color':s.color} as CSSProperties} aria-pressed={visible.includes(s.key)} onClick={()=>toggle(s.key)} title={s.key==='etf510300'?'沪深300ETF华泰柏瑞':s.label}><i aria-hidden="true"/><span>{s.label}</span></button>)}</div>
    <RangeCoverage selection={selection}/>    <ChartSelectionActions date={focus?.date} locked={locked} onClear={clear}/><TimeSeriesPlot dates={plot.dates} lines={plot.lines} leftLabel="成交额 · 亿元" label="多指标成交额趋势对比" active={active} onHover={onHover} onSelect={pin} tooltipUnit="亿元" locked={locked} onClear={clear}/>
    {!!points.length&&<label className="chart-scrubber"><span>拖动选择交易日</span><input type="range" min={0} max={points.length-1} step={1} value={Math.max(0,active)} style={{'--scrub-progress':`${Math.max(0,active)/Math.max(1,points.length-1)*100}%`} as CSSProperties} onChange={e=>pin(Number(e.target.value))} aria-label="选择成交额对比交易日"/><strong>{focus?.date??'所选日无记录'}</strong></label>}
  </section>;
}
