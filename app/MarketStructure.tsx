"use client";
import {Download} from 'lucide-react';
import {downloadCsv} from '@/lib/downloadCsv';
export default function MarketStructure({date,sh,sz,star,etf,single}:{date?:string;sh?:number;sz?:number;star?:number;etf?:number;single?:number|null}){
  const total=sh!==undefined&&sz!==undefined?sh+sz:undefined;
  const share=(a?:number|null,b?:number)=>a!=null&&b!==undefined&&b>0?a/b*100:null;
  const shShare=share(sh,total),szShare=share(sz,total),starShare=share(star,sh),singleShare=share(single,etf);
  const display=(v:number|null)=>v==null?'待核实':`${v.toFixed(1)}%`;
  return <div className="market-scope-visual"><div className="scope-visual-title"><strong>同口径市场结构</strong><button className="data-export icon-only" disabled={!date} aria-label="下载所选日市场结构占比" onClick={()=>downloadCsv(`市场结构_${date}`,['交易日','项目','分子(亿元)','分母(亿元)','占比(%)'],[[date,'沪市/沪深',sh,total,shShare],[date,'深市/沪深',sz,total,szShare],[date,'科创板/沪市',star,sh,starShare],[date,'510300/沪深ETF',single,etf,singleShare]])}><Download size={14}/></button></div><div className="market-split-bar" aria-label={`沪市${display(shShare)}，深市${display(szShare)}`}><span style={{width:`${shShare??0}%`}}/><i style={{width:`${szShare??0}%`}}/></div><div className="market-split-labels"><span>沪市 <b>{display(shShare)}</b></span><span>深市 <b>{display(szShare)}</b></span></div><div className="market-subsets"><span>沪市内 · 科创板占比 <b>{display(starShare)}</b></span><span>ETF内 · 510300占比 <b>{display(singleShare)}</b></span></div></div>;
}
