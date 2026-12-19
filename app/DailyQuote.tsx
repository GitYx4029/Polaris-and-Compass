"use client";
import {Lightbulb} from 'lucide-react';

export default function DailyQuote({onOpen,open}:{onOpen:()=>void;open:boolean}){
  return <button id="daily-quote" type="button" className="quote-bulb" title="今日投资观点"
    aria-label="今日投资观点" aria-haspopup="dialog" aria-expanded={open} onClick={onOpen}>
    <Lightbulb size={19} strokeWidth={1.9} aria-hidden="true"/>
  </button>;
}
