"use client";
import useUrlState from './useUrlState';
import {rangeKeys} from '@/lib/observationUrl';
import {useEffect,useMemo,useState,type CSSProperties} from 'react';
import type {Day} from '@/lib/market';
import {useObservation} from './ObservationContext';
import {useBasket} from './BasketData';
import {useMargin} from './MarginPanel';
import {basketSeries} from '@/lib/etfBasket';
import {marginSeries,marginSources} from '@/lib/margin';
import {isNewerSnapshot} from '@/lib/dataDelivery';
import {dailyComparison,comparisonCsv} from '@/lib/dailyComparison';
import {downloadCsv} from '@/lib/downloadCsv';
import {selectChartRange} from '@/lib/chartRange';
import ChartRange,{RangeCoverage} from './ChartRange';
import TimeSeriesPlot from './TimeSeriesPlot';
import SectionInfo from './SectionInfo';
import useChartFocus from './useChartFocus';
import ChartSelectionActions from './ChartSelectionActions';
import DailyComparisonTable from './DailyComparisonTable';
const num=(v:number|null,d=2)=>v===null?'—':v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
export default function OverviewChart({days,provisional,onDownload,source,checkedAt}:{days:Day[];provisional:string|null;onDownload:()=>void;source?:string;checkedAt?:string}){
  const {date}=useObservation(),basket=useBasket(),margin=useMargin();
  const [period,setPeriod]=useUrlState<string>('overviewRange','3m',rangeKeys),[mode,setMode]=useState<'baseline'|'basket'|'margin'>('baseline');
  const [view,setView]=useUrlState<'trend'|'table'>('overviewView','trend',['trend','table']);
  const [downloading,setDownloading]=useState(false),[downloadError,setDownloadError]=useState('');
  useEffect(()=>{const reveal=(id:string)=>{if(id==='overview-table')setView('table');else if(id==='overview-trend')setView('trend');};reveal(location.hash.slice(1));const handler=(e:Event)=>reveal((e as CustomEvent<string>).detail);document.addEventListener('polaris:reveal',handler);return()=>document.removeEventListener('polaris:reveal',handler);},[setView]);
  useEffect(()=>{
    if(view==='table'){void basket.ensureHistory().catch(()=>{});void margin.ensureHistory().catch(()=>{});return;}
    if(!['6m','1y','3y','all'].includes(period))return;
    if(mode==='basket')void basket.ensureHistory().catch(()=>{});
    if(mode==='margin')void margin.ensureHistory().catch(()=>{});
  },[view,period,mode,basket.ensureHistory,margin.ensureHistory,basket.summary,margin.summary]);
  const fullBasket=!!basket.data&&(!basket.summary||!isNewerSnapshot(basket.summary,basket.data));
  const fullMargin=!!margin.snapshot&&(!margin.summary||!isNewerSnapshot(margin.summary,margin.snapshot));
  const basketRows=fullBasket?basket.points:basket.summary?.groups[basket.group].points??basket.points;
  const marginRows=useMemo(()=>fullMargin?margin.points:(margin.summary?.points.map(p=>p.date===margin.summary?.latest.date?margin.summary.latest:p)??margin.points),[fullMargin,margin.points,margin.summary]);
  const joined=useMemo(()=>dailyComparison(days,basketRows,marginRows,provisional,date),[days,basketRows,marginRows,provisional,date]);
  const selection=useMemo(()=>selectChartRange(joined,period,undefined,date??undefined),[joined,period,date]),pts=selection.points;
  const {active,hover,locked,focus,pin,clear,onHover}=useChartFocus(pts,date);
  const flowLabel=mode==='basket'?'宽基ETF净申赎':'融资净买入';
  const plot=useMemo(()=>({dates:pts.map(p=>p.date),lines:[{key:'total',label:'沪深成交额',color:'var(--plot-jade)',values:pts.map(p=>p.total===null?null:p.total/10000)},{key:'avg20',label:'20日均额',color:'var(--plot-ochre)',dashed:true,values:pts.map(p=>p.avg20===null?null:p.avg20/10000)}],bars:mode==='baseline'?undefined:{label:flowLabel,values:pts.map(p=>{const v=mode==='basket'?p.basketNet:p.marginNet;return v===null?null:v/1e8;})}}),[pts,mode,flowLabel]);
  const exportAligned=async()=>{
    setDownloading(true);setDownloadError('');
    try{
      const [b,m]=await Promise.all([basket.ensureHistory(),margin.ensureHistory()]);
      if(basket.summary&&isNewerSnapshot(basket.summary,b)||margin.summary&&isNewerSnapshot(margin.summary,m))throw Error('历史数据暂未更新，请稍后重试。');
      const all=dailyComparison(days,basketSeries(b,basket.group).slice(1),marginSeries(m.history),provisional,date);
      const shown=selectChartRange(all,period,undefined,date??undefined).points;
      const csv=comparisonCsv(shown,{group:basket.group,poolVersion:b.poolVersion,marketCheckedAt:checkedAt,basketCheckedAt:b.generatedAt,marginCheckedAt:m.generatedAt,marketSource:source,basketSource:[b.sources.sh,b.sources.sz,b.sources.nav].join(' | '),marginSource:[marginSources.em,marginSources.sh,marginSources.sz,...(m.checks.backupSz?[m.checks.backupSz.url]:[])].join(' | '),basketAsOf:b.asOf,marginAsOf:m.asOf});
      downloadCsv(`成交ETF融资同日对照_${shown[0]?.date}_${shown.at(-1)?.date}`,csv.header,csv.rows);
    }catch{setDownloadError('下载暂不可用，请稍后重试。');}
    finally{setDownloading(false);}
  };
  const changeView=(next:'trend'|'table')=>{setView(next);history.replaceState(history.state,'',next==='table'?'#overview-table':'#overview-trend');};
  const basketMeta=fullBasket?basket.data:basket.summary,marginMeta=fullMargin?margin.snapshot:margin.summary;
  return <section id="overview-trend" className="panel overview-chart"><div className="overview-heading panel-header"><h3>成交与资金观察</h3><div className="comparison-view-tabs" role="tablist" aria-label="成交与资金查看方式"><button id="overview-chart-tab" role="tab" aria-selected={view==='trend'} aria-controls="overview-chart-panel" onClick={()=>changeView('trend')}>趋势图</button><button id="overview-table-tab" role="tab" aria-selected={view==='table'} aria-controls="overview-table" onClick={()=>changeView('table')}>同日数据表</button></div><div className="flow-actions"><button className="data-export" aria-label="下载成交历史" title="下载成交历史" onClick={onDownload} disabled={!days.length}><span className="export-long">下载成交历史</span><span className="export-short">成交 ↓</span></button><button className="data-export" aria-label="下载同日 CSV" title="下载同日 CSV" onClick={()=>void exportAligned()} disabled={!days.length||downloading}><span className="export-long">{downloading?'准备下载…':'下载同日 CSV'}</span><span className="export-short">{downloading?'准备中':'同日 ↓'}</span></button><SectionInfo label="成交与资金观察"><p>趋势和数据表共用时间区间。按交易日精确对齐，缺失不填零、不用前后日期替代；资金温度和20日值在盘中留空。表格金额统一用亿元，CSV保留换算精度。</p><p>悬停只预览；点击、键盘或滑轨锁定本图，通过“以此日查看全页”再联动。不同单位用独立纵轴。宽基ETF为所选观察池净申赎，不能据此断定国家队当天买卖。</p><p>成交最新 {days.at(-1)?.date??'待齐'}；ETF最新 {basketMeta?.asOf??'待齐'}；融资最新 {marginMeta?.asOf??'待齐'}。各数据按自己的原始核验时间导出。</p><p>归档起点：成交 {days[0]?.date??"待齐"}；ETF {basket.data?.rows[1]?.[0]??basket.summary?.coverage.start??"待齐"}；融资 {margin.snapshot?.history[0]?.date??margin.summary?.coverage.start??"待齐"}。范围外的字段留空。</p></SectionInfo></div></div>
    <div className="overview-chart-controls">{view==='trend'&&<div className="segmented" role="group" aria-label="总览关联指标">{([['baseline','成交与均量'],['basket','宽基ETF申赎'],['margin','融资净买入']] as const).map(([key,label])=><button key={key} aria-pressed={mode===key} onClick={()=>{setMode(key);clear();}}>{label}</button>)}</div>}<ChartRange label="总览时间尺度" value={period} onChange={key=>{setPeriod(key);clear();}}/>{(view==='table'||mode==='basket')&&<label className="comparison-pool">ETF观察池<select aria-label="同日对照ETF观察组" value={basket.group} onChange={e=>basket.setGroup(e.target.value as typeof basket.group)}><option value="core">基础23只</option><option value="extended">扩展11只</option><option value="all">全部34只</option></select></label>}</div>
    <RangeCoverage selection={selection}/>
    <div className="overview-chart-readout chart-focus-readout" role="status">{focus?<><strong>{focus.date}{focus.provisional?' · 盘中':''}</strong><span>成交额 <b>{focus.total===null?'—':`${num(focus.total/10000)} 万亿`}</b></span><span>20日均额 <b>{focus.avg20===null?'—':`${num(focus.avg20/10000)} 万亿`}</b></span>{(view==='table'||mode==='basket')&&<span>ETF净申赎 <b>{focus.basketNet===null?'—':`${focus.basketNet>0?'+':''}${num(focus.basketNet/1e8)} 亿元`}</b></span>}{(view==='table'||mode==='margin')&&<span>融资净买入 <b>{focus.marginNet===null?'—':`${focus.marginNet>0?'+':''}${num(focus.marginNet/1e8)} 亿元`}</b></span>}{!locked&&hover===null&&date&&date!==focus.date&&<span className="readout-date-note">所选日暂无记录</span>}</>:<span>所选区间暂无已核验记录</span>}</div>
    <ChartSelectionActions date={focus?.date} locked={locked} onClear={clear}/>
    <div id="overview-chart-panel" role="tabpanel" aria-labelledby="overview-chart-tab" hidden={view!=='trend'}><div className="overview-legend"><span><i/>沪深成交额</span><span className="mean"><i/>20日均额</span>{mode!=='baseline'&&<span className="bar-key">柱：{flowLabel}</span>}</div>
      <TimeSeriesPlot dates={plot.dates} lines={plot.lines} bars={plot.bars} leftLabel={mode==='baseline'?'成交额 / 均额 · 万亿元':'左轴：成交额 · 万亿元'} rightLabel={`右轴：${flowLabel} · 亿元`} label="成交额与资金同日联动图" active={active} onHover={onHover} onSelect={pin} tooltipUnit="万亿元" barTooltipUnit="亿元" locked={locked} onClear={clear}/>
      {!!pts.length&&<label className="chart-scrubber"><span>拖动精调交易日</span><input type="range" aria-label="总览联动交易日" min={0} max={pts.length-1} value={Math.max(0,active)} style={{'--scrub-progress':`${Math.max(0,active)/Math.max(1,pts.length-1)*100}%`} as CSSProperties} onChange={e=>pin(Number(e.target.value))}/><strong>{focus?.date??'—'}</strong></label>}
    </div>
    <div id="overview-table" role="tabpanel" aria-labelledby="overview-table-tab" hidden={view!=='table'}>{view==='table'&&<><p className="comparison-source-dates">ETF截至 {basketMeta?.asOf??'待齐'} · 融资截至 {marginMeta?.asOf??'待齐'}{basket.historyLoading||margin.historyLoading?' · 加载中…':''}</p><DailyComparisonTable rows={pts} activeDate={focus?.date} onPick={d=>pin(pts.findIndex(p=>p.date===d))}/></>}</div>
    {downloadError&&<p className="fine" role="status">{downloadError}</p>}
  </section>;
}
