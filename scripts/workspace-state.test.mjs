import test from 'node:test';
import assert from 'node:assert/strict';
import {readUrlValue,updateUrlValue,rangeKeys} from '../lib/observationUrl.ts';
import {shouldPollSnapshot} from '../lib/refreshPolicy.ts';

test('shared chart URLs preserve observation date, ETF pool, custom boundaries and view',()=>{
  let href='https://gityx4029.github.io/Polaris-and-Compass/?date=2026-12-04#basket-table';
  for(const [key,value,fallback] of [['basketGroup','all','core'],['basketRange','custom','1y'],['basketStart','2026-09-01',''],['basketEnd','2026-12-04','']])
    href=new URL(updateUrlValue(href,key,value,fallback),'https://gityx4029.github.io').href;
  const url=new URL(href);assert.equal(url.hash,'#basket-table');assert.equal(url.searchParams.get('date'),'2026-12-04');
  assert.equal(readUrlValue(url.search,'basketGroup','core',['core','extended','all']),'all');
  assert.equal(readUrlValue(url.search,'basketRange','1y',rangeKeys),'custom');
  assert.equal(readUrlValue(url.search,'basketStart','',undefined,true),'2026-09-01');
  assert(!updateUrlValue(href,'basketGroup','core','core').includes('basketGroup='));
});

test('invalid calendar dates and unknown ranges do not restore a misleading observation',()=>{
  assert.equal(readUrlValue('?date=2026-02-30','date','',undefined,true),'');
  assert.equal(readUrlValue('?date=2026-12-04','date','',undefined,true),'2026-12-04');
  assert.equal(readUrlValue('?basketRange=century','basketRange','1y',rangeKeys),'1y');
});

test('snapshot polling uses Beijing publication hours, skipping nights and weekends',()=>{
  for(const [at,expected] of [['2026-12-07T00:00:00Z',true],['2026-12-07T12:45:00Z',true],['2026-12-07T14:00:00Z',false],['2026-12-05T02:00:00Z',false],['2026-12-06T02:00:00Z',false],['2026-12-07T23:59:00Z',false]])
    assert.equal(shouldPollSnapshot(Date.parse(at)),expected,at);
});
