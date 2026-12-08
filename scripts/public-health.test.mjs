import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {inspectDataset,hasUnpublishedCode} from './public-health.mjs';
import {validateMarketSnapshot} from '../lib/market.ts';
import {parseEtfFlowArchive} from '../lib/etfFlows.ts';
const read=async name=>JSON.parse(await fs.readFile(new URL(`../public/data/${name}.json`,import.meta.url),'utf8'));
const response=value=>new Response(JSON.stringify(value));

test('public code checks tolerate data-only commits but detect unpublished app changes',()=>{
  assert.equal(hasUnpublishedCode([{filename:'public/data/market-snapshot.json'},{filename:'docs/PRODUCT_ROADMAP.md'}]),false);
  assert.equal(hasUnpublishedCode([{filename:'app/page.tsx'}]),true);
});

test('public health accepts a verified same-origin fallback and reports service failure',async()=>{
  const expected=await read('market-snapshot');
  const report=await inspectDataset('market-snapshot.json',expected,async url=>url.hostname.endsWith('github.io')?response(expected):new Response('',{status:403}));
  assert.equal(report.asOf,expected.asOf);assert.equal(report.source,'same-origin');assert.equal(report.failures[0].status,403);
});

test('public health fails stale publication and rejects corrupted data instead of hiding the error',async()=>{
  const actual=await read('market-snapshot'),expected={...actual,generatedAt:new Date(Date.parse(actual.generatedAt)+1000).toISOString()};
  await assert.rejects(inspectDataset('market-snapshot.json',expected,async()=>response(actual)),/behind/);
  await assert.rejects(inspectDataset('market-snapshot.json',actual,async()=>response({...actual,asOf:'2000-01-01'})),/暂无可核验数据/);
});

test('market delivery checks every date, source units and ETF component sum',async()=>{
  const market=await read('market-snapshot');assert.doesNotThrow(()=>validateMarketSnapshot(market));
  const bad=structuredClone(market);bad.history[0].sh=-1;
  assert.throws(()=>validateMarketSnapshot(bad));
  const sum=structuredClone(market);Object.assign(sum.history.at(-1),{etf:30,etfSh:10,etfSz:10});
  assert.throws(()=>validateMarketSnapshot(sum),/分项/);
});

test('ranking archives derive freshness from the last verified session and reject duplicates',async()=>{
  const archive=await read('etf-flows-history'),parsed=parseEtfFlowArchive(archive);
  assert.equal(parsed.asOf,archive.sessions.at(-1).asOf);assert.equal(parsed.generatedAt,archive.sessions.at(-1).generatedAt);
  assert.throws(()=>parseEtfFlowArchive({schemaVersion:1,sessions:[archive.sessions[0],archive.sessions[0]]}),/顺序/);
});
