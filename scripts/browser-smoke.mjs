// Browser-level delivery, mobile and export acceptance against the static build.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';

const root=path.resolve('out'),base='/Polaris-and-Compass/';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=path.resolve(root,pathname.startsWith(base)?pathname.slice(base.length):'404.html');
  if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{
    const target=(await fs.stat(file)).isDirectory()?path.join(file,'index.html'):file;
    res.writeHead(200,{'Content-Type':mime[path.extname(target)]??'application/octet-stream'});res.end(await fs.readFile(target));
  }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const local=`http://127.0.0.1:${server.address().port}${base}`;
const url=process.env.SMOKE_URL??local;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
const failures=[],checks=[];
const record=name=>{checks.push(name);console.log(`verified: ${name}`);};
const pageErrors=[];
try{
  const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
  let offlineData=false,requests=0;const fullRequests=[];
  await context.route('**/*',async route=>{
    const requestUrl=new URL(route.request().url());
    if(requestUrl.pathname.includes('/data/')&&requestUrl.hostname===new URL(url).hostname){
      requests++;if(/\/(etf-basket|margin)\.json$/.test(requestUrl.pathname))fullRequests.push(requestUrl.pathname);if(offlineData)return route.abort();return route.continue();
    }
    if(requestUrl.hostname===new URL(url).hostname)return route.continue();
    // Simulate a slow independent source and unavailable live quotes. Published
    // snapshots must render first and supply the entire initial experience.
    if(requestUrl.pathname.includes('/api/data/')){
      await new Promise(resolve=>setTimeout(resolve,3000));return route.fulfill({status:403,headers:{'Access-Control-Allow-Origin':'*'},body:''}).catch(()=>{});
    }
    return route.abort();
  });
  const page=await context.newPage();page.on('pageerror',error=>pageErrors.push(String(error)));
  const started=Date.now();await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>/\d/.test(document.querySelector('.metric.primary .big')?.textContent??''));
  assert(Date.now()-started<3000,'Slow independent service held up the first verified market data');
  await page.waitForFunction(()=>Boolean(localStorage.getItem('polaris-market-v1')&&localStorage.getItem('polaris-margin-v1-summary')&&localStorage.getItem('polaris-basket-v1-summary')&&localStorage.getItem('polaris-etf-flows-v1')));
  assert.deepEqual(fullRequests,[],'A cold overview must not download complete ETF or financing history');
  record('cold first visit renders verified summaries without downloading either full archive');
  assert(requests<=8,`Unexpected snapshot fan-out: ${requests}`);
  const rawEvent=page.waitForEvent('download');await page.getByRole('button',{name:'下载当日ETF原始数据',exact:true}).click();
  const raw=await rawEvent;assert.match(raw.suggestedFilename(),/\.csv$/);assert(fullRequests.some(p=>p.endsWith('/etf-basket.json')));
  const financeEvent=page.waitForEvent('download');await page.getByRole('button',{name:'下载融资净买入历史 CSV',exact:true}).click();
  const financeCsv=await financeEvent;assert.match(financeCsv.suggestedFilename(),/\.csv$/);assert(fullRequests.some(p=>p.endsWith('/margin.json')));
  record('overview raw-data downloads load the full verified archives on demand');
  for(const width of [390,340]){
    await page.setViewportSize({width,height:844});
    for(const tab of ['today','market','etf','finance','resources']){
      await page.locator(`#tab-${tab}`).click();
      assert.equal(await page.locator(`#tab-${tab}`).getAttribute('aria-selected'),'true');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),`${width}px ${tab} overflows`);
      const bounds=await page.locator(`#tab-${tab}`).boundingBox();assert(bounds.y>=0&&bounds.y+bounds.height<=845,'Bottom navigation is obscured');
      if(tab==='today'){
        const grid=page.locator('#overview-periods .period-grid');
        assert(await grid.evaluate(e=>e.scrollWidth<=e.clientWidth+1),`Period values require horizontal scrolling: ${JSON.stringify(await grid.evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth,cells:[...e.children].map(c=>({width:c.clientWidth,scroll:c.scrollWidth,text:c.textContent}))})))}`);
        const cells=await grid.locator(':scope > div').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().top));
        assert.equal(cells.filter(y=>Math.abs(y-cells[0])<2).length,3,'Mobile period values should wrap three per row');
      }
      if(tab==='resources'){
        for(const id of ['guide-daily','guide-rolling','guide-heat','margin-reference','guide-etf-basket']){
          const box=await page.locator(`#${id}>summary`).boundingBox();
          assert(box&&box.y>=0&&box.y+box.height<775,`${width}px reference topic ${id} is outside the first screen: ${JSON.stringify(box)}`);
        }
      }
      if(tab==='finance')assert.equal(await page.getByRole('heading',{name:'融资与杠杆',exact:true}).count(),0,'Repeated financing heading');
    }
  }
  record('five views fit 340px and 390px with reachable bottom navigation');
  const deep=`${url}?date=2026-12-04&basketGroup=all&basketRange=custom&basketStart=2026-09-01&basketEnd=2026-12-04#basket-table`;
  await page.goto(deep,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('[aria-label="选择ETF观察组"]')?.value==='all');
  assert.equal(await page.getByLabel('观察开始日期').inputValue(),'2026-09-01');
  assert.equal(await page.getByLabel('观察结束日期').inputValue(),'2026-12-04');
  assert.equal(await page.getByLabel('统一观察日期').inputValue(),'2026-12-04');
  assert(await page.locator('#basket-table').isVisible());
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('[aria-label="选择ETF观察组"]')?.value==='all');
  await page.locator('#tab-market').click();await page.locator('#tab-finance').click();await page.goBack();
  await page.waitForFunction(()=>document.getElementById('tab-market')?.getAttribute('aria-selected')==='true');
  assert.equal(await page.getByLabel('统一观察日期').inputValue(),'2026-12-04');
  record('ETF pool, custom range, date, table deep link, reload and browser back restore correctly');
  await page.locator('#tab-today').click();await page.getByRole('button',{name:'分享观点',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'投资观点分享卡片'});await dialog.waitFor();
  assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');
  assert.match(await dialog.locator('blockquote').evaluate(element=>getComputedStyle(element).fontFamily),/WenKai/);
  const imageEvent=page.waitForEvent('download');await page.getByRole('button',{name:'保存图片 PNG',exact:true}).click();
  const image=await imageEvent,stream=await image.createReadStream(),chunks=[];for await(const chunk of stream)chunks.push(chunk);
  const png=Buffer.concat(chunks);assert.equal(png.subarray(1,4).toString(),'PNG');assert(png.readUInt32BE(16)>300&&png.readUInt32BE(20)>300);
  await page.keyboard.press('Escape');assert.equal(await dialog.count(),0);
  assert.equal(await page.getByRole('button',{name:'分享观点',exact:true}).evaluate(element=>element===document.activeElement),true);
  record('share dialog retains WenKai, exports a complete PNG, closes with Escape and restores focus');
  await page.locator('#tab-resources').click();
  const csvEvent=page.waitForEvent('download');await page.getByRole('button',{name:'投资观点库下载',exact:true}).click();
  const csv=await csvEvent,csvStream=await csv.createReadStream(),csvChunks=[];for await(const chunk of csvStream)csvChunks.push(chunk);
  assert.match(Buffer.concat(csvChunks).toString(),/段永平/);record('quote library CSV export remains available');
  offlineData=true;await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>/\d/.test(document.querySelector('.metric.primary .big')?.textContent??''));
  await page.locator('#tab-finance').click();await page.waitForFunction(()=>/本机.*缓存/.test(document.getElementById('finance')?.textContent??''));
  assert.match(await page.locator('#finance .margin-number').first().innerText(),/\d/);
  record('a return visit with both data channels unavailable retains verified caches and shows cache status');
  if(process.env.SMOKE_URL){
    await context.unroute('**/*');
    await page.goto(url,{waitUntil:'domcontentloaded'});
    const live=await page.evaluate(async()=>Promise.all(['market-snapshot','margin','etf-basket','etf-flows','etf-basket-summary','margin-summary'].map(async name=>{
      const response=await fetch(`https://a-share-pulse-lxy-0924.reagan-park-6434.chatgpt.site/api/data/${name}.json`,{cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw Error(`${name}: HTTP ${response.status}`);
      const data=await response.json();return {name,asOf:data.asOf,generatedAt:data.generatedAt};
    })));
    assert(live.every(item=>/^\d{4}-\d\d-\d\d$/.test(item.asOf)&&Number.isFinite(Date.parse(item.generatedAt))));
    record(`live public browser reads all four independent datasets: ${live.map(d=>`${d.name}=${d.asOf}`).join(', ')}`);
  }
  assert.deepEqual(pageErrors,[],'Unexpected browser runtime errors');
  await context.close();
}catch(error){failures.push(String(error));throw error;}
finally{
  console.log(JSON.stringify({url,checks,failures}));await browser.close();await new Promise(resolve=>server.close(resolve));
}
