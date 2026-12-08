"use client";
import useUrlState from './useUrlState';
import {rangeKeys} from '@/lib/observationUrl';

import {createContext,useContext,useEffect,useMemo,useState,type CSSProperties,type ReactNode} from "react";
import {isNewerSnapshot,readCachedSnapshot,readVerifiedSnapshot,writeCachedSnapshot} from "@/lib/dataDelivery";
import {Download,RefreshCw} from "lucide-react";
import {asOfIndex} from '@/lib/observation';
import {useObservation} from './ObservationContext';
import {selectChartRange} from '@/lib/chartRange';
import ChartRange,{RangeCoverage} from './ChartRange';
import TimeSeriesPlot from './TimeSeriesPlot';
import SectionInfo from './SectionInfo';
import {startSnapshotPolling} from '@/lib/refreshPolicy';
import {validateMargin,marginSeries,marginLadder,ladderLabels,marginSources,marginResearch,
  type MarginSnapshot,type MarginPoint,type LadderKey} from "@/lib/margin";

type State={snapshot:MarginSnapshot|null;points:MarginPoint[];index:number;pick:(i:number)=>void;
  loading:boolean;error:string;refresh:()=>void;marketDate?:string;ladderKey:LadderKey;setLadderKey:(key:LadderKey)=>void};
const Context=createContext<State|null>(null);
export const useMargin=()=>{const state=useContext(Context);if(!state)throw Error("融资数据上下文缺失");return state;};
const numeric=(value:number,digits=2)=>value.toLocaleString("zh-CN",{minimumFractionDigits:digits,maximumFractionDigits:digits});
const yi=(value:number)=>numeric(value/1e8),wan=(value:number)=>numeric(value/1e12,4);
const signed=(value:number,digits=2)=>`${value>0?"+":""}${numeric(value,digits)}`;

