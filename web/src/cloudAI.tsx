import {useState} from 'react';
import {invitedPreview} from './preview';
import {api,go,type Run} from './data';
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
type Usage={tokens:number;token_limit:number;upper_yuan:number;limit_yuan:number};

export function CloudSearch({run,refresh}:{run:Run;refresh:()=>Promise<void>}){
  const [query,setQuery]=useState(''),[busy,setBusy]=useState(false);
  const [results,setResults]=useState<Result[]|null>(null);
  const [usage,setUsage]=useState<Usage|null>(null);
  const [detail,setDetail]=useState<string|null>(null);
  const topic=query.trim();
  const length=Array.from(topic).length;
  const ready=length>=2 && length<=120;

  function search(value: string){
    if(busy || !ready || Array.from(value).length>120)return;
    setBusy(true);setResults(null);setUsage(null);
    if(value===topic)setDetail(null);
    const start=location.hash;
    run(async()=>{
      try {
        const result=await api<Result[]|{id:string}>('roam/search','POST',{query:value,edition:invitedPreview});
        if(Array.isArray(result))setResults(result);
        else {
          await refresh();
          if(location.hash===start)go('issue/'+result.id);
        }
      } finally {setBusy(false);}
    });
  }

  return <section>
    {invitedPreview?<p>写下一个主题，用公开资料的检索节选编成一期杂志。</p>:<h2>查找公开资料</h2>}
    <label htmlFor="cloud-query" className="roam-motto">让每一次好奇都有回响</label>
    <form id="topic-form" className="cloud-search" role="search" onSubmit={e=>{
      e.preventDefault();
      if (detail===null || detail.trim()) search(focusedQuery(topic,detail,true));
    }}>
      <input type="search" id="cloud-query" aria-label="检索主题" value={query} readOnly={busy}
        onChange={e=>{setQuery(e.target.value);setDetail(null);setResults(null);}} aria-invalid={length>120}
        placeholder="例如，诗歌与火车站" required/>
      {detail===null && <button disabled={busy||!ready}>{busy?'正在检索…':invitedPreview?'成刊':'检索'}</button>}
    </form>
    {length>120 && <p role="alert">检索主题最多 120 字，请再精简 {length-120} 字。</p>}
    {ready && <TopicFocus search topic={topic} busy={busy} detail={detail}
      change={text=>{setDetail(text);setResults(null);}} submit={search}/>}
    {results?.length===0&&<p>没有找到可核对的来源。</p>}
    {results?.map(row=><p key={row.url}><a href={row.url} target="_blank" rel="noreferrer">{row.title} ↗</a>
      <br/><small>{row.publisher}</small></p>)}
    <button onClick={()=>run(async()=>setUsage(await api<Usage>('ai/usage')))}>查看云端测试用量</button>
    {usage&&<p role="status">用量及预留 {usage.tokens} / {usage.token_limit} tokens，
      费用上界 ¥{usage.upper_yuan.toFixed(6)} / ¥{usage.limit_yuan}</p>}
  </section>;
}
