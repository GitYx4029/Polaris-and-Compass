import test from 'node:test';
import assert from 'node:assert/strict';
import {asOfIndex,strictSum,stageValues,stageWindows} from '../lib/observation.ts';

const dates=Array.from({length:281},(_,i)=>{const d=new Date('2025-11-01T00:00:00Z');d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10);}).filter(d=>![0,6].includes(new Date(d).getUTCDay()));
const rows=dates.map((date,i)=>({date,value:i+1,category:i%2?0:-10}));
test('date selection never returns a future observation and handles dates before coverage',()=>{
  assert.equal(asOfIndex(rows,'2020-01-01'),-1);
  const saturday='2025-11-08',at=asOfIndex(rows,saturday);
  assert.equal(rows[at].date,'2025-11-07');assert.equal(asOfIndex([],saturday),-1);
  assert.equal(asOfIndex(rows),rows.length-1);
});
test('fixed stage windows count trading records and require full coverage',()=>{
  const p=stageValues(rows,rows[24].date,r=>r.value);
  assert.equal(p.values[0],25);assert.equal(p.values[1],115);assert.equal(p.values[2],310);
  assert.equal(p.values[3],null);assert.equal(stageWindows[2].days,20);
});
test('unavailable fields stay missing, while confirmed zero is a real zero',()=>{
  assert.equal(strictSum([{v:0},{v:0}],2,r=>r.v),0);
  assert.equal(strictSum([{v:0},{v:null}],2,r=>r.v),null);
  assert.equal(strictSum([{v:0}],2,r=>r.v),null);
  assert.equal(stageValues(rows.slice(0,5),undefined,r=>r.absent).values[1],null);
});
test('historical stage totals do not change when later observations are appended',()=>{
  const cutoff=rows[49].date,first=stageValues(rows.slice(0,50),cutoff,r=>r.value);
  assert.deepEqual(stageValues([...rows,{date:'2030-01-01',value:1e12}],cutoff,r=>r.value),first);
  assert.equal(first.asOf,cutoff);
});
test('YTD uses the selected calendar year and refuses a partial first year',()=>{
  const r=[{date:'2025-12-31',v:9},{date:'2026-01-02',v:2},{date:'2026-01-05',v:3},{date:'2026-01-06',v:100}];
  assert.equal(stageValues(r,'2026-01-05',x=>x.v).values.at(-1),5);
  assert.equal(stageValues(r.slice(1),'2026-01-05',x=>x.v).values.at(-1),null);
  assert.equal(stageValues(r,'2027-01-04',x=>x.v).values.at(-1),null);
  assert(stageValues(r,'2020-01-01',x=>x.v).values.every(v=>v===null));
});
test('an absent index category is not converted into zero flow',()=>{
  const r=[{date:'2026-01-02',groups:{}},{date:'2026-01-05',groups:{x:0}}];
  assert.equal(strictSum(r,2,p=>p.groups.x),null);
  assert.equal(strictSum(r,1,p=>p.groups.x),0);
});
