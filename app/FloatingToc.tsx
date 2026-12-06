"use client";

import { ChevronDown, List } from "lucide-react";
import {useEffect,useRef} from 'react';
import {useObservation} from "./ObservationContext";
import { navigationGroups } from "@/lib/navigation";

export default function FloatingToc() {
  const {view:active}=useObservation();
  const ref=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{if(ref.current)ref.current.open=false;},[active]);
  useEffect(()=>{const outside=(event:PointerEvent)=>{if(ref.current?.open&&!ref.current.contains(event.target as Node))ref.current.open=false;};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[]);
  return <details ref={ref} className="floating-toc" onKeyDown={event => {
    if (event.key === "Escape") {
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }
  }}>
    <summary aria-label="展开或收起页面目录"><List size={18}/><span className="toc-desktop-label">目录</span><span className="toc-mobile-label">本页</span><ChevronDown size={16}/></summary>
    <nav aria-label="页面目录" onClick={event => {
      if ((event.target as HTMLElement).closest("a")) {
        const directory = event.currentTarget.closest("details");
        if (directory) directory.open = false;
      }
    }}>
      <p><span className="toc-desktop-label">快速跳转</span><span className="toc-mobile-label">{navigationGroups.find(g=>g.id===active)?.title} · 本页目录</span></p>
      <ol className="toc-groups">{navigationGroups.map(group => <li key={group.number} className={active===group.id?'toc-current':''}>
        <a href={`#${group.id}`} aria-current={active===group.id?"location":undefined}><span>{group.number}</span><strong>{group.title}</strong>{active===group.id&&<small>当前</small>}</a>
        {<ul className="toc-subitems">{group.links.map(link=><li key={link.id}><a href={`#${link.id}`}>{link.label}</a></li>)}</ul>}
      </li>)}</ol>
    </nav>
  </details>;
}
