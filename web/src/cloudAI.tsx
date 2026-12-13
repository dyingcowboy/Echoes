import {useState} from 'react';
import {api,type Run} from './data';
import type {Conversation} from './talk';

export async function streamReply(body:{question:string;anchor:string|null;previous:string|null},
  update:(text:string)=>void):Promise<Conversation>{
  const response=await fetch('/api/dialogue/stream',{method:'POST',headers:{'Content-Type':'application/json'},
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

export function CloudSearch({run}:{run:Run}){
  const [query,setQuery]=useState(''),[busy,setBusy]=useState(false);
  const [results,setResults]=useState<Result[]|null>(null);
  const [usage,setUsage]=useState<Usage|null>(null);
  return <section>
    <h2>查找公开资料</h2>
    <form onSubmit={e=>{
      e.preventDefault();
      if(busy || query.trim().length<2)return;
      setBusy(true);setResults(null);setUsage(null);
      run(async()=>{try{setResults(await api<Result[]>('roam/search','POST',{query:query.trim()}));}
        finally{setBusy(false);}});
    }}>
      <label>主题 <input type="search" value={query} onChange={e=>setQuery(e.target.value)} maxLength={120}
        placeholder="例如，诗歌与火车站" required/></label>
      <button disabled={busy||query.trim().length<2}>{busy?'正在检索…':'检索'}</button>
    </form>
    {results?.length===0&&<p>没有找到可核对的来源。</p>}
    {results?.map(row=><p key={row.url}><a href={row.url} target="_blank" rel="noreferrer">{row.title} ↗</a>
      <br/><small>{row.publisher}</small></p>)}
    <button onClick={()=>run(async()=>setUsage(await api<Usage>('ai/usage')))}>查看云端测试用量</button>
    {usage&&<p role="status">用量及预留 {usage.tokens} / {usage.token_limit} tokens，
      费用上界 ¥{usage.upper_yuan.toFixed(6)} / ¥{usage.limit_yuan}</p>}
  </section>;
}
