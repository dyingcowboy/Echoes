import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Byline} from './credit';
import {api,Article,go,Library,Paragraph,Run,sourceName} from './data';
import {PressArt} from './pressArt';
import {Glyph} from './print';
import {readingTrail,type ReadingTrail} from './readingTrail';
import {newThoughtId} from './thoughtTrail';
import {isPreview,physicalEditions} from './preview';
import {EditionNav, SaveIssue, shelfUrl} from './issueShelf';
import {bindingStyle,periodical,Spread} from './folio';
import './reader.css';

type Mode = '原文' | '译文' | '双语对照';
type SourceNote = {id:string;paragraph_id:string;body:string};
type ReadableArticle = Article & {notes:SourceNote[];synopsis:string|null;notice:string|null;image_url?:string;image_caption?:string;feed_excerpt?:boolean};
type ReaderProps = {readingSpot:React.MutableRefObject<{path:string;top:number}|null>;archive:Pick<Library,'visits'|'issues'>;revision:string;anchor:string;question:string;issue?:string;run:Run;refresh:()=>Promise<void>};
const modes:Mode[] = ['原文','双语对照','译文'];
const sizes = [17,19,22,25];
function preferredSize() {
  try {
    const size=Number(localStorage.getItem('echoes.reader.size'));
    if(sizes.includes(size)) return size;
  } catch { /* Use the default without persistent storage. */ }
  return 19;
}

function preferredMode():Mode {
  try {
    const saved = localStorage.getItem('echoes.reader.mode') as Mode;
    if (modes.includes(saved)) return saved;
  } catch { /* The reading mode still works for this page if storage is unavailable. */ }
  return '双语对照';
}

