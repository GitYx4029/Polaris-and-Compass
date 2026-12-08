"use client";
import useUrlState from './useUrlState';

import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {isNewerSnapshot,readCachedSnapshot,readVerifiedSnapshot,writeCachedSnapshot} from '@/lib/dataDelivery';
import {basketSeries,validateBasket,type BasketSnapshot,type BasketPoint} from '@/lib/etfBasket';
import {asOfIndex} from '@/lib/observation';
import {useObservation} from './ObservationContext';
import {startSnapshotPolling} from '@/lib/refreshPolicy';
type Group='all'|'core'|'extended';
type State={data:BasketSnapshot|null;loading:boolean;error:string;refresh:()=>Promise<void>;group:Group;setGroup:(g:Group)=>void;points:BasketPoint[];focus:BasketPoint|undefined};
const Context=createContext<State|null>(null);
const cacheKey='polaris-basket-v1';
const validate=(value:unknown)=>validateBasket(value);
export const useBasket=()=>{const state=useContext(Context);if(!state)throw Error('ETF观察池上下文缺失');return state;};
export function BasketProvider({children}:{children:ReactNode}){
  const {date}=useObservation();
  const [data,setData]=useState<BasketSnapshot|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[group,setGroup]=useUrlState<Group>('basketGroup','core',['core','extended','all']);
  const inFlight=useRef(false),current=useRef<BasketSnapshot|null>(null);
  const refresh=useCallback(async()=>{
    if(inFlight.current)return;inFlight.current=true;setLoading(true);
    const cached=current.current??readCachedSnapshot<BasketSnapshot>(cacheKey,validate);
    if(cached&&!current.current){current.current=cached;setData(cached);}
    try{
      const result=await readVerifiedSnapshot<BasketSnapshot>('etf-basket.json',validate,{cached,timeoutMs:8000,onVerified:next=>{
        current.current=next.data;
        setData(previous=>!previous||!isNewerSnapshot(previous,next.data)?next.data:previous);
        if(next.source!=='cache')writeCachedSnapshot(cacheKey,next.data);
      }});
      current.current=result.data;
      setData(previous=>!previous||!isNewerSnapshot(previous,result.data)?result.data:previous);
      if(result.source!=='cache')writeCachedSnapshot(cacheKey,result.data);
      setError(result.stale?'当前展示本机已核验缓存，最新发布状态待确认。':'');
    }catch(e){setError(e instanceof Error?e.message:'观察池暂不可用');}
    finally{inFlight.current=false;setLoading(false);}
  },[]);
  useEffect(()=>{void refresh();return startSnapshotPolling(refresh);},[refresh]);
  const points=useMemo(()=>data?basketSeries(data,group).slice(1):[],[data,group]);
  const focus=points[asOfIndex(points,date)];
  return <Context.Provider value={{data,loading,error,refresh,group,setGroup,points,focus}}>{children}</Context.Provider>;
}
