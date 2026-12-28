"use client";
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {MessageSquareText,X,Check} from 'lucide-react';
import {useObservation} from './ObservationContext';
import {navigationGroups} from '@/lib/navigation';

const endpoint='https://a-share-pulse-lxy-0924.reagan-park-6434.chatgpt.site/api/reader';
const areas={today:['资金温度','成交额','ETF申赎','融资'],market:['成交额','资金温度'],etf:['ETF申赎','市场榜单'],finance:['融资'],resources:['指标解读']};
const offers=[
  ['close99','收盘推送','每天收盘后收到一份资金摘要','9.9'],
  ['alert99','指标提醒','成交额、温度达到设定值时提醒','9.9'],
  ['pool150','自选观察池','集中跟踪自己选的 ETF 和指数','15'],
  ['review199','复盘报告','每周汇总成交、融资和申赎变化','19.9'],
  ['compare199','自定义对比','把选定指标放在一张图上比较','19.9']
];
const answers=['愿意付费','价格偏高','暂时不需要'];
const pref='polaris.reader.optout', key='polaris.reader.device';
function optedOut(){
  try{return localStorage.getItem(pref)==='1'||navigator.doNotTrack==='1'||(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl===true}catch{return true}
}
let temporary='';
function device(){
  if(!optedOut())try{
    const [id,expiry]=(localStorage.getItem(key)||'').split('/');
    if(id && Number(expiry)>Date.now())return id;
    const next=crypto.randomUUID();localStorage.setItem(key,next+'/'+(Date.now()+90*86400000));return next;
  }catch{}
  return temporary ||= crypto.randomUUID();
}
async function post(body:Record<string,string>){
  const cancel=new AbortController(),timer=setTimeout(()=>cancel.abort(),9000);
  try{
    const res=await fetch(endpoint,{method:'POST',body:JSON.stringify(body),credentials:'omit',signal:cancel.signal,keepalive:true,referrerPolicy:'origin'});
    return res.ok && (await res.json()).ok===true;
  }catch{return false}finally{clearTimeout(timer)}
}
const seen=new Set<string>();
function count(kind:string,item:string){
  if(optedOut()||navigator.webdriver||document.hidden||!window.isSecureContext)return;
  const id=[new Date(Date.now()+28800000).toISOString().slice(0,10),kind,item].join('/');
  if(seen.has(id))return;
  seen.add(id);
  void post({kind,item,device:device()}).then(ok=>{if(!ok)seen.delete(id)});
}
function usage(view:string){
  const track=()=>count('view',view);
  const timer=setTimeout(track,1000);
  const click=(e:MouseEvent)=>{
    if(e.target instanceof Element && e.target.closest('a[download],button.download,button[aria-label^="下载"]:not([aria-haspopup]),button.quote-export')){
      track();count('download',view);
    }
  };
  document.addEventListener('visibilitychange',track);
  document.addEventListener('click',click,true);
  return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',track);document.removeEventListener('click',click,true)};
}
function Offer({item,choose,value,disabled}:{item:string[];choose:(choice:string)=>void;value?:string;disabled:boolean}){
  const [id,title,description,price]=item;
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!ref.current||!('IntersectionObserver' in window))return;
    let timer:ReturnType<typeof setTimeout>;
    const observer=new IntersectionObserver(([e])=>{
      clearTimeout(timer);
      if(e.intersectionRatio>=.65)timer=setTimeout(()=>count('price',id),700);
    },{threshold:.65});
    observer.observe(ref.current);return ()=>{clearTimeout(timer);observer.disconnect()};
  },[id]);
  return <div ref={ref} className="reader-offer">
    <div><strong>{title}</strong><b>¥{price} / 月</b></div><p>{description}</p>
    <div role="group" aria-label={title+'价格意向'}>{answers.map(x=><button key={x} aria-pressed={value===x} disabled={disabled} onClick={()=>choose(x)}>{x}</button>)}</div>
  </div>;
}
export default function ReaderFeedback({date}:{date?:string}){
  const {view}=useObservation();
  const dialog=useRef<HTMLDialogElement>(null);
  const [footer,setFooter]=useState<HTMLElement|null>(null);
  const [plans,setPlans]=useState(false),[open,setOpen]=useState(false);
  const [issue,setIssue]=useState(''),[topic,setTopic]=useState(''),[note,setNote]=useState(''),[contact,setContact]=useState('');
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[sent,setSent]=useState(false);
  const [votes,setVotes]=useState<Record<string,string>>({}),[lead,setLead]=useState(''),[registered,setRegistered]=useState<string[]>([]);
  const [off,setOff]=useState(false);
  const lock=useRef(false),ticket=useRef(''),last=useRef('');
  useEffect(()=>usage(view),[view]);
  useEffect(()=>{setFooter(document.getElementById('reader-footer'));setOff(optedOut())},[]);
  function change(next:boolean){
    setPlans(next);setNotice('');setSent(false);setLead('');setContact('');
    dialog.current?.querySelector('.reader-body')?.scrollTo(0,0);
  }
  function show(reason='',next=false){
    if(lock.current)return;
    change(next);setIssue(reason);setTopic('');setNote('');setOpen(true);
    dialog.current?.showModal();
  }
  async function send(body:Record<string,string>,success:()=>void){
    if(lock.current)return;
    lock.current=true;setBusy(true);setNotice('');
    const ok=await post(body);
    lock.current=false;setBusy(false);
    if(ok)success();else setNotice('暂未送达，请重试。也可以通过顶栏灯泡里的微信联系我。');
  }
  function submit(){
    const fields={kind:'note',area:view,issue:lead?'试用登记':issue,topic:lead||topic,observed:lead?'':date||'',note:lead?'':note.trim(),contact:contact.trim()};
    const signature=JSON.stringify(fields);
    if(last.current!==signature){ticket.current=crypto.randomUUID();last.current=signature}
    void send({...fields,id:ticket.current},()=>{
      if(lead){setRegistered(prev=>[...prev,lead]);setLead('');setContact('')}
      else {setSent(true);setTopic('');setNote('');setIssue('');setContact('')}
      last.current='';
    });
  }
  const options=[...areas[view],'日期切换','图表','表格','下载','其他'];
  const prompt=issue==='数据有误'?'哪一项和你看到的不一致？':issue==='操作不便'?'在哪一步卡住了？':issue==='想加功能'?'你希望改进哪一块？':issue==='有帮助'?'最有用的是哪一块？':'想查什么，最后没找到？';
  return <>
    <button className="reader-open" aria-label="提建议" title="提建议" onClick={()=>show()}><MessageSquareText size={17}/><span>反馈</span></button>
    {footer&&createPortal(<div className="reader-prompt"><span>这页帮到你了吗？</span><button onClick={()=>show('有帮助')}>有帮助</button><button onClick={()=>show('没解决')}>没解决</button>{view==='resources'&&<button onClick={()=>show('',true)}>新功能投票</button>}</div>,footer)}
    <dialog className="reader-dialog" ref={dialog} aria-label="意见与试用意向" onClose={()=>{setOpen(false);setContact('');setNote('')}} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
      <div className="reader-inner">
        <div className="reader-head"><div>{[false,true].map(t=><button key={String(t)} aria-pressed={plans===t} disabled={busy} onClick={()=>change(t)}>{t?'新功能投票':'提建议'}</button>)}</div><button aria-label="关闭反馈" onClick={()=>dialog.current?.close()}><X size={19}/></button></div>
        <div className="reader-body">
        {!plans?(sent?<div className="reader-thanks"><Check size={26}/><strong>收到啦，谢谢你！</strong><button onClick={()=>dialog.current?.close()}>继续看数据</button></div>:<>
          <p>{navigationGroups.find(g=>g.id===view)?.title} {date?' · 观察日 '+date:''}</p><h3>这次用得怎么样？</h3>
          <div className="reader-choices">{['数据有误','操作不便','想加功能','有帮助','没解决'].map(x=><button key={x} disabled={busy} aria-pressed={issue===x} onClick={()=>{setIssue(x);setTopic('')}}>{x}</button>)}</div>
          {issue&&<><h3>{prompt}</h3><div className="reader-choices">{options.map(x=><button key={x} disabled={busy} aria-pressed={topic===x} onClick={()=>setTopic(x)}>{x}</button>)}</div>
            <textarea aria-label="补充说明" maxLength={400} disabled={busy} placeholder={(topic==='其他'?'请补充一句':'选填')+' · '+(issue==='数据有误'?'数值或对照来源':issue==='想加功能'?'什么场景下会用到？':'一句话描述即可')} value={note} onChange={e=>setNote(e.target.value)}/>
            <details><summary>希望收到回复？留个联系方式（选填）</summary><input aria-label="回复联系方式" placeholder="微信或邮箱，仅用于本次回复" maxLength={90} value={contact} onChange={e=>setContact(e.target.value)}/></details>
            <button className="reader-submit" disabled={busy||!topic||(topic==='其他'&&!note.trim())} onClick={submit}>{busy?'正在提交…':'提交反馈'}</button></>}
        </>):<>
          <h3>什么功能值得你付费？</h3><p>按月价投票，选一项就好。仅调研，不扣费、不开通订阅。</p>
          {open&&offers.map(item=>{const id=item[0];return <div key={id}>
            <Offer item={item} disabled={busy} value={votes[id]} choose={choice=>{
              if(choice===votes[id])return;
              void send({kind:'vote',device:device(),item:id,choice},()=>{setVotes({...votes,[id]:choice});setContact('');setLead('')})
            }}/>
            {votes[id]&&<div className="reader-ack" role="status"><Check size={15}/>{registered.includes(id)?'已登记试用通知':'已记录，可改选'}{!registered.includes(id)&&votes[id]===answers[0]&&<button onClick={()=>{setLead(lead===id?'':id);setContact('')}}>{lead===id?'取消':'可试用时通知我'}</button>}</div>}
            {lead===id&&<div><input aria-label="试用联系方式" maxLength={90} placeholder="微信或邮箱，仅用于此项试用通知" value={contact} onChange={e=>setContact(e.target.value)}/><button className="reader-submit" disabled={busy||contact.trim().length<3} onClick={submit}>登记试用通知</button></div>}
          </div>})}
        </>}
        <details className="reader-privacy"><summary>数据使用与隐私</summary><p>反馈仅供站主改进产品。请勿填写持仓、账户等敏感信息。按随机浏览器编号统计访问、下载点击和价格展示，留言与联系方式不关联浏览编号。数据按 90 天滚动清理。关闭统计后只发送主动提交的内容，投票使用临时编号。</p><label><input type="checkbox" checked={!off} onChange={e=>{try{localStorage.setItem(pref,e.target.checked?'0':'1');if(!e.target.checked)localStorage.removeItem(key)}catch{}setOff(optedOut())}}/> 允许统计使用情况</label></details>
        </div>{notice&&<p role="alert">{notice}</p>}
      </div>
    </dialog>
  </>;
}
