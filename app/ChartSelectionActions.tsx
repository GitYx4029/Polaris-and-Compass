"use client";
import {useObservation} from './ObservationContext';
export default function ChartSelectionActions({date,locked,onClear}:{date?:string;locked:boolean;onClear:()=>void}){
  const {selectDate}=useObservation();
  if(!locked||!date)return null;
  return <div className="chart-selection-actions"><span>已锁定 {date}</span><div><button className="data-export" onClick={onClear}>解除锁定</button><button className="data-export chart-apply-date" onClick={()=>{selectDate(date);onClear();}}>以此日查看全页</button></div></div>;
}
