"use client";

export default function TableColumns({label,primary,secondary,details,onChange}:{
  label:string;primary:string;secondary:string;details:boolean;onChange:(show:boolean)=>void;
}) {
  return <div className="table-columns" role="group" aria-label={label}>
    <button type="button" aria-pressed={!details} onClick={()=>onChange(false)}>{primary}</button>
    <button type="button" aria-pressed={details} onClick={()=>onChange(true)}>{secondary}</button>
  </div>;
}

export function TableDate({date}:{date:string}){
  return <time className="table-date" dateTime={date}>
    <span>{date.slice(0,4)}<span className="date-divider">-</span></span>{date.slice(5)}
  </time>;
}
