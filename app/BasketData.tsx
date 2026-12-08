"use client";
import useUrlState from './useUrlState';
import useVerifiedHistory from './useVerifiedHistory';
import {createContext,useContext,useEffect,useMemo,type ReactNode} from 'react';
import {basketSeries,validateBasket,type BasketSnapshot,type BasketPoint} from '@/lib/etfBasket';
import {createBasketSummary,validateBasketSummary,type BasketSummary,type BasketGroup} from '@/lib/snapshotSummary';
import {asOfIndex} from '@/lib/observation';
import {useObservation} from './ObservationContext';
type State={data:BasketSnapshot|null;summary:BasketSummary|null;loading:boolean;historyLoading:boolean;error:string;refresh:()=>Promise<void>;ensureHistory:()=>Promise<BasketSnapshot>;group:BasketGroup;setGroup:(g:BasketGroup)=>void;points:BasketPoint[];focus:BasketPoint|undefined};
const Context=createContext<State|null>(null);
const config={name:'etf-basket',cacheKey:'polaris-basket-v1',validateFull:validateBasket,validateSummary:validateBasketSummary,createSummary:createBasketSummary};
export const useBasket=()=>{const state=useContext(Context);if(!state)throw Error('ETF观察池上下文缺失');return state;};
export function BasketProvider({children}:{children:ReactNode}){
  const {date}=useObservation(),state=useVerifiedHistory(config);
  const [group,setGroup]=useUrlState<BasketGroup>('basketGroup','core',['core','extended','all']);
  const {full:data,summary,ensureHistory}=state;
  useEffect(()=>{if(date&&summary&&date<summary.asOf)void ensureHistory().catch(()=>{});},[date,summary,ensureHistory]);
  const points=useMemo(()=>data?basketSeries(data,group).slice(1):[],[data,group]);
  const focus=points[asOfIndex(points,date)];
  return <Context.Provider value={{...state,data,group,setGroup,points,focus}}>{children}</Context.Provider>;
}
