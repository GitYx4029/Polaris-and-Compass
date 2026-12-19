"use client";
import {axisBounds,seriesPath} from '@/lib/chartSeries';
import {useMemo,useState} from 'react';
import {useChartWidth} from './useChartWidth';

export type PlotLine={key:string;label:string;color:string;values:(number|null|undefined)[];dashed?:boolean};
export type PlotBars={label:string;values:(number|null|undefined)[]};
type TooltipSeries=Pick<PlotLine,'label'|'color'|'values'>&{unit?:string};
type Props={dates:string[];lines:PlotLine[];bars?:PlotBars;leftLabel:string;rightLabel?:string;label:string;active:number;onHover:(index:number|null)=>void;onSelect:(index:number)=>void;includeZero?:boolean;height?:number;references?:{value:number;label:string}[];tooltipUnit?:string;barTooltipUnit?:string;tooltipExtras?:TooltipSeries[];selectionTooltip?:boolean;locked?:boolean;onClear?:()=>void};
const noReferences:NonNullable<Props['references']>=[];
const noTooltipExtras:TooltipSeries[]=[];
const tick=(value:number)=>value.toLocaleString('zh-CN',{maximumFractionDigits:Math.abs(value)<10?2:0});

export default function TimeSeriesPlot({dates,lines,bars,leftLabel,rightLabel,label,active,onHover,onSelect,includeZero=true,height:h=230,references=noReferences,tooltipUnit,barTooltipUnit,tooltipExtras=noTooltipExtras,selectionTooltip=false,locked=false,onClear}:Props){
  const [pointerInside,setPointerInside]=useState(false);
  const [pointerPosition,setPointerPosition]=useState<{x:number;y:number}|null>(null);
  const {ref,width:w}=useChartWidth(220),left=52,right=w-(bars?56:14),top=20,bottom=h-22;
  const lineValues=useMemo(()=>lines.flatMap(l=>l.values),[lines]);
  const bounds=useMemo(()=>axisBounds(lineValues,includeZero),[lineValues,includeZero]),barBounds=axisBounds(bars?.values??[]);
  const long=lines[0]?.key==='rolling'&&dates.length>800;
  const marks=long?(w<500?2:6):1;
  const hasValues=[...lineValues,...(bars?.values??[])].some(v=>v!=null&&Number.isFinite(v));
  const x=(i:number)=>left+i/Math.max(1,dates.length-1)*(right-left);
  const y=(v:number)=>bottom-(v-bounds.min)/(bounds.max-bounds.min||1)*(bottom-top);
  const by=(v:number)=>bottom-(v-barBounds.min)/(barBounds.max-barBounds.min||1)*(bottom-top);
  const pointer=(clientX:number,rect:DOMRect)=>Math.max(0,Math.min(dates.length-1,Math.round(((clientX-rect.left)/rect.width*w-left)/(right-left)*(dates.length-1))));
  const barWidth=Math.max(.5,(right-left)/Math.max(1,dates.length)*.65),inside=active>=0&&active<dates.length;
  // Geometry is independent of the moving cursor: hovering never rebuilds the historical paths/bars.
  const drawing=useMemo(()=><>
      {[0,.5,1].map(t=><g key={t}><line x1={left} x2={right} y1={top+t*(bottom-top)} y2={top+t*(bottom-top)} stroke="var(--view-border)" strokeDasharray="3 6"/>
        <text x={left-7} y={top+t*(bottom-top)+4} textAnchor="end" fill="var(--text-muted)" fontSize="12">{tick(bounds.max-t*(bounds.max-bounds.min))}</text>
        {bars&&<text x={right+7} y={top+t*(bottom-top)+4} textAnchor="start" fill="var(--text-muted)" fontSize="12">{tick(barBounds.max-t*(barBounds.max-barBounds.min))}</text>}
      </g>)}
      {references.filter(r=>r.value>bounds.min&&r.value<bounds.max).map(r=><g key={r.value}><line x1={left} x2={right} y1={y(r.value)} y2={y(r.value)} stroke="#81915e" strokeDasharray="5 6"/><text x={long?left+3:right-3} y={y(r.value)-5} textAnchor={long?"start":"end"} fill="var(--plot-reference)" fontSize="11">{r.label}</text></g>)}
      {bars&&<><line x1={left} x2={right} y1={by(0)} y2={by(0)} stroke="#728794" strokeOpacity=".65"/>{barBounds.min<0&&barBounds.max>0&&Math.abs(barBounds.max+barBounds.min)/(barBounds.max-barBounds.min)>.08&&<text x={right+7} y={by(0)+4} fill="var(--text-secondary)" fontSize="12">0</text>}{bars.values.map((v,i)=>v==null||!Number.isFinite(v)||v===0?null:<rect key={dates[i]} x={x(i)-barWidth/2} y={Math.min(by(v),by(0))} width={barWidth} height={Math.abs(by(v)-by(0))} fill={v>0?'var(--plot-positive)':'var(--outflow)'} opacity=".65"/>)}</>}
      {lines.map(line=><path key={line.key} data-series={line.key} d={seriesPath(line.values,x,y)} stroke={line.color} strokeWidth="2" strokeDasharray={line.dashed?'5 4':undefined} fill="none" vectorEffect="non-scaling-stroke"/>)}
    </>,[w,h,dates,lines,bars,includeZero,references]);
  // Extra readings share the selected date, but never affect plot paths or axes.
  const tooltipRows=[...lines.map(l=>({label:l.label,color:l.color,value:l.values[active],unit:tooltipUnit})),...(bars?[{label:bars.label,color:'var(--plot-positive)',value:bars.values[active],unit:barTooltipUnit??tooltipUnit}]:[]),...tooltipExtras.map(s=>({label:s.label,color:s.color,value:s.values[active],unit:s.unit??tooltipUnit}))];
  const tooltipPosition=pointerPosition??(selectionTooltip&&locked&&inside?{x:x(active),y:0}:null);
  const tooltipWidth=Math.min(264,w-16),tooltipHeight=36+tooltipRows.length*27;
  return <div className="time-series-plot" ref={ref}><div className="plot-axis-labels"><span>{leftLabel}</span>{bars&&<span>{rightLabel}</span>}</div>
    {dates.length>1&&hasValues?<div className="plot-surface"><svg viewBox={`0 0 ${w} ${h}`} style={{height:h}} role="img" aria-label={label} tabIndex={tooltipUnit?0:undefined}
      onPointerMove={e=>{setPointerInside(true);const rect=e.currentTarget.getBoundingClientRect();if(!locked)onHover(pointer(e.clientX,rect));if(tooltipUnit&&(e.pointerType!=='touch'||selectionTooltip))setPointerPosition({x:(e.clientX-rect.left)/rect.width*w,y:e.pointerType==='touch'?0:e.clientY-rect.top});}}
      onPointerLeave={()=>{setPointerInside(false);if(!locked){onHover(null);setPointerPosition(null);}}}
      onClick={e=>{const rect=e.currentTarget.getBoundingClientRect(),touch=e.nativeEvent instanceof PointerEvent&&e.nativeEvent.pointerType==='touch';onSelect(pointer(e.clientX,rect));if(tooltipUnit&&(!touch||selectionTooltip))setPointerPosition({x:(e.clientX-rect.left)/rect.width*w,y:touch?0:e.clientY-rect.top});}}
      onKeyDown={e=>{if(!tooltipUnit)return;if(e.key==='Escape'){onClear?.();setPointerPosition(null);}if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();onSelect(Math.max(0,Math.min(dates.length-1,(inside?active:dates.length-1)+(e.key==='ArrowLeft'?-1:1))));}}}>
      {drawing}
      {inside&&<><line x1={x(active)} x2={x(active)} y1={top} y2={bottom} stroke="var(--text-muted)" strokeDasharray="3 4"/>{lines.map(line=>{const v=line.values[active];return v==null?null:<circle key={line.key} cx={x(active)} cy={y(v)} r="4" fill={line.color} stroke="var(--view-canvas)" strokeWidth="1.5"/>;})}</>}
    </svg>{tooltipUnit&&inside&&tooltipPosition&&(locked||pointerInside)&&<div className="plot-hover-card" role="tooltip" data-selection-tooltip={selectionTooltip||undefined} style={{left:`${Math.max(8,Math.min(w-tooltipWidth-8,tooltipPosition.x+14))/w*100}%`,top:Math.max(8,Math.min(h-tooltipHeight-8,tooltipPosition.y+14)),width:`${tooltipWidth/w*100}%`}}><strong>{dates[active]}{locked&&<small>已锁定</small>}</strong>{tooltipRows.map(row=><div key={row.label}><span><i style={{background:row.color}}/>{row.label}</span><b>{row.value==null||!Number.isFinite(row.value)?'—':row.value.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:long&&Math.abs(row.value)<0.1?6:2})}<small> {row.unit}</small></b></div>)}</div>}</div>:<p className="chart-empty">当前区间暂无足够的已核验数据。</p>}
    {!!dates.length&&<div className="chart-axis"><span>{dates[0]}</span>{Array.from({length:marks-1},(_,i)=><span key={i}>{dates[Math.round((dates.length-1)*(i+1)/marks)].slice(0,4)}</span>)}<span>{dates.at(-1)}</span></div>}
  </div>;
}
