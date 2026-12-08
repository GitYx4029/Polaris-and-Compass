"use client";
import {useCallback,useEffect,useRef,useState,type Dispatch,type SetStateAction} from 'react';
import {readUrlValue,updateUrlValue} from '@/lib/observationUrl';

// Hydrate after SSR; preserve date, other chart options and the view hash.
export default function useUrlState<T extends string>(key:string,fallback:T,allowed?:readonly string[],dateOnly=false):[T,Dispatch<SetStateAction<T>>] {
  const [value,setValue]=useState<T>(fallback),current=useRef(value);
  current.current=value;
  const allowedRef=useRef(allowed);allowedRef.current=allowed;
  useEffect(()=>{
    const restore=()=>{const next=readUrlValue(location.search,key,fallback,allowedRef.current,dateOnly) as T;current.current=next;setValue(next);};
    restore();window.addEventListener('popstate',restore);
    return()=>window.removeEventListener('popstate',restore);
  },[key,fallback,dateOnly]);
  const update=useCallback<Dispatch<SetStateAction<T>>>(next=>{
    const resolved=typeof next==='function'?next(current.current):next;
    current.current=resolved;setValue(resolved);
    history.replaceState(history.state,'',updateUrlValue(location.href,key,resolved,fallback));
  },[key,fallback]);
  return [value,update];
}
