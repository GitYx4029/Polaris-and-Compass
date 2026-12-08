import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {basketSeries} from '../lib/etfBasket.ts';
import {marginSeries} from '../lib/margin.ts';
import {stageValues} from '../lib/observation.ts';
import {createBasketSummary,createMarginSummary,validateBasketSummary,validateMarginSummary} from '../lib/snapshotSummary.ts';
const read=async n=>JSON.parse(await fs.readFile(new URL(`../public/data/${n}.json`,import.meta.url),'utf8'));

test('all ETF groups and seven periods exactly match the full archive before preview trimming',async()=>{
  const raw=await read('etf-basket'),summary=createBasketSummary(raw);validateBasketSummary(summary);
  for(const group of ['core','extended','all']){
    const full=basketSeries(raw,group).slice(1);
    assert.deepEqual(summary.groups[group].stages,stageValues(full,raw.asOf,p=>p.net));
    assert.deepEqual(summary.groups[group].points,full.slice(-80).map(({date,net,scale,expected,valid})=>({date,net,scale,expected,valid})));
  }
  assert.equal(summary.coverage.sessions,raw.rows.length-1);assert.equal(summary.generatedAt,raw.generatedAt);
  assert(Buffer.byteLength(JSON.stringify(summary))<Buffer.byteLength(JSON.stringify(raw))*.05);
});

test('financing preview preserves full-history streaks and rolling metrics rather than recalculating a short slice',async()=>{
  const raw=await read('margin'),summary=createMarginSummary(raw),full=marginSeries(raw.history);validateMarginSummary(summary);
  assert.deepEqual(summary.latest,full.at(-1));assert.deepEqual(summary.points,full.slice(-80).map(({date,net})=>({date,net})));
  assert.equal(summary.coverage.sessions,raw.history.length);assert.equal(summary.generatedAt,raw.generatedAt);
  assert(Buffer.byteLength(JSON.stringify(summary))<Buffer.byteLength(JSON.stringify(raw))*.03);
});

test('missing NAV remains missing in the preview and period totals; it never becomes zero',async()=>{
  const raw=await read('etf-basket');raw.rows.at(-5)[2][0]=null;
  const summary=createBasketSummary(raw);validateBasketSummary(summary);
  assert.equal(summary.groups.all.points.at(-5).net,null);assert.equal(summary.groups.all.stages.values[2],null);
});

test('malformed summary dates, period totals and latest financing values are rejected',async()=>{
  const basket=createBasketSummary(await read('etf-basket'));basket.groups.core.stages.values[0]=Infinity;
  assert.throws(()=>validateBasketSummary(basket));
  const margin=createMarginSummary(await read('margin'));margin.points.at(-1).date='2099-01-01';
  assert.throws(()=>validateMarginSummary(margin));
});
