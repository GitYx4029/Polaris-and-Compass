"use client";
import {useEffect,useState} from 'react';
import {recentPage} from '@/lib/etfPresentation';
import type {DailyComparison} from '@/lib/dailyComparison';
const format=(v:number|null,signed=false)=>v===null?'—':`${signed&&v>0?'+':''}${v.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
export default function DailyComparisonTable({rows,activeDate,onPick}:{rows:readonly DailyComparison[];activeDate?:string;onPick:(date:string)=>void}){
  const [page,setPage]=useState(0);
  useEffect(()=>{setPage(0);},[rows[0]?.date,rows.at(-1)?.date,rows.length]);
  const current=recentPage(rows,page,20);
  const changePage=(next:number)=>{const result=recentPage(rows,next,20);setPage(result.page);if(result.rows.length)onPick(result.rows.at(-1)!.date);};
  return <div className="daily-comparison-table">
    <div className="comparison-table-meta"><span>金额：亿元 · 温度：% · — 表示同日记录或字段未齐</span><span>{rows.length} 个交易日</span></div>
    <div className="daily-comparison-scroll"><table aria-label="成交、ETF与融资同日数据表"><thead><tr>{['交易日','沪深成交额','20日均额','资金温度','宽基ETF净申赎','融资净买入','融资余额'].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead><tbody>
      {[...current.rows].reverse().map(row=><tr key={row.date} data-selected={activeDate===row.date}>
        <th scope="row"><button onClick={()=>onPick(row.date)} aria-label={`锁定同日数据 ${row.date}`}>{row.date}</button>{row.provisional&&<small>盘中</small>}</th>
        <td>{format(row.total)}</td><td>{format(row.avg20)}</td><td>{row.heat===null?'—':(row.heat*100).toFixed(1)}</td>
        <td data-direction={row.basketNet===null?'missing':row.basketNet>0?'positive':row.basketNet<0?'negative':'neutral'}>{format(row.basketNet===null?null:row.basketNet/1e8,true)}</td>
        <td data-direction={row.marginNet===null?'missing':row.marginNet>0?'positive':row.marginNet<0?'negative':'neutral'}>{format(row.marginNet===null?null:row.marginNet/1e8,true)}</td>
        <td>{format(row.marginBalance===null?null:row.marginBalance/1e8)}</td>
      </tr>)}
    </tbody></table>{!rows.length&&<p className="empty">当前区间暂无已核验记录。</p>}</div>
    <div className="comparison-table-pages"><button className="data-export" disabled={current.page===0} onClick={()=>changePage(current.page-1)}>较近记录</button><span>{current.page+1} / {current.pages}</span><button className="data-export" disabled={current.page>=current.pages-1} onClick={()=>changePage(current.page+1)}>较早记录</button></div>
  </div>;
}
