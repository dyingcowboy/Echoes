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
  ready:'原文', preview:'仅有预览，无法核实原段。有权保存全文时，可在漫游粘贴原刊链接，选择「保存并阅读原文」。', links:'只有收藏链接，暂时看不到正文。',
  empty:'书架上还没有可预读的文字藏刊。可以去漫游，保存一期有文章的刊物。',
  insufficient:'在能读到的材料里，还没找到合适的段落。'
};

function Reading({result,choice,busy,onSource,onChange}:{
  result:Result;choice:string;busy:boolean;onSource:()=>void;onChange:()=>void;
}){
  const {status,title,byline,url,context,paragraphs=[],steps}=result;
  const heading=useRef<HTMLDivElement>(null);
  useEffect(()=>{heading.current?.focus();},[context]);
  return <>
    <div className="preread-result" tabIndex={-1} ref={heading}>
      <p className="preread-caption">{context?'原段与上下文 · 底色标出选段':captions[status]}</p>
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
    {choice && <p className="preread-choice">{choice}</p>}
    <button type="button" className="preread-primary" disabled={busy} onClick={onChange}>换一种选法</button>
    {steps.length>0 && <details>
      <summary>查看预读过程</summary>
      <ol>{steps.map((step,i)=><li key={i}>{step}</li>)}</ol>
    </details>}
  </>;
}

export function PreRead(){
  const dialog=useRef<HTMLDialogElement>(null);
  const [settings,setSettings]=useState<Settings|null>(null);
  const [focus,setFocus]=useState('');
  const [result,setResult]=useState<Result|null>(null);
  const [pending,setPending]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const once=focus.trim(),busy=Boolean(pending);

  async function request(message:string,action:()=>Promise<void>){
    if(busy)return;
    setPending(message);setError('');setNotice('');
    try{await action();}
    catch(e){
      setResult(null);setSettings(null);
      setError(e instanceof Error && !(e instanceof TypeError)?e.message:'没能连上书房，请稍后重试。');
    }finally{setPending('');}
  }
  function load(){
    request('正在读取平时的选法…',async()=>setSettings(await api<Settings>('pre-read')));
  }
  function save(preference:string){
    if(!settings)return;
    request('正在更新选法…',async()=>{
      setSettings(await api<Settings>('pre-read','PUT',{preference,version:settings.version}));
      if(preference)setFocus('');
      setNotice(preference?'已保存，以后按这个选。':'已清除平时的选法。');
    });
  }
  function choose(){
    if(!settings)return;
    request('尤利西斯正在翻阅藏刊…',async()=>{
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
      onClose={()=>{if(!busy){setResult(null);setSettings(null);setError('');setNotice('');}}}>
      <div>
        <div className="preread-folio">
          <span>尤利西斯 · 藏刊预读</span>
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
            {settings.preference && <p className="preread-choice">平时的选法 · {settings.preference}</p>}
            <label htmlFor="preread-focus">这次想读什么？</label>
            <textarea id="preread-focus" rows={2} maxLength={120} disabled={busy} value={focus}
              aria-describedby="preread-hint" placeholder="比如，一场戏为什么被删掉" onChange={e=>{setFocus(e.target.value);setNotice('');}}/>
            <p id="preread-hint">选填，限 120 字。{settings.preference?'留空照旧，':''}默认只改这次。</p>
            <div className="preread-actions">
              <button type="button" disabled={busy || !once || once===settings.preference} onClick={()=>save(once)}>保存为平时的选法</button>
              {settings.preference && <button type="button" disabled={busy} onClick={()=>save('')}>清除平时的选法</button>}
            </div>
            {notice && <p role="status">{notice}</p>}
            <p className="preread-policy">点「挑一段」才会把最近上架的藏刊中最多三篇文章的题名、节选和本次选法交给 DeepSeek，使用本地额度。</p>
            <button type="button" className="preread-primary" onClick={choose} disabled={busy}>挑一段</button>
          </>}
        </>}
        {pending && <p role="status">{pending}</p>}
        {error && <><p role="alert">{error}</p><button type="button" onClick={load}>重新读取选法</button></>}
        <p className="preread-foot">预读和回查原段都不会写入阅读足迹。</p>
      </div>
    </dialog>
  </>;
}