export function MarginProvider({children,marketDate}:{children:ReactNode;marketDate?:string}){
  const {date,selectDate}=useObservation();
  const [snapshot,setSnapshot]=useState<MarginSnapshot|null>(null),[loading,setLoading]=useState(true);
  const [error,setError]=useState(""),[revision,setRevision]=useState(0);
  const [ladderKey,setLadderKey]=useState<LadderKey>("intensity20");
  useEffect(()=>{
    const controller=new AbortController();let alive=true;
    const cached=readCachedSnapshot<MarginSnapshot>("polaris-margin-v1",value=>validateMargin(value));
    if(!snapshot&&cached)setSnapshot(cached);
    const run=async()=>{
      setLoading(true);
      const cachedNow=snapshot??readCachedSnapshot<MarginSnapshot>("polaris-margin-v1",value=>validateMargin(value));
      try{
        const result=await readVerifiedSnapshot<MarginSnapshot>("margin.json",value=>validateMargin(value),{
          cached:cachedNow,signal:controller.signal,timeoutMs:7000,
          onVerified:next=>{
            if(!alive)return;
            setSnapshot(previous=>!previous||!isNewerSnapshot(previous,next.data)?next.data:previous);
            if(next.source!=="cache")writeCachedSnapshot("polaris-margin-v1",next.data);
          },
        });
        if(!alive)return;
        setSnapshot(previous=>!previous||!isNewerSnapshot(previous,result.data)?result.data:previous);
        if(result.source!=="cache")writeCachedSnapshot("polaris-margin-v1",result.data);
        setError(result.stale?"融资当前为本机已核验缓存，最新发布状态待确认。":"");
      }catch(e){
        if(controller.signal.aborted)return;
        setError(e instanceof Error?e.message:"融资数据暂时无法读取；保留已核验记录，请稍后刷新。");
      }finally{if(alive)setLoading(false);}
    };
    void run();const stop=startSnapshotPolling(run);
    return()=>{alive=false;controller.abort();stop();};
    // Snapshot is deliberately not a dependency: one fetch supplies both panels.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[revision]);
  const points=useMemo(()=>snapshot?marginSeries(snapshot.history):[],[snapshot]);
  const index=asOfIndex(points,date);
  return <Context.Provider value={{snapshot,points,index,pick:i=>selectDate(points[i]?.date??null),loading,error,refresh:()=>setRevision(r=>r+1),marketDate,ladderKey,setLadderKey}}>{children}</Context.Provider>;
}

type DownloadMetric="all"|"balance"|"net"|"intensity"|"growth20";
const exportColumns:Record<DownloadMetric,[string,(p:MarginPoint)=>unknown][]>= {
  all:[],
  balance:[["沪市融资余额(元)",p=>p.sh.balance],["深市融资余额(元)",p=>p.sz.balance],["沪深融资余额(元)",p=>p.balance],
    ["沪深融券余额(元)",p=>p.short],["沪深两融余额(元)",p=>p.total]],
  net:[["融资买入额(元)",p=>p.buy],["融资偿还额_含推算模式(元)",p=>p.repay],["融资净买入(元)",p=>p.net],
    ["近5交易日融资净买入(元)",p=>p.net5],["近20交易日融资净买入(元)",p=>p.net20],["连续净买入天数_负值为净偿还",p=>p.streak]],
  intensity:[["沪深股票行情成交额_代理分母(元)",p=>p.stockTurnover],["融资交易强度_代理口径(%)",p=>p.intensity],["融资交易强度20日均值(%)",p=>p.intensity20]],
  growth20:[["融资余额近20交易日增幅(%)",p=>p.growth20]],
};
const titles:Record<DownloadMetric,string>={all:"融资与杠杆",balance:"融资与两融余额",net:"融资净买入",intensity:"融资交易强度",growth20:"融资余额增速"};
export function MarginDownload({metric="all",compact=false}:{metric?:DownloadMetric;compact?:boolean}){
  const {snapshot,points}=useMargin();
  const save=()=>{
    if(!snapshot)return;
    const columns=metric==="all"?Object.entries(exportColumns).filter(([key])=>key!=="all").flatMap(([,cols])=>cols):exportColumns[metric];
    const field=(v:unknown)=>`"${String(v??"").replaceAll('"','""')}"`;
    const head=["统计交易日",...columns.map(c=>c[0]),"范围","核验时间UTC","偿还额是否由余额推算","沪市官方偿还原值_备用模式(元)","融资历史来源","上交所核验来源","深市核验来源","股票行情来源","深市核验方式"];
    const rows=points.map(p=>[p.date,...columns.map(c=>c[1](p)),"沪深证券融资汇总，含ETF等标的",snapshot.generatedAt,!!(p.sh.repayInferred||p.sz.repayInferred),p.sh.reportedRepay,marginSources.em,marginSources.sh,p.szVerification==="emoney"?marginSources.backup:marginSources.sz,marginSources.tencent,p.szVerification==="emoney"?"东方财富与益盟同日交叉核验，待交易所复核":snapshot.checks.officialSzDates.includes(p.date)?"交易所同日核验":"交易所样本核验的历史序列"].map(field).join(","));
    const url=URL.createObjectURL(new Blob(["\ufeff",head.map(field).join(","),"\r\n",rows.join("\r\n")],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download=`${titles[metric]}_${points[0].date}_${snapshot.asOf}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return <button className={`data-export ${compact?"icon-only":""}`} onClick={save} disabled={!snapshot} aria-label={`下载${titles[metric]}历史 CSV`} title={`下载${titles[metric]}历史 CSV`}><Download size={14}/>{!compact&&"下载 CSV"}</button>;
}

function LadderBadge({metric}:{metric:LadderKey}){
  const {points,index,setLadderKey}=useMargin();const ladder=marginLadder(points,index,metric);
  return ladder?<a className="metric-mark neutral" href="#margin-reference" onClick={()=>setLadderKey(metric)}>{ladderLabels[metric][ladder.band]}</a>:<span className="margin-muted">历史样本待积累</span>;
}
export function MarginOverview(){
  const {points,index,loading,error}=useMargin(),p=points[index];
  return <article className="metric margin-overview"><div className="metric-title">融资净买入<MarginDownload metric="net" compact/></div>
    <div className="big">{p?signed(p.net/1e8):"—"}<span>亿元</span></div>
    <p className="overview-note">{p?`融资统计 ${p.date} · ${p.streak===0?"当日净额为零":`连续 ${Math.abs(p.streak)} 日${p.streak>0?"净买入":"净偿还"}`}`:loading?"正在读取融资数据…":"暂无已核验数据"}</p>
    <div className="metric-actions"><a href="#margin">融资明细</a><a href="#margin-method">解读参考</a></div>
    {error&&<p className="fine" role="status">{error}</p>}
  </article>;
}
export function MarginTrendPanel(){
  const {points,index}=useMargin();
  return <section id="margin-trends" className="margin-trend-panel"><div className="panel-header"><div><h3>融资规模与净买入</h3></div><MarginDownload/></div><MarginCharts/>{!points.length&&<p className="empty">正在读取已核验融资历史…</p>}</section>;
}
export function MarginStageSummary(){
  const {points,index}=useMargin();
  return <section className="panel finance-stage-summary"><div className="panel-header"><div><h3>融资阶梯 · 当前历史位置</h3><p className="fine">截至 {points[index]?.date??'等待数据'}</p></div><a href="#margin-reference">完整阶梯与研究依据</a></div>{(['balance','intensity20','growth20'] as const).map(key=>{
    const ladder=marginLadder(points,index,key),label={balance:'融资规模',intensity20:'融资参与 · 20日平滑',growth20:'20日增速'}[key];
    return <div className="finance-stage-row" key={key}><div><strong>{label}</strong><MarginDownload metric={key==='balance'?'balance':key==='intensity20'?'intensity':'growth20'} compact/></div>{ladder?<><div className="finance-stage-track">{ladderLabels[key].map((l,i)=><span key={l} className={ladder.band===i?'is-current':''}>{l}</span>)}</div><p className="fine">当前 {key==='balance'?`${wan(ladder.value)} 万亿元`:`${numeric(ladder.value)}%`} · {ladderLabels[key][ladder.band]}</p></>:<p className="fine">所选日前有效历史不足252日，暂不分档。</p>}</div>;
  })}</section>;
}
function MarginCharts(){
  const {points,index,pick}=useMargin(),[period,setPeriod]=useUrlState<string>('marginRange','6m',rangeKeys),[hover,setHover]=useState<number|null>(null);
  const selection=selectChartRange(points,period),shown=selection.points,from=points.length-shown.length,
    requested=hover??Math.max(from,Math.min(index,points.length-1)),active=requested-from,focus=shown[active];
  return <div className="margin-chart-area"><ChartRange label="融资图表时间尺度" value={period} onChange={key=>{setPeriod(key);setHover(null);}}/><RangeCoverage selection={selection}/>
    <div className="chart-focus-readout" role="status">{focus?<><strong>{focus.date}</strong><span>融资余额 <b>{yi(focus.balance)} 亿元</b></span><span>净买入 <b>{signed(focus.net/1e8)} 亿元</b></span><span>20 日净买入 <b>{focus.net20===undefined?"—":`${signed(focus.net20/1e8)} 亿元`}</b></span>{index<from&&<span className="readout-date-note">所选日期早于当前区间，已定位区间内首日</span>}</>:<span>暂无已核验的融资记录</span>}</div>
    <div className="combined-legend"><span><i/>融资余额</span><span className="bar-key"><i/>当日净买入</span></div>
    <TimeSeriesPlot dates={shown.map(p=>p.date)} lines={[{key:'balance',label:'融资余额',color:'#87c6ee',values:shown.map(p=>p.balance/1e8)}]} bars={{label:'当日融资净买入',values:shown.map(p=>p.net/1e8)}} leftLabel="左轴：融资余额 · 亿元" rightLabel="右轴：净买入 · 亿元" label="融资余额与净买入同日对比" includeZero={false} active={active} onHover={i=>setHover(i===null?null:from+i)} onSelect={i=>pick(from+i)}/>
    {!!shown.length&&<label className="chart-scrubber"><span>拖动核对交易日</span><input type="range" min={0} max={shown.length-1} step={1} value={Math.max(0,Math.min(active,shown.length-1))} style={{"--scrub-progress":`${Math.max(0,active)/Math.max(1,shown.length-1)*100}%`} as CSSProperties} onChange={e=>{setHover(null);pick(from+Number(e.currentTarget.value));}} aria-label="选择融资与杠杆交易日"/><strong>{focus?.date??"无历史记录"}</strong></label>}
  </div>;
}

export default function MarginPanel(){
  const {snapshot,points,index,loading,error,refresh,marketDate,setLadderKey}=useMargin(),p=points[index];
  return <section className="panel margin-panel" id="margin"><div className="fold-content"><div className="panel-header"><div><p className="eyebrow">MARGIN FINANCING / 杠杆资金</p><h3>融资与杠杆</h3></div>
    <div className="flow-actions"><SectionInfo label="融资与杠杆"><p className="fine margin-proxy-note"><strong>口径：</strong>融资买入包含股票、ETF 等证券；分母为腾讯沪深指数所带的股票市场成交额，因此“交易强度”是可比历史代理比值，不是严格股票融资占比，不与股票专属占比阈值混用。净偿还可来自现金还款，不等同卖股流出。</p><p>线柱共用交易日，融资余额和净买入使用各自纵轴；融资余额增速为相对20个交易日前的变化。</p>{snapshot&&p&&<><p>核验时间：{new Date(snapshot.generatedAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"})}（北京时间）。</p><p>余额与买入、偿还历史：<a href={marginSources.em} target="_blank" rel="noreferrer">东方财富交易所汇总记录</a>；<a href={marginSources.sh} target="_blank" rel="noreferrer">上交所</a>核验 {snapshot.checks.officialSh} 日的余额、买入和两融合计，<a href={marginSources.sz} target="_blank" rel="noreferrer">深交所</a>核验日 {snapshot.checks.officialSzDates.join("、")}{snapshot.checks.backupSz&&<>；<a href={marginSources.backup} target="_blank" rel="noreferrer">益盟备用核验</a> {snapshot.checks.backupSz.dates.join("、")}（深市单独统计；按 0.01 亿元公布精度核对余额、买入、融券及两融合计，官方历史锚点 {snapshot.checks.backupSz.anchorDate}；不替换东方财富元级原值）</>}；同日股票行情：<a href={marginSources.tencent} target="_blank" rel="noreferrer">腾讯财经</a>。源最新日期：沪 {snapshot.sourceDates.sh}、深 {snapshot.sourceDates.sz}。采集 {snapshot.checks.requests} 次请求／{snapshot.checks.seconds.toFixed(2)} 秒；独立脚本，无大模型参与。</p>{(p.sh.repayInferred||p.sz.repayInferred)&&<p>所选日使用交易所备用模式，偿还额由前日余额、买入和当日余额推算，净买入反映负债变化。深市按官方公布精度；CSV 保留沪市偿还原值及推算标记，供核对差异。</p>}{marketDate&&snapshot.asOf<marketDate&&<p>行情 {marketDate}；融资最新完整数据 {snapshot.asOf}。融资沪深按共同统计日合并，交易所发布可能晚于行情。</p>}</>}</SectionInfo><MarginDownload/><button className="data-export icon-only" onClick={refresh} disabled={loading} aria-label="刷新融资数据"><RefreshCw size={14} className={loading?"spinning":""}/></button></div></div>
    {p&&snapshot?<><div className="margin-session"><strong>融资统计 · {p.date}</strong><span>{snapshot.asOf!==p.date&&<>最新完整数据 {snapshot.asOf} · </>}{points.length} 日历史</span></div>
      {snapshot.collection?.state==="pending"&&<p className="fine margin-date-note" role="status">数据源暂时不可达，自动补采中；当前保留 {snapshot.asOf} 已核验数据。最近尝试：{new Date(snapshot.collection.checkedAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"})}（北京时间）。</p>}


      <div className="margin-cards">
        <article className="margin-stat"><div className="margin-stat-title">融资余额<MarginDownload metric="balance" compact/></div><div className="margin-number">{wan(p.balance)}<small>万亿元</small></div><LadderBadge metric="balance"/><p>两融总额 {wan(p.total)} 万亿元<br/>融券余额 {yi(p.short)} 亿元</p><a href="#margin-reference" onClick={()=>setLadderKey("balance")}>规模刻度 · 解读参考</a></article>
        <article className="margin-stat"><div className="margin-stat-title">融资净买入<MarginDownload metric="net" compact/></div><div className="margin-number">{signed(p.net/1e8)}<small>亿元</small></div><span className="metric-mark neutral">{p.streak===0?"当日净额为零":`连续 ${Math.abs(p.streak)} 日${p.streak>0?"净买入":"净偿还"}`}</span><p>近 5 日 {p.net5===undefined?"—":signed(p.net5/1e8)} 亿元<br/>近 20 日 {p.net20===undefined?"—":signed(p.net20/1e8)} 亿元</p><a href="#margin-method">负债增减 · 解读参考</a></article>
        <article className="margin-stat"><div className="margin-stat-title">融资交易强度<MarginDownload metric="intensity" compact/></div><div className="margin-number">{p.intensity===undefined?"—":numeric(p.intensity)}<small>% · 代理口径</small></div><LadderBadge metric="intensity20"/><p>20 日平滑值 {p.intensity20===undefined?"—":numeric(p.intensity20)}%</p><a href="#margin-reference" onClick={()=>setLadderKey("intensity20")}>参与刻度 · 解读参考</a></article>
        <article className="margin-stat"><div className="margin-stat-title">融资余额增速<MarginDownload metric="growth20" compact/></div><div className="margin-number">{p.growth20===undefined?"—":signed(p.growth20)}<small>% / 20 交易日</small></div><LadderBadge metric="growth20"/><a href="#margin-reference" onClick={()=>setLadderKey("growth20")}>增速刻度 · 解读参考</a></article>
      </div>

    </>:<p className="empty">{loading?"正在读取已核验融资历史…":"暂无通过校验的融资数据"}</p>}
    {error&&<p className="fine" role="status">{error}</p>}
  </div></section>;
}

const explanations:Record<LadderKey,string[]>= {
  balance:["融资占用规模处于历史低位；不等于市场底部。","融资占用规模低于多数历史时期；结合增减方向观察。","融资规模接近历史中间水平，单独不指向行情方向。","融资规模相对较大；是否拥挤还需看参与强度。","融资规模处于历史高位；不等于立即见顶。"],
  intensity20:["融资买入相对股票成交较弱；不等于已经见底。","融资参与程度偏低，回升时可观察修复是否持续。","融资参与程度接近历史中间水平，无明确冷热倾向。","融资参与较活跃，可能伴随行情延续，也可能累积拥挤。","融资参与处于历史高位；需结合净买入及价格，不能据此直接判断顶部。"],
  growth20:["余额变化速度处于历史低位；先看实际增幅的正负。","余额变化速度偏低；正值仍是扩张，负值才是收缩。","余额增速接近历史中间水平，不代表风险为零。","余额增速处于较高位置；结合净买入持续性观察。","余额增速处于历史高位；若为正值，说明扩张较快，并非自动卖出信号。"],
};
export function MarginReference(){
  const {points,index,snapshot,ladderKey:key,setLadderKey:setKey}=useMargin();
  const ladder=useMemo(()=>marginLadder(points,index,key),[points,index,key]);
  const display=(v:number)=>key==="balance"?`${wan(v)} 万亿`:`${numeric(v,2)}%`;
  return <details className="guide-block margin-reference compact-fold" id="margin-reference"><summary><span className="guide-index">04 · 融资与杠杆</span><h4>阶梯参考</h4><span className="guide-current">{ladder?`${display(ladder.value)} · ${ladderLabels[key][ladder.band]}`:"历史刻度与研究依据"}</span><span className="fold-hint">展开阶梯</span></summary><div className="fold-content"><p className="guide-description">沪深融资规模、参与强度与增速 · {points[index]?.date??"等待数据"}，与上方所选日期同步</p>
    <p className="fine">根据选定日前最多三年的历史数据划分五档，直接显示实际金额或百分比区间。分档用于观察相对历史位置，尚未验证买卖胜率；规模高不直接等于市场热。</p>
    <div className="chart-tabs margin-reference-tabs" role="group" aria-label="融资阶梯指标">{([["balance","融资规模"],["intensity20","融资参与 · 20 日平滑"],["growth20","20 日增速"]] as const).map(([metric,label])=><button key={metric} aria-pressed={key===metric} className={key===metric?"active":""} onClick={()=>setKey(metric)}>{label}</button>)}</div>
    {ladder?<><div className="margin-ladder-current">当前 <strong>{display(ladder.value)}</strong><span>{ladderLabels[key][ladder.band]}</span></div>
      <ol className="margin-ladder">{ladderLabels[key].map((label,i)=>{const range=i===0?`＜ ${display(ladder.bounds[0])}`:i===4?`≥ ${display(ladder.bounds[3])}`:`${display(ladder.bounds[i-1])} — ＜ ${display(ladder.bounds[i])}`;
        return <li key={label} className={i===ladder.band?"active":""}><div><span className="margin-step">{i+1}</span><strong>{range}</strong><b>{label}</b>{i===ladder.band&&<em>所选日</em>}</div><p>{explanations[key][i]}</p></li>;})}</ol>
    </>:<p className="empty">至少需要所选日前 252 个有效交易日，才展示阶梯。{snapshot?"可拖动上方滑轨选择近期日期。":"数据通过核验后显示。"}</p>}
    <details className="margin-research"><summary>分档方法与历史样本</summary><p>使用所选日前最多三年的有效历史数据，至少需要 252 个交易日；以 P20／P40／P60／P80 为边界划分五档。P80 表示高于约八成历史观测，不是上涨概率或买卖信号。</p>{ladder&&<p>校准样本 {ladder.start}—{ladder.end}，{ladder.count} 个有效交易日。所选值的历史位置为 P{ladder.rank.toFixed(1)}。</p>}<p>样本不含所选日及之后的数据，历史查看不使用未来数据。区间显示值四舍五入，分档使用原始精度。</p></details>
    <div className="margin-method" id="margin-method"><strong>指标与边界</strong><p>融资净买入＝融资买入额－偿还额；近 5／20 日为完整交易日累计。净偿还可能是现金还款；两融汇总不覆盖全部场外杠杆。融资交易强度采用上方明示的代理口径，仅在相同口径历史内比较。正增幅才是余额扩张，不能仅因增速处于高档就称为“快速扩张”。</p><p>原有指南针、北极星和资金温度计属于经验观察规则；新增阶梯是相对历史刻度，均不直接生成买卖指令。政策和融资标的范围变化会影响历史可比性。</p></div>
    <details className="margin-research"><summary>研究依据与来源</summary>{marginResearch.map(r=><p key={r.url}><a href={r.url} target="_blank" rel="noreferrer">{r.title}</a> · {r.date} · {r.page}<br/>{r.note}</p>)}<p><a href="https://www.sse.com.cn/aboutus/mediacenter/hotandd/c/c_20260114_10805178.shtml" target="_blank" rel="noreferrer">2026 年融资保证金政策调整</a>：制度变化可能影响不同阶段的指标水平，历史分位不保证预测能力。</p></details>
  </div></details>;
}
