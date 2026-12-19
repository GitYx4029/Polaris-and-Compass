import {composeDays,type Day,type MarketRow} from './market.ts';

export const archiveEnd='2026-12-18';
export const archiveLabel='沪深日线归档（腾讯、东方财富、新浪交叉核对）';
export const archiveChecked='2026-12-19T02:47:11Z';

export function parseArchive(text:string):MarketRow[]{
  let previous='';
  const rows=text.trim().split(/\r?\n/).map(line=>{
    const [date,sh,sz,pair,...rest]=line.split(' ');
    if(!/^\d{4}-\d\d-\d\d$/.test(date)||new Date(date).toISOString().slice(0,10)!==date||date<=previous)
      throw Error('归档交易日异常');
    previous=date;
    if(sh==='-'&&sz===undefined)return {date,sh:null,sz:null,failed:true};
    if(rest.length||!/^(TE|TS|ES)(TE|TS|ES|SQ|SD)$/.test(pair)||
      ![sh,sz].every(s=>Number.isSafeInteger(+s)&&+s>0&&+s<1e14))throw Error('历史成交额异常');
    return {date,sh:Number(sh)/1e8,sz:Number(sz)/1e8};
  });
  if(rows.length!==8761||rows[0].date!=='1991-04-03'||previous!==archiveEnd)throw Error('历史归档不完整');
  return rows;
}

// Only append overlapping series. Never turn an unobserved interval into adjacent sessions.
export function joinHistory(archive:MarketRow[],snapshot:MarketRow[],recent:Day[]){
  const last=recent.at(-1)?.date;
  if(!last)return [];
  const rows=new Map(archive.filter(r=>r.date<=last).map(r=>[r.date,r]));
  for(const series of [snapshot,recent]){
    if(!series.length)continue;
    if(!series.some(r=>rows.has(r.date)))throw Error('历史衔接缺少共同日期');
    for(const r of series)if(r.date>archiveEnd&&r.date<=last)rows.set(r.date,r);
  }
  const combined=composeDays([...rows.values()]);
  // Keep the current feed's own missing-session flags even when one exchange is absent.
  const recentByDate=new Map(recent.slice(19).map(d=>[d.date,d]));
  return combined.map(d=>d.date>archiveEnd?(recentByDate.get(d.date)??d):d);
}
