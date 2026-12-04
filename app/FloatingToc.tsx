"use client";

import { ChevronDown, List } from "lucide-react";
import {useObservation} from "./ObservationContext";
import { navigationGroups } from "@/lib/navigation";

export default function FloatingToc() {
  const {view:active}=useObservation();
  return <details className="floating-toc" onKeyDown={event => {
    if (event.key === "Escape") {
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }
  }}>
    <summary aria-label="展开或收起页面目录"><List size={18}/><span>目录</span><ChevronDown size={16}/></summary>
    <nav aria-label="页面目录" onClick={event => {
      if ((event.target as HTMLElement).closest("a")) {
        const directory = event.currentTarget.closest("details");
        if (directory) directory.open = false;
      }
    }}>
      <p>快速跳转</p>
      <ol className="toc-groups">{navigationGroups.map(group => <li key={group.number}>
        <a href={`#${group.id}`} aria-current={active===group.id?"location":undefined}><span>{group.number}</span><strong>{group.title}</strong>{active===group.id&&<small>当前</small>}</a>
        {<ul className="toc-subitems">{group.links.map(link=><li key={link.id}><a href={`#${link.id}`}>{link.label}</a></li>)}</ul>}
      </li>)}</ol>
    </nav>
  </details>;
}
