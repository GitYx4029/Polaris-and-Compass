"use client";
import useUrlState from './useUrlState';
import {rangeKeys} from '@/lib/observationUrl';

import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Download,RefreshCw,ChartNoAxesCombined,ChartBar,Table2} from 'lucide-react';
import {downloadBasket as download} from '@/lib/basketCsv';
import {useBasket} from './BasketData';
import {useObservation} from './ObservationContext';
import {asOfIndex,stageValues} from '@/lib/observation';
import {selectChartRange} from '@/lib/chartRange';
import ChartRange,{RangeCoverage} from './ChartRange';
import SectionInfo from './SectionInfo';
import BasketComparisons,{BasketPeriods} from './BasketComparisons';
import BasketChart from './BasketChart';
import BasketTable,{type BasketTableMode} from './BasketTable';
import {basketSum,basketAdjustments,basketSeries} from '@/lib/etfBasket';
import {isNewerSnapshot} from '@/lib/dataDelivery';
const number=(v:number,d=2)=>v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
const amount=(v:number|null)=>v===null?'—':`${v>0?'+':''}${number(v/1e8)}`;
export default function EtfBasket({active=true}:{active?:boolean}){
 const {data,summary,error,loading:summaryLoading,historyLoading,refresh,ensureHistory,group,setGroup,points:all,focus}=useBasket();
 const loading=summaryLoading||historyLoading;
 const {date,view:workspace}=useObservation();
 useEffect(()=>{if(active&&workspace==='etf'&&location.hash!=='#etf-inflows')void ensureHistory().catch(()=>{});},[active,workspace,ensureHistory,summary]);
 const [window,setWindow]=useUrlState<string>('basketRange','1y',rangeKeys),[start,setStart]=useUrlState<string>('basketStart','',undefined,true),[end,setEnd]=useUrlState<string>('basketEnd','',undefined,true);
 const downloadMenu=useRef<HTMLDetailsElement>(null);
 const [view,setView]=useState<'trend'|'comparison'|'table'>('trend'),[chartMode,setChartMode]=useState<'flow'|'scale'>('flow'),[tableMode,setTableMode]=useState<BasketTableMode>('funds'),[category,setCategory]=useState('全部指数');
 useEffect(()=>{const reveal=(id:string)=>{if(id==='basket-comparison'||id==='basket-periods')setView('comparison');else if(['basket-table','basket-matrix','basket-details'].includes(id)){setView('table');setTableMode(id==='basket-matrix'?'matrix':'funds');setCategory('全部指数');}else if(id==='basket-scale'){setView('trend');setChartMode('scale');}else if(id==='etf-basket'||id==='basket-trend'){setView('trend');setChartMode('flow');}};reveal(location.hash.slice(1));const handler=(e:Event)=>reveal((e as CustomEvent<string>).detail);document.addEventListener('polaris:reveal',handler);return()=>document.removeEventListener('polaris:reveal',handler);},[]);
 const changeView=useCallback((next:'trend'|'comparison'|'table')=>{
   setView(next);const id=next==='trend'?'basket-trend':next==='comparison'?'basket-comparison':'basket-table';
   if(globalThis.location.hash!==`#${id}`)globalThis.history.replaceState(globalThis.history.state,'',`#${id}`);
 },[]);
 useEffect(()=>{if(downloadMenu.current)downloadMenu.current.open=false;},[active,view]);
 useEffect(()=>{
   const outside=(event:PointerEvent)=>{if(downloadMenu.current?.open&&!downloadMenu.current.contains(event.target as Node))downloadMenu.current.open=false;};
   const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&downloadMenu.current?.open){downloadMenu.current.open=false;downloadMenu.current.querySelector('summary')?.focus();}};
   document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
   return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[]);
 const before=useMemo(()=>all.slice(0,asOfIndex(all,date)+1),[all,date]);
 const selection=useMemo(()=>selectChartRange(before,window,window==='custom'?start:undefined,window==='custom'?end:undefined),[before,window,start,end]),shown=selection.points;
 const stages=useMemo(()=>stageValues(before,focus?.date,p=>p.net),[before,focus]);
 const rangeNet=useMemo(()=>basketSum(shown),[shown]),completeCount=shown.filter(p=>p.net!==null).length;
 const openCategory=useCallback((name:string)=>{setCategory(name);setTableMode('funds');changeView('table');requestAnimationFrame(()=>document.getElementById('basket-view-tabs')?.scrollIntoView({block:'start',behavior:'smooth'}));},[changeView]);
 const preview=!date||date>=(summary?.asOf??'9999')?summary?.groups[group]:undefined;
 const usePreview=!!preview&&(!data||!!summary&&isNewerSnapshot(summary,data));
 const displayFocus=usePreview?preview!.points.at(-1):focus,displayNet20=usePreview?preview!.stages.values[2]:data?stages.values[2]:null;
 const downloadMetric=async(kind:'day'|'20'|'scale')=>{try{const full=await ensureHistory();if(summary&&isNewerSnapshot(summary,full))throw Error('完整历史尚未同步，请稍后重试。');const points=basketSeries(full,group).slice(1),past=points.slice(0,asOfIndex(points,date)+1);download(full,kind==='20'?past.slice(-20):past.slice(-1),undefined,group);}catch{}};
 const keyMetrics=<div className="etf-key-metrics"><div><span>当日净申赎<button aria-label="下载当日ETF原始数据" onClick={()=>void downloadMetric('day')}><Download size={13}/></button></span><strong data-direction={displayFocus?.net==null?'missing':displayFocus.net>0?'positive':displayFocus.net<0?'negative':'neutral'}>{amount(displayFocus?.net??null)}<small>亿元</small></strong></div><div><span>20日净申赎<button aria-label="下载近20日ETF原始数据" onClick={()=>void downloadMetric('20')}><Download size={13}/></button></span><strong data-direction={displayNet20===null?'missing':displayNet20>0?'positive':displayNet20<0?'negative':'neutral'}>{amount(displayNet20)}<small>亿元</small></strong></div><div><span>基金总规模<button aria-label="下载基金总规模原始数据" onClick={()=>void downloadMetric('scale')}><Download size={13}/></button></span><strong>{displayFocus?.scale==null?'—':number(displayFocus.scale/1e8)}<small>亿元</small></strong></div></div>;
 if(!data||usePreview)return <section id="etf-basket" className="panel basket-panel etf-workspace"><div className="panel-header etf-main-heading"><h3>汇金相关宽基 ETF 观察</h3></div>{keyMetrics}<p className="comparison-source-dates">统计 {displayFocus?.date??'等待数据'}</p><div className="etf-utility-toolbar"><label className="basket-select">观察池<select aria-label="选择ETF观察组" value={group} onChange={e=>setGroup(e.target.value as typeof group)}><option value="core">基础23只</option><option value="extended">扩展11只</option><option value="all">全部34只</option></select></label><button className="data-export" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={15}/>重新读取</button></div><p className="empty" role="status">{loading?'正在读取已核验的观察篮子历史…':'数据尚未齐备，请稍后重试。'}</p>{error&&<p className="fine">{error}</p>}</section>;
 return <section id="etf-basket" className="panel basket-panel etf-workspace" aria-hidden={!active}>
    <div className="panel-header etf-main-heading"><h3>汇金相关宽基 ETF 观察</h3></div>
    {keyMetrics}
    <div className="flow-date"><strong>统计交易日 · {focus?.date??"所选日前暂无记录"}</strong><span>观察 {data.funds.length} 只 · 所选组有效 {focus?.valid}/{focus?.expected}</span></div>
    {data.pending&&<p className="fine" role="status">部分来源待补采；保留上次完整数据。最近尝试 {new Date(data.pending.checkedAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"})}（北京时间）。</p>}

    {date&&focus&&date!==focus.date&&<p className="fine">所选 {date} 尚无完整记录；以下统计明确截至 {focus.date}，未混入后续日期。</p>}


 <div className="etf-utility-toolbar"><label className="basket-select">观察池<select aria-label="选择ETF观察组" value={group} onChange={e=>setGroup(e.target.value as typeof group)}><option value="core">基础23只</option><option value="extended">扩展11只</option><option value="all">全部34只</option></select></label><div className="flow-actions"><SectionInfo label="宽基ETF观察"><p><a href="#guide-etf-basket">查看指标解读参考</a></p><p>公开持仓关联标的与扩展观察池 · 所选宽基观察池净申赎估算；不能据此断定国家队当天买卖。</p><p>区间累计随图表窗口变化，近20日累计始终使用最近20个完整交易日。已核实折算按公告比例调整前日基准；历史按当前观察池回溯，尚未成立或上市的产品不计，首个份额记录只作基准。</p><p>每日净申赎与区间累计共用日期、各用独立纵轴。篮子基金总规模为全部投资者持有的基金总规模，非汇金持仓，切换“基金总规模”可查看同步曲线。</p><details><summary>来源、观察池与核验记录</summary><p>份额：<a href={data.sources.sh} target="_blank" rel="noreferrer">上交所</a>／<a href={data.sources.sz} target="_blank" rel="noreferrer">深交所</a>；单位净值：<a href={data.sources.nav} target="_blank" rel="noreferrer">东方财富／天天基金</a>，并与新浪历史单位净值交叉核对。计算使用份额原值和同日单位净值，缺失不填零、不以前日净值代替。</p><p>观察池 {data.poolVersion}；参考<a href={data.referenceUrl} target="_blank" rel="noreferrer">宽基ETF观察名单</a>，基础23只与扩展11只分别统计。已附持仓原文的记录仅证明披露基准日的持仓，不代表当前仍持有；其余名单不冒称已核实。</p><p>{data.checks.historyMode==="archive-crosschecked"?"早期份额使用注明出处的归档，经交易所样本核对；近期重新采集交易所原始值，早期缺口独立补录，未齐日期留空。":"历史与近期份额采用交易所原始记录。"}核验 {new Date(data.generatedAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"})}（北京时间）；{data.checks.requests} 次请求／{number(data.checks.seconds)} 秒。采集独立定时执行，无大模型参与。</p><details className="basket-corrections"><summary>数据校验记录 · 份额折算与净值更正</summary><p>这些记录用于排除份额折算造成的虚假资金变化，并保留历史净值的核对依据；计算已应用相应调整。</p><ul>{basketAdjustments.map(c=><li key={c.code+c.date}><div><strong>{c.code}</strong><span>{c.date}</span></div><span>份额折算系数 <b>{c.factor}</b></span><a href={c.sourceUrl} target="_blank" rel="noreferrer">官方结果公告 ↗</a></li>)}{data.checks.navCorrections?.map(c=><li key={c.code+c.date}><div><strong>{c.code}</strong><span>{c.date}</span></div><span>历史单位净值 <b>{c.value} 元</b></span><a href={c.sourceUrl} target="_blank" rel="noreferrer">基金公司公告 ↗</a></li>)}</ul></details></details></SectionInfo><details ref={downloadMenu} className="etf-download-menu" onClick={e=>{if((e.target as Element).closest('button'))e.currentTarget.open=false;}}><summary><Download size={14}/>下载数据</summary><div><button className="data-export" onClick={()=>download(data,shown,undefined,group)} disabled={!shown.length}><Download size={14}/>下载当前区间</button><button className="data-export" onClick={()=>download(data,all,undefined,group)}><Download size={14}/>全部历史</button></div></details><button className="data-export icon-only" aria-label="刷新观察篮子数据" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={15}/></button></div></div>
 <div id="basket-view-tabs" className="etf-view-tabs" role="tablist" aria-label="宽基ETF查看方式">{([{id:'trend',label:'资金趋势',Icon:ChartNoAxesCombined},{id:'comparison',label:'指数对比',Icon:ChartBar},{id:'table',label:'数据表',Icon:Table2}] as const).map(({id,label,Icon})=><button key={id} id={`basket-${id}-tab`} role="tab" aria-selected={view===id} aria-controls="basket-active-view" onClick={()=>changeView(id)}><Icon size={17}/>{label}</button>)}</div>
 <div id="basket-active-view" role="tabpanel" aria-labelledby={`basket-${view}-tab`}>
 {view!=='comparison'&&<><div className="basket-toolbar"><ChartRange label="ETF篮子时间尺度" value={window} onChange={setWindow}><button aria-pressed={window==='custom'} onClick={()=>{setWindow('custom');setStart(shown[0]?.date??before[0]?.date??'');setEnd(shown.at(-1)?.date??focus?.date??'');}}>自选</button></ChartRange></div>{window==='custom'&&<div className="basket-custom"><label>开始日期<input type="date" aria-label="观察开始日期" min={before[0]?.date} max={end||focus?.date} value={start} onChange={e=>setStart(e.target.value)}/></label><label>结束日期<input type="date" aria-label="观察结束日期" min={start||before[0]?.date} max={focus?.date} value={end} onChange={e=>setEnd(e.target.value)}/></label></div>}<RangeCoverage selection={selection}/></>}
 {view==='trend'&&<><div className="basket-range-meta"><span>区间累计 {amount(rangeNet)} 亿元 · 日均 {amount(rangeNet===null?null:rangeNet/shown.length)} 亿元</span></div>{completeCount<shown.length&&<p className="fine" role="status">该区间完整 {completeCount}/{shown.length} 日；缺失处留空，完整区间累计与日均暂不计算。</p>}<BasketChart key={`${group}:${window}:${start}:${end}`} points={shown} data={data} group={group} selectedDate={focus?.date} mode={chartMode} onModeChange={mode=>{setChartMode(mode);globalThis.history.replaceState(globalThis.history.state,'',mode==='scale'?'#basket-scale':'#basket-trend');}}/><div className="etf-next-views"><button onClick={()=>changeView('comparison')}>查看各指数与多周期对比</button><button onClick={()=>changeView('table')}>查看逐只ETF与逐日数据表</button></div></>}
 {view==='comparison'&&<><BasketPeriods id="basket-periods" showGroup={false}/><BasketComparisons onCategory={openCategory}/></>}
 {view==='table'&&<><span id="basket-details"/><BasketTable key={`${group}:${category}:${window}:${start}:${end}`} data={data} points={shown} before={before} focus={focus} group={group} mode={tableMode} onModeChange={setTableMode} initialCategory={category}/></>}
 </div>
 {error&&<p className="fine" role="status">{error}；保留上次完整结果。</p>}
 </section>;
}

export function EtfBasketReference(){return <details className="guide-block compact-fold" id="guide-etf-basket"><summary><span className="guide-index">05 · 关联宽基 ETF 申赎</span><h4>汇金相关宽基观察</h4><span className="fold-hint">展开解读</span></summary><div className="fold-content"><p className="guide-description">日终份额变化与资金承接方向 · 估算金额用亿元</p><div className="reference-list"><div><strong>单日与阶段均净申购</strong><span>当日及所选阶段份额对应的资产净增加；不代表每天都在申购。</span></div><div><strong>单日净申购，阶段仍净赎回</strong><span>当日方向转正，尚未改变阶段累计结果。</span></div><div><strong>单日净赎回，阶段仍净申购</strong><span>当日有净赎回，阶段累计仍为正。</span></div><div><strong>单日与阶段均净赎回</strong><span>当日及阶段均为净减少；不能据此认定汇金撤出。</span></div></div><p className="fine">估算＝（当日基金份额－上一交易日份额×当日折算系数）×当日单位净值，无折算时系数为1。申赎可能以证券等对价进行，并非严格现金流。二级市场交易不直接改变基金总份额；基金总规模也不是汇金持仓金额。零仅表示确认没有净份额变化，缺失另标待齐。</p><p className="fine"><a href="https://www.sse.com.cn/assortment/fund/etf/question/" target="_blank" rel="noreferrer">上交所ETF投资者问答</a> · 指标不直接生成买卖指令。</p></div></details>;}
