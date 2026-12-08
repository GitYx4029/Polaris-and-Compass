// Deterministic public-delivery audit. No model, token, repository write or scan.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {readVerifiedSnapshot,isNewerSnapshot} from '../lib/dataDelivery.ts';
import {validateMarketSnapshot} from '../lib/market.ts';
import {validateMargin} from '../lib/margin.ts';
import {validateBasket} from '../lib/etfBasket.ts';
import {validEtfFlows} from '../lib/etfFlows.ts';
import {validateBasketSummary,validateMarginSummary,createBasketSummary,createMarginSummary} from '../lib/snapshotSummary.ts';

export const publicUrl='https://gityx4029.github.io/Polaris-and-Compass/';
export const hasUnpublishedCode=files=>files.some(file=>!file.filename.startsWith('public/data/')&&!file.filename.startsWith('data/')&&!file.filename.startsWith('docs/')&&!['README.md','AGENTS.md'].includes(file.filename));
export const datasets={
  'market-snapshot.json':validateMarketSnapshot,
  'margin.json':validateMargin,
  'etf-basket.json':validateBasket,
  'etf-flows.json':value=>assert(validEtfFlows(value),'ETF ranking validation failed'),
  'etf-basket-summary.json':validateBasketSummary,
  'margin-summary.json':validateMarginSummary,
};

export async function inspectDataset(name,expected,fetcher=fetch){
  const validate=datasets[name];assert(validate,'Unknown dataset');validate(expected);
  const started=Date.now(),failures=[];
  const result=await readVerifiedSnapshot(name,value=>{
    validate(value);
    assert(Number.isFinite(Date.parse(value.generatedAt)),'Invalid verification timestamp');
  },{timeoutMs:12000,fetcher:async(path,options)=>{
    const url=new URL(path,publicUrl);
    try{
      const response=await fetcher(url,{...options,headers:{Origin:new URL(publicUrl).origin}});
      if(!response.ok)failures.push({host:url.host,status:response.status});
      if(response.ok&&url.origin!==new URL(publicUrl).origin){
        const cors=response.headers.get('access-control-allow-origin');
        assert(cors==='*'||cors===new URL(publicUrl).origin,'Independent response is not readable from the public browser origin');
      }
      return response;
    }catch(error){failures.push({host:url.host,error:String(error)});throw error;}
  }});
  assert(!isNewerSnapshot(expected,result.data),`${name}: public delivery is behind the verified repository snapshot (${result.data.asOf} / ${expected.asOf})`);
  return {name,asOf:result.data.asOf,generatedAt:result.data.generatedAt,source:result.source,
    milliseconds:Date.now()-started,failures};
}

export async function inspectPublicSite(fetcher=fetch){
  const read=async path=>{
    const response=await fetcher(new URL(path,publicUrl),{cache:'no-store',signal:AbortSignal.timeout(12000)});
    assert(response.ok,`${path}: HTTP ${response.status}`);return response;
  };
  const [build,html]=await Promise.all([read('build-info.json').then(r=>r.json()),read('./').then(r=>r.text())]);
  assert.match(build.commit??'',/^[0-9a-f]{40}$/,'Missing published source version');
  const expectedCommit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  if(build.commit!==expectedCommit){
    const headers={Accept:'application/vnd.github+json'};
    if(process.env.GH_TOKEN)headers.Authorization=`Bearer ${process.env.GH_TOKEN}`;
    const compare=await fetcher(`https://api.github.com/repos/GitYx4029/Polaris-and-Compass/compare/${build.commit}...${expectedCommit}`,{headers,signal:AbortSignal.timeout(12000)});
    assert(compare.ok,`Cannot verify published code version: HTTP ${compare.status}`);
    const difference=await compare.json();
    assert(Array.isArray(difference.files)&&difference.files.length<300,'Incomplete public code comparison');
    assert(difference.status==='behind'||!hasUnpublishedCode(difference.files),'The public website is missing committed application changes');
  }
  assert(html.includes('大A观测助手'),'Unexpected public website');
  for(const tab of ['today','market','etf','finance','resources'])assert(html.includes(`id="tab-${tab}"`),`Missing tab: ${tab}`);
  const settled=await Promise.allSettled(Object.keys(datasets).map(async name=>{
    const source=name.replace('-summary','');
    const raw=JSON.parse(await fs.readFile(new URL(`../public/data/${source}`,import.meta.url),'utf8'));
    const expected=name==='etf-basket-summary.json'?createBasketSummary(raw):name==='margin-summary.json'?createMarginSummary(raw):raw;
    return inspectDataset(name,expected,fetcher);
  }));
  const errors=settled.filter(r=>r.status==='rejected').map(r=>String(r.reason));
  const report={checkedAt:new Date().toISOString(),url:publicUrl,commit:build.commit,repositoryCommit:expectedCommit,
    datasets:settled.filter(r=>r.status==='fulfilled').map(r=>r.value),errors};
  console.log(JSON.stringify(report,null,2));
  assert.equal(errors.length,0,errors.join('\n'));
  return report;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await inspectPublicSite();
