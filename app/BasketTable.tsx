"use client";
import {useCallback,useEffect,useMemo,useState,type CSSProperties} from 'react';
import {Download} from 'lucide-react';
import {downloadCsv} from '@/lib/downloadCsv';
import {downloadBasket} from '@/lib/basketCsv';
import {stageValues,observationDirection} from '@/lib/observation';
import {dailyBasketRows,recentPage} from '@/lib/etfPresentation';
import type {BasketPoint,BasketSnapshot} from '@/lib/etfBasket';
import {useObservation} from './ObservationContext';
import TableColumns,{TableDate} from './TableColumns';
import BasketFundDetail from './BasketFundDetail';

const number=(v:number|null,d=2)=>v===null?'—':v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
const amount=(v:number|null)=>v===null?'—':`${v>0?'+':''}${number(v/1e8)}`;
export type BasketTableMode='funds'|'daily'|'matrix';
export default function BasketTable({data,points,before,focus,group,mode,onModeChange:setMode,initialCategory='全部指数'}:{data:BasketSnapshot;points:BasketPoint[];before:BasketPoint[];focus?:BasketPoint;group:'core'|'extended'|'all';mode:BasketTableMode;onModeChange:(mode:BasketTableMode)=>void;initialCategory?:string}){
  const {selectDate}=useObservation();
  const [category,setCategory]=useState(initialCategory),[query,setQuery]=useState(''),[code,setCode]=useState<string|null>(null),[page,setPage]=useState(0),[cell,setCell]=useState<{date:string;name:string;value:number|null}|null>(null);
  const [details,setDetails]=useState(false);
  const [matrixSize,setMatrixSize]=useState(10);
  useEffect(()=>{
    const resize=()=>{
      const w=window.innerWidth;
      setMatrixSize(w<430?3:w<600?4:w<790?5:w<1100?7:10);
    };
    resize();
    window.addEventListener('resize',resize);
    return ()=>window.removeEventListener('resize',resize);
  },[]);
  useEffect(()=>{setPage(0);setCell(null);},[group,points[0]?.date,points.at(-1)?.date,points.length,mode,matrixSize]);
  const close=useCallback(()=>setCode(null),[]);
  const funds=useMemo(()=>data.funds.map((f,i)=>({f,i})).filter(({f})=>group==='all'||f.group===group),[data,group]);
  const names=[...new Set(funds.map(({f})=>f.category))];
  const fundRows=useMemo(()=>{const row=data.rows.find(r=>r[0]===focus?.date);return funds.map(({f,i})=>({f,i,q:row?.[1][i]??null,nav:row?.[2][i]??null,net:focus?.flows[i]??null,rate:focus?.rates[i]??null,stages:stageValues(before,focus?.date,p=>p.flows[i]).values}));},[data,funds,focus,before]);
  const filtered=fundRows.filter(({f})=>(category==='全部指数'||f.category===category)&&`${f.code} ${f.name} ${f.category}`.toLowerCase().includes(query.trim().toLowerCase()));
  const daily=useMemo(()=>dailyBasketRows(points),[points]);
  const matrix=recentPage(points,page,matrixSize),dayPage=recentPage(daily,page,30);
  const pagination=mode==='matrix'?matrix:dayPage;
  const changePage=(next:number)=>{setCell(null);setPage(next);};
  const max=Math.max(1,...matrix.rows.flatMap(p=>names.map(n=>Math.abs(p.groups[n]??0))));
  const exportTable=()=>{
    const meta=[data.poolVersion,data.generatedAt];
    if(mode==='funds')downloadCsv(`ETF逐只明细_${focus?.date}`,['统计日','观察组','ETF代码','名称','跟踪指数','当日净申赎(元)','近5交易日净申赎(元)','近20交易日净申赎(元)','当日份额(份)','同日单位净值(元)','份额净变化率(%)','观察池版本','核验时间UTC'],filtered.map(r=>[focus?.date,group,r.f.code,r.f.name,r.f.category,r.net,r.stages[1],r.stages[2],r.q,r.nav,r.rate,...meta]));
    if(mode==='daily')downloadCsv('宽基ETF逐日汇总',['交易日','观察组','每日净申赎(元)','所选区间累计净申赎(元)','基金总规模(元)','有效只数','应有只数','观察池版本','核验时间UTC'],daily.map(p=>[p.date,group,p.net,p.cumulative,p.scale,p.valid,p.expected,...meta]));
    if(mode==='matrix')downloadCsv('指数逐日申赎矩阵',['交易日','观察组','跟踪指数','净申赎估算(元)','观察池版本','核验时间UTC'],points.flatMap(p=>names.map(n=>[p.date,group,n,p.groups[n],...meta])));
  };
  return <section id={mode==='matrix'?'basket-matrix':'basket-table'} className="etf-data-table">
    <div className="etf-table-heading"><div className="segmented" role="group" aria-label="ETF数据表格式">{([['funds','逐只 ETF'],['daily','逐日汇总'],['matrix','指数矩阵']] as const).map(([id,label])=><button key={id} aria-pressed={mode===id} onClick={()=>{setMode(id);setPage(0);setCell(null);}}>{label}</button>)}</div><button className="data-export" disabled={!focus} onClick={exportTable}><Download size={14}/>下载此表</button></div>
    {mode==='funds'?<><div className="etf-table-filters"><label>跟踪指数<select aria-label="筛选ETF跟踪指数" value={category} onChange={e=>setCategory(e.target.value)}><option>全部指数</option>{names.map(n=><option key={n}>{n}</option>)}</select></label><label className="etf-search">查找 ETF<input type="search" aria-label="按ETF代码或名称查找" placeholder="代码 / 名称" value={query} onChange={e=>setQuery(e.target.value)}/></label><span>{filtered.length} 只 · {focus?.date??'—'}</span></div>
      <TableColumns label="逐只 ETF 数据列" primary="净申赎（亿元）" secondary="份额与净值" details={details} onChange={setDetails}/>
      <div className="etf-table-scroll fund-list" data-details={details} tabIndex={0} aria-label="ETF逐只数据表"><table><thead><tr><th>代码 / ETF 名称</th><th>当日<span className="fund-full-label">净申赎</span><small>亿元</small></th><th>近5日<small>亿元</small></th><th>近20日<small>亿元</small></th><th>当日份额<small>亿份</small></th><th>单位净值<small>元</small></th><th>份额变化率<small>%</small></th><th>数据</th></tr></thead><tbody>{filtered.map(r=><tr key={r.f.code}><th><button className="etf-name-button" onClick={()=>setCode(r.f.code)} aria-label={`查看${r.f.code} ${r.f.name}详情与出处`}><b>{r.f.code}</b><span>{r.f.name}</span><small>{r.f.category}</small></button></th><td data-direction={observationDirection(r.net)}>{amount(r.net)}</td><td data-direction={observationDirection(r.stages[1])}>{amount(r.stages[1])}</td><td data-direction={observationDirection(r.stages[2])}>{amount(r.stages[2])}</td><td>{number(r.q===null?null:r.q/1e8,4)}</td><td>{number(r.nav,4)}</td><td data-direction={observationDirection(r.rate)}>{number(r.rate)}</td><td><button className="data-export icon-only" aria-label={`下载${r.f.code}所选区间原始数据`} onClick={()=>downloadBasket(data,points,r.f.code,group)}><Download size={14}/></button></td></tr>)}</tbody></table>{!filtered.length&&<p className="empty">未找到匹配的 ETF。</p>}</div>
      <BasketFundDetail code={code} data={data} focus={focus} shown={points} group={group} onClose={close}/></>:<>
      <div className="etf-table-page"><span>{pagination.rows.length?`${pagination.rows[0].date} — ${pagination.rows.at(-1)!.date}`:'暂无记录'} · {mode==='matrix'?'亿元':'共 '+daily.length+' 个交易日'}</span><div><button disabled={pagination.page>=pagination.pages-1} onClick={()=>changePage(pagination.page+1)}>更早</button><span>{pagination.page+1}/{pagination.pages}</span><button disabled={pagination.page===0} onClick={()=>changePage(pagination.page-1)}>较近</button></div></div>
      {mode==='daily'?<div key={dayPage.page} className="etf-table-scroll fund-daily" tabIndex={0} aria-label="ETF逐日汇总表"><table><thead><tr><th>交易日</th><th>每日净申赎<small>亿元</small></th><th>区间累计<small>亿元</small></th><th>基金总规模<small>亿元</small></th><th>有效 / 应有</th><th>数据</th></tr></thead><tbody>{[...dayPage.rows].reverse().map(p=><tr key={p.date}><th><TableDate date={p.date}/></th><td data-direction={observationDirection(p.net)}>{amount(p.net)}</td><td data-direction={observationDirection(p.cumulative)}>{amount(p.cumulative)}</td><td>{number(p.scale===null?null:p.scale/1e8)}</td><td>{p.valid}/{p.expected}</td><td><button className="data-export icon-only" aria-label={`下载${p.date}ETF原始数据`} onClick={()=>downloadBasket(data,[p],undefined,group)}><Download size={14}/></button></td></tr>)}</tbody></table></div>:<>
        {cell&&<div className="etf-cell-readout" role="status"><span>{cell.date} · {cell.name} <b>{amount(cell.value)} 亿元</b></span><button className="data-export chart-apply-date" onClick={()=>selectDate(cell.date)}>以此日查看全页</button></div>}
        <div key={matrix.page} className="etf-table-scroll etf-matrix-scroll" tabIndex={0} aria-label="指数逐日净申赎表"><table><thead><tr><th>跟踪指数</th>{matrix.rows.map(p=><th key={p.date} scope="col"><TableDate date={p.date}/></th>)}</tr></thead><tbody>{names.map(n=><tr key={n}><th><button onClick={()=>{setCategory(n);setMode('funds');}}>{n}</button></th>{matrix.rows.map(p=>{const v=p.groups[n]??null;return <td key={p.date} data-direction={observationDirection(v)} style={{'--cell-opacity':v===null?0:Math.max(.08,Math.abs(v)/max*.45)} as CSSProperties}><button aria-pressed={cell?.date===p.date&&cell.name===n} onClick={()=>setCell({date:p.date,name:n,value:v})} aria-label={`${p.date} ${n}净申赎${amount(v)}亿元`}>{amount(v)}</button></td>;})}</tr>)}</tbody></table></div></>}
    </>}
  </section>;
}
