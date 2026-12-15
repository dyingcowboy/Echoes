import React,{useEffect,useRef,useState} from 'react';
import {api,go,sourceName,type Library,type Run} from './data';
import {Glyph} from './print';
import {TalkCompanion} from './talkCompanion';
import {PreRead} from './preread';
import {isPreview,physicalEditions} from './preview';
import {talkTurnLink,ThoughtEntryForm} from './thoughtTrail';
import {streamReply} from './streamReply';
import './talk.css';

type Source = {id:string;revision:string;original:string;title:string;url:string;ordinal:number};
type Memory = {id:string;body:string;author:string;available?:boolean};
type Rating = 'inspired'|'missed'|null;
type Exchange = {id:string;question:string;answer:string};
export type Conversation = Exchange & {earlier:Exchange[];paragraphs:Source[];notes:Memory[];
  saved_note:string|null;candidate:{thought:string;quotes:Record<string,string>;reader_rating:Rating}|null};


export function TalkSources({turn,thoughtId}:{turn: Pick<Conversation,'paragraphs'|'candidate'> & {id?:string}; thoughtId?:string}){
  const lines=Object.entries(turn.candidate?.quotes || {}).filter(([key])=>key.startsWith('turn:'));
  const currentKey='turn:'+turn.id;
  lines.sort(([a],[b])=>Number(a===currentKey)-Number(b===currentKey));
  if(lines.length) return <div className="conversation-evidence">{lines.map(([key,quote])=>
    <article key={key}><small>我 · {key==='turn:'+turn.id?'这一轮':'上一轮'}</small><blockquote>{quote}</blockquote>
      {key!=='turn:'+turn.id && <a href={talkTurnLink(key.slice(5),{thought:thoughtId})}>回到当时的对谈 ↗</a>}</article>)}</div>;
  let back=location.hash.slice(2);
  if(turn.candidate && back.startsWith('talk') && !new URLSearchParams(location.hash.split('?')[1]).has('moment'))back+=(back.includes('?')?'&':'?')+'moment=1';
  return <div className="conversation-evidence">{turn.paragraphs.map(p=><article key={p.id}>
    <small>原文依据 · {sourceName(p.url)}</small><blockquote>{turn.candidate?.quotes[p.id] || p.original}</blockquote>
    <a href={'#/read/'+p.revision+'/'+p.id+'?from='+encodeURIComponent(back)}>{p.title} · 第 {p.ordinal+1} 段 ↗</a>
  </article>)}</div>;
}

function Citations({notes}:{notes:Memory[]}){
  return <>{notes.map(n=><article className="memory-quote" key={n.id}><small>{n.author==='我'?'我 · 当时写下的原话':'尤利西斯 · 当时的联想'}</small>
    <blockquote>{n.body}</blockquote>{n.available===false?<small>原记录已移除</small>:<a href={'#/study/note/'+n.id}>回到同一条思想记录 ↗</a>}</article>)}</>;
}

