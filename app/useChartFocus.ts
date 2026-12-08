"use client";
import {useCallback,useEffect,useState} from 'react';
import {nearestObservationIndex} from '@/lib/observation';
export default function useChartFocus<T extends {date:string}>(rows:readonly T[],date?:string|null){
  const [hoverDate,setHoverDate]=useState<string|null>(null),[pinned,setPinned]=useState<string|null>(null);
  const clear=useCallback(()=>{setHoverDate(null);setPinned(null);},[]);
  useEffect(()=>{clear();},[date,clear]);
  const selected=nearestObservationIndex(rows,date),pinIndex=rows.findIndex(p=>p.date===pinned),hoverIndex=rows.findIndex(p=>p.date===hoverDate);
  const locked=pinIndex>=0,hover=hoverIndex>=0?hoverIndex:null,active=locked?pinIndex:hover??selected;
  const pin=(index:number)=>{if(rows[index]){setPinned(rows[index].date);setHoverDate(null);}};
  const onHover=(index:number|null)=>setHoverDate(index!==null?rows[index]?.date??null:null);
  return {active,selected,hover,locked,focus:rows[active],pin,clear,onHover};
}
