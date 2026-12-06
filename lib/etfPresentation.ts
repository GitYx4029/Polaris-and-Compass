import {basketCumulative,type BasketPoint} from './etfBasket.ts';

// Keep the cumulative basis on the entire selected interval, even on later table pages.
export function dailyBasketRows(points:BasketPoint[]){
  const cumulative=basketCumulative(points);
  return points.map((point,i)=>({...point,cumulative:cumulative[i]}));
}
export function recentPage<T>(rows:readonly T[],page:number,size:number){
  const pageSize=Math.max(1,Math.floor(size)),pages=Math.max(1,Math.ceil(rows.length/pageSize));
  const index=Math.max(0,Math.min(pages-1,Math.floor(page)||0));
  const end=Math.max(0,rows.length-index*pageSize),start=Math.max(0,end-pageSize);
  return {rows:rows.slice(start,end),page:index,pages,start,end};
}
