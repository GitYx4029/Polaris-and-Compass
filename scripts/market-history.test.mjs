import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseArchive,joinHistory,archiveEnd} from '../lib/marketHistory.ts';
import {composeDays} from '../lib/market.ts';
import {selectChartRange} from '../lib/chartRange.ts';

const text=fs.readFileSync('public/turnover-history.txt','utf8');
const archive=parseArchive(text);
const snapshot=JSON.parse(fs.readFileSync('public/data/market-snapshot.json')).history;
const days=joinHistory(archive,snapshot,composeDays(snapshot.slice(-300)));

test('frozen archive has no rolling windows across unconfirmed sessions',()=>{
  const actual=days.filter(d=>d.roll20!==undefined&&d.date<=archiveEnd);
  assert.equal(actual.length,8169);
  assert.equal(actual[0].date,'1992-01-27');
  const checks=new Map(actual.map(p=>[p.date,p]));
  let sum=0n, consecutive=0;
  const values=[];
  for(const line of text.trim().split('\n')){
    const [date,x,y]=line.split(' ');
    if(x==='-'){sum=0n;consecutive=0;values.length=0;continue;}
    const total=BigInt(x)+BigInt(y);
    sum+=total;values.push(total);consecutive++;
    if(values.length>20)sum-=values.shift();
    if(consecutive<20)assert(!checks.has(date));
    else assert(Math.abs(Number(sum)/1e8-checks.get(date).roll20)<1e-8,date);
  }
  assert.equal(days.filter(d=>d.roll20===undefined&&d.date<=archiveEnd).at(-1).date,'2004-08-02');
  assert.equal(selectChartRange(actual,'10y').start,'2016-12-18');
  assert.throws(()=>parseArchive(text.slice(0,-80)));
});
test('matching snapshots agree and future appends survive the 300-session feed limit',()=>{
  const byDay=new Map(days.map(d=>[d.date,d]));
  for(const d of snapshot){
    const row=byDay.get(d.date);
    assert.ok(Math.abs(d.sh-row.sh)<.02&&Math.abs(d.sz-row.sz)<.02,d.date);
  }
  const extra=Array.from({length:330},(_,i)=>({date:new Date(Date.UTC(2026,11,19+i)).toISOString().slice(0,10),sh:1000,sz:1200}));
  const joined=joinHistory(archive,[archive.at(-1),...extra],composeDays(extra.slice(-300)));
  assert.equal(joined.at(-1).roll20,44000);
  assert.equal(joined.filter(d=>d.date>archiveEnd).length,330);
  assert.throws(()=>joinHistory(archive,[],composeDays(extra)));
});
