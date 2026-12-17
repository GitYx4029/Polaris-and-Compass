"use client";

import {Moon, Sun} from 'lucide-react';
import {useEffect, useState} from 'react';

export default function ThemeSwitch() {
  const [dark,setDark] = useState(false);
  useEffect(() => {
    setDark(document.documentElement.dataset.theme === 'dark');
  }, []);
  function toggle() {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    setDark(next === 'dark');
    try { localStorage.setItem('polaris.theme',next); } catch { /* This tab still works without storage. */ }
  }
  return <button type="button" className="theme-switch" aria-label="深色模式" aria-pressed={dark}
      title={dark ? '切换到浅色模式' : '切换到深色模式'} onClick={toggle}>
    <Moon size={18} aria-hidden="true" className="theme-moon"/>
    <Sun size={18} aria-hidden="true" className="theme-sun"/>
  </button>;
}
