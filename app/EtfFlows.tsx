"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Download,RefreshCw} from "lucide-react";
import {isNewerSnapshot,readCachedSnapshot,readVerifiedSnapshot,writeCachedSnapshot} from "@/lib/dataDelivery";
import {useObservation} from "./ObservationContext";
import {asOfIndex} from "@/lib/observation";
import SectionInfo from './SectionInfo';
import {navigationGroups} from "@/lib/navigation";
import {startSnapshotPolling} from '@/lib/refreshPolicy';
import {validEtfFlows,parseEtfFlowArchive,type EtfFlowArchive,type EtfFlowSnapshot,type EtfFlowRow} from "@/lib/etfFlows";

const number=(value:number)=>value.toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:2});
function saveCsv(snapshots:EtfFlowSnapshot[],row?:EtfFlowRow){
  const field=(value:string|number|boolean)=>`"${String(value).replace(/"/g,'""')}"`;
  const header="统计交易日,排名,ETF代码,ETF名称,基金全称,资金净流入(亿元),同日成交额(亿元),成交额交易日,净流入来源,净流入来源链接,成交额来源链接,核验时间(UTC),数据口径";
  const lines=snapshots.flatMap(s=>s.rows.filter(r=>!row||r.code===row.code).map(r=>
    [s.asOf,r.rank,r.code,r.name,r.fullName,r.netInflowYi,r.turnoverYi,r.turnoverDate,
      s.source,s.sourceUrl,r.turnoverSourceUrl,s.generatedAt,s.method].map(field).join(",")));
  const url=URL.createObjectURL(new Blob(["\ufeff",header,"\r\n",lines.join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;
  a.download=`ETF净流入${row?`_${row.code}`:"前20"}_${snapshots[0].asOf}${snapshots.length>1?`_${snapshots.at(-1)!.asOf}`:""}.csv`;
  a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export default function EtfFlows({refreshKey,marketDate}:{refreshKey?:string;marketDate?:string}){
  const {date}=useObservation();
  const [latestSnapshot,setSnapshot]=useState<EtfFlowSnapshot|null>(null);
  const [archive,setArchive]=useState<EtfFlowSnapshot[]|null>(null);
  const snapshot=date&&latestSnapshot&&date<latestSnapshot.asOf
    ?archive?.[asOfIndex((archive??[]).map(s=>({date:s.asOf})),date)]??null:latestSnapshot;
  const [loading,setLoading]=useState(true),[archiveLoading,setArchiveLoading]=useState(false),[error,setError]=useState("");
  const [expanded,setExpanded]=useState(false),[downloading,setDownloading]=useState(false);
  const archivePending=Boolean(date&&latestSnapshot&&date<latestSnapshot.asOf&&!archive&&!error);
  useEffect(()=>{
    document.dispatchEvent(new CustomEvent('polaris:etf-flows-status',{detail:loading||archiveLoading}));
  },[loading,archiveLoading]);
  useEffect(()=>()=>{document.dispatchEvent(new CustomEvent('polaris:etf-flows-status',{detail:false}));},[]);
  const refresh=useCallback(async(signal?:AbortSignal)=>{
    setLoading(true);
    const cached=readCachedSnapshot<EtfFlowSnapshot>("polaris-etf-flows-v1",value=>{
      if(!validEtfFlows(value))throw Error("ETF 榜单缓存未通过核验");
    });
    if(cached)setSnapshot(previous=>!previous||!isNewerSnapshot(previous,cached)?cached:previous);
    try{
      const result=await readVerifiedSnapshot<EtfFlowSnapshot>("etf-flows.json",value=>{
        if(!validEtfFlows(value))throw Error("ETF 榜单未通过日期、排名与成交额校验");
      },{cached,signal,timeoutMs:7000,onVerified:next=>{
        setSnapshot(previous=>!previous||!isNewerSnapshot(previous,next.data)?next.data:previous);
        if(next.source!=="cache")writeCachedSnapshot("polaris-etf-flows-v1",next.data);
      }});
      if(!signal?.aborted){
        setSnapshot(previous=>!previous||!isNewerSnapshot(previous,result.data)?result.data:previous);
        if(result.source!=="cache")writeCachedSnapshot("polaris-etf-flows-v1",result.data);
        setError(result.stale?"榜单当前为本机已核验缓存，最新发布状态待确认。":"");
      }
    }catch(e){if(!signal?.aborted)setError(e instanceof Error?e.message:"ETF 榜单获取失败");}
    finally{if(!signal?.aborted)setLoading(false);}
  },[]);
  useEffect(()=>{const controller=new AbortController();void refresh(controller.signal);
    const again=()=>{setArchive(null);void refresh(controller.signal);};document.addEventListener("polaris:refresh",again);
    const stop=startSnapshotPolling(()=>refresh(controller.signal));
    return()=>{controller.abort();stop();document.removeEventListener("polaris:refresh",again);};},[refresh]);
  useEffect(()=>{setArchive(null);},[latestSnapshot?.asOf]);
  const archiveRequest=useRef<Promise<EtfFlowSnapshot[]>|null>(null);
  const readArchive=useCallback(()=>{
    if(!archiveRequest.current){
      const key='polaris-etf-archive-v1';
      const validate=(value:unknown)=>{
        const parsed=parseEtfFlowArchive(value),metadata=value as EtfFlowArchive;
        if(parsed.asOf!==metadata.asOf||parsed.generatedAt!==metadata.generatedAt)throw Error('历史榜单缓存日期不一致');
      };
      archiveRequest.current=readVerifiedSnapshot<EtfFlowArchive>('etf-flows-history.json',validate,{
        cached:readCachedSnapshot<EtfFlowArchive>(key,validate),normalize:parseEtfFlowArchive,
        onVerified:next=>{setArchive(next.data.sessions);if(next.source!=='cache')writeCachedSnapshot(key,next.data);},
      }).then(result=>result.data.sessions).finally(()=>{archiveRequest.current=null;});
    }
    return archiveRequest.current;
  },[]);
  useEffect(()=>{
    if(!date||!latestSnapshot||date>=latestSnapshot.asOf||archive)return;
    let alive=true;
    setArchiveLoading(true);
    void readArchive().then(sessions=>{if(alive){setArchive(sessions);setError("");}}).catch(()=>{if(alive)setError("所选日前的榜单暂不可用；不以之后的榜单代替。");})
      .finally(()=>{if(alive)setArchiveLoading(false);});
    return()=>{alive=false;setArchiveLoading(false);};
  },[date,latestSnapshot,archive,readArchive]);
  const downloadArchive=async()=>{
    if(!snapshot)return;setDownloading(true);
    try{const sessions=await readArchive();setArchive(sessions);saveCsv(sessions);setError("");}
    catch(e){setError(e instanceof Error?e.message:"历史下载失败");}
    finally{setDownloading(false);}
  };
  return <section className={`panel etf-flows ${expanded?"flow-expanded":""}`} id="etf-inflows">
    <div className="panel-header"><div><p className="eyebrow">ETF DAILY NET INFLOWS</p>
      <h3>{navigationGroups[2].links.find(l=>l.id==='etf-inflows')!.label}</h3><p className="flow-subtitle">申赎估算 · 亿元</p></div>
      <div className="flow-actions"><SectionInfo label="ETF净流入前20"><p>按数据源净申购赎回估算金额降序排列，资金净流入与二级市场主力资金流向分开统计。成交额匹配榜单同一交易日。</p>{snapshot&&<><p className="fine">净流入：<a href={snapshot.sourceUrl} target="_blank" rel="noreferrer">{snapshot.source}</a>；同日成交额：腾讯财经日线。净流入采用数据源申赎估算原值，与二级市场主力资金流向、成交额分开统计。核验：{new Date(snapshot.generatedAt).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"})}（北京时间）。申赎统计通常晚于收盘行情，未发布或未通过核验时保留最近合格榜单。历史从首次成功采集起累计，最多保留 300 期。</p></>}</SectionInfo><button className="data-export" onClick={()=>snapshot&&saveCsv([snapshot])} disabled={!snapshot}><Download size={14}/>下载本期</button>
        <button className="data-export" onClick={downloadArchive} disabled={!snapshot||downloading}><Download size={14}/>{downloading?"下载中…":"下载历史"}</button>
        <button className="data-export icon-only" onClick={()=>void refresh()} disabled={loading} title="重新读取已核验榜单" aria-label="刷新 ETF 榜单"><RefreshCw size={14} className={loading?"spinning":""}/></button></div>
    </div>
    {snapshot?<>
      <div className="flow-date"><strong>统计交易日 · {snapshot.asOf}</strong><span>已核验 {snapshot.universeCount.toLocaleString("zh-CN")} 只的数据源排名</span></div>

      <table className="flow-table"><thead><tr><th scope="col">排名</th><th scope="col">代码 / ETF 名称</th><th scope="col">资金净流入</th><th scope="col">同日成交额</th><th scope="col"><span className="sr-only">下载</span></th></tr></thead>
        <tbody id="etf-ranking-rows">{snapshot.rows.map(row=><tr key={row.code}><td className="flow-rank">{String(row.rank).padStart(2,"0")}</td>
          <td className="flow-name"><a href={`https://fund.stockstar.com/funds/${row.code}.shtml`} target="_blank" rel="noreferrer" title={row.fullName}>{row.name}</a><span>{row.code}</span></td>
          <td className="flow-amount flow-inflow"><small>净流入</small><strong>+{number(row.netInflowYi)}</strong><i style={{width:`${row.netInflowYi/snapshot.rows[0].netInflowYi*100}%`}}/></td>
          <td className="flow-amount"><small>成交额</small><strong>{number(row.turnoverYi)}</strong></td>
          <td className="flow-download"><button className="data-export icon-only" title={`下载 ${row.code} 本期数据`} aria-label={`下载 ${row.name} 数据`} onClick={()=>saveCsv([snapshot],row)}><Download size={13}/></button></td></tr>)}</tbody></table>
      <button className="flow-mobile-more" aria-expanded={expanded} aria-controls="etf-ranking-rows" onClick={()=>setExpanded(!expanded)}>{expanded?"收起明细":`展开全部 ${snapshot.rows.length} 只 ETF`}</button>

    </>:<p className="empty">{loading||archiveLoading||archivePending?"正在读取已核验 ETF 榜单…":date?`所选 ${date} 暂无已核验榜单，不使用未来数据。`:"ETF 榜单暂缺，请稍后刷新"}</p>}
    {error&&<p className="fine" role="status">{error}{snapshot?"；保留上次核验结果。":"。"}</p>}
  </section>;
}