export function Reader({revision,anchor,question,issue,archive,readingSpot,run,refresh}:ReaderProps) {
  const [article,setArticle] = useState<ReadableArticle|null>(null);
  const settings=useRef<HTMLDialogElement>(null);
  const [fontSize,setFontSize]=useState(preferredSize);
  const [preference,setMode] = useState<Mode>(preferredMode);
  const editorial=article?.coverage==='editorial';
  const mode=editorial?'原文':preference;
  const [error,setError] = useState(''), [load,setLoad] = useState(0);
  const [translationErrors,setTranslationErrors] = useState<Record<string,string>>({}), [retry,setRetry] = useState(0);
  const [writing,setWriting] = useState(false), [body,setBody] = useState('');
  const [noteId,setNoteId] = useState(''), [saving,setSaving] = useState(false);
  const [marking,setMarking] = useState(false);
  const [asking,setAsking] = useState(false), [followUp,setFollowUp] = useState(''), [submitting,setSubmitting] = useState(false);
  const [message,setMessage] = useState('');
  const [activeId,setActiveId] = useState(anchor);
  const [translationTarget,setTranslationTarget] = useState(anchor);
  const toolbar = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLElement>(null);
  const jumped = useRef(false);
  const modePosition = useRef<{id:string;fraction:number;offset:number}|null>(null);
  const scrollRequested = useRef(false);
  const [trail,setTrail] = useState<ReadingTrail|null>();
  const query = new URLSearchParams(location.hash.split('?')[1]);
  const from = query.get('from') || '';
  const via = query.get('via');
  const summary = physicalEditions && issue ? archive.issues.find(item=>item.id===issue) : undefined;
  const edition = via==='study' || (via==='shelf' && summary?.saved) || (!via && (editorial || article?.coverage==='full')) ? summary : undefined;
  const visitBody = issue && physicalEditions ? {question,issue} : {question};
  const directory = new URLSearchParams({selected:revision});
  if(via==='study'||via==='shelf')directory.set('from',via);
  const returnTo = issue ? 'issue/'+encodeURIComponent(issue)+'?'+directory : /^(?:study|talk|roam)(?:$|[/?])/.test(from) ? from : 'roam';
  const returnLabel = issue ? '返回专题' : returnTo.startsWith('study') ? '返回书房' : returnTo.startsWith('talk') ? '返回对谈' : '返回漫游';
  const paragraph = article?.paragraphs.find(p=>p.id===activeId);

  useEffect(()=>{
    let live = true;
    setArticle(null); setTrail(undefined); scrollRequested.current=false; setError(''); setWriting(false); setBody(''); setMessage('');
    async function open() {
      const result = await api<ReadableArticle>('articles/'+revision);
      if (!live) return;
      let saved = '';
      if (!anchor) {
        try { saved = localStorage.getItem('echoes.reader.position.'+revision) || ''; } catch { /* Optional device position. */ }
      }
      const target = anchor ? result.paragraphs.find(p=>p.id===anchor) :
        result.paragraphs.find(p=>p.id===saved) || result.paragraphs[0];
      if (anchor && !target) throw new Error('保存的段落在这个版本中无法定位。');
      jumped.current = Boolean(anchor || (target && saved===target.id));
      setActiveId(target?.id || '');
      setTranslationTarget(target?.id || '');
      setArticle(result);
      if (target && !isPreview) {
        clearScroll();
        await api('visits/'+target.id,'PUT',visitBody);
        if (live) await refresh();
      }
    }
    void open().catch(e=>{ if(live) setError(e.message); });
    return ()=>{ live=false; };
  },[revision,anchor,question,load]);

  const requestedParagraph = article?.paragraphs.find(p=>p.id===translationTarget);
  const needsTranslation = Boolean(requestedParagraph && !requestedParagraph.translation && mode!=='原文');
  useEffect(()=>{
    if (!requestedParagraph || !needsTranslation) return;
    const id = requestedParagraph.id;
    let live = true;
    setTranslationErrors(old=>({...old,[id]:''}));
    api<{translation:string}>('translations/'+id,'POST').then(result=>{
      // A late answer belongs to the requested row even after the reader scrolls on.
      setArticle(old=>old?.id===revision ? {...old,paragraphs:old.paragraphs.map(p=>p.id===id?{...p,...result}:p)} : old);
      if(live) void refresh().catch(()=>{});
    }).catch(e=>{setTranslationErrors(old=>({...old,[id]:e.message}));});
    return ()=>{ live=false; };
  },[requestedParagraph?.id,needsTranslation,retry,revision]);

  function lineElement(id:string) {
    return document.getElementById('line-'+id);
  }
  function scrollToLine(id:string) {
    const line=lineElement(id);
    if(line) window.scrollBy(0,line.getBoundingClientRect().top-(toolbar.current?.offsetHeight || 0)-12);
  }
  useLayoutEffect(()=>{
    if(jumped.current && paragraph) {
      jumped.current=false;
      const spot=readingSpot.current;
      readingSpot.current=null;
      const line=lineElement(paragraph.id);
      if(spot?.path===location.hash && line) {
        const min=(toolbar.current?.offsetHeight || 0)+12;
        const top=spot.top>=min && spot.top<innerHeight-112 ? spot.top : min;
        window.scrollBy(0,line.getBoundingClientRect().top-top);
      } else if(!edition || paragraph.ordinal>0)scrollToLine(paragraph.id);
    }
  },[paragraph?.id,article?.id]);
  useLayoutEffect(()=>{
    const position = modePosition.current;
    modePosition.current=null;
    if(!position) return;
    const line=lineElement(position.id);
    if(line) window.scrollBy(0,line.getBoundingClientRect().top+line.offsetHeight*position.fraction-position.offset);
  },[mode,fontSize]);

  function remember(p:Paragraph) {
    setActiveId(p.id);
    const search=query.toString();
    history.replaceState(history.state,'','#/read/'+revision+'/'+p.id+(search?'?'+search:''));
    try { localStorage.setItem('echoes.reader.position.'+revision,p.id); } catch { /* The URL still holds the paragraph. */ }
  }
  function clearScroll() {
    if (issue && physicalEditions) {
      try { localStorage.removeItem('echoes.issue.position.'+issue); } catch { /* Optional. */ }
    }
  }
  function visit(p:Paragraph) {
    if (isPreview) return Promise.resolve();
    clearScroll();
    return api('visits/'+p.id,'PUT',visitBody).then(refresh);
  }
  function focusLine(p:Paragraph, options:{jump?:boolean;translate?:boolean}={}) {
    if(saving || submitting) return false;
    if(p.id!==activeId) {
      if(writing && body.trim() && !confirm('放弃尚未保存的手记？')) return false;
      setWriting(false); setAsking(false); setBody(''); setMessage('');
      remember(p);
    }
    scrollRequested.current=false;
    if(options.translate) setTranslationTarget(p.id);
    if(options.jump) requestAnimationFrame(()=>scrollToLine(p.id));
    return true;
  }
  function selectLine(p:Paragraph) {
    if(p.id!==activeId && focusLine(p))run(()=>visit(p));
  }
  function navigate(p:Paragraph) {
    if(focusLine(p,{jump:true,translate:true})) run(()=>visit(p));
  }
  function pinPosition() {
    if(!paragraph)return;
    const rect=lineElement(paragraph.id)?.getBoundingClientRect();
    const belowBar=(toolbar.current?.getBoundingClientRect().bottom || 0)+12;
    if(rect && rect.top<=belowBar && rect.bottom>belowBar) {
      modePosition.current={id:paragraph.id,offset:belowBar,fraction:(belowBar-rect.top)/rect.height};
    }
    scrollRequested.current=false;
  }
  function switchMode(next:Mode) {
    if(mode===next || !paragraph) return;
    pinPosition();
    setTranslationTarget(paragraph.id);
    setMode(next);
    try { localStorage.setItem('echoes.reader.mode',next); } catch { /* Keep the in-page selection. */ }
  }

  // A scroll remembers where the eye stopped. Only deliberately opening or
  // acting on a paragraph writes a reading visit or starts its translation.
  useLayoutEffect(()=>{
    if(!article || writing || asking) return;
    let timer=0, lastY=window.scrollY, touchY=0, down=false;
    function intent(forward:boolean) {
      if (settings.current?.open) return;
      lastY=window.scrollY;
      scrollRequested.current=true;
      // Even a short essay can fit on one screen. Wait for a deliberate
      // downward gesture at the bottom, never a timer on opening the page.
      down=forward && lastY+innerHeight>=document.documentElement.scrollHeight-1;
      scroll();
    }
    function wheel(e:WheelEvent) {
      if(!e.ctrlKey && Math.abs(e.deltaY)>Math.abs(e.deltaX)) intent(e.deltaY>0);
    }
    function touchStart(e:TouchEvent) { touchY=e.touches[0].clientY; }
    function touchMove(e:TouchEvent) {
      if(e.touches.length===1) intent(e.touches[0].clientY<touchY);
    }
    function key(event:KeyboardEvent) {
      if(event.target instanceof HTMLElement && event.target.closest('input,textarea,select,button,dialog')) return;
      if(['ArrowDown','PageDown','End',' '].includes(event.key)) intent(!event.shiftKey);
      else if(['ArrowUp','PageUp','Home'].includes(event.key)) intent(false);
    }
    function settle() {
      if(!scrollRequested.current || !article) return;
      scrollRequested.current=false;
      const top=(toolbar.current?.getBoundingClientRect().bottom || 0)+24;
      const lines=page.current?.querySelectorAll<HTMLElement>('[data-paragraph]');
      if(!lines) return;
      // Don't count restoring a saved position or a change of type size as reading.
      // The last line must clear the fixed action bar after scrolling has stopped.
      if (trail===undefined && down) {
        const bottom=lines[lines.length-1]?.querySelector('.reader-columns')?.getBoundingClientRect().bottom;
        const dock=page.current?.querySelector('.reader-actions')?.getBoundingClientRect().top;
        if (bottom && dock && bottom>top && bottom<=dock) {
          setTrail(readingTrail(article,archive,question,issue));
        }
      }
      const visible=Array.from(lines).find(line=>{
        const rect=line.getBoundingClientRect();
        return rect.bottom>top && rect.top<innerHeight;
      });
      const p=article.paragraphs.find(item=>item.id===visible?.dataset.paragraph);
      if(p && p.id!==activeId) {
        remember(p); setMessage('');
        if (issue && physicalEditions) {
          // Keep passive scrolling local. Tie it to the last explicit visit so a
          // later visit on another device or removing a footprint supersedes it.
          const base = archive.issues.find(item=>item.id===issue);
          if (base?.resume_revision === revision && base.resume_paragraph) {
            try { localStorage.setItem('echoes.issue.position.'+issue, JSON.stringify({
              revision, base:base.resume_paragraph, paragraph:p.id
            })); } catch { /* Explicit visits still provide a fallback. */ }
          }
        }
      }
    }
    function scroll() {
      if(!scrollRequested.current) return;
      if(window.scrollY!==lastY) down=window.scrollY>lastY;
      lastY=window.scrollY;
      clearTimeout(timer); timer=window.setTimeout(settle,350);
    }
    window.addEventListener('wheel',wheel,{passive:true});
    window.addEventListener('touchstart',touchStart,{passive:true});
    window.addEventListener('touchmove',touchMove,{passive:true});
    window.addEventListener('keydown',key);
    window.addEventListener('scroll',scroll,{passive:true});
    return ()=>{
      clearTimeout(timer);
      scrollRequested.current=false;
      window.removeEventListener('wheel',wheel);
      window.removeEventListener('touchstart',touchStart);window.removeEventListener('touchmove',touchMove);
      window.removeEventListener('keydown',key);window.removeEventListener('scroll',scroll);
    };
  },[article,activeId,writing,asking,revision,question,issue,archive,trail]);
  if (error) return <section role="alert"><p>{error}</p><button onClick={()=>setLoad(n=>n+1)}>重试</button> <a href={'#/'+returnTo}>{returnLabel}</a></section>;
  if (!article) return <p role="status">正在打开原段…</p>;

  const title = article.title===new URL(article.url).hostname ? '原刊未提供题名 · '+sourceName(article.url) : article.title;
  const back = <a className="reader-back" aria-label={returnLabel} href={'#/'+returnTo} onClick={event=>{
    if(saving || submitting || (writing && body.trim() && !confirm('放弃尚未保存的手记？')))event.preventDefault();
  }}><Glyph name="back"/>{edition?'目录':returnLabel.slice(2)}</a>;
  const sourceLink = <a href={article.url} target="_blank" rel="noreferrer">{editorial?article.notice||'参考原刊':isPreview?'相关访谈':'打开原刊'} ↗</a>;
  const sourceType=article.feed_excerpt?'订阅摘要':article.coverage==='search'?'检索节选 · 以原刊为准':
    article.coverage==='link'?'来源预览':article.coverage==='preview'?'原刊短摘':article.coverage==='supplied'?'读者提供原文':'';
  const notice=editorial || article.notice?.trim()==='正文已对照公开原刊。' ? '' : article.notice;
  const lead = <div className="reader-lead">
    {edition?.number && <small className="reader-number">№ {periodical(edition).number}</small>}
    <p className="eyeline">{editorial?'回响　／　编者影评 · 尤利西斯':isPreview?'回响　／　原创双语样文 · 只读':<>
      <Byline item={article}/>　／　{sourceType || sourceLink}
    </>}</p>
    <h1>{title}</h1>
    {question && !edition && <p className="reader-origin">从「{question}」读到这里</p>}
    {(editorial || isPreview || sourceType) && sourceLink}
    {!editorial && <PressArt url={article.url} imageUrl={article.image_url} caption={article.image_caption}/>}
    {edition && <div className="reader-plate"><span className="folio-print" style={bindingStyle(periodical(edition))} role="img" aria-label="本期主题版画"/></div>}
  </div>;
  if (!paragraph) return <article className="reader-page">{back}{lead}<div className="reader-empty"><h2>暂未取得原文</h2>
    {article.synopsis && <><small>来源预览</small><p>{article.synopsis}</p></>}
    {notice && <p>{notice}</p>}
    <p>可到原刊继续阅读。取得有权保存的文字后，也可在漫游导入。</p>
    <a href="#/roam">回到漫游</a></div></article>;

  const list = article.paragraphs;
  function startNote(p:Paragraph) {
    if(!focusLine(p)) return;
    if(!writing || activeId!==p.id) {
      setNoteId(newThoughtId());
      setWriting(true);
    }
  }
  async function saveNote(p:Paragraph) {
    if (saving || !body.trim()) return;
    setSaving(true);
    try {
      await api('notes/'+noteId,'PUT',{body,paragraph:p.id});
      const note = {id:noteId,paragraph_id:p.id,body:body.trim()};
      setArticle(old=>old && {...old,notes:[note,...old.notes.filter(n=>n.id!==note.id)]});
      setWriting(false); setBody(''); setMessage('手记已收入重逢。');
      if (question) await visit(p); else await refresh();
    } finally { setSaving(false); }
  }
  function ask(p:Paragraph,value:string) {
    if(activeId===p.id && writing && body.trim() && !confirm('放弃尚未保存的手记？'))return;
    if(focusLine(p)){setWriting(false);setBody('');setAsking(true);setFollowUp(value);}
  }
  function mark(p:Paragraph) {
    if(marking || !focusLine(p)) return;
    setMarking(true);
    run(async()=>{
      try {
        const result=await api<{marked:boolean}>('marks/'+p.id,p.marked?'DELETE':'PUT');
        setArticle(old=>old && {...old,paragraphs:old.paragraphs.map(item=>item.id===p.id?{...item,...result}:item)});
        if (question && result.marked) await visit(p); else await refresh();
      } finally {setMarking(false);}
    });
  }
  function talk(p:Paragraph) {
    const here=new URLSearchParams(query);
    // Starting a new discussion from a citation must not recursively embed older turns.
    if(here.get('from')?.startsWith('talk'))here.delete('from');
    const from='read/'+revision+'/'+p.id+(here.size?'?'+here:'');
    return '#/talk/'+p.id+'?'+new URLSearchParams({q:question,from});
  }
  const stream=<div className="reader-stream">{list.map(p=>{
      const active=p.id===paragraph.id;
      const n=p.ordinal+1;
      const notes=article.notes.filter(note=>note.paragraph_id===p.id);
      const translationError=translationErrors[p.id];
      return <section id={'line-'+p.id} data-paragraph={p.id} key={p.id}
        aria-label={'第 '+n+' 段'} aria-current={active?'location':undefined} className={'reader-copy'+(p.marked?' marked':'')}
        onClick={event=>{
          if(!(event.target as Element).closest('a,button,textarea,input,form')&&!window.getSelection()?.toString())selectLine(p);
        }}>
        <button type="button" className="select-paragraph" aria-pressed={active} onClick={()=>selectLine(p)}
          aria-label={'选中第 '+n+' 段'}>第 {n} / {list.length} 段</button>
        <div id={active?'reading-copy':undefined} className={'reader-columns'+(mode==='双语对照' && p.translation!==p.original?' pair':'')}>
          {(mode!=='译文' || !p.translation || p.translation===p.original) && <div role="group" aria-label="原文"><p className={active?'original':'reader-original'}>{p.original}</p></div>}
          {mode!=='原文' && p.translation!==p.original && <div role="group" aria-label={isPreview?'样文译文':'由 AI 翻译'}>{p.translation ? <p className={active?'translated':'reader-translation'}>{p.translation}</p> :
            active && translationError ? <div role="status"><p>本段译文暂不可用。{translationError}</p><button onClick={()=>{setTranslationTarget(p.id);setRetry(count=>count+1);}}>重试译文</button></div> :
            active && translationTarget===p.id ? <p role="status" className="reader-muted">正在翻译这一段…</p> :
            <button className="reader-translate" onClick={()=>{if(focusLine(p,{translate:true}))run(()=>visit(p));}}>翻译第 {n} 段</button>}</div>}
        </div>
        {active && writing && <form className="reader-writing" onSubmit={e=>{e.preventDefault();run(()=>saveNote(p));}}>
          <label htmlFor="source-note">我的想法</label>
          <textarea id="source-note" disabled={saving} autoFocus value={body} maxLength={18000} onChange={e=>setBody(e.target.value)} required/>
          <div><button type="button" disabled={saving} onClick={()=>{setWriting(false);setBody('')}}>取消</button> <button disabled={saving||!body.trim()}>{saving?'正在保存…':'保存手记'}</button></div>
        </form>}
        {active && message && <p role="status">{message}</p>}
        {notes.length>0 && <aside className="reader-notes"><h2>这段旁的手记</h2>{notes.map(note=><a key={note.id} href={'#/study/note/'+note.id}>{note.body.slice(0,150)} ↗</a>)}</aside>}
        {active && asking && <form className="reader-writing" onSubmit={e=>{
          e.preventDefault();
          if (!followUp.trim() || submitting) return;
          setSubmitting(true); run(async()=>{try {
            const result=await api<{id:string}>('issues','POST',{question:followUp.trim(),origin:p.id,previous_question:question});
            go('issue/'+result.id); await refresh();
          } finally { setSubmitting(false); }});
        }}><label htmlFor="follow-up">沿第 {n} 段追问</label><input id="follow-up" value={followUp} autoFocus required maxLength={500} onChange={e=>setFollowUp(e.target.value)}/>
        <div><button type="button" disabled={submitting} onClick={()=>setAsking(false)}>取消</button> <button disabled={submitting||!followUp.trim()}>从原段开始 AI 搜索</button></div></form>}
      </section>;
    })}</div>;
  return <article className="reader-page" ref={page} style={{'--reader-size':fontSize+'px'} as React.CSSProperties}>
    <div className="reader-toolbar" ref={toolbar}>
      {back}
      {!editorial && <div className="reader-switch" role="group" aria-label="阅读模式">{modes.map(m=><button key={m} aria-label={m} aria-pressed={mode===m} onClick={()=>switchMode(m)}>{m==='双语对照'?'双语':m}</button>)}</div>}
      <button className="reader-type" aria-label="字号与段落" aria-haspopup="dialog" onClick={()=>settings.current?.showModal()}>Aa</button>
      <dialog ref={settings} className="print-sheet" aria-label="阅读设置" onClick={e=>{if(e.target===settings.current)settings.current.close()}}>
        <div><header><h2>阅读设置</h2><button aria-label="关闭设置" onClick={()=>settings.current?.close()}><Glyph name="close"/></button></header>
          <div className="size-options">{sizes.map((size,i)=><button key={size} aria-pressed={fontSize===size} onClick={()=>{
            settings.current?.close();
            if(size===fontSize)return;
            pinPosition();setFontSize(size);
            try {localStorage.setItem('echoes.reader.size',String(size));} catch { /* Per-page size only. */ }
          }}>{['小','标准','大','特大'][i]}</button>)}</div>
          <label className="reader-jump">跳到段落
            <select aria-label="选择段落" value={paragraph.id} onChange={e=>{
              const next=list.find(item=>item.id===e.target.value);
              settings.current?.close();if(next)navigate(next);
            }}>
              {list.map(item=><option value={item.id} key={item.id}>第 {item.ordinal+1} 段 · {item.original.slice(0,36)}</option>)}
            </select></label>
          <div className="reader-pages">
            <button disabled={paragraph.ordinal===0} onClick={()=>{settings.current?.close();navigate(list[paragraph.ordinal-1])}}>上一段</button>
            <button disabled={paragraph.ordinal===list.length-1} onClick={()=>{settings.current?.close();navigate(list[paragraph.ordinal+1])}}>下一段</button>
          </div>
        </div>
      </dialog>
      {edition && <EditionNav issue={edition} revision={revision} url={article.url} via={via||''} refresh={refresh} locked={writing||asking||saving||submitting}/>}
    </div>
    {edition ? <Spread id={edition.id} back={via==='shelf'?shelfUrl(edition.id):'#/'+returnTo} style={bindingStyle(periodical(edition))}>
      {lead}<div className="folio-page">{stream}{notice && <p className="reader-muted">{notice}</p>}</div>
    </Spread> : <>{lead}{stream}{summary && <SaveIssue key={summary.id} issue={summary} refresh={refresh}/>}</>}
    {!isPreview && !writing && !asking && <div className="reader-actions" role="group" aria-label={'第 '+(paragraph.ordinal+1)+' 段操作'}>
      <button disabled={marking} aria-pressed={paragraph.marked} aria-label={paragraph.marked?'取消摘录':'摘录这段'} onClick={()=>mark(paragraph)}>
        <Glyph name={paragraph.marked?'mark':'quill'}/>{paragraph.marked?'已摘录':'摘录'}</button>
      <button onClick={()=>startNote(paragraph)}><Glyph name="pen"/>写想法</button>
      <a href={talk(paragraph)} aria-label="带这段去对谈" onClick={e=>{
        if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
        e.preventDefault();
        const here=location.hash;
        const top=lineElement(paragraph.id)?.getBoundingClientRect().top;
        run(async()=>{
          await visit(paragraph);
          if(location.hash!==here)return;
          if(top!==undefined)readingSpot.current={path:here,top};
          location.hash=talk(paragraph);
        });
      }}><Glyph name="talk"/>对谈</a>
      <button aria-label="搜资料，沿这段追问" onClick={()=>ask(paragraph,'')}><Glyph name="search"/>搜资料</button>
    </div>}
    {!edition && notice && <p className="reader-muted">{notice}</p>}
    {!isPreview && trail && !writing && !asking && ('href' in trail ?
      <a className="reader-trail" href={trail.href}><span>{trail.question}<small>{trail.source}</small></span><Glyph name="arrow"/></a> :
      <button className="reader-trail" onClick={()=>{
        const source=list.find(p=>p.id===trail.paragraphId);
        if(source)ask(source,trail.question);
      }}>{trail.question}<Glyph name="search"/></button>)}
  </article>;
}
