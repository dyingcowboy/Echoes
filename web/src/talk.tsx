import React,{useEffect,useRef,useState} from 'react';
import {api,go,sourceName,type Library,type Run} from './data';
import {SocialPreview} from './socialPreview';
import {useTalkVoice} from './talkVoice';
import './talk.css';

type Source = {id:string;revision:string;original:string;title:string;url:string;ordinal:number};
type Memory = {id:string;body:string;author:string;available?:boolean};
type Rating = 'inspired'|'missed'|null;
type Exchange = {id:string;question:string;answer:string};
export type Conversation = Exchange & {earlier:Exchange[];paragraphs:Source[];notes:Memory[];
  saved_note:string|null;candidate:{thought:string;quotes:Record<string,string>;reader_rating:Rating}|null};


export function TalkSources({turn}:{turn: Pick<Conversation,'paragraphs'|'candidate'> & {id?:string}}){
  const lines=Object.entries(turn.candidate?.quotes || {}).filter(([key])=>key.startsWith('turn:'));
  const currentKey='turn:'+turn.id;
  lines.sort(([a],[b])=>Number(a===currentKey)-Number(b===currentKey));
  if(lines.length) return <div className="conversation-evidence">{lines.map(([key,quote])=>
    <article key={key}><small>我 · {key==='turn:'+turn.id?'这一轮':'上一轮'}</small><blockquote>{quote}</blockquote>
      {key!=='turn:'+turn.id && <a href={'#/talk?turn='+key.slice(5)}>回到当时的对谈 ↗</a>}</article>)}</div>;
  let back=location.hash.slice(2);
  if(turn.candidate && back.startsWith('talk') && !new URLSearchParams(location.hash.split('?')[1]).has('moment'))back+='&moment=1';
  return <div className="conversation-evidence">{turn.paragraphs.map(p=><article key={p.id}>
    <small>原文依据 · {sourceName(p.url)}</small><blockquote>{turn.candidate?.quotes[p.id] || p.original}</blockquote>
    <a href={'#/read/'+p.revision+'/'+p.id+'?from='+encodeURIComponent(back)}>{p.title} · 第 {p.ordinal+1} 段 ↗</a>
  </article>)}</div>;
}

function Citations({notes}:{notes:Memory[]}){
  return <>{notes.map(n=><article className="memory-quote" key={n.id}><small>{n.author==='我'?'我 · 当时写下的原话':'尤利西斯 · 当时的联想'}</small>
    <blockquote>{n.body}</blockquote>{n.available===false?<small>原记录已移除</small>:<a href={'#/study/note/'+n.id}>回到同一条思想记录 ↗</a>}</article>)}</>;
}

