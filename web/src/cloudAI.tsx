import {useState} from 'react';
import {invitedPreview} from './preview';
import {api,go,type IssueSummary,type Library,type Run} from './data';
import {DailyEdition} from './daily';
import {bindingStyle,periodical} from './folio';
import {Glyph} from './print';
import type {Conversation} from './talk';
import {focusedQuery, TopicFocus} from './topicFocus';

export async function streamReply(body:{question:string;anchor:string|null;previous:string|null},
  update:(text:string)=>void, endpoint='/api/dialogue/stream'):Promise<Conversation>{
  const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body)});
  if(response.status===401)window.dispatchEvent(new Event('echoes-sign-out'));
  if(!response.ok || !response.body){
    const payload=await response.json().catch(()=>null);
    throw new Error(typeof payload?.detail==='string'?payload.detail:'暂时无法开始对谈。');
  }
  const reader=response.body.getReader(), decoder=new TextDecoder();
  let buffer='',answer='';
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      buffer+=decoder.decode(value,{stream:true});
      const lines=buffer.split('\n');
      buffer=lines.pop()!;
      for(const line of lines){
        if(!line.trim())continue;
        const event=JSON.parse(line);
        if(event.error)throw new Error(event.error);
        if(event.delta){answer+=event.delta;update(answer);}
        if(event.turn)return event.turn;
      }
    }
    throw new Error('对谈连接中断，请重新打开历史核对。');
  }finally{reader.releaseLock();}
}

type Result={title:string;url:string;publisher:string};

const feature = {title:'夜航三帖',question:'同一轮月，怎么照见三条不同的船？'};

function Recommendation({issues,open,busy}:{issues:IssueSummary[];open:(id?:string)=>void;busy:boolean}) {
  const special=issues.find(x=>x.title===feature.title && x.question===feature.question);
  const archive=issues.find(x=>x!==special && !x.saved && x.state==='ready' && x.lead_title);
  const issue=archive || special;
  const book=periodical(issue || {...feature,id:'',state:'ready'});
  return <article className="roam-pick" aria-label="推荐阅读" style={bindingStyle(book)}>
    <header><strong>{archive?'往期荐读':'AI 编选'}</strong><i lang="en">Echoes Review</i></header>
    <button type="button" disabled={busy} onClick={()=>open(issue?.id)}>
      <span className="pick-letter">
        <small>回响文化杂志{issue && '　№ '+book.number}</small>
        <strong>{book.title}</strong>
        <span>{archive?'首篇 · '+archive.lead_title:<>李白、张继、王安石<br/>三条船上的月亮。</>}</span>
        <b>{busy?'正在翻开…':'翻开本期'} <Glyph name="arrow"/></b>
      </span>
      <span className="folio-print" role="img" aria-label="本期主题版画"/>
    </button>
  </article>;
}

export function CloudSearch({run,refresh,library}:{run:Run;refresh:()=>Promise<void>;library:Library}){
  const [query,setQuery]=useState(''),[busy,setBusy]=useState(false);
  const [results,setResults]=useState<Result[]|null>(null);
  const [detail,setDetail]=useState<string|null>(null);
  const topic=query.trim();
  const length=Array.from(topic).length;
  const ready=length>=2 && length<=120;

  function search(value: string,featured=false){
    if(busy || (!featured && !ready) || Array.from(value).length>120)return;
    setBusy(true);setResults(null);
    if(value===topic)setDetail(null);
    const start=location.hash;
    run(async()=>{
      try {
        const result=await api<Result[]|{id:string}>('roam/search','POST',{query:value,edition:invitedPreview,...(featured && {featured})});
        if(Array.isArray(result))setResults(result);
        else {
          await refresh();
          if(location.hash===start)go('issue/'+result.id);
        }
      } finally {setBusy(false);}
    });
  }

  return <section>
    {!invitedPreview && <h2>查找公开资料</h2>}
    <label htmlFor="cloud-query" className="roam-motto">让每一次好奇都有回响</label>
    {invitedPreview && <p className="roam-slogan">随时从好奇心启程，开启一场漫游。</p>}
    <form id="topic-form" className="cloud-search" role="search" onSubmit={e=>{
      e.preventDefault();
      if (detail===null || detail.trim()) search(focusedQuery(topic,detail,true));
    }}>
      <input type="search" id="cloud-query" aria-label="检索主题" value={query} readOnly={busy}
        onChange={e=>{setQuery(e.target.value);setDetail(null);setResults(null);}} aria-invalid={length>120}
        placeholder={invitedPreview?'最近对什么感兴趣？':'例如，诗歌与火车站'} required/>
      {detail===null && <button disabled={busy||!ready}>{busy && topic?(invitedPreview?'正在编刊…':'正在检索…'):invitedPreview?'成刊':'检索'}</button>}
    </form>
    {length>120 && <p role="alert">检索主题最多 120 字，请再精简 {length-120} 字。</p>}
    {ready && <TopicFocus search topic={topic} busy={busy} detail={detail}
      change={text=>{setDetail(text);setResults(null);}} submit={search}/>}
    {results?.length===0&&<p>没有找到可核对的来源。</p>}
    {results?.map(row=><p key={row.url}><a href={row.url} target="_blank" rel="noreferrer">{row.title} ↗</a>
      <br/><small>{row.publisher}</small></p>)}
    {invitedPreview && !topic && <DailyEdition bulletin={library.bulletin} run={run} refresh={refresh}>
      <Recommendation issues={library.issues} busy={busy}
        open={id=>id?go('issue/'+id):search(feature.title,true)}/>
    </DailyEdition>}
  </section>;
}
