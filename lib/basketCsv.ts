import {basketAdjustment,type BasketSnapshot,type BasketPoint} from "./etfBasket";
export function downloadBasket(s:BasketSnapshot,points:BasketPoint[],code?:string,group:"all"|"core"|"extended"="all"){
  const field=(v:unknown)=>`"${String(v??"").replaceAll('"','""')}"`,ids=s.funds.map((f,i)=>({f,i})).filter(x=>(!code||x.f.code===code)&&(group==="all"||x.f.group===group));
  const byDate=new Map(s.rows.map((r,j)=>[r[0],{r,j}]));
  const head=["统计交易日","ETF代码","名称","跟踪指数","观察分组","前交易日份额(份)","当日份额(份)","当日单位净值(元)","净申赎估算(元)","份额净变化率(%)","状态","份额来源","净值来源","观察池版本","持仓证据日期","持仓证据链接","历史口径","数据核验时间UTC","当日份额折算系数","折算公告"];
  const lines=points.flatMap(p=>{const {r,j}=byDate.get(p.date)!;return ids.map(({f,i})=>[p.date,f.code,f.name,f.category,f.group==="core"?"基础观察组":"扩展观察组",s.rows[j-1]?.[1][i],r[1][i],r[2][i],p.flows[i],p.rates[i],f.inception>p.date?"尚未成立":p.flows[i]===null?"待齐/折算待核实":"数据齐备",f.code.startsWith("5")?(s.checks.officialShDates.includes(p.date)?s.sources.sh:s.sources.history??s.sources.sh):(s.checks.officialSzDates.includes(p.date)?s.sources.sz:s.sources.history??s.sources.sz),s.sources.nav,s.poolVersion,f.evidence?.map(e=>e.asOf).join(";"),f.evidence?.map(e=>e.url).join(";"),s.checks.historyMode,s.generatedAt,basketAdjustment(f.code,p.date)?.factor??1,basketAdjustment(f.code,p.date)?.sourceUrl??""].map(field).join(","));});
  const url=URL.createObjectURL(new Blob(["\ufeff",head.map(field).join(","),"\r\n",lines.join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download=`汇金关联ETF${code?"_"+code:""}_${points[0]?.date}_${points.at(-1)?.date}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

