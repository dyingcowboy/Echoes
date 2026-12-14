import React,{useEffect,useRef,useState} from 'react';
import {api,sourceName,type Paragraph} from './data';
import {newThoughtId as newRequestId} from './thoughtTrail';
import './preread.css';

type Settings = {preference:string;version:number};
type Passage = Pick<Paragraph,'id'|'ordinal'|'original'>;
type Selection = {
  status:'ready'|'preview'|'links'|'empty'|'insufficient';
  steps:string[]; title?:string; byline?:string; url?:string; revision?:string;
  paragraphs?:Passage[]; preview?:string; links?:{url:string;title:string}[];
};
type Result = Selection & {request_id:string;context?:Passage[]};

function OriginalLink({url,title}:{url?:string;title?:string}){
  if(!url)return null;
  try{
    const link=new URL(url);
    if(link.protocol!=='https:' && link.protocol!=='http:')return null;
    return <a href={link.href} target="_blank" rel="noopener noreferrer">{title || sourceName(link.href)} ↗</a>;
  }catch{return null;}
}

const captions={
  ready:'', preview:'预览', links:'原刊链接',
  empty:'书架上还没有文章。', insufficient:'还没找到合适的段落。'
};

function Reading({result,choice,busy,onSource,onChange}:{
  result:Result;choice:string;busy:boolean;onSource:()=>void;onChange:()=>void;
}){
  const {status,title,byline,url,context,paragraphs=[],steps}=result;
  const heading=useRef<HTMLDivElement>(null);
  useEffect(()=>{heading.current?.focus();},[context]);
  return <>
    <div className="preread-result" tabIndex={-1} ref={heading}>
      {captions[status] && <p className="preread-caption">{captions[status]}</p>}
      {title && <h3>{title}</h3>}
      {(byline || url) && <div className="preread-credit">{byline}<OriginalLink url={url}/></div>}
      {status==='ready' && (context || paragraphs).map(p=>
        <div className="preread-line" key={p.id}>
          <b>第 {p.ordinal+1} 段</b>
          <p>{context && paragraphs.some(hit=>hit.id===p.id)?<mark>{p.original}</mark>:p.original}</p>
        </div>)}
      {status==='preview' && <p>{result.preview}</p>}
      {status==='links' && result.links?.map(item=>
        <div key={item.url}><OriginalLink {...item}/></div>)}
    </div>
    {status==='ready' && result.revision && paragraphs.length>0 && !context &&
      <button type="button" className="preread-text" disabled={busy} onClick={onSource}>看原段</button>}
    <button type="button" className="preread-primary" disabled={busy} onClick={onChange}>换一种选法</button>
    {steps.length>0 && <details>
      <summary>查看预读过程</summary>
      {choice && <p>{choice}</p>}
      <ol>{steps.map((step,i)=><li key={i}>{step}</li>)}</ol>
    </details>}
  </>;
}

export function PreRead(){
  const dialog=useRef<HTMLDialogElement>(null);
  const info=useRef<HTMLDetailsElement>(null);
  const [settings,setSettings]=useState<Settings|null>(null);
  const [focus,setFocus]=useState('');
  const [result,setResult]=useState<Result|null>(null);
  const [pending,setPending]=useState(''),[error,setError]=useState('');
  const once=focus.trim(),busy=Boolean(pending);

  async function request(message:string,action:()=>Promise<void>){
    if(busy)return;
    setPending(message);setError('');
    try{await action();}
    catch(e){
      setResult(null);setSettings(null);
      setError(e instanceof Error && !(e instanceof TypeError)?e.message:'没能连上书房，请稍后重试。');
    }finally{setPending('');}
  }
  function load(){
    request('读取中…',async()=>setSettings(await api<Settings>('pre-read')));
  }
  function save(preference:string){
    if(!settings)return;
    request('保存中…',async()=>{
      setSettings(await api<Settings>('pre-read','PUT',{preference,version:settings.version}));
      if(preference)setFocus('');
    });
  }
  function choose(){
    if(!settings)return;
    if(info.current)info.current.open=false;
    request('正在翻阅藏刊…',async()=>{
      const request_id=newRequestId();
      const selection=await api<Selection>('pre-read','POST',{focus:once,version:settings.version,request_id});
      setResult({...selection,request_id});
    });
  }
  function source(){
    if(!settings || !result?.paragraphs?.length || !result.revision)return;
    const {revision,request_id,paragraphs}=result;
    request('正在核对原段…',async()=>{
      const response=await api<{paragraphs:Passage[]}>('pre-read/source','POST',{
        version:settings.version,request_id,revision,paragraph_ids:paragraphs.map(p=>p.id)
      });
      setResult({...result,context:response.paragraphs});
    });
  }
  return <>
    <button type="button" className="preread-entry" aria-haspopup="dialog" onClick={()=>{
      dialog.current?.showModal();
      if(!busy && !result){setFocus('');load();}
    }}>今晚读哪一段？</button>
    <dialog ref={dialog} className="preread" aria-label="今晚读哪一段？"
      onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close();}}
      onClose={()=>{if(info.current)info.current.open=false;if(!busy){setResult(null);setSettings(null);setError('');}}}>
      <div>
        <div className="preread-folio">
          <details className="preread-info" ref={info}>
            <summary aria-label="预读用量与数据"><span aria-hidden="true">i</span></summary>
            <p>挑选时，DeepSeek 会收到本次选法和最多三篇藏刊文章的标题、节选。费用计入本地额度。</p>
          </details>
          <button type="button" onClick={()=>dialog.current?.close()}>回到对谈</button>
        </div>
        {result ? <Reading result={result} busy={busy} onSource={source} onChange={()=>{setResult(null);if(dialog.current)dialog.current.scrollTop=0;}}
          choice={once?'仅这一次 · '+once:settings?.preference?'平时的选法 · '+settings.preference:''}/> :
        <>
          <div className="preread-cover">
            <h2>今晚读<br/>哪一段？</h2>
            <img src="/ulysses-listening.webp" alt="" width="896" height="448"/>
          </div>
          {settings && <>
            {settings.preference && <div className="preread-choice">
              <span aria-live="polite">平时的选法 · {settings.preference}</span>
              <button type="button" disabled={busy} aria-label="清除平时的选法" onClick={()=>save('')}>清除</button>
            </div>}
            <textarea rows={2} maxLength={120} disabled={busy} value={focus} aria-label="这次想读什么？"
              placeholder="这次想读什么？" onChange={e=>setFocus(e.target.value)}/>
            {once && once!==settings.preference &&
              <button type="button" className="preread-text" disabled={busy} onClick={()=>save(once)}>保存为平时的选法</button>}
            <button type="button" className="preread-primary" onClick={choose} disabled={busy}>挑一段</button>
          </>}
        </>}
        {pending && <p role="status">{pending}</p>}
        {error && <><p role="alert">{error}</p><button type="button" onClick={load}>重新读取选法</button></>}
      </div>
    </dialog>
  </>;
}
