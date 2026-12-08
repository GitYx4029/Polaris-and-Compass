"use client";
import {useCallback,useEffect,useRef,useState} from 'react';
import {isNewerSnapshot,readCachedSnapshot,readVerifiedSnapshot,writeCachedSnapshot,type SnapshotMetadata,type VerifiedSnapshot} from '@/lib/dataDelivery';
import {startSnapshotPolling} from '@/lib/refreshPolicy';
type Config<T,S>={name:string;cacheKey:string;validateFull:(v:unknown)=>void;validateSummary:(v:unknown)=>void;createSummary:(value:T)=>S};

// Summary polling and history downloads have separate lifetimes and cache keys.
export default function useVerifiedHistory<T extends SnapshotMetadata,S extends SnapshotMetadata>(config:Config<T,S>){
  const [summary,setSummary]=useState<S|null>(null),[full,setFull]=useState<T|null>(null);
  const [loading,setLoading]=useState(true),[historyLoading,setHistoryLoading]=useState(false);
  const [summaryError,setSummaryError]=useState(''),[historyError,setHistoryError]=useState('');
  const summaryRef=useRef<S|null>(null),fullRef=useRef<T|null>(null),alive=useRef(true);
  const summaryRequest=useRef<Promise<void>|null>(null),historyRequest=useRef<Promise<T>|null>(null);
  const summaryKey=`${config.cacheKey}-summary`,summaryName=`${config.name}-summary.json`;
  const acceptSummary=useCallback((next:S)=>{
    if(!alive.current||summaryRef.current&&isNewerSnapshot(summaryRef.current,next))return;
    summaryRef.current=next;setSummary(next);
  },[]);
  const acceptFull=useCallback((next:T)=>{
    if(!alive.current||fullRef.current===next||fullRef.current&&isNewerSnapshot(fullRef.current,next))return;
    fullRef.current=next;setFull(next);acceptSummary(config.createSummary(next));
  },[config,acceptSummary]);
  const ensureHistory=useCallback(()=>{
    if(historyRequest.current)return historyRequest.current;
    const cached=fullRef.current??readCachedSnapshot<T>(config.cacheKey,config.validateFull);
    if(cached){acceptFull(cached);if(summaryRef.current&&!isNewerSnapshot(summaryRef.current,cached))return Promise.resolve(cached);}
    setHistoryLoading(true);
    const receive=(next:VerifiedSnapshot<T>)=>{acceptFull(next.data);if(next.source!=='cache')writeCachedSnapshot(config.cacheKey,next.data);};
    const pending=readVerifiedSnapshot<T>(`${config.name}.json`,config.validateFull,{cached,onVerified:receive}).then(result=>{
      receive(result);
      if(alive.current)setHistoryError(result.stale?'完整历史使用本机已核验缓存，最新发布状态待确认。':summaryRef.current&&isNewerSnapshot(summaryRef.current,result.data)?`完整历史截至 ${result.data.asOf}，较新摘要等待历史同步。`:'');
      return result.data;
    }).catch(error=>{if(alive.current)setHistoryError(String(error));throw error;})
      .finally(()=>{historyRequest.current=null;if(alive.current)setHistoryLoading(false);});
    historyRequest.current=pending;return pending;
  },[config,acceptFull]);
  const refresh=useCallback(()=>{
    if(summaryRequest.current)return summaryRequest.current;
    let cached=summaryRef.current??readCachedSnapshot<S>(summaryKey,config.validateSummary);
    if(!cached){const previous=readCachedSnapshot<T>(config.cacheKey,config.validateFull);if(previous)cached=config.createSummary(previous);}
    if(cached)acceptSummary(cached);setLoading(true);
    const receive=(next:VerifiedSnapshot<S>)=>{acceptSummary(next.data);if(next.source!=='cache')writeCachedSnapshot(summaryKey,next.data);};
    const pending=readVerifiedSnapshot<S>(summaryName,config.validateSummary,{cached,onVerified:receive}).then(result=>{
      receive(result);if(alive.current)setSummaryError(result.stale?'当前为本机已核验缓存，最新发布状态待确认。':'');
    }).catch(async error=>{
      if(alive.current)setSummaryError(String(error));
      // A new or temporarily unavailable summary endpoint cannot remove data.
      try{await ensureHistory();}catch{}
    }).finally(()=>{summaryRequest.current=null;if(alive.current)setLoading(false);});
    summaryRequest.current=pending;return pending;
  },[config,summaryKey,summaryName,acceptSummary,ensureHistory]);
  useEffect(()=>{alive.current=true;void refresh();const stop=startSnapshotPolling(refresh);return()=>{alive.current=false;stop();};},[refresh]);
  return {summary,full,loading,historyLoading,error:historyError||summaryError,refresh,ensureHistory};
}
