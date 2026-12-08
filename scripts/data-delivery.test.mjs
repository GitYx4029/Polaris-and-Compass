import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dataUrls,
  isNewerSnapshot,
  readCachedSnapshot,
  readVerifiedSnapshot,
  writeCachedSnapshot,
} from '../lib/dataDelivery.ts';

const snapshot=(asOf,generatedAtOrExtra=`${asOf}T10:00:00Z`,extra={})=>
  typeof generatedAtOrExtra==='string'
    ? {asOf,generatedAt:generatedAtOrExtra,...extra}
    : {asOf,generatedAt:`${asOf}T10:00:00Z`,...generatedAtOrExtra};
const validate=value=>{
  if(!value||value.valid===false)throw Error('invalid snapshot');
};
const response=(value,status=200)=>new Response(JSON.stringify(value),{
  status,headers:{'content-type':'application/json'},
});

test('GitHub Pages keeps the independent service but always has a same-origin fallback',()=>{
  const urls=dataUrls('market-snapshot.json','https://gityx4029.github.io');
  assert.equal(urls.length,2);
  assert.match(urls[0],/^https:\/\/.*\/api\/data\/market-snapshot\.json$/);
  assert.equal(urls[1],'/Polaris-and-Compass/data/market-snapshot.json');
  assert(!urls.some(url=>/token|secret|credential/i.test(url)));
  assert.equal(dataUrls('a b.json','https://gityx4029.github.io')[1],'/Polaris-and-Compass/data/a%20b.json');
});

test('freshness compares observation date first and generation time second',()=>{
  assert.equal(isNewerSnapshot(snapshot('2026-12-04'),snapshot('2026-12-03')),true);
  assert.equal(isNewerSnapshot(snapshot('2026-12-03'),snapshot('2026-12-04')),false);
  assert.equal(isNewerSnapshot(snapshot('2026-12-04','2026-12-04T11:00:00Z'),snapshot('2026-12-04')),true);
  assert.equal(isNewerSnapshot(snapshot('2026-12-04'),snapshot('2026-12-04')),false);
});

test('all candidates are validated and the newest valid snapshot wins, not the first response',async()=>{
  const requested=[];
  const result=await readVerifiedSnapshot('etf-basket.json',validate,{
    fetcher:async url=>{
      requested.push(url);
      return url.startsWith('https://')
        ? response(snapshot('2026-12-03',{valid:true}))
        : response(snapshot('2026-12-04',{valid:true}));
    },
  });
  assert.equal(requested.length,2);
  assert.equal(result.data.asOf,'2026-12-04');
  assert.equal(result.source,'same-origin');
  assert.equal(result.stale,false);
});

test('a failed or malformed service falls back to published data',async()=>{
  for(const serviceReply of [response({},403),response(snapshot('2026-12-04',{valid:false}))]){
    const result=await readVerifiedSnapshot('margin.json',validate,{
      fetcher:async url=>url.startsWith('https://')?serviceReply:response(snapshot('2026-12-03',{valid:true})),
    });
    assert.equal(result.data.asOf,'2026-12-03');
    assert.equal(result.source,'same-origin');
  }
});

test('verified cache survives total network failure and is explicitly stale',async()=>{
  const cached=snapshot('2026-12-02',{valid:true});
  const result=await readVerifiedSnapshot('etf-flows.json',validate,{
    cached,
    fetcher:async()=>{throw Error('offline');},
  });
  assert.deepEqual(result,{data:cached,source:'cache',stale:true});
  await assert.rejects(()=>readVerifiedSnapshot('etf-flows.json',validate,{
    fetcher:async()=>response({},503),
  }),/暂无可核验数据/);
});

test('a newer cache is not overwritten or falsely confirmed by an older network payload',async()=>{
  const cached=snapshot('2026-12-04',{valid:true});
  const result=await readVerifiedSnapshot('margin.json',validate,{
    cached,
    fetcher:async()=>response(snapshot('2026-12-03',{valid:true})),
  });
  assert.equal(result.data,cached);
  assert.equal(result.source,'cache');
  assert.equal(result.stale,true);
});

test('a fast verified fallback renders before a hung service, then upgrades to newer data',async()=>{
  let release;const delayed=new Promise(resolve=>{release=resolve;});
  const seen=[];
  const finished=readVerifiedSnapshot('margin.json',validate,{
    fetcher:async url=>url.startsWith('https://')?delayed:response(snapshot('2026-12-03')),
    onVerified:value=>seen.push(value),
  });
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(seen.map(v=>v.data.asOf),['2026-12-03']);
  release(response(snapshot('2026-12-04')));
  const latest=await finished;
  assert.equal(latest.data.asOf,'2026-12-04');
  assert.deepEqual(seen.map(v=>v.data.asOf),['2026-12-03','2026-12-04']);
});

test('invalid caches never render and cancellation cannot publish a late response',async()=>{
  const seen=[];
  await assert.rejects(readVerifiedSnapshot('margin.json',validate,{
    cached:snapshot('2026-12-04',{valid:false}),fetcher:async()=>response({},503),onVerified:v=>seen.push(v),
  }));
  assert.equal(seen.length,0);
  const controller=new AbortController();let release;
  const delayed=new Promise(resolve=>{release=resolve;});
  const pending=readVerifiedSnapshot('margin.json',validate,{signal:controller.signal,fetcher:async()=>delayed,onVerified:v=>seen.push(v)});
  controller.abort();release(response(snapshot('2026-12-04')));
  await assert.rejects(pending,{name:'AbortError'});assert.equal(seen.length,0);
});

test('an identical published snapshot confirms the cache without relying on timestamp formatting',async()=>{
  const result=await readVerifiedSnapshot('margin.json',validate,{
    cached:snapshot('2026-12-04','2026-12-04T10:00:00.000Z'),
    fetcher:async()=>response(snapshot('2026-12-04','2026-12-04T10:00:00Z')),
  });
  assert.equal(result.stale,false);assert.notEqual(result.source,'cache');
  assert.equal(isNewerSnapshot(snapshot('2026-12-04','2026-12-04T10:00:00+08:00'),snapshot('2026-12-04','2026-12-04T09:00:00Z')),false);
});

test('pending collection status propagates without rewriting the last verified timestamp',async()=>{
  const cached=snapshot('2026-12-04'),pending={...cached,collection:{checkedAt:'2026-12-07T12:00:00Z',state:'pending'}};
  assert(isNewerSnapshot(pending,cached));
  const result=await readVerifiedSnapshot('margin.json',validate,{cached,fetcher:async()=>response(pending)});
  assert.equal(result.data.generatedAt,cached.generatedAt);assert.equal(result.data.collection.state,'pending');
  const retained=await readVerifiedSnapshot('margin.json',validate,{cached:pending,fetcher:async()=>response(cached)});
  assert.equal(retained.data,pending);assert.equal(retained.stale,true);
});

test('cache helpers reject malformed data and tolerate storage failures',t=>{
  const values=new Map();
  const original=globalThis.localStorage;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>values.get(key)??null,
    setItem:(key,value)=>values.set(key,value),
  }});
  t.after(()=>Object.defineProperty(globalThis,'localStorage',{configurable:true,value:original}));
  writeCachedSnapshot('test',snapshot('2026-12-04',{valid:true}));
  assert.equal(readCachedSnapshot('test',validate).asOf,'2026-12-04');
  values.set('test','{"valid":false}');
  assert.equal(readCachedSnapshot('test',validate),null);
});
