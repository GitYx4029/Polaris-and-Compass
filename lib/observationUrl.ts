export const rangeKeys = ['1m','3m','6m','1y','3y','all','10d','custom'] as const;

export function readUrlValue(search:string,key:string,fallback:string,allowed?:readonly string[],dateOnly=false):string {
  const value=new URLSearchParams(search).get(key);
  if(value===null||value.length>80)return fallback;
  if(allowed&&!allowed.includes(value))return fallback;
  if(dateOnly&&(!/^\d{4}-\d\d-\d\d$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))return fallback;
  return value;
}

export function updateUrlValue(href:string,key:string,value:string,fallback:string):string {
  const url=new URL(href);
  if(value===fallback)url.searchParams.delete(key);else url.searchParams.set(key,value);
  return `${url.pathname}${url.search}${url.hash}`;
}
