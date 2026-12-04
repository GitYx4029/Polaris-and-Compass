"use client";
import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {dataUrls} from '@/lib/dataDelivery';
import {basketSeries,validateBasket,type BasketSnapshot,type BasketPoint} from '@/lib/etfBasket';
import {asOfIndex} from '@/lib/observation';
import {useObservation} from './ObservationContext';
type Group='all'|'core'|'extended';
type State={data:BasketSnapshot|null;loading:boolean;error:string;refresh:()=>Promise<void>;group:Group;setGroup:(g:Group)=>void;points:BasketPoint[];focus:BasketPoint|undefined};
const Context=createContext<State|null>(null);
export const useBasket=()=>{const state=useContext(Context);if(!state)throw Error('ETF观察池上下文缺失');return state;};
export function BasketProvider({children}:{children:ReactNode}){
  const {date}=useObservation();
  const [data,setData]=useState<BasketSnapshot|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[group,setGroup]=useState<Group>('core');
  const inFlight=useRef(false);
  const refresh=useCallback(async()=>{
    if(inFlight.current)return;inFlight.current=true;setLoading(true);
    try{
      let value:unknown;for(const url of dataUrls('etf-basket.json'))try{const r=await fetch(`${url}?v=${Math.floor(Date.now()/300000)}`,{cache:'no-store',signal:AbortSignal.timeout(15000)});if(r.ok){value=await r.json();break;}}catch{/* Keep verified data. */}
      validateBasket(value);setData(previous=>!previous||value.asOf>previous.asOf||value.asOf===previous.asOf&&value.generatedAt>=previous.generatedAt?value:previous);setError('');
    }catch(e){setError(e instanceof Error?e.message:'观察池暂不可用');}finally{inFlight.current=false;setLoading(false);}
  },[]);
  useEffect(()=>{void refresh();const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh();},300000);return()=>clearInterval(timer);},[refresh]);
  const points=useMemo(()=>data?basketSeries(data,group).slice(1):[],[data,group]);
  const focus=points[asOfIndex(points,date)];
  return <Context.Provider value={{data,loading,error,refresh,group,setGroup,points,focus}}>{children}</Context.Provider>;
}