function Icon({name}:{name:'phone'|'mic'|'send'|'more'|'stop'}){
  const paths={
    phone:'M6 3l3 4-2 3a14 14 0 0 0 7 7l3-2 4 3c-1 3-3 4-6 3C8 18 3 12 2.8 6.2 2.8 4.3 4 3 6 3Z',
    mic:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-3 0h6',
    send:'M12 19V5m-6 6 6-6 6 6',more:'M4 12h1m6.5 0h1m6.5 0h1',stop:'M7 7h10v10H7Z'
  };
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={name==='more'?3:1.7} strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function Messages({item}:{item:Exchange}){
  return <><p className="reader-line" aria-label="我">{item.question}</p>
    <div className="partner-line"><img src="/ulysses.png" alt="尤利西斯"/><p>{item.answer}</p></div></>;
}

export function Talk({library,run,refresh,anchor,params}:{library:Library;run:Run;refresh:()=>Promise<void>;anchor:string;params:URLSearchParams}){
  const [question,setQuestion]=useState(params.get('q') || '');
  const [pending,setPending]=useState(false),[local,setLocal]=useState(false);
  const [revealed,setRevealed]=useState(params.get('moment')==='1'),[justArrived,setJustArrived]=useState(false);
  const [turn,setTurn]=useState<Conversation|null>(null);
  const [matches,setMatches]=useState<{paragraphs:Source[];notes:Memory[]}|null>(null);
  const [pendingLine,setPendingLine]=useState(''),[loading,setLoading]=useState(Boolean(params.get('turn')));
  const options=useRef<HTMLDetailsElement>(null),editor=useRef<HTMLTextAreaElement>(null);
  const internalTurn=useRef(''), currentMessage=useRef<HTMLElement>(null);
  const momentSection=useRef<HTMLElement>(null);
  const momentButton=useRef<HTMLButtonElement>(null);
  const previous=params.get('turn'),from=params.get('from');
  const origin=library.visits.find(v=>v.id===anchor);
  function turnLink(id:string, moment=false) {
    const target=new URLSearchParams({turn:id});
    if(from)target.set('from',from);
    if(moment)target.set('moment','1');
    return '#/talk?'+target;
  }
  const voice=useTalkVoice(text=>{setQuestion(draft=>draft+(draft?' ':'')+text);editor.current?.focus();},
    text=>sendMessage(text,true));
  const draft=params.get('q') || '',openMoment=params.get('moment')==='1';
  useEffect(()=>{
    if(previous && internalTurn.current===previous){internalTurn.current='';return;}
    let active=true;
    voice.end();voice.clearNotice();setLocal(false);setMatches(null);setPendingLine('');
    setQuestion(draft);setTurn(null);setRevealed(openMoment);setJustArrived(false);
    setLoading(Boolean(previous));if(options.current)options.current.open=false;
    if(previous)run(async()=>{try{
      const data=await api<Conversation>('dialogue/'+previous);if(active)setTurn(data);
    }finally{if(active)setLoading(false);}});
    return ()=>{active=false;};
  },[previous,anchor,draft,openMoment,from]);
  useEffect(()=>{
    if(revealed && turn?.candidate)momentSection.current?.focus();
    else if(turn?.earlier.length)currentMessage.current?.scrollIntoView({block:'start'});
  },[revealed,turn?.id]);
  async function sendMessage(prompt:string, spoken=false){
    if(pending || loading || !prompt || prompt.length>500)return null;
    const sentFrom=location.hash;
    setPending(true);setPendingLine(prompt);
    try{
      const next=await api<Conversation>('dialogue','POST',{question:prompt,anchor:anchor || null,previous:turn?.id || null});
      if(location.hash!==sentFrom)return null;
      setTurn(next);internalTurn.current=next.id;setJustArrived(Boolean(next.candidate));setRevealed(false);
      setMatches(null);if(!spoken)setQuestion('');
      const target=new URLSearchParams(params);target.delete('q');target.delete('moment');target.set('turn',next.id);
      go('talk'+(anchor?'/'+anchor:'')+'?'+target);
      run(refresh);
      return next.answer;
    }finally{setPending(false);setPendingLine('');}
  }
  function submit(){
    const prompt=question.trim();
    if(!prompt || pending || loading || voice.phase!=='idle' || prompt.length>500)return;
    if(!local){run(async()=>{await sendMessage(prompt);});return;}
    setPending(true);
    run(async()=>{try{setMatches(await api('dialogue/recall','POST',{question:prompt,anchor:anchor || null}));}finally{setPending(false);}});
  }
  function rate(rating:Rating){
    if(pending || !turn?.candidate)return;
    const candidate=turn.candidate;
    setPending(true);run(async()=>{try{
      const result=await api<{reader_rating:Rating}>('dialogue/'+turn.id+'/feedback','PUT',{rating:candidate.reader_rating===rating?null:rating});
      setTurn({...turn,candidate:{...candidate,...result}});
    }finally{setPending(false);}});
  }
  return <div className="talk-sheet">
    <header className="partner-header">
      <div><h1>尤利西斯</h1><p>我的思想伙伴</p></div>
      <div className="partner-controls">
        <button className="call-button" type="button" aria-label={voice.inCall?'挂断通话':'和尤利西斯语音通话'}
          disabled={!voice.inCall && (pending || local || loading || voice.phase==='dictating')}
          onClick={()=>voice.inCall?voice.end():voice.start('call')}>
          <Icon name="phone"/>{voice.inCall?'挂断':'通话'}</button>
        <details ref={options} className="partner-options" onKeyDown={e=>{
          if(e.key==='Escape' && options.current){options.current.open=false;options.current.querySelector('summary')?.focus();}
        }}>
          <summary aria-label="更多对谈选项" title="更多对谈选项"><Icon name="more"/></summary>
          <div className="talk-menu">
            <details><summary>过去的对谈</summary>{library.turns.length?library.turns.map(t=>
              <a key={t.id} href={turnLink(t.id,t.has_moment)} onClick={()=>{if(options.current)options.current.open=false;}}>{t.question}{t.has_moment?' ✦':''}</a>):<small>聊过的内容会留在这里。</small>}</details>
            <label><input type="checkbox" checked={local} disabled={pending || voice.phase!=='idle'} onChange={e=>{
              setLocal(e.target.checked);setMatches(null);if(options.current)options.current.open=false;editor.current?.focus();
            }}/>只查我的书房</label>
            <a href="#/study/wiki">查阅知识条目 ↗</a>
            <SocialPreview title="和好友的 AI 对谈" description="敬请期待。以后可以和好友的思想伙伴聊聊。"/>
          </div>
        </details>
      </div>
    </header>
    <div className="talk-stream">
    {origin && <details className="talk-citation" open={!turn || undefined}><summary>从《{origin.title}》聊起</summary><blockquote>{origin.original}</blockquote>
      <a href={'#/read/'+origin.revision+'/'+origin.id+'?q='+encodeURIComponent(params.get('q') || origin.questions[0] || '')+'&from='+encodeURIComponent(location.hash.slice(2))}>回到原段 ↗</a></details>}
    {!previous && !origin && !turn && !pendingLine && <div className="partner-welcome">
      <div className="partner-print"><img src="/reading-vignette.jpg" alt="书灯下，尤利西斯趴在摊开的书旁。"/></div>
      <div className="partner-greeting"><p>坐一会儿。<br/>今天想聊点什么？</p>
        {library.turns[0] && <a href={turnLink(library.turns[0].id)} title={library.turns[0].question}>接着上次聊<span>{library.turns[0].question}</span> ↗</a>}
      </div></div>}
    {loading && <p role="status">正在翻到那次对谈…</p>}
    {turn?.earlier.map(item=><article className="chat-exchange" key={item.id}><Messages item={item}/>
      <a className="earlier-link" href={turnLink(item.id)}>回看这一轮 ↗</a></article>)}
    {turn && <article className="chat-exchange" ref={currentMessage}><Messages item={turn}/>
      {(turn.notes.length>0 || turn.paragraphs.length>0) && <details className="talk-citation"><summary>聊到的原文与手记</summary>
        <Citations notes={turn.notes}/><TalkSources turn={{paragraphs:turn.paragraphs,candidate:null}}/></details>}
    </article>}
    {pendingLine && <article className="chat-exchange"><p className="reader-line" aria-label="我">{pendingLine}</p>
      <div className="partner-line"><img src="/ulysses.png" alt=""/><p role="status">尤利西斯在想…</p></div></article>}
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
        <p>{turn.candidate.thought}</p><TalkSources turn={turn}/>
        <div className="eureka-feedback" role="group" aria-label="这次联想对你有启发吗">
          <button disabled={pending} aria-pressed={turn.candidate.reader_rating==='inspired'} onClick={()=>rate('inspired')}>有启发</button>
          <button disabled={pending} aria-pressed={turn.candidate.reader_rating==='missed'} onClick={()=>rate('missed')}>没感觉</button>
        </div>
        {turn.saved_note ? <p><a href={'#/study/note/'+turn.saved_note}>已记下 · 去思想看看 ↗</a>　<button disabled={pending} onClick={()=>{
          if(!confirm('从思想中移除这次联想及读者补记？'))return;
          setPending(true);run(async()=>{try{await api('notes/'+turn.saved_note,'DELETE');await refresh();setTurn({...turn,saved_note:null});}finally{setPending(false);}});}}>撤销收藏</button></p> :
        <div><button disabled={pending} onClick={()=>{setPending(true);run(async()=>{try{const result=await api<{note_id:string}>('dialogue/'+turn.id+'/keep','PUT');await refresh();setTurn({...turn,saved_note:result.note_id});}finally{setPending(false);}});}}>记下这一刻</button>
          <button onClick={()=>{setRevealed(false);momentButton.current?.focus();}}>这次跳过</button></div>}
      </section>}
    <div className="talk-footer">
      {(voice.notice || voice.phase!=='idle') && <p className="voice-status" role="status">{voice.notice || {
        idle:'',dictating:'正在听写…',listening:'通话中 · 正在听你说',waiting:'通话中 · 尤利西斯在想',speaking:'通话中 · 尤利西斯在说话'
      }[voice.phase]} {voice.inCall && <button type="button" onClick={voice.end}>挂断</button>}</p>}
      {local && <button className="local-mode" onClick={()=>{setLocal(false);setMatches(null);}}>只查我的书房 ×</button>}
      <form className="message-box" onSubmit={e=>{e.preventDefault();submit();}}>
        <button type="button" className="mic-button" aria-label={voice.phase==='dictating'?'结束听写':'语音输入'} title="语音输入"
          disabled={pending || loading || voice.inCall || local} onClick={()=>voice.phase==='dictating'?voice.finishDictation():voice.start('dictation')}>
          <Icon name={voice.phase==='dictating'?'stop':'mic'}/></button>
        <textarea ref={editor} aria-label="写下你的问题" value={question} maxLength={500} rows={1}
          readOnly={Boolean(pendingLine)} onChange={e=>setQuestion(e.target.value)}
          placeholder={local?'在书房里找…':'和尤利西斯说说…'}
          onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.nativeEvent.keyCode!==229){
            e.preventDefault();submit();
          }}}/>
        <button className="send-button" type="submit" aria-label={local?'在书房查找':'发送消息'} title={local?'在书房查找':'发送消息'}
          disabled={pending || loading || voice.phase!=='idle' || !question.trim() || question.length>500}><Icon name="send"/></button>
      </form>
      {question.length>500 && <small>请缩短到 500 字以内再发送。</small>}
    </div>
  </div>;
}
