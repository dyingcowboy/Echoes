import React,{useEffect,useState} from 'react';
import {api,go,Issue,Library,Run,sourceName} from './data';

export function ImportForm({url,issue,question,run}:{url:string;issue?:string;question?:string;run:Run}){
  const [full,setFull]=useState(false),[pasted,setPasted]=useState(false),[title,setTitle]=useState(''),[text,setText]=useState('');
  return <section><p><a target="_blank" rel="noreferrer" href={url}>{sourceName(url)} ↗</a></p>
  <form onSubmit={e=>{e.preventDefault();run(async()=>{
    const output=await api<{revision:string}>(pasted?'import/text':'import','POST',pasted?{url,title,text}:{url,issue,question,keep_full:full});
    go('read/'+output.revision+(question?'?q='+encodeURIComponent(question):''));
  });}}>
  <label><input type="checkbox" checked={full} onChange={e=>{setFull(e.target.checked);if(!e.target.checked)setPasted(false);}}/> 我有权保存这份正文</label>
  {full&&<label><input type="checkbox" checked={pasted} onChange={e=>setPasted(e.target.checked)}/> 使用我手边的原文</label>}
  {pasted&&<><input aria-label="原文标题" value={title} required placeholder="原文标题" onChange={e=>setTitle(e.target.value)}/><textarea required aria-label="原文" placeholder="粘贴原文，空行分段" value={text} onChange={e=>setText(e.target.value)}/></>}
  <button>{full?'保存并阅读原文':'打开来源预览'}</button></form></section>;
}
export function Roam({library,run,refresh}:{library:Library;run:Run;refresh:()=>Promise<void>}){
  const [q,setQ]=useState(''),[url,setUrl]=useState('');
  return <><p className="eyeline">ECHOES · 漫游</p><h1>想从哪里读起？</h1>
  <form className="search" onSubmit={e=>{e.preventDefault();const value=q.trim();if(!value)return;if(/^https?:\/\//i.test(value)){setUrl(value);return;}run(async()=>{const out=await api<{id:string}>('issues','POST',{question:value});go('issue/'+out.id);await refresh();});}}>
  <input aria-label="搜索人物、作品或原刊链接" value={q} onChange={e=>{setQ(e.target.value);setUrl('');}} placeholder="一个人物、一句原话，或一篇原刊的链接" required/><button>AI 搜索</button></form>
  {url&&<ImportForm key={url} url={url} run={run}/>}
  {library.issues.length>0&&<section><h2>编过的专题</h2>{library.issues.map(s=><button className="list" onClick={()=>go('issue/'+s.id)} key={s.id}>{s.question} <span>翻阅 →</span></button>)}</section>}
  {library.visits[0]&&<section><h2>接着上次读</h2><button className="list" onClick={()=>go('read/'+library.visits[0].revision+'/'+library.visits[0].id)}>{library.visits[0].title} →</button></section>}</>;
}
export function Magazine({id,run}:{id:string;run:Run}){
  const [issue,setIssue]=useState<Issue|null>(null),[selected,setSelected]=useState(''),[error,setError]=useState(''),[reload,setReload]=useState(0);
  useEffect(()=>{let live=true,timer=0;setIssue(null);setError('');setSelected('');
    async function poll(){try{const value=await api<Issue>('issues/'+id);if(!live)return;setError('');setIssue(value);if(value.state==='running')timer=window.setTimeout(poll,1000);}catch(e){if(live)setError((e as Error).message);}}
    void poll();return()=>{live=false;clearTimeout(timer);};
  },[id,reload]);
  if(error)return <p role="alert">{error} <button onClick={()=>setReload(n=>n+1)}>重试</button></p>;
  if(!issue)return <p>正在打开专题…</p>;
  const labels:Record<string,string>={running:'正在编选',empty:'本次未找到可核查的来源',paused:'已暂停',failed:'编选中断',ready:'本期专题'};
  return <><p className="eyeline">回响文化杂志 · {labels[issue.state]}</p><h1>{issue.question}</h1>{issue.introduction&&<p className="intro">{issue.introduction}</p>}
  {issue.error&&<p role="alert">{issue.error}</p>}
  {issue.state!=='ready'&&<button onClick={()=>run(async()=>{await api('issues/'+id+'/'+(issue.state==='running'?'pause':'resume'),'POST');setReload(n=>n+1);})}>{issue.state==='running'?'暂停编选':'重新编选'}</button>}
  {issue.sources.map(s=><article className="material" key={s.url}><small>{sourceName(s.url)}</small><h2>{s.title}</h2><p>{s.reason||s.excerpt}</p><div className="tools"><button onClick={()=>setSelected(selected===s.url?'':s.url)}>打开选读</button><a href={s.url} rel="noreferrer" target="_blank">原刊 ↗</a></div>
  {selected===s.url&&<ImportForm url={s.url} issue={id} question={issue.question} run={run}/>}</article>)}</>;
}
