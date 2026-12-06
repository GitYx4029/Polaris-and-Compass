"use client";
import {createContext,useCallback,useContext,useEffect,useState,type ReactNode} from 'react';
import {navigationGroups,viewForAnchor,type WorkspaceView} from '@/lib/navigation';
type ObservationState={view:WorkspaceView;date:string|null;selectDate:(date:string|null)=>void;navigate:(view:WorkspaceView)=>void};
const Context=createContext<ObservationState|null>(null);
export function useObservation(){const s=useContext(Context);if(!s)throw Error('观察上下文缺失');return s;}
function dateFromUrl(){
  const value=new URLSearchParams(window.location.search).get('date');
  return value&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(`${value}T00:00:00Z`))?value:null;
}
function urlFor(date:string|null,hash=window.location.hash){
  const url=new URL(window.location.href);
  if(date)url.searchParams.set('date',date);else url.searchParams.delete('date');
  url.hash=hash;
  return `${url.pathname}${url.search}${url.hash}`;
}
export function ObservationProvider({children}:{children:ReactNode}){
  const [view,setView]=useState<WorkspaceView>('today'),[date,setDate]=useState<string|null>(null);
  const selectDate=useCallback((next:string|null)=>{
    setDate(next);
    // Scrubbers can emit many dates. Keep the link restorable without flooding history.
    window.history.replaceState(window.history.state,'',urlFor(next));
  },[]);
  const navigate=useCallback((next:WorkspaceView)=>{
    setView(next);
    const hash=`#${next}`;
    if(window.location.hash!==hash){
      // Clicking the active tab must not add a no-op browser-history entry.
      window.history[next===view?'replaceState':'pushState'](window.history.state,'',urlFor(date,hash));
    }
    window.scrollTo({top:0,behavior:'instant'});
  },[date,view]);
  useEffect(()=>{
    let frame=0,observer:MutationObserver|null=null,timer:ReturnType<typeof setTimeout>|undefined;
    const reveal=(hash:string)=>{
      let id:string;try{id=decodeURIComponent(hash.slice(1));}catch{return;}
      const next=viewForAnchor(id);if(!next)return;setView(next);cancelAnimationFrame(frame);
      observer?.disconnect();clearTimeout(timer);
      frame=requestAnimationFrame(()=>{
        document.dispatchEvent(new CustomEvent('polaris:reveal',{detail:id}));
        const show=()=>{
          const target=document.getElementById(id);if(!target)return false;
          for(let node:HTMLElement|null=target;node;node=node.parentElement)if(node instanceof HTMLDetailsElement)node.open=true;
          if(!navigationGroups.some(g=>g.id===id))target.scrollIntoView({block:'start',behavior:'instant'});else window.scrollTo({top:0,behavior:'instant'});
          observer?.disconnect();clearTimeout(timer);return true;
        };
        frame=requestAnimationFrame(()=>{
          if(show())return;
          observer=new MutationObserver(()=>{show();});observer.observe(document.querySelector('main')??document.body,{childList:true,subtree:true});
          timer=setTimeout(()=>observer?.disconnect(),20000);
        });
      });
    };
    const onLocation=()=>{
      setDate(dateFromUrl());
      if(!window.location.hash){setView('today');window.scrollTo({top:0,behavior:'instant'});return;}
      reveal(window.location.hash);
    };
    const onLink=(event:MouseEvent)=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;const link=(event.target as Element).closest('a[href^="#"]');if(link)reveal(link.getAttribute('href')!);};
    onLocation();window.addEventListener('hashchange',onLocation);window.addEventListener('popstate',onLocation);document.addEventListener('click',onLink,true);
    return()=>{cancelAnimationFrame(frame);observer?.disconnect();clearTimeout(timer);window.removeEventListener('hashchange',onLocation);window.removeEventListener('popstate',onLocation);document.removeEventListener('click',onLink,true);};
  },[]);
  return <Context.Provider value={{view,date,selectDate,navigate}}>{children}</Context.Provider>;
}
