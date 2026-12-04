import test from 'node:test';
import assert from 'node:assert/strict';
import {asOfIndex,strictSum,stageValues,stageWindows} from '../lib/observation.ts';
import {calendarMonthsBefore,selectChartRange,chartPeriods} from '../lib/chartRange.ts';
import {basketRange} from '../lib/etfBasket.ts';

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

test('calendar scales clamp month ends and leap days instead of assuming trading-day counts',()=>{
  assert.equal(calendarMonthsBefore('2024-03-31',1),'2024-02-29');
  assert.equal(calendarMonthsBefore('2025-03-31',1),'2025-02-28');
  assert.equal(calendarMonthsBefore('2024-02-29',12),'2023-02-28');
  assert.equal(calendarMonthsBefore('2026-12-04',36),'2023-12-04');
  assert.deepEqual(chartPeriods.map(p=>p.months),[1,3,6,12,36,0]);
});
test('all five calendar scales agree across charts, keep daily records and leave values unchanged',()=>{
  const r=Array.from({length:1300},(_,i)=>{const d=new Date('2023-05-15T00:00:00Z');d.setUTCDate(d.getUTCDate()+i);return {date:d.toISOString().slice(0,10),net:i===1290?null:i};});
  const copy=JSON.stringify(r);
  for(const p of chartPeriods){
    const selected=selectChartRange(r,p.key);
    assert.deepEqual(selected.points,basketRange(r,p.key));
    assert.equal(selected.points.at(-1),r.at(-1));
    assert.equal(selected.points.filter(p=>p.net===null).length,1);
    for(const row of selected.points)assert.equal(r.find(r=>r.date===row.date),row);
  }
  assert.equal(JSON.stringify(r),copy);
});
test('range limits are explicit, custom dates never leak future records, and empty windows stay empty',()=>{
  const r=[{date:'2026-10-01',v:3},{date:'2026-11-02',v:null},{date:'2026-12-04',v:0}];
  assert.equal(selectChartRange(r,'3y').partial,true);
  assert.deepEqual(selectChartRange(r,'custom','2026-10-01','2026-11-02').points,r.slice(0,2));
  assert.deepEqual(selectChartRange(r,'1m',undefined,'2026-09-01').points,[]);
  assert.deepEqual(selectChartRange([],'3y').points,[]);
  assert.equal(selectChartRange(r,'1m').points[0].v,0);
  assert.equal(selectChartRange(r,'10d').partial,true);
  assert.equal(selectChartRange(rows,'10d').points.length,10);
});
