import React,{useEffect,useRef,useState} from 'react';
import {api,Article,go,Run,sourceName} from './data';

export function Reader({revision,anchor,question,run,refresh}:{revision:string;anchor:string;question:string;run:Run;refresh:()=>Promise<void>}){
  const [article,setArticle]=useState<Article|null>(null);
  const [current,setCurrent]=useState(''),[mode,setMode]=useState('双语'),[error,setError]=useState('');
  const [writing,setWriting]=useState(false),[body,setBody]=useState('');
  const [noteId,setNoteId]=useState('');
  const [saving,setSaving]=useState(false);
  const [loading,setLoading]=useState(false);
  const request=useRef(0);
  useEffect(()=>{
    const sequence=++request.current;setArticle(null);setError('');setWriting(false);
    api<Article>('articles/'+revision).then(async result=>{
      if(sequence!==request.current)return;
      const id=anchor||result.paragraphs[0]?.id;
      if(!result.paragraphs.some(p=>p.id===id))throw new Error('保存的段落在这个版本中无法定位。');
      setArticle(result);setCurrent(id);
      await api('visits/'+id,'PUT',{question});await refresh();
      if(sequence===request.current&&anchor)document.getElementById('reading-copy')?.scrollIntoView({block:'nearest'});
    }).catch(e=>{if(sequence===request.current)setError(e.message);});
    return ()=>{request.current++;};
  },[revision,anchor,question]);
  if(error)return <p role="alert">{error}</p>;
  if(!article)return <p>正在打开原段…</p>;
  const p=article.paragraphs.find(x=>x.id===current);
  if(!p)return <p>找不到已保存的段落。</p>;
  function patch(id:string,values:Partial<typeof p>){setArticle(old=>old&&({...old,paragraphs:old.paragraphs.map(row=>row.id===id?{...row,...values}:row)}));}
  function startNote() {
    if (!writing) setNoteId(crypto.randomUUID());
    setWriting(true);
  }
  async function saveNote() {
    if (saving || !body.trim()) return;
    setSaving(true);
    try {
      await api('notes/'+noteId,'PUT',{body,paragraph:current});
      setWriting(false);
      setBody('');
      await refresh();
    } finally {
      setSaving(false);
    }
  }
  const navigate=(id:string)=>{if(writing&&body.trim()&&!confirm('放弃这次未保存的文字？'))return;go('read/'+revision+'/'+id+(question?'?q='+encodeURIComponent(question):''));};
  return <article className="reading"><p className="eyeline">{sourceName(article.url)} · {article.coverage==='preview'?'来源预览':'阅读原文'}</p>
  <h1>{article.title}</h1><a href={article.url} target="_blank" rel="noreferrer">打开原刊 ↗</a>
  <div className="tools">{['原文','双语','译文'].map(m=><button key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{m}</button>)}</div>
  <section id="reading-copy"><small>第 {p.ordinal+1} / {article.paragraphs.length} 段</small>
  {mode!=='译文'&&<p className="original">{p.original}</p>}
  {mode!=='原文'&&(p.translation?<p className="translated">{p.translation}</p>:<button disabled={loading} onClick={()=>run(async()=>{setLoading(true);try{const out=await api<{translation:string}>('translations/'+p.id,'POST');patch(p.id,out);}finally{setLoading(false);}})}>{loading?'翻译中…':'翻译这一段'}</button>)}</section>
  <div className="tools"><button aria-pressed={Boolean(p.marked)} onClick={()=>run(async()=>{const next=await api<{marked:boolean}>('marks/'+p.id,p.marked?'DELETE':'PUT');patch(p.id,next);await refresh();})}>{p.marked?'取消摘录':'摘录这段'}</button>
  <button onClick={startNote}>写想法</button><button onClick={()=>go('talk/'+p.id)}>带去对谈</button></div>
  {writing&&<form onSubmit={e=>{e.preventDefault();run(saveNote);}}><textarea disabled={saving} aria-label="我的想法" value={body} onChange={e=>setBody(e.target.value)} required/><button disabled={saving || !body.trim()}>{saving?'正在保存…':'保存手记'}</button></form>}
  <div className="tools"><button disabled={p.ordinal===0} onClick={()=>navigate(article.paragraphs[p.ordinal-1].id)}>上一段</button><button disabled={p.ordinal===article.paragraphs.length-1} onClick={()=>navigate(article.paragraphs[p.ordinal+1].id)}>下一段</button></div></article>;
}
