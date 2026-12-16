"use client";
import {useEffect,useState} from "react";
import EtfFlows from "./EtfFlows";
import EtfBasket,{type BasketView} from "./EtfBasket";
const tabs=[{id:"trend",label:"宽基趋势",hash:"basket-trend"},{id:"comparison",label:"周期与指数",hash:"basket-comparison"},{id:"table",label:"逐只明细",hash:"basket-table"},{id:"ranking",label:"全市场排行",hash:"etf-inflows"}] as const;
export default function EtfSection(props:{refreshKey?:string;marketDate?:string}){
  const [ranking,setRanking]=useState(false);
  const [view,setView]=useState<BasketView>("trend");
  useEffect(()=>{const reveal=(id:string)=>{if(id==="etf-inflows")setRanking(true);else if(id==="etf-basket"||id.startsWith("basket-"))setRanking(false);};reveal(location.hash.slice(1));const handler=(event:Event)=>reveal((event as CustomEvent<string>).detail);document.addEventListener("polaris:reveal",handler);return()=>document.removeEventListener("polaris:reveal",handler);},[]);
  const current=ranking?"ranking":view;
  return <div className="etf-explorer"><div id="basket-view-tabs" className="etf-section-tabs etf-flat-tabs" role="tablist" aria-label="ETF资金流观察">{tabs.map(tab=><button key={tab.id} id={tab.id==="ranking"?"etf-ranking-tab":`basket-${tab.id}-tab`} role="tab" aria-selected={current===tab.id} aria-controls={tab.id==="ranking"?"etf-ranking-panel":"etf-basket-panel"} onClick={()=>{setRanking(tab.id==="ranking");if(tab.id!=="ranking")setView(tab.id);history.replaceState(history.state,"",`#${tab.hash}`);}}>{tab.label}</button>)}</div><div id="etf-ranking-panel" role="tabpanel" aria-labelledby="etf-ranking-tab" hidden={!ranking}><EtfFlows {...props}/></div><div id="etf-basket-panel" role="tabpanel" aria-labelledby={`basket-${view}-tab`} hidden={ranking}><EtfBasket active={!ranking} view={view} setView={setView}/></div></div>;
}
