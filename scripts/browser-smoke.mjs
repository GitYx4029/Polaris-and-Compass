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
  const readerPosts=[];
  let rejectFirstNote=true;
  const dataRoute=async route=>{
    const requestUrl=new URL(route.request().url());
    if(requestUrl.pathname==='/api/reader'){
      const payload=route.request().postDataJSON();
      readerPosts.push(payload);
      const fail=rejectFirstNote&&payload.kind==='note';
      if(fail)rejectFirstNote=false;
      return route.fulfill({status:fail?503:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({ok:!fail})});
    }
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
  };
  await context.route('**/*',dataRoute);
  const page=await context.newPage();page.on('pageerror',error=>pageErrors.push(String(error)));
  const started=Date.now();await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>/\d/.test(document.querySelector('.metric.primary .big')?.textContent??''));
  assert(Date.now()-started<3000,'Slow independent service held up the first verified market data');
  await page.waitForFunction(()=>Boolean(localStorage.getItem('polaris-market-v1')&&localStorage.getItem('polaris-margin-v1-summary')&&localStorage.getItem('polaris-basket-v1-summary')&&localStorage.getItem('polaris-etf-flows-v1')));
  assert.deepEqual(fullRequests,[],'A cold overview must not download complete ETF or financing history');
  record('cold first visit renders verified summaries without downloading either full archive');
  assert(requests<=8,`Unexpected snapshot fan-out: ${requests}`);
  const etfExpected=await page.evaluate(()=>{
    const d=JSON.parse(localStorage.getItem('polaris-market-v1')).asOf;
    const net=JSON.parse(localStorage.getItem('polaris-basket-v1-summary')).groups.core.points.find(p=>p.date===d)?.net;
    return {d,value:net==null?'—':(net>0?'+':'')+(net/1e8).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})};
  });
  await page.waitForFunction(({d,value})=>document.querySelector('#overview .basket-overview p')?.textContent.includes(d)&&document.querySelector('.basket-overview-number')?.textContent===value+'亿元',etfExpected);
  record('ETF headline matches the exact market date and core group summary');
  await page.locator('#overview-periods .batch-export summary').click();
  const rawEvent=page.waitForEvent('download');await page.getByRole('button',{name:'下载当日ETF原始数据',exact:true}).click();
  const raw=await rawEvent;assert.match(raw.suggestedFilename(),/\.csv$/);assert(fullRequests.some(p=>p.endsWith('/etf-basket.json')));
  const financeEvent=page.waitForEvent('download');await page.getByRole('button',{name:'下载融资净买入历史 CSV',exact:true}).click();
  const financeCsv=await financeEvent;assert.match(financeCsv.suggestedFilename(),/\.csv$/);assert(fullRequests.some(p=>p.endsWith('/margin.json')));
  record('overview raw-data downloads load the full verified archives on demand');
  const checkLocalFocus=async(selector,rangeLabel,imageLabel)=>{
    const area=page.locator(selector),before=await page.getByLabel('统一观察日期').inputValue();
    const range=area.getByLabel(rangeLabel,{exact:true});await range.focus();await range.press('ArrowLeft');
    await area.getByRole('button',{name:'以此日查看全页',exact:true}).waitFor();
    const reading=selector==='#etf-basket'?area.locator('.etf-day-step>span'):area.locator('.chart-focus-readout strong').first();
    const readDate=async()=>(await reading.innerText()).match(/\d{4}-\d{2}-\d{2}/)?.[0];
    const lockedDate=await readDate();assert(lockedDate);
    if(selector==='#etf-basket')await area.getByRole('tooltip').waitFor();
    assert.equal(await page.getByLabel('统一观察日期').inputValue(),before,'Local chart lock unexpectedly changed the entire page');
    const image=area.getByRole('img',{name:imageLabel,exact:true});await image.hover({position:{x:100,y:90}});
    const tooltip=area.getByRole('tooltip');await tooltip.waitFor();assert((await tooltip.innerText()).includes(lockedDate));
    assert.equal(await readDate(),lockedDate,'Hover over a locked chart moved its date');
    await image.focus();await image.press('Escape');assert.equal(await area.getByRole('button',{name:'以此日查看全页',exact:true}).count(),0);
    assert.equal(await page.getByLabel('统一观察日期').inputValue(),before);
  };
  await checkLocalFocus('#overview-trend','总览联动交易日','成交额与资金同日联动图');
  await page.getByRole('button',{name:'宽基ETF申赎',exact:true}).click();await page.getByRole('img',{name:'成交额与资金同日联动图',exact:true}).hover({position:{x:100,y:90}});
  await page.locator('#overview-trend [role=tooltip]').waitFor();const units=await page.locator('#overview-trend [role=tooltip] small').allTextContents();assert(units.some(t=>t.trim()==='万亿元')&&units.some(t=>t.trim()==='亿元'),'Mixed plot axes lost their individual units');
  await page.getByRole('button',{name:'成交与均量',exact:true}).click();
  await page.getByRole('tab',{name:'同日数据表',exact:true}).click();
  const daily=page.getByRole('table',{name:'成交、ETF与融资同日数据表'});await daily.waitFor();
  assert(await daily.locator('tbody tr').count()>0);assert(new URL(page.url()).hash==='#overview-table');
  async function tableFits(selector,columns){
    const area=page.locator(selector);
    await area.locator('tbody tr').first().waitFor({state:'visible'});
    const metrics=await area.evaluate(box=>{
      const cells=[...box.querySelectorAll('thead th')].filter(th=>th.getClientRects().length);
      return {width:box.clientWidth,scroll:box.scrollWidth,columns:cells.length,
        clipped:[...box.querySelectorAll('tbody td,tbody button')].filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+2).map(el=>el.textContent).slice(0,2)};
    });
    assert(metrics.scroll<=metrics.width+1 && metrics.columns===columns && !metrics.clipped.length,
      selector+' at '+page.viewportSize().width+'px: '+JSON.stringify(metrics));
  }
  for (const width of [340,390]){
    await page.setViewportSize({width,height:844});
    await tableFits('.daily-comparison-scroll',4);
    await page.getByRole('button',{name:'均额、温度与余额',exact:true}).click();
    await tableFits('.daily-comparison-scroll',4);
    await page.getByRole('button',{name:'成交与资金流',exact:true}).click();
  }
  await page.setViewportSize({width:1280,height:900});
  await tableFits('.daily-comparison-scroll',7);
  await page.setViewportSize({width:390,height:844});
  const dates=await page.evaluate(()=>({market:JSON.parse(localStorage.getItem('polaris-market-v1')).asOf,margin:JSON.parse(localStorage.getItem('polaris-margin-v1')).asOf}));
  if(dates.margin<dates.market)assert.equal((await daily.locator('tbody tr').first().locator('td').nth(4).innerText()).trim(),'—','Financing filled a later market day');
  const alignedEvent=page.waitForEvent('download');await page.getByRole('button',{name:'下载同日 CSV',exact:true}).click();
  const aligned=await alignedEvent,alignedStream=await aligned.createReadStream(),alignedChunks=[];for await(const chunk of alignedStream)alignedChunks.push(chunk);
  const alignedText=Buffer.concat(alignedChunks).toString();assert.match(alignedText,/宽基ETF净申赎\(亿元\)/);assert.match(alignedText,/融资净买入\(亿元\)/);assert.match(alignedText,/ETF快照截至日/);
  await page.getByRole('tab',{name:'趋势图',exact:true}).click();
  const globalBefore=await page.getByLabel('统一观察日期').inputValue(),localRange=page.getByLabel('总览联动交易日',{exact:true});
  await localRange.focus();await localRange.press('ArrowLeft');
  const chosen=await page.locator('#overview-trend .chart-focus-readout strong').first().innerText();
  assert.notEqual(chosen,globalBefore);await page.locator('#overview-trend').getByRole('button',{name:'以此日查看全页',exact:true}).click();
  assert.equal(await page.getByLabel('统一观察日期').inputValue(),chosen);await page.getByRole('button',{name:'最新',exact:true}).click();
  await page.locator('#tab-market').click();await checkLocalFocus('#market-trends','选择成交额对比交易日','多指标成交额趋势对比');
  await page.goto(`${url}#rolling-trend`,{waitUntil:'domcontentloaded'});await page.getByLabel('选择滚动累计交易日',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('#rolling-trend .chart-range-coverage')?.textContent.includes('1992-01-27'));
  const rollingArea=page.locator('#rolling-trend');
  assert(Number(await rollingArea.locator('input[type=range]').getAttribute('max'))>=8168);
  for(const years of [5,10,20]){
    await rollingArea.getByRole('button',{name:'近'+years+'年',exact:true}).click();
    assert((await rollingArea.locator('.chart-range-coverage').innerText()).includes('近'+years+'年'));
  }
  await rollingArea.getByRole('button',{name:'已归档全部',exact:true}).click();
  const [historyFile]=await Promise.all([page.waitForEvent('download'),rollingArea.locator('.data-export').first().click()]);
  const stream20=await historyFile.createReadStream(),chunks20=[];
  for await(const piece of stream20)chunks20.push(piece);
  const full20=Buffer.concat(chunks20).toString();
  assert(full20.includes('1992-01-27')&&full20.includes('2004-08-03')&&!full20.includes('2004-08-02'));
  record('long rolling range, period buttons and full CSV keep verified history and gaps');
  await checkLocalFocus('#rolling-trend','选择滚动累计交易日','近20交易日累计成交额走势');
  await page.locator('#tab-etf').click();await checkLocalFocus('#etf-basket','选择ETF篮子交易日','ETF每日净申赎与区间累计');
  const basketArea=page.locator('#etf-basket');
  const etfTabs=page.getByRole('tablist',{name:'ETF资金流观察'});
  assert.equal(await etfTabs.getByRole('tab').count(),4,'ETF navigation must have four direct destinations');
  await etfTabs.getByRole('tab',{name:'周期与指数'}).click();
  await page.locator('#basket-comparison').waitFor({state:'visible'});
  assert.equal(await page.locator('#basket-periods .period-grid strong').count(),7);
  assert.equal(await page.locator('#basket-periods .batch-export button').count(),8);
  assert(await page.locator('#basket-comparison .signed-track').count()>0);
  const indexPeriod=page.getByRole('group',{name:'指数申赎累计周期'});
  const fiveDay=indexPeriod.getByRole('button',{name:'近5日',exact:true});
  await fiveDay.click();
  assert.equal(await fiveDay.getAttribute('aria-pressed'),'true');
  assert(await indexPeriod.evaluate(el=>getComputedStyle(el).backgroundColor!==getComputedStyle(el.querySelector('[aria-pressed=true]')).backgroundColor));
  await etfTabs.getByRole('tab',{name:'逐只明细'}).click();
  await page.locator('#basket-table').waitFor({state:'visible'});
  const formatTabs=page.getByRole('group',{name:'ETF数据表格式'});
  const chooseFormat=async name=>formatTabs.getByRole('button',{name,exact:true}).click();
  for(const width of [340,390]){
    await page.setViewportSize({width,height:844});
    await chooseFormat('逐只 ETF');
    await tableFits('.fund-list',3);
    await page.getByRole('button',{name:'份额与净值',exact:true}).click();
    await tableFits('.fund-list',3);
    await page.getByRole('button',{name:'净申赎（亿元）',exact:true}).click();
    await chooseFormat('逐日汇总');
    await tableFits('.fund-daily',3);
    await chooseFormat('指数矩阵');
    const matrixBox=page.locator('.etf-matrix-scroll');
    await matrixBox.locator('thead time').first().waitFor();
    assert.equal(await matrixBox.locator('thead time').count(),10);
    const matrixScroll=await matrixBox.evaluate(box=>{
      const first=box.querySelector('tbody th');
      const left=first.getBoundingClientRect().left;
      const newest=box.scrollLeft>0 && box.scrollLeft+box.clientWidth>=box.scrollWidth-1;
      box.scrollLeft=0;
      return {newest,pinned:Math.abs(first.getBoundingClientRect().left-left)<1,
        contained:document.documentElement.scrollWidth<=window.innerWidth+1};
    });
    assert.deepEqual(matrixScroll,{newest:true,pinned:true,contained:true});
    const datesOnPage=()=>page.locator('.etf-matrix-scroll thead time').evaluateAll(nodes=>nodes.map(node=>node.dateTime));
    const latestDays=await datesOnPage();
    await page.locator('.etf-matrix-scroll tbody td button').first().click();
    await page.locator('.etf-cell-readout').waitFor();
    await page.locator('.etf-table-page').getByRole('button',{name:'更早',exact:true}).click();
    assert((await datesOnPage()).every(d=>d<latestDays[0]));
    assert.equal(await page.locator('.etf-cell-readout').count(),0);
    await page.locator('.etf-table-page').getByRole('button',{name:'较近',exact:true}).click();
    assert.deepEqual(await datesOnPage(),latestDays);
  }
  await page.setViewportSize({width:1280,height:900});
  await page.waitForFunction(()=>document.querySelectorAll('.etf-matrix-scroll thead time').length===10);
  await tableFits('.etf-matrix-scroll',11);
  await chooseFormat('逐只 ETF');
  await tableFits('.fund-list',8);
  await page.setViewportSize({width:390,height:844});
  record('340/390px comparison, ETF fund and daily tables fit; ten-day matrix opens at newest, scrolls independently with pinned indices; paging, selection and desktop columns verified');
  await etfTabs.getByRole('tab',{name:'全市场排行'}).click();
  await page.locator('#etf-inflows').waitFor({state:'visible'});
  const ranks=page.locator('#etf-inflows .rank-list tbody tr:visible');
  await ranks.first().waitFor();
  assert.equal(await ranks.count(),5);
  await page.locator('.flow-mobile-more').click();
  assert.equal(await ranks.count(),20);
  await page.locator('#etf-inflows .batch-export summary').click();
  const single=page.waitForEvent('download');
  await page.locator('#etf-inflows .batch-export button').last().click();
  assert.match((await single).suggestedFilename(),/ETF净流入_\d{6}_/);
  await page.locator('.flow-mobile-more').click();
  record('ETF period values, signed bars, mobile ranking expansion and individual CSV download');
  await etfTabs.getByRole('tab',{name:'宽基趋势'}).click();
  await page.getByRole('img',{name:'ETF每日净申赎与区间累计',exact:true}).waitFor({state:'visible'});
  record('ETF four direct destinations work without a nested navigation');

  assert.equal(await basketArea.locator('.chart-focus-readout').count(),0,'Redundant ETF readout is still visible');
  const checkBasketScale=async(targetPage=page)=>{
    const tip=targetPage.locator('#etf-basket').getByRole('tooltip');await tip.waitFor();
    const selected=(await tip.locator(':scope>strong').innerText()).slice(0,10);
    const expected=await targetPage.evaluate(date=>{
      const data=JSON.parse(localStorage.getItem('polaris-basket-v1')),group=document.querySelector('[aria-label="选择ETF观察组"]').value;
      const row=data.rows.find(r=>r[0]===date);if(!row)return null;
      let sum=0,count=0;
      for(let i=0;i<data.funds.length;i++){
        const f=data.funds[i];if(group!=='all'&&f.group!==group||f.inception>date||f.firstShareDate&&date<f.firstShareDate)continue;
        if(row[1][i]===null||row[2][i]===null)return null;
        sum+=row[1][i]*row[2][i];count++;
      }
      return count?(sum/1e8).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):null;
    },selected);
    const scale=tip.getByText('基金总规模',{exact:true});assert.equal(await scale.count(),1,'Fund scale is duplicated in the tooltip');
    assert.equal((await scale.locator('..').locator('b').innerText()).replace(/\s+/g,' ').trim(),`${expected??'—'} 亿元`,'Tooltip scale differs from same-date raw shares × NAV');
  };
  const basketPlot=basketArea.getByRole('img',{name:'ETF每日净申赎与区间累计',exact:true});
  await basketPlot.hover({position:{x:100,y:90}});await checkBasketScale();
  assert.equal(await basketPlot.locator('path[data-series]').count(),1,'Tooltip-only scale changed the plotted series');
  const mobileContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,storageState:await context.storageState()});
  await mobileContext.route('**/*',dataRoute);const mobile=await mobileContext.newPage();mobile.on('pageerror',error=>pageErrors.push(String(error)));
  await mobile.goto(`${url}#basket-trend`,{waitUntil:'domcontentloaded'});
  const mobileArea=mobile.locator('#etf-basket'),mobilePlot=mobileArea.getByRole('img',{name:'ETF每日净申赎与区间累计',exact:true});
  await mobilePlot.waitFor();await mobilePlot.scrollIntoViewIfNeeded();
  const beforeTouch=await mobile.getByLabel('统一观察日期').inputValue(),touchBox=await mobilePlot.boundingBox();
  await mobile.touchscreen.tap(touchBox.x+touchBox.width*.55,touchBox.y+80);await checkBasketScale(mobile);
  await mobileArea.getByRole('button',{name:'以此日查看全页',exact:true}).waitFor();
  assert.equal(await mobile.getByLabel('统一观察日期').inputValue(),beforeTouch,'Touching the ETF chart changed the whole page');
  await mobileArea.getByRole('button',{name:'解除锁定',exact:true}).click();
  const mobileSlider=mobileArea.getByLabel('选择ETF篮子交易日',{exact:true});await mobileSlider.focus();await mobileSlider.press('ArrowLeft');await checkBasketScale(mobile);
  assert.equal(await mobile.getByLabel('统一观察日期').inputValue(),beforeTouch,'Moving the ETF slider changed the whole page');
  assert.equal(await mobileArea.locator('.chart-focus-readout').count(),0);
  await mobileContext.close();
  await basketArea.getByRole('button',{name:'基金总规模',exact:true}).click();
  await basketArea.getByRole('img',{name:'ETF篮子基金总规模趋势',exact:true}).hover({position:{x:100,y:90}});await checkBasketScale();
  await basketArea.getByRole('button',{name:'净申赎与累计',exact:true}).click();
  record('ETF tooltip includes exact-date fund scale; touch and slider selection remain readable without a duplicate strip');
  await page.locator('#tab-finance').click();await checkLocalFocus('#margin-trends','选择融资与杠杆交易日','融资余额与净买入同日对比');
  record('same-day table and CSV preserve gaps; five charts preview and lock locally with explicit global apply');

  const themeToggle=page.getByRole('button',{name:'深色模式',exact:true});
  const surface=()=>page.locator('.topbar').evaluate(el=>getComputedStyle(el).backgroundColor);
  const lightSurface=await surface();
  await themeToggle.click();
  assert.equal(await themeToggle.getAttribute('aria-pressed'),'true');
  const darkSurface=await surface();
  assert.notEqual(darkSurface,lightSurface);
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
      assert.equal(await surface(),darkSurface);
      const visibleRanges=page.locator(`#${tab} .chart-range:visible`);
      assert(await visibleRanges.evaluateAll(groups=>groups.every(group=>{
        const selected=group.querySelector('button[aria-pressed=true]');
        const bed=getComputedStyle(group).backgroundColor;
        return selected && bed!=='rgba(0, 0, 0, 0)' && getComputedStyle(selected).backgroundColor!==bed;
      })),`Missing active time choice or tray in ${tab}`);
      const rangeRows=await page.locator(`#${tab} .chart-range:visible`).evaluateAll(es=>es.map(e=>[...e.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>b.getBoundingClientRect().top)));
      assert(rangeRows.every(ys=>!ys.length||Math.max(...ys)-Math.min(...ys)<2),`${width}px ${tab} time choices wrap onto multiple rows: ${JSON.stringify(rangeRows)}`);
      if(tab==='etf'){
        const heading=await page.getByRole('heading',{name:'汇金相关宽基 ETF 观察',exact:true}).boundingBox(),metrics=await page.locator('#etf-basket>.etf-key-metrics').boundingBox(),utility=await page.locator('#etf-basket>.etf-utility-toolbar').boundingBox();
        assert(metrics&&heading&&metrics.y>=heading.y+heading.height&&metrics.y<heading.y+heading.height+30,'ETF values are not immediately below their title');
        assert(utility.y>=metrics.y+metrics.height,'ETF utilities precede the primary values');
        for(const pool of ['all','core']){
          await page.getByLabel('选择ETF观察组',{exact:true}).selectOption(pool);
          assert(await page.locator('#etf-basket>.etf-key-metrics').evaluate(e=>[...e.children].every(c=>c.scrollWidth<=c.clientWidth+1)),`ETF headline values overflow at ${width}px: ${JSON.stringify(await page.locator('#etf-basket>.etf-key-metrics').evaluate(e=>[...e.children].map(c=>({width:c.clientWidth,scroll:c.scrollWidth,text:c.textContent,valueWidth:c.querySelector('strong')?.clientWidth,font:getComputedStyle(c.querySelector('strong')).fontSize}))))}`);
        }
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
  assert(!/\?checkDetail|全代码段扫描|首屏不自动|待仓库补采|无大模型参与|独立脚本|次请求|当前摘要版本|较新摘要/.test(await page.locator('.dashboard-shell').textContent()),'Internal collection or debug commentary leaked into the user interface');
  record('five views fit 340px and 390px with reachable bottom navigation; internal process commentary is absent');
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
  assert.equal(await surface(),darkSurface);
  assert.equal(await themeToggle.getAttribute('aria-pressed'),'true');
  await themeToggle.click();
  assert.equal(await surface(),lightSurface);
  record('dark and light switch, cross-view persistence, reload and time selector backgrounds');
  record('ETF pool, custom range, date, table deep link, reload and browser back restore correctly');
  await page.locator('#tab-today').click();await page.getByRole('button',{name:'今日投资观点',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'投资观点分享卡片'});await dialog.waitFor();
  assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');
  assert.match(await dialog.locator('.quote-contact').innerText(),/欢迎加微信 .*反馈网站意见、交流ESG.*Vibe coding/);
  assert.equal(await dialog.locator('.share-card .quote-contact').count(),0);
  assert.match(await dialog.locator('blockquote').evaluate(element=>getComputedStyle(element).fontFamily),/WenKai/);
  const imageEvent=page.waitForEvent('download');await page.getByRole('button',{name:'保存图片 PNG',exact:true}).click();
  const image=await imageEvent,stream=await image.createReadStream(),chunks=[];for await(const chunk of stream)chunks.push(chunk);
  const png=Buffer.concat(chunks);assert.equal(png.subarray(1,4).toString(),'PNG');assert(png.readUInt32BE(16)>300&&png.readUInt32BE(20)>300);
  await page.keyboard.press('Escape');assert.equal(await dialog.count(),0);
  assert.equal(await page.getByRole('button',{name:'今日投资观点',exact:true}).evaluate(element=>element===document.activeElement),true);
  record('share dialog retains WenKai, exports a complete PNG, closes with Escape and restores focus');
  await page.locator('#tab-resources').click();
  const csvEvent=page.waitForEvent('download');await page.getByRole('button',{name:'投资观点库下载',exact:true}).click();
  const csv=await csvEvent,csvStream=await csv.createReadStream(),csvChunks=[];for await(const chunk of csvStream)csvChunks.push(chunk);
  assert.match(Buffer.concat(csvChunks).toString(),/段永平/);record('quote library CSV export remains available');
  const feedback=page.locator('.reader-dialog');
  assert.equal(await feedback.isVisible(),false);
  await page.locator('.reader-prompt').getByRole('button',{name:'没解决'}).click();
  await feedback.getByText('想查什么，最后没找到？').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#tab-today').click();
  await page.locator('.reader-open').click();
  await feedback.getByRole('button',{name:'数据有误'}).click();
  await feedback.getByRole('button',{name:'成交额',exact:true}).click();
  const sendFeedback=feedback.getByRole('button',{name:'提交反馈'});
  await sendFeedback.click();await feedback.getByRole('alert').waitFor();
  await sendFeedback.click();await feedback.getByText('收到啦，谢谢你！').waitFor();
  const notes=readerPosts.filter(x=>x.kind==='note');
  assert.equal(notes.length,2);assert.equal(notes[0].id,notes[1].id);
  assert.equal(notes[0].area,'today');assert.equal(notes[0].topic,'成交额');
  assert(!('device' in notes[0]));
  await feedback.getByRole('button',{name:'新功能投票'}).click();
  const price=feedback.getByRole('group',{name:'收盘推送价格意向'});
  await price.getByRole('button',{name:'价格偏高'}).click();
  await feedback.getByText('已记录，可改选').waitFor();
  await price.getByRole('button',{name:'愿意付费'}).click();
  await feedback.getByRole('button',{name:'可试用时通知我'}).click();
  await feedback.getByLabel('试用联系方式').fill('demo@example.invalid');
  await feedback.getByRole('button',{name:'登记试用通知'}).click();
  await feedback.getByText('已登记试用通知').waitFor();
  assert(await feedback.locator('.reader-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await feedback.getByRole('button',{name:'关闭反馈'}).click();
  record('voluntary feedback retries with same ID, price corrections and optional trial contacts use mocked submissions');
  offlineData=true;await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>/\d/.test(document.querySelector('.metric.primary .big')?.textContent??''));
  await page.locator('#tab-finance').click();await page.waitForFunction(()=>/本机.*缓存/.test(document.getElementById('finance')?.textContent??''));
  assert.match(await page.locator('#finance .margin-number').first().innerText(),/\d/);
  record('a return visit with both data channels unavailable retains verified caches and shows cache status');
  if(process.env.SMOKE_URL){
    await context.unroute('**/*');
    await page.goto(url,{waitUntil:'domcontentloaded'});
    const site='https://a-share-pulse-lxy-0924.reagan-park-6434.chatgpt.site';
    const readerOK=await page.evaluate(async base=>{
      const res=await fetch(base+'/api/reader',{method:'POST',credentials:'omit',body:JSON.stringify({kind:'check'}),signal:AbortSignal.timeout(15000)});
      return res.ok&&(await res.json()).ok;
    },site);
    assert(readerOK);
    assert.equal((await fetch(site+'/api/reader-report')).status,403);
    const oldLink=await context.newPage();
    await oldLink.goto(site+'/?date=2026-12-25#etf',{waitUntil:'domcontentloaded'});
    assert.equal(oldLink.url(),'https://gityx4029.github.io/Polaris-and-Compass/?date=2026-12-25#etf');
    await oldLink.locator('.reader-open').waitFor();
    await oldLink.close();
    record('live reader database probe, private report gate and legacy URL redirect verified');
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
