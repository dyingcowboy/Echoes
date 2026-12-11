import React,{useEffect,useState} from 'react';
import {api,go,sourceName,type Library,type Run} from './data';

type Source = {id:string;revision:string;original:string;title:string;url:string;ordinal:number};
type Memory = {id:string;body:string;author:string;available?:boolean};
export type Conversation = {id:string;question:string;answer:string;paragraphs:Source[];notes:Memory[];
  saved_note:string|null;candidate:{thought:string;quotes:Record<string,string>}|null};

export function TalkSources({turn}:{turn: Pick<Conversation,'paragraphs'|'candidate'>}){
  return <div className="conversation-evidence">{turn.paragraphs.map(p=><article key={p.id}>
    <small>原文依据 · {sourceName(p.url)}</small><blockquote>{turn.candidate?.quotes[p.id] || p.original}</blockquote>
    <a href={'#/read/'+p.revision+'/'+p.id+'?from='+encodeURIComponent(location.hash.slice(2))}>{p.title} · 第 {p.ordinal+1} 段 ↗</a>
  </article>)}</div>;
}

function Citations({notes}:{notes:Memory[]}){
  return <>{notes.map(n=><article className="memory-quote" key={n.id}><small>{n.author==='我'?'我 · 当时写下的原话':'尤利西斯 · 当时的联想'}</small>
    <blockquote>{n.body}</blockquote>{n.available===false?<small>原记录已移除</small>:<a href={'#/study/note/'+n.id}>回到同一条思想记录 ↗</a>}</article>)}</>;
}

export function Talk({library,run,refresh,anchor,params}:{library:Library;run:Run;refresh:()=>Promise<void>;anchor:string;params:URLSearchParams}){
  const [question,setQuestion]=useState(params.get('q') || '');
  const [pending,setPending]=useState(false),[local,setLocal]=useState(false),[skipped,setSkipped]=useState(false);
  const [turn,setTurn]=useState<Conversation|null>(null);
  const [matches,setMatches]=useState<{paragraphs:Source[];notes:Memory[]}|null>(null);
  const previous=params.get('turn'),from=params.get('from');
  const origin=library.visits.find(v=>v.id===anchor);
  useEffect(()=>{let active=true;setTurn(null);setMatches(null);setSkipped(false);if(previous)run(async()=>{const data=await api<Conversation>('dialogue/'+previous);if(active)setTurn(data);});return()=>{active=false;};},[previous]);
  function send(){
    if(pending || !question.trim())return;
    setPending(true);
    run(async()=>{try{
      const payload={question,anchor:anchor || null,previous:turn?.id || null};
      if(local){
        setMatches(await api('dialogue/recall','POST',payload));
      }else{
        const next=await api<Conversation>('dialogue','POST',payload);
        await refresh();setTurn(next);setQuestion('');setSkipped(false);setMatches(null);
        const nextParams=new URLSearchParams(params);nextParams.delete('q');nextParams.set('turn',next.id);
        go('talk'+(anchor?'/'+anchor:'')+'?'+nextParams);
      }
    }finally{setPending(false);}});
  }
  return <div className="talk-sheet">
    {from==='room' && <a href="#/study/room">← 回到我的房间</a>}{from==='study' && <a href="#/study">← 回到书房</a>}
    <p className="eyeline">DIALOGUE　/　思想伙伴</p><h1>与尤利西斯对谈</h1>
    <p>想把哪两段话放在一起读？我们可以回到原句，也听听当时的你怎么说。</p>
    <p><a href="#/study/wiki">查阅知识条目 ↗</a></p>
    {origin && <section><small>从这段话出发 · {origin.title}</small><blockquote>{origin.original}</blockquote>
      <a href={'#/read/'+origin.revision+'/'+origin.id+'?q='+encodeURIComponent(params.get('q') || origin.questions[0] || '')+'&from='+encodeURIComponent(location.hash.slice(2))}>回到原段 ↗</a></section>}
    {turn && <article className="dialogue-turn"><small>我 · 提问</small><h2>{turn.question}</h2><small>尤利西斯 · 回应</small><p className="thought-prose">{turn.answer}</p>
      <Citations notes={turn.notes}/>
      {!turn.paragraphs.length && <p>本次没有匹配到已读原段。 <a href={'#/roam?q='+encodeURIComponent(turn.question)}>带着问题去漫游 →</a></p>}
      {turn.candidate && !skipped && <section className="moment"><p className="eyeline">EUREKA MOMENT</p><h2>尤里卡时刻</h2>
        <p>{turn.candidate.thought}</p><TalkSources turn={turn}/>
        {turn.saved_note ? <p><a href={'#/study/note/'+turn.saved_note}>已记下 · 去思想看看 ↗</a>　<button disabled={pending} onClick={()=>{
          if(!confirm('从思想中移除这次联想及读者补记？'))return;
          setPending(true);run(async()=>{try{await api('notes/'+turn.saved_note,'DELETE');await refresh();setTurn({...turn,saved_note:null});}finally{setPending(false);}});}}>撤销收藏</button></p> :
        <div><button disabled={pending} onClick={()=>{setPending(true);run(async()=>{try{const result=await api<{note_id:string}>('dialogue/'+turn.id+'/keep','PUT');await refresh();setTurn({...turn,saved_note:result.note_id});}finally{setPending(false);}});}}>记下这一刻</button>
          <button onClick={()=>setSkipped(true)}>这次跳过</button></div>}
      </section>}
      {(!turn.candidate || skipped) && turn.paragraphs.length>0 && <details><summary>本次使用的 {turn.paragraphs.length} 段材料</summary><TalkSources turn={turn}/></details>}
      {skipped && <button className="quiet" onClick={()=>setSkipped(false)}>再看这次联想</button>}
    </article>}
    <form onSubmit={e=>{e.preventDefault();send();}}><label>{turn?'接着聊':'写下你的问题'}<textarea aria-label="写下你的问题" value={question} maxLength={500} required onChange={e=>setQuestion(e.target.value)} placeholder="想回顾什么，想把哪些想法联系起来？"/></label>
      <label className="talk-local"><input type="checkbox" checked={local} onChange={e=>{setLocal(e.target.checked);setMatches(null);}}/> 只查我的书房</label>
      <small>{local?'在私人档案内查找原段与手记。':'提问时，将本次问题与匹配到的少量个人材料交给已配置的模型。'}</small>
      <button disabled={pending || !question.trim()}>{pending?'正在翻阅…':local?'在书房查找':'提问尤利西斯'}</button>
    </form>
    {matches && <section><h2>从书房找到</h2><Citations notes={matches.notes}/><TalkSources turn={{paragraphs:matches.paragraphs,candidate:null}}/>{!matches.notes.length && !matches.paragraphs.length && <p>还没有找到相关的私人记录。<a href={'#/roam?q='+encodeURIComponent(question)}>带着问题去漫游 →</a></p>}</section>}
    {library.turns.length>0 && <details><summary>过去的对谈</summary>{library.turns.map(t=><p key={t.id}><a href={'#/talk?turn='+t.id+(from==='room'?'&from=room':'')}>{t.question}</a></p>)}</details>}
  </div>;
}
