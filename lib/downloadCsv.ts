export function downloadCsv(name:string,header:string[],rows:unknown[][]){
  const field=(v:unknown)=>`"${String(v??'').replaceAll('"','""')}"`;
  const url=URL.createObjectURL(new Blob(['\ufeff',[header,...rows].map(r=>r.map(field).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
