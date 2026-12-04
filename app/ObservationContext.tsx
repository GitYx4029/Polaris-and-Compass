"use client";
import {createContext,useCallback,useContext,useEffect,useState,type ReactNode} from 'react';
import {navigationGroups,viewForAnchor,type WorkspaceView} from '@/lib/navigation';
type ObservationState={view:WorkspaceView;date:string|null;selectDate:(date:string|null)=>void;navigate:(view:WorkspaceView)=>void};
const Context=createContext<ObservationState|null>(null);
export function useObservation(){const s=useContext(Context);if(!s)throw Error('观察上下文缺失');return s;}
export function ObservationProvider({children}:{children:ReactNode}){
  const [view,setView]=useState<WorkspaceView>('today'),[date,selectDate]=useState<string|null>(null);
  const navigate=useCallback((next:WorkspaceView)=>{setView(next);history.pushState(null,'',`#${next}`);window.scrollTo({top:0,behavior:'instant'});},[]);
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
    const onHash=()=>reveal(location.hash);
    const onLink=(event:MouseEvent)=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;const link=(event.target as Element).closest('a[href^="#"]');if(link)reveal(link.getAttribute('href')!);};
    onHash();window.addEventListener('hashchange',onHash);window.addEventListener('popstate',onHash);document.addEventListener('click',onLink,true);
    return()=>{cancelAnimationFrame(frame);observer?.disconnect();clearTimeout(timer);window.removeEventListener('hashchange',onHash);window.removeEventListener('popstate',onHash);document.removeEventListener('click',onLink,true);};
  },[]);
  return <Context.Provider value={{view,date,selectDate,navigate}}>{children}</Context.Provider>;
}
