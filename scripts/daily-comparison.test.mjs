import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {dailyComparison,comparisonCsv} from '../lib/dailyComparison.ts';
import {composeDays} from '../lib/market.ts';
import {basketSeries} from '../lib/etfBasket.ts';
import {marginSeries} from '../lib/margin.ts';
const stock=(date,total=100)=>({date,sh:40,sz:60,total,avg20:80,roll20:1600,heat:1.25});

test('exact-date union never fills missing ETF or financing with another session',()=>{
  const rows=dailyComparison([stock('2026-12-01'),stock('2026-12-03')],[{date:'2026-12-02',net:100},{date:'2026-12-03',net:0}],[{date:'2026-12-01',net:0,balance:1e8}]);
  assert.deepEqual(rows.map(p=>p.date),['2026-12-01','2026-12-02','2026-12-03']);
  assert.equal(rows[0].basketNet,null);assert.equal(rows[1].total,null);assert.equal(rows[1].marginNet,null);
  assert.equal(rows[2].marginNet,null);assert.equal(rows[2].basketNet,0);assert.equal(rows[0].marginNet,0);
});
test('intraday turnover is visible while complete 20-day metrics stay missing',()=>{
  const [row]=dailyComparison([stock('2026-12-03')],[],[],'2026-12-03');
  assert.equal(row.total,100);assert.equal(row.avg20,null);assert.equal(row.roll20,null);assert.equal(row.heat,null);assert.equal(row.provisional,true);
});
test('a historical cutoff excludes future sessions even after later data are appended',()=>{
  const market=[stock('2026-12-01')],basket=[{date:'2026-12-01',net:1e8}],margin=[{date:'2026-12-01',net:-2e8}];
  const before=dailyComparison(market,basket,margin,null,'2026-12-01');
  assert.deepEqual(dailyComparison([...market,stock('2026-12-07')],[...basket,{date:'2026-12-07',net:9e12}],[...margin,{date:'2026-12-07',net:8e12}],null,'2026-12-01'),before);
});
test('CSV converts only yuan fields, preserves true zero, gaps and each source verification time',()=>{
  const rows=dailyComparison([stock('2026-12-01')],[{date:'2026-12-01',net:0,scale:3e8}],[{date:'2026-12-01',net:-2e8,balance:5e8}]);
  const csv=comparisonCsv(rows,{group:'core',marketCheckedAt:'market-time',basketCheckedAt:'etf-time',marginCheckedAt:'margin-time'}),r=csv.rows[0];
  assert.equal(r[3],100);assert.equal(r[6],125);assert.equal(r[7],0);assert.equal(r[8],3);assert.equal(r[9],-2);assert.equal(r[10],5);
  assert.deepEqual(r.slice(16,19),['market-time','etf-time','margin-time']);assert.equal(r.length,csv.header.length);
  const missing=comparisonCsv(dailyComparison([],[],[{date:'2026-12-01',net:0}]),{group:'core'}).rows[0];assert.equal(missing[3],null);assert.equal(missing[7],null);assert.equal(missing[9],0);
});
test('real archived snapshots retain exact ETF and financing numbers at every shared date',async()=>{
  const read=async n=>JSON.parse(await fs.readFile(new URL(`../public/data/${n}.json`,import.meta.url),'utf8'));
  const [m,b,f]=await Promise.all(['market-snapshot','etf-basket','margin'].map(read));
  const market=composeDays(m.history),basket=basketSeries(b,'core').slice(1),margin=marginSeries(f.history);
  const rows=dailyComparison(market,basket,margin),bm=new Map(basket.map(p=>[p.date,p.net])),fm=new Map(margin.map(p=>[p.date,p.net]));
  for(const row of rows){assert.equal(row.basketNet,bm.has(row.date)?bm.get(row.date):null);assert.equal(row.marginNet,fm.has(row.date)?fm.get(row.date):null);}
  assert(rows.length>=Math.max(market.length,basket.length,margin.length));
});
