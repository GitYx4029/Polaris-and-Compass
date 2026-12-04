"use client";
import {useEffect,useRef,type ReactNode} from 'react';
import {Info,X} from 'lucide-react';
import {useObservation} from './ObservationContext';

export default function SectionInfo({label,children}:{label:string;children:ReactNode}){
  const ref=useRef<HTMLDetailsElement>(null);
  const {view}=useObservation();
  useEffect(()=>{if(ref.current)ref.current.open=false;},[view]);
  useEffect(()=>{
    const outside=(event:PointerEvent)=>{if(ref.current?.open&&!ref.current.contains(event.target as Node))ref.current.open=false;};
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&ref.current?.open){ref.current.open=false;ref.current.querySelector('summary')?.focus();}};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[]);
  return <details ref={ref} className="section-info"><summary aria-label={`查看${label}说明`}><Info size={14}/><span>说明</span></summary><aside className="section-info-body" aria-label={`${label}说明`}><header><strong>{label}</strong><button type="button" aria-label={`关闭${label}说明`} onClick={()=>{if(ref.current)ref.current.open=false;ref.current?.querySelector('summary')?.focus();}}><X size={16}/></button></header>{children}</aside></details>;
}
