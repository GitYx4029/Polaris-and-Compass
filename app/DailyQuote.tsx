"use client";
import {useState} from 'react';
import {Share2,ChevronDown} from 'lucide-react';
import type {InvestorQuote} from '@/lib/investorQuotes';

export default function DailyQuote({quote,hidden,onShare}:{quote:InvestorQuote;hidden:boolean;onShare:()=>void}){
  const [expanded,setExpanded]=useState(false);
  return <section id="daily-quote" className={`daily-quote quote-compact ${expanded?'quote-expanded':''}`} aria-label="每日投资观点" hidden={hidden}>
    <div className="quote-head"><span className="quote-label">今日投资观点 · {quote.author}</span><div className="quote-actions"><button className="quote-export" aria-label="分享观点" onClick={onShare}><Share2 size={15}/><span>分享观点</span></button></div></div>
    <div className="quote-body"><p id="quote-text">“{quote.text}”</p><div className="quote-foot"><a href={quote.url} target="_blank" rel="noreferrer">出处：{quote.source} · {quote.locator}</a><button className="quote-expand" aria-expanded={expanded} aria-controls="quote-text" onClick={()=>setExpanded(v=>!v)}>{expanded?'收起':'展开'}<ChevronDown size={14}/></button></div><span className="quote-note">据原文意译或归纳</span></div>
  </section>;
}
