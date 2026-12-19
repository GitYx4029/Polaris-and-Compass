"use client";
import {useEffect,useRef,type ReactNode} from 'react';
import {Download} from 'lucide-react';
import {useObservation} from './ObservationContext';

export default function ExportMenu({label,children}:{label:string;children:ReactNode}){
  const ref=useRef<HTMLDetailsElement>(null);
  const {view}=useObservation();
  useEffect(()=>{
    const el=ref.current!;
    el.open=false;
    const close=(e:Event)=>{if(el.open&&!el.contains(e.target as Node))el.open=false;};
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&el.open){el.open=false;el.querySelector('summary')?.focus();}
    };
    document.addEventListener('pointerdown',close);
    document.addEventListener('focusin',close);
    document.addEventListener('keydown',key);
    return ()=>{
      document.removeEventListener('pointerdown',close);
      document.removeEventListener('focusin',close);
      document.removeEventListener('keydown',key);
    };
  },[view]);
  return <details className="batch-export" ref={ref}>
    <summary aria-label={label} title={label}><Download size={16}/><span>下载</span></summary>
    <div onClick={e=>{if((e.target as Element).closest('button:enabled')){ref.current!.open=false;ref.current!.querySelector('summary')?.focus();}}}>
      {children}
    </div>
  </details>;
}
