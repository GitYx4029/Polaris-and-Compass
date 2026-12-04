"use client";
import {useEffect,useRef,useState} from 'react';
export function useChartWidth(){
  const ref=useRef<HTMLDivElement>(null),[width,setWidth]=useState(900);
  useEffect(()=>{const element=ref.current;if(!element)return;const observer=new ResizeObserver(([entry])=>{if(entry.contentRect.width>0)setWidth(Math.max(280,Math.round(entry.contentRect.width)));});observer.observe(element);return()=>observer.disconnect();},[]);
  return {ref,width};
}