function Icon({name}:{name:'send'|'more'|'sidebar'}){
  const paths={
    sidebar:'M5 4h14a2.5 2.5 0 0 1 2.5 2.5v11A2.5 2.5 0 0 1 19 20H5a2.5 2.5 0 0 1-2.5-2.5v-11A2.5 2.5 0 0 1 5 4ZM9 4v16',
    send:'M12 19V5m-6 6 6-6 6 6',more:'M4 12h1m6.5 0h1m6.5 0h1'
  };
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={name==='more'?3:1.7} strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function Messages({item}:{item:Exchange}){
  return <><p className="reader-line" aria-label="我">{item.question}</p>
    <div className="partner-line"><span className="cat-print" role="img" aria-label="尤利西斯"/><p>{item.answer}</p></div></>;
}

function TalkHistory({turns,selected,link,onSelect,onNew}:{
  turns:Library['turns'];selected:string|null;link:(id:string,moment:boolean)=>string;
  onSelect:(moment:boolean)=>void;onNew:()=>void;
}){
  const drawer=useRef<HTMLDialogElement>(null);
  const [view,setView]=useState<'talk'|'moments'|null>(null);
  const moments=view==='moments';
  const entries=!view?[]:moments?turns.filter(t=>t.has_moment):turns;
  return <>
    <button className="history-toggle" type="button" aria-haspopup="dialog" aria-label="打开对谈侧边栏"
      title="对话记录和尤里卡时刻" onClick={()=>{setView('talk');drawer.current?.showModal();}}><Icon name="sidebar"/></button>
    <dialog className="talk-drawer" aria-label="对谈侧边栏" ref={drawer}
      onClose={()=>setView(null)}
      onClick={e=>{if(e.target===e.currentTarget)drawer.current?.close();}}>
      <div>
        <header>
          <button type="button" onClick={()=>{drawer.current?.close();onNew();}}><Glyph name="pen"/>新对话</button>
          <button type="button" aria-label="关闭侧边栏" onClick={()=>drawer.current?.close()}><Glyph name="close"/></button>
        </header>
        <div className="history-filters" role="group" aria-label="记录类型">
          <button type="button" aria-pressed={!moments} onClick={()=>setView('talk')}>对话记录</button>
          <button type="button" aria-pressed={moments} onClick={()=>setView('moments')}>尤里卡时刻</button>
        </div>
        <nav key={view} aria-label={moments?'尤里卡记录':'过去的对话'}>
          {entries.map(t=><a key={t.id} href={link(t.id,moments)} title={t.question}
            aria-current={selected===t.id?'page':undefined}
            onClick={e=>{
              if(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)return;
              drawer.current?.close();
              if(e.currentTarget.hash===location.hash){e.preventDefault();onSelect(moments);}
            }}>
            <span>{t.question}</span>
            {moments?<span aria-hidden="true">✦</span>:<Glyph name="next"/>}
          </a>)}
          {!entries.length && <p>{moments?'还没有点亮过尤里卡时刻。':'还没有对话记录。'}</p>}
        </nav>
      </div>
    </dialog>
  </>;
}

function PartnerPicker(){
  const picker=useRef<HTMLDialogElement>(null);
  return <>
    <h1><button type="button" aria-haspopup="dialog" aria-label="选择对谈角色，当前为尤利西斯"
      onClick={()=>picker.current?.showModal()}><span className="cat-print"/>尤利西斯<Glyph name="next"/></button></h1>
    <dialog className="print-sheet partner-picker" aria-label="选择对谈角色" ref={picker}
      onClick={e=>{if(e.target===e.currentTarget)picker.current?.close();}}>
      <div>
        <header><h2>选择对谈角色</h2>
          <button type="button" aria-label="关闭角色选择" onClick={()=>picker.current?.close()}><Glyph name="close"/></button>
        </header>
        <button type="button" aria-current="true" onClick={()=>picker.current?.close()}>
          <img src="/ulysses.png" width="32" alt=""/>尤利西斯<small>我的书房</small><span aria-hidden="true">✓</span>
        </button>
        <button type="button" disabled><Glyph name="study"/>其他书房的 AI<small>敬请期待</small></button>
      </div>
    </dialog>
  </>;
}

function AddToThought({noteId,turnId,refresh,run}:{noteId:string;turnId:string;refresh:()=>Promise<void>;run:Run}){
  const [writing,setWriting]=useState(false);
  if(!writing)return <button className="add-to-thought" type="button" onClick={()=>setWriting(true)}>写下我的想法</button>;
  const origin=location.hash;
  return <ThoughtEntryForm noteId={noteId} turnId={turnId} onCancel={()=>setWriting(false)} onSaved={()=>{
    setWriting(false);
    run(refresh);
    if(location.hash===origin)go('study/note/'+noteId);
  }}/>;
}

export function Talk({library,run,refresh,anchor,params}:{library:Library;run:Run;refresh:()=>Promise<void>;anchor:string;params:URLSearchParams}){
  const [question,setQuestion]=useState(params.get('q') || '');
  const [pending,setPending]=useState(false),[local,setLocal]=useState(false);
  const [revealed,setRevealed]=useState(params.get('moment')==='1'),[justArrived,setJustArrived]=useState(false);
  const [turn,setTurn]=useState<Conversation|null>(null);
  const [matches,setMatches]=useState<{paragraphs:Source[];notes:Memory[]}|null>(null);
  const [pendingLine,setPendingLine]=useState(''),[loading,setLoading]=useState(Boolean(params.get('turn')));
  const [partial,setPartial]=useState('');
  const options=useRef<HTMLDetailsElement>(null),editor=useRef<HTMLTextAreaElement>(null);
  const internalTurn=useRef(''), currentMessage=useRef<HTMLElement>(null);
  const momentSection=useRef<HTMLElement>(null);
  const momentButton=useRef<HTMLButtonElement>(null);
  const previous=params.get('turn'),from=params.get('from');
  const thoughtId=physicalEditions ? params.get('thought') : null;
  const thought=thoughtId ? library.notes.find(note=>note.id===thoughtId) : null;
  const missingThought=thoughtId!==null && !thought;
  const ownWords=thought?.latest_thought || thought?.personal;
  const excerpt=ownWords || thought?.body || '';
  const origin=library.visits.find(v=>v.id===anchor);
  const originPath=origin ? 'read/'+origin.revision+'/'+origin.id : '';
  const returnPath=from && from.split('?')[0]===originPath ? from :
    originPath+'?'+new URLSearchParams({q:origin?.questions[0] || '',from:location.hash.slice(2)});
  // iOS can shrink just the visual viewport when the reader starts typing.
  useEffect(()=>{
    const viewport=window.visualViewport, footer=editor.current?.closest<HTMLElement>('.talk-footer');
    if(!viewport || !footer)return;
    const update=()=>footer.style.setProperty('--keyboard',
      (viewport.scale===1 ? Math.max(0,innerHeight-viewport.height-viewport.offsetTop) : 0)+'px');
    update();
    viewport.addEventListener('resize',update);
    viewport.addEventListener('scroll',update);
    return ()=>{
      viewport.removeEventListener('resize',update);
      viewport.removeEventListener('scroll',update);
    };
  },[]);
  const draft=params.get('q') || '',openMoment=params.get('moment')==='1';
  useEffect(()=>{
    if(previous && internalTurn.current===previous){internalTurn.current='';return;}
    let active=true;
    setLocal(false);setMatches(null);setPendingLine('');
    setQuestion(draft);setTurn(null);setRevealed(openMoment);setJustArrived(false);
    setLoading(Boolean(previous));if(options.current)options.current.open=false;
    if(previous)run(async()=>{try{
      const data=await api<Conversation>('dialogue/'+previous);if(active)setTurn(data);
    }finally{if(active)setLoading(false);}});
    return ()=>{active=false;};
  },[previous,anchor,draft,openMoment,from]);
  function focusMoment(){
    momentSection.current?.focus({preventScroll:true});
    momentSection.current?.scrollIntoView({block:'start'});
  }
  useEffect(()=>{
    if(turn?.earlier.length)currentMessage.current?.scrollIntoView({block:'start'});
  },[turn?.id]);
  useEffect(()=>{
    if(revealed && turn?.candidate)focusMoment();
  },[revealed,turn?.id]);
  function newConversation(){
    if(location.hash!=='#/talk'){go('talk');return;}
    setLocal(false);setMatches(null);setQuestion('');
    editor.current?.focus();
  }
  async function sendMessage(prompt:string){
    if(pending || loading || missingThought || !prompt || prompt.length>500)return null;
    const sentFrom=location.hash;
    setPending(true);setPendingLine(prompt);setPartial('');
    try{
      const body={question:prompt,anchor:anchor || null,previous:turn?.id || null,
        ...(!turn && !previous && !anchor && params.get('intro')==='1' ? {from_first_visit:true} : {}),
        ...(thought ? {thought_id:thought.id} : {})};
      const next=isPreview
        ? await api<Conversation>('dialogue','POST',body)
        : await streamReply(body,setPartial);
      if(location.hash!==sentFrom)return null;
      setTurn(next);internalTurn.current=next.id;setJustArrived(Boolean(next.candidate));setRevealed(false);
      setMatches(null);setQuestion('');
      const target=new URLSearchParams(params);target.delete('q');target.delete('intro');target.delete('moment');target.set('turn',next.id);
      go('talk'+(anchor?'/'+anchor:'')+'?'+target);
      run(refresh);
      return next.answer;
    }finally{setPending(false);setPendingLine('');}
  }
  function submit(){
    const prompt=question.trim();
    if(!prompt || pending || loading || missingThought || prompt.length>500)return;
    if(!local){run(async()=>{await sendMessage(prompt);});return;}
    setPending(true);
    run(async()=>{try{setMatches(await api('dialogue/recall','POST',{
      question:prompt,anchor:anchor || null,...(thought ? {thought_id:thought.id} : {})
    }));}finally{setPending(false);}});
  }
  function rate(rating:Rating){
    if(pending || !turn?.candidate)return;
    const candidate=turn.candidate;
    setPending(true);run(async()=>{try{
      const result=await api<{reader_rating:Rating}>('dialogue/'+turn.id+'/feedback','PUT',{rating:candidate.reader_rating===rating?null:rating});
      setTurn({...turn,candidate:{...candidate,...result}});
    }finally{setPending(false);}});
  }
  return <div className={'talk-sheet'+(origin?' from-reading':'')}>
    <header className="partner-header">
      {origin && <a className="talk-back" aria-label="回到原段" href={'#/'+returnPath}><Glyph name="back"/></a>}
      <TalkHistory turns={library.turns} selected={previous} link={(turn,moment)=>talkTurnLink(turn,{from,moment})} onNew={newConversation}
        onSelect={moment=>{
          setRevealed(moment);
          if(moment)focusMoment();
          else currentMessage.current?.scrollIntoView({block:'start'});
        }}/>
      <PartnerPicker/>
      <div className="partner-controls">
        {!isPreview && <PreRead shared={library.capabilities?.shared_budget===true}/>}
        <details ref={options} className="partner-options" onBlur={e=>{
          if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false;
        }} onKeyDown={e=>{
          if(e.key==='Escape' && options.current){options.current.open=false;options.current.querySelector('summary')?.focus();}
        }}>
          <summary aria-label="更多对谈选项" title="更多对谈选项"><Icon name="more"/></summary>
          <div className="talk-menu">
            <label><input type="checkbox" checked={local} disabled={pending} onChange={e=>{
              setLocal(e.target.checked);setMatches(null);if(options.current)options.current.open=false;editor.current?.focus();
            }}/>只查我的书房</label>
            <a href="#/study/wiki">查阅知识条目 ↗</a>
            {origin && <a href="#/study/settings">设置</a>}
          </div>
        </details>
      </div>
    </header>
    <div className="talk-stream">
    {origin && <blockquote className="talk-citation talk-origin">{origin.original}
      <cite>——《{origin.title}》</cite>
    </blockquote>}
    {missingThought && <p role="alert">书房里找不到这条思想。<a href="#/study/thoughts">回到思想</a>　<a href="#/talk">另起对谈</a></p>}
    {thought && <section className="talk-thought" aria-label="接着书房里的想法聊">
      <a href={'#/study/note/'+thought.id}>← {thought.caption || '回到思想轨迹'}</a>
      <blockquote><small>{ownWords || !thought.turn_id ? '我' : '尤利西斯'} · </small>
        {excerpt.slice(0,150)}{(excerpt.length>150 || (thought.latest_thought?.length===55)) && '…'}</blockquote>
    </section>}
    {!previous && !origin && !thought && !missingThought && !turn && !pendingLine && !matches && <div className="partner-welcome">
      <TalkCompanion listening={false}/>
      <p className="partner-greeting">今天想聊点什么？</p>
    </div>}
    {loading && <p role="status">正在翻到那次对谈…</p>}
    {turn?.earlier.map(item=><article className="chat-exchange" key={item.id}><Messages item={item}/>
      <a className="earlier-link" href={talkTurnLink(item.id,{thought:thought?.id,from})}>回看这一轮 ↗</a></article>)}
    {turn && <article className="chat-exchange" ref={currentMessage}><Messages item={turn}/>
      {origin && <a className="talk-return" href={'#/'+returnPath}><Glyph name="return"/>
        <span>{origin.title} · 第 {origin.ordinal+1} 段</span></a>}
      {(turn.notes.length>0 || turn.paragraphs.length>0) && <details className="talk-citation"><summary>聊到的原文与手记</summary>
        <Citations notes={turn.notes}/><TalkSources turn={{paragraphs:turn.paragraphs,candidate:null}}/></details>}
      {thought && turn.notes.some(note=>note.id===thought.id) &&
        <AddToThought key={turn.id} noteId={thought.id} turnId={turn.id} refresh={refresh} run={run}/>}
    </article>}
    {pendingLine && <article className="chat-exchange"><p className="reader-line" aria-label="我">{pendingLine}</p>
      <div className="partner-line"><span className="cat-print"/><p role="status">{partial||'尤利西斯在想…'}</p></div></article>}
    {matches && <section className="recall-results"><h2>从书房找到</h2><Citations notes={matches.notes}/><TalkSources turn={{paragraphs:matches.paragraphs,candidate:null}}/>{!matches.notes.length && !matches.paragraphs.length && <p>还没找到。<a href={'#/roam?q='+encodeURIComponent(question)}>带着问题去漫游 ↗</a></p>}</section>}
    </div>
    <div className="eureka-slot">
      <button type="button" ref={momentButton} className={'eureka-button'+(justArrived?' eureka-arrival':'')} disabled={!turn?.candidate}
        aria-label={turn?.candidate?(revealed?'收起尤里卡时刻':'揭晓尤里卡时刻'):'尤里卡时刻，尚未点亮'} aria-expanded={Boolean(revealed && turn?.candidate)}
        onClick={()=>setRevealed(!revealed)}>
        <span className="eureka-star" aria-hidden="true">✦</span>尤里卡时刻
      </button>
      <span className="eureka-status" role="status">{justArrived?'尤里卡时刻已点亮':''}</span>
    </div>
      {turn?.candidate && revealed && <section className="moment" aria-label="本次尤里卡时刻" tabIndex={-1} ref={momentSection}>
        <p>{turn.candidate.thought}</p><TalkSources turn={turn} thoughtId={thought?.id}/>
        <div className="eureka-feedback" role="group" aria-label="这次联想对你有启发吗">
          <button disabled={pending} aria-pressed={turn.candidate.reader_rating==='inspired'} onClick={()=>rate('inspired')}>有启发</button>
          <button disabled={pending} aria-pressed={turn.candidate.reader_rating==='missed'} onClick={()=>rate('missed')}>没感觉</button>
        </div>
        {turn.saved_note ? <p><a href={'#/study/note/'+turn.saved_note}>已记下 · 去思想看看 ↗</a>　<button disabled={pending} onClick={()=>{
          if(!confirm('从书房移除这条思想？补记和全部续写也会一同删除。'))return;
          setPending(true);run(async()=>{try{await api('notes/'+turn.saved_note,'DELETE');await refresh();setTurn({...turn,saved_note:null});}finally{setPending(false);}});}}>撤销收藏</button></p> :
        <div><button disabled={pending} onClick={()=>{setPending(true);run(async()=>{try{const result=await api<{note_id:string}>('dialogue/'+turn.id+'/keep','PUT');await refresh();setTurn({...turn,saved_note:result.note_id});}finally{setPending(false);}});}}>记下这一刻</button>
          <button onClick={()=>{setRevealed(false);momentButton.current?.focus();}}>这次跳过</button></div>}
      </section>}
    <div className="talk-footer">
      {local && <button className="local-mode" onClick={()=>{setLocal(false);setMatches(null);}}>只查我的书房 ×</button>}
      <form className="message-box" onSubmit={e=>{e.preventDefault();submit();}}>
        <textarea ref={editor} aria-label="写下你的问题" value={question} maxLength={500} rows={1}
          disabled={missingThought} readOnly={Boolean(pendingLine)} onChange={e=>setQuestion(e.target.value)}
          placeholder={local?'在书房里找…':thought?'接着上次的想法聊…':origin?'写下你的问题……':'和尤利西斯说说…'}
          onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.nativeEvent.keyCode!==229){
            e.preventDefault();submit();
          }}}/>
        <button className="send-button" type="submit" aria-label={local?'在书房查找':'发送消息'} title={local?'在书房查找':'发送消息'}
          onMouseDown={e=>{
            // Keep the mobile dock from moving the button before the click lands.
            if(document.activeElement===editor.current)e.preventDefault();
          }}
          disabled={pending || loading || missingThought || !question.trim() || question.length>500}><Icon name="send"/></button>
      </form>
      {question.length>500 && <small>请缩短到 500 字以内再发送。</small>}
    </div>
  </div>;
}
