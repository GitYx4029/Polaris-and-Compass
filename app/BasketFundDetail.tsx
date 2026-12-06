"use client";
import {useEffect,useRef} from 'react';
import {Download,X} from 'lucide-react';
import {downloadBasket as download} from '@/lib/basketCsv';
import {basketAdjustment,type BasketSnapshot,type BasketPoint} from '@/lib/etfBasket';
const number=(v:number,d=2)=>v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
const amount=(v:number|null)=>v===null?'—':`${v>0?'+':''}${number(v/1e8)}`;
const direction=(v:number|null)=>v===null?'missing':v>0?'positive':v<0?'negative':'neutral';
export default function BasketFundDetail({code,data,focus,shown,group,onClose}:{code:string|null;data:BasketSnapshot;focus?:BasketPoint;shown:BasketPoint[];group:'all'|'core'|'extended';onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{if(code&&ref.current&&!ref.current.open)ref.current.showModal();},[code]);
 const i=data.funds.findIndex(f=>f.code===code),f=data.funds[i];
 if(!f)return null;
 const rowIndex=data.rows.findIndex(r=>r[0]===focus?.date),focusedRow=data.rows[rowIndex],focusedPrevious=data.rows[rowIndex-1];
 const flow=focus?.flows[i]??null,rate=focus?.rates[i]??null,q=focusedRow?.[1][i]??null,prev=focusedPrevious?.[1][i]??null,nav=focusedRow?.[2][i]??null;
 const adjustment=focus?basketAdjustment(f.code,focus.date):undefined;
 return <dialog ref={ref} className="etf-fund-dialog basket-panel" aria-label={`${f.code} ${f.name}数据与持仓出处`} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div className="etf-fund-dialog-body"><header><strong>{focus?.date??'暂无记录'} · 数据与持仓出处</strong><button aria-label="关闭ETF详情" onClick={onClose}><X size={18}/></button></header>
<article className="basket-fund-card" key={f.code}>
            <header><div><span className="basket-code">{f.code}</span><strong>{f.name}</strong><small>{f.group==="core"?"基础观察":"扩展观察"}</small></div><button className="data-export icon-only" aria-label={`下载${f.name}所选区间历史`} onClick={()=>download(data,shown,f.code,group)} disabled={!shown.length}><Download size={16}/></button></header>
            <dl className="basket-fund-metrics">
              <div data-direction={direction(flow)}><dt>净申赎估算 <small>亿元</small></dt><dd>{amount(flow)}</dd></div>
              <div data-direction={direction(rate)}><dt>份额净变化率 <small>%</small></dt><dd>{rate===null?"—":`${rate>0?"+":""}${number(rate)}`}</dd></div>
              <div><dt>当日基金份额 <small>亿份</small></dt><dd>{q===null?"—":number(q/1e8,4)}</dd></div>
              <div><dt>同日单位净值 <small>元</small></dt><dd>{nav===null?"—":number(nav,4)}</dd></div>
            </dl>
            <details className="basket-fund-source"><summary>持仓出处与份额口径<span>{f.evidence?.length?"已附披露原文":"持仓原文待核验"}</span></summary>
              <p>原始份额变化：{q===null||prev===null?"—":number((q-prev)/1e8,4)} 亿份。{adjustment?`当日折算系数 ${adjustment.factor}；净申赎及变化率已按折算后的可比基准计算。`:"净申赎估算使用可比份额变化与同日单位净值。"}</p>
              {f.evidence?.length?f.evidence.map((e,k)=><div className="basket-evidence" key={k}><span>{e.holder}</span><a href={e.url} target="_blank" rel="noreferrer">{e.asOf} 持仓披露 · {e.page??"查看原文"}</a><small>披露于 {e.publishedAt}；仅证明披露基准日持仓。</small></div>):<p>关联依据：参考观察名单，持仓原文待进一步核验。</p>}
            </details>
          </article>
</div></dialog>;
}
