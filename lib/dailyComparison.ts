import type {Day} from './market';
export type BasketDaily={date:string;net:number|null;scale?:number|null};
export type MarginDaily={date:string;net:number;balance?:number};
export type DailyComparison={date:string;sh:number|null;sz:number|null;total:number|null;avg20:number|null;roll20:number|null;heat:number|null;
  basketNet:number|null;basketScale:number|null;marginNet:number|null;marginBalance:number|null;
  marketPresent:boolean;basketPresent:boolean;marginPresent:boolean;provisional:boolean};
const number=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)?v:null;

// Join on the exact date only. Never carry a previous or a future session forward.
export function dailyComparison(market:readonly Day[],basket:readonly BasketDaily[],margin:readonly MarginDaily[],provisional?:string|null,end?:string|null):DailyComparison[]{
  const m=new Map(market.map(p=>[p.date,p])),b=new Map(basket.map(p=>[p.date,p])),f=new Map(margin.map(p=>[p.date,p]));
  const dates=[...new Set([...m.keys(),...b.keys(),...f.keys()])].filter(d=>!end||d<=end).sort();
  return dates.map(date=>{const stock=m.get(date),etf=b.get(date),financing=f.get(date),live=date===provisional;
    return {date,sh:number(stock?.sh),sz:number(stock?.sz),total:number(stock?.total),
      avg20:live?null:number(stock?.avg20),roll20:live?null:number(stock?.roll20),heat:live?null:number(stock?.heat),
      basketNet:number(etf?.net),basketScale:number(etf?.scale),marginNet:number(financing?.net),marginBalance:number(financing?.balance),
      marketPresent:!!stock,basketPresent:!!etf,marginPresent:!!financing,provisional:live&&!!stock};
  });
}
export type ComparisonMetadata={group:string;poolVersion?:string;marketCheckedAt?:string;basketCheckedAt?:string;marginCheckedAt?:string;marketSource?:string;basketSource?:string;marginSource?:string;basketAsOf?:string;marginAsOf?:string};
export function comparisonCsv(rows:readonly DailyComparison[],metadata:ComparisonMetadata){
  const yi=(v:number|null)=>v===null?null:v/1e8;
  return {header:['交易日','沪市成交额(亿元)','深市成交额(亿元)','沪深成交额(亿元)','20日平均成交额(亿元)','20日累计成交额(亿元)','资金温度(%)','宽基ETF净申赎(亿元)','宽基ETF总规模(亿元)','融资净买入(亿元)','融资余额(亿元)','成交阶段','ETF同日记录','融资同日记录','ETF观察组','ETF观察池版本','行情核验时间UTC','ETF核验时间UTC','融资核验时间UTC','行情来源','ETF来源与核验入口','融资来源与核验入口','ETF快照截至日','融资快照截至日'],
    rows:rows.map(p=>[p.date,p.sh,p.sz,p.total,p.avg20,p.roll20,p.heat===null?null:p.heat*100,yi(p.basketNet),yi(p.basketScale),yi(p.marginNet),yi(p.marginBalance),p.marketPresent?p.provisional?'盘中暂计':'收盘/历史':'无同日记录',p.basketPresent?p.basketNet===null?'有记录，净申赎待齐':'有同日记录':'无同日记录',p.marginPresent?'有同日记录':'无同日记录',metadata.group,metadata.poolVersion,metadata.marketCheckedAt,metadata.basketCheckedAt,metadata.marginCheckedAt,metadata.marketSource,metadata.basketSource,metadata.marginSource,metadata.basketAsOf,metadata.marginAsOf])};
}
