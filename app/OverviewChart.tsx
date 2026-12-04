"use client";
import {useMemo,useState,type CSSProperties} from 'react';
import type {Day} from '@/lib/market';
import {useObservation} from './ObservationContext';
import {useBasket} from './BasketData';
import {useMargin} from './MarginPanel';
import {useChartWidth} from './useChartWidth';
import {downloadCsv} from '@/lib/downloadCsv';
import {selectChartRange} from '@/lib/chartRange';
import ChartRange,{RangeCoverage} from './ChartRange';
import {asOfIndex} from '@/lib/observation';
const num=(v:number,d=2)=>v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d});
export default function OverviewChart({days,provisional,onDownload}:{days:Day[];provisional:string|null;onDownload:()=>void}){
  const {date,selectDate}=useObservation(),basket=useBasket(),margin=useMargin(),{ref,width:w}=useChartWidth();
  const [period,setPeriod]=useState('3m'),[mode,setMode]=useState<'baseline'|'basket'|'margin'>('baseline'),[hover,setHover]=useState<number|null>(null);
  const selection=selectChartRange(days,period),pts=selection.points,p=42,right=w-16,h=mode==='baseline'?218:310,top=24,upperBottom=mode==='baseline'?h-28:174,lowerTop=212,lowerBottom=h-25;
  const basketByDate=useMemo(()=>new Map(basket.points.map(p=>[p.date,p.net])),[basket.points]);
  const marginByDate=useMemo(()=>new Map(margin.points.map(p=>[p.date,p.net])),[margin.points]);
  const valueAt=(d:string)=>mode==='basket'?basketByDate.get(d):marginByDate.get(d);
  const values=pts.flatMap(d=>[d.total,...(d.avg20!==undefined&&d.date!==provisional?[d.avg20]:[])]),max=Math.max(1,...values)*1.08;
  const lowValues=pts.map(d=>valueAt(d.date)).filter((v):v is number=>v!=null),lo=Math.min(0,...lowValues),hi=Math.max(1,...lowValues);
  const x=(i:number)=>p+i/Math.max(1,pts.length-1)*(right-p),y=(v:number)=>upperBottom-v/max*(upperBottom-top),ly=(v:number)=>lowerBottom-(v-lo)/(hi-lo||1)*(lowerBottom-lowerTop);
  const selected=asOfIndex(pts,date),active=hover??selected,focus=pts[active];
  const pointAt=(clientX:number,rect:DOMRect)=>Math.max(0,Math.min(pts.length-1,Math.round(((clientX-rect.left)/rect.width*w-p)/(right-p)*(pts.length-1))));
  let avgPath='',gap=true;pts.forEach((d,i)=>{if(d.avg20===undefined||d.date===provisional){gap=true;return;}avgPath+=`${gap?'M':'L'}${x(i)},${y(d.avg20)} `;gap=false;});
  return <section id="overview-trend" className="panel overview-chart"><div className="panel-header"><div><h3>成交与资金观察</h3><p className="fine">同日对齐 · 选择交易日可同步全页数据</p></div><div className="flow-actions"><button className="data-export" onClick={onDownload} disabled={!days.length}>下载成交历史</button>{mode!=='baseline'&&<button className="data-export" disabled={!pts.length} onClick={()=>downloadCsv(`成交资金联动_${pts[0]?.date}_${pts.at(-1)?.date}`,['交易日','沪深成交额(亿元)','20日均额(亿元)','关联指标','净申赎或净买入(元)','ETF观察组','ETF观察池版本','ETF核验时间UTC','融资核验时间UTC'],pts.map(p=>[p.date,p.total,p.date===provisional?null:p.avg20,mode==='basket'?'关联宽基ETF净申赎估算':'融资净买入',valueAt(p.date),mode==='basket'?basket.group:'',basket.data?.poolVersion,basket.data?.generatedAt,margin.snapshot?.generatedAt]))}>下载联动数据</button>}</div></div>
    <div className="overview-chart-controls"><div className="segmented" role="group" aria-label="总览关联指标">{([['baseline','成交与均量'],['basket','宽基ETF申赎'],['margin','融资净买入']] as const).map(([key,label])=><button key={key} aria-pressed={mode===key} onClick={()=>{setMode(key);setHover(null);}}>{label}</button>)}</div><ChartRange label="总览时间尺度" value={period} onChange={key=>{setPeriod(key);setHover(null);}}/></div>
    <div className="overview-legend"><span><i/>沪深成交额 · 万亿元</span><span className="mean"><i/>20日均额</span>{mode!=='baseline'&&<span className="bar-key">下图：{mode==='basket'?`${basket.group==='core'?'基础23只':basket.group==='extended'?'扩展11只':'全部34只'}宽基ETF净申赎`:'融资净买入'} · 亿元</span>}</div>
    <RangeCoverage selection={selection}/>
    <div className="overview-chart-readout chart-focus-readout" role="status">{focus?<><strong>{focus.date}</strong><span>成交额 <b>{num(focus.total/10000)} 万亿</b></span><span>20日均额 <b className={focus.date===provisional||focus.avg20===undefined?"is-unavailable":undefined}>{focus.date===provisional?'待收盘核实':focus.avg20!==undefined?`${num(focus.avg20/10000)} 万亿`:'暂无完整20日均额'}</b></span>{mode!=='baseline'&&<span>{mode==='basket'?'ETF净申赎':'融资净买入'} <b className={valueAt(focus.date)==null?"is-unavailable":undefined}>{valueAt(focus.date)==null?'同日数据待齐':`${valueAt(focus.date)!>0?'+':''}${num(valueAt(focus.date)!/1e8)} 亿元`}</b></span>}{hover===null&&date&&date!==focus.date&&<span className="readout-date-note">所选 {date} 无行情记录，显示此前最近记录</span>}</>:<span>所选日不在当前曲线范围，可切换“全部”。</span>}</div>
    <div className="overview-plot" ref={ref}>{pts.length>1?<svg viewBox={`0 0 ${w} ${h}`} style={{height:h}} role="img" aria-label="成交额与资金同日联动图" onPointerMove={e=>setHover(pointAt(e.clientX,e.currentTarget.getBoundingClientRect()))} onPointerLeave={()=>setHover(null)} onClick={e=>selectDate(pts[pointAt(e.clientX,e.currentTarget.getBoundingClientRect())].date)}>
      {[0,.5,1].map(t=><g key={t}><line x1={p} x2={right} y1={top+t*(upperBottom-top)} y2={top+t*(upperBottom-top)} stroke="#30504f" strokeDasharray="3 6"/><text x={p-7} y={top+t*(upperBottom-top)+4} textAnchor="end" fill="#abc3c1" fontSize="13">{num(max*(1-t)/10000,1)}</text></g>)}
      <path d={pts.map((d,i)=>`${i?'L':'M'}${x(i)},${y(d.total)}`).join(' ')} stroke="#75e4cd" strokeWidth="2.5" fill="none"/>
      <path d={avgPath} stroke="#d6bc80" strokeWidth="1.7" strokeDasharray="5 4" fill="none"/>
      {mode!=='baseline'&&<><line x1={p} x2={right} y1={ly(0)} y2={ly(0)} stroke="#79968c"/><text x={p-7} y={ly(0)+4} textAnchor="end" fill="#abc3c1" fontSize="13">0</text>{pts.map((d,i)=>{const v=valueAt(d.date);return v==null?null:<rect key={d.date} x={x(i)-Math.max(.3,(right-p)/pts.length*.32)} y={Math.min(ly(v),ly(0))} width={Math.max(.6,(right-p)/pts.length*.64)} height={Math.max(1,Math.abs(ly(v)-ly(0)))} fill={v>=0?'#75d9bf':'#dfb77b'}/>;})}</>}
      {focus&&<line x1={x(active)} x2={x(active)} y1={top} y2={h-18} stroke="#d6f7eb" strokeDasharray="3 4"/>}
    </svg>:<p className="empty">读取已核验历史后显示趋势。</p>}</div>
    {!!pts.length&&<><div className="chart-axis"><span>{pts[0].date}</span><span>{pts.at(-1)!.date}</span></div><label className="chart-scrubber"><span>拖动核对交易日</span><input type="range" aria-label="总览联动交易日" min={0} max={pts.length-1} value={Math.max(0,selected)} style={{'--scrub-progress':`${Math.max(0,selected)/Math.max(1,pts.length-1)*100}%`} as CSSProperties} onChange={e=>{setHover(null);selectDate(pts[Number(e.target.value)].date);}}/><strong>{date??days.at(-1)?.date}</strong></label></>}

    {mode!=='baseline'&&<p className="fine">两图共享日期，各用独立纵轴；缺失不补零。{mode==='basket'?'宽基ETF为观察池全市场申赎估算，不能据此断定国家队当天买卖。':'融资为沪深共同统计日，未发布的日期留空。'}</p>}
  </section>;
}
