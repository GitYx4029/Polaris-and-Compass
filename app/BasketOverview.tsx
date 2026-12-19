"use client";
import {useBasket} from './BasketData';
import {useObservation} from './ObservationContext';
import {isNewerSnapshot} from '@/lib/dataDelivery';
import SectionInfo from './SectionInfo';

export default function BasketOverview({marketDate}:{marketDate?:string}){
  const {date}=useObservation();
  const {group,summary,data,points,loading,historyLoading,error}=useBasket();
  const current=summary&&(!data||!isNewerSnapshot(data,summary))?summary.groups[group]:null;
  const wanted=date??marketDate;
  const row=current?.points.find(p=>p.date===wanted)??points.find(p=>p.date===wanted);
  const net=row?.net;
  const count=current?.count??data?.funds.filter(f=>group==='all'||f.group===group).length;
  const groupLabel={core:'基础',extended:'扩展',all:'全部'}[group];
  const asOf=current?summary?.asOf:data?.asOf;
  const status=loading||historyLoading?'读取中':error?'数据暂不可用':wanted&&asOf&&wanted>asOf?'待更新':row?'未齐':'暂无记录';
  return <article className="basket-overview" aria-label="国家队关联ETF当日净买入估算">
    <div className="basket-overview-heading"><strong>国家队关联 ETF</strong><span>当日净买入估算</span></div>
    <div className="basket-overview-number" data-sign={net==null||!net?'none':net>0?'in':'out'}>
      {net==null?'—':(net>0?'+':'')+(net/1e8).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})}<small>亿元</small>
    </div>
    <p>{row?.date??wanted??'—'} · {groupLabel}{count!=null?count+'只':''}｜{net==null?status:'净申赎'}</p>
    <div className="basket-overview-actions"><a href="#basket-trend">看明细</a>
    <SectionInfo label="国家队关联 ETF"><p>按观察池内各 ETF 经折算调整的份额变化和当日单位净值估算，正值为净申购，负值为净赎回。涵盖所有投资者，无法识别汇金等国家队机构的当日买卖。</p><p>随 ETF 页观察组和全页日期切换。数据未齐时不沿用上一日金额。</p></SectionInfo></div>
  </article>;
}
