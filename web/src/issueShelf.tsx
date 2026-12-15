import React, {useEffect, useState} from 'react';
import {api, type Issue, type IssueSummary, type Link, type Note} from './data';
import {mediaLink, youtubeId} from './links';
import './issueShelf.css';

import {notebook, periodical, Rack, Volume} from './folio';

// Keep just the current issue for page turns. A direct reading link may have no loaded directory.
export const OpenIssue=React.createContext<React.MutableRefObject<Issue|null>|null>(null);
export const shelfUrl = (id: string) => '#/study/reunion?' + new URLSearchParams({issue:id});

function readUrl(issue: IssueSummary, revision: string, paragraph: string, from: string) {
  const params = new URLSearchParams({issue:issue.id, q:issue.question});
  if (from) params.set('via', from);
  return '#/read/' + revision + '/' + paragraph + '?' + params;
}

export function inIssueContents(source: Link) {
  return (source.coverage==='full' || source.coverage==='editorial') &&
    !!source.revision && !!source.first_paragraph && !!source.paragraph_id;
}

export function sourceUrl(issue: Issue, source: Link, from: string, start:'opening'|'quote'='opening') {
  if (source.revision && source.paragraph_id)
    return readUrl(issue,source.revision,start==='opening' && inIssueContents(source)
      ? source.first_paragraph || source.paragraph_id : source.paragraph_id,from);
  if (!issue.from_subscription && (source.kind === '视频' || source.kind === '音频')) {
    const link=mediaLink(source.url, source.kind==='视频'?'video':'audio', source.title, issue.id, source.publisher, source.byline);
    return from ? link+'&via='+encodeURIComponent(from) : link;
  }
  return '';
}

export function resumeUrl(issue: IssueSummary, from: string) {
  if (issue.resume_revision && issue.resume_paragraph) {
    try {
      const local = JSON.parse(localStorage.getItem('echoes.issue.position.'+issue.id) || 'null');
      if (local?.revision === issue.resume_revision && local.base === issue.resume_paragraph &&
          typeof local.paragraph === 'string' && /^[a-zA-Z0-9_-]+$/.test(local.paragraph))
        return readUrl(issue,issue.resume_revision,local.paragraph,from);
    } catch { /* The server keeps the last explicit visit. */ }
    return readUrl(issue,issue.resume_revision,issue.resume_paragraph,from);
  }
  return '';
}

type Refresh = () => Promise<void>;
export function SaveIssue({issue,refresh,remove=false}:{issue:IssueSummary;refresh:Refresh;remove?:boolean}) {
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  const [confirmed,setConfirmed]=useState<boolean|null>(null);
  if (!issue.shelf_readable && !remove) return null;
  async function change() {
    if (pending) return;
    setPending(true); setError('');
    let written=false;
    try {
      const result=await api<{saved:boolean}>('issues/'+issue.id+'/shelf',remove?'DELETE':'PUT');
      if (result.saved !== !remove) throw new Error();
      written=true;
      setConfirmed(result.saved);
      await refresh();
    } catch {
      setError(written ? '操作已完成，书架暂未刷新。' : '暂时无法确认保存状态，请重试。');
    } finally { setPending(false); }
  }
  const saved=confirmed??issue.saved;
  return <span className="shelf-control">
    {saved && !remove ? <span role="status">已保存到书架</span> :
      <button type="button" onClick={change} disabled={pending || (remove && !saved)}>
        {pending?'正在更新…':remove?(saved?'从书架取下':'已取下'):'保存到书架'}
      </button>}
    {error && <span role="alert">{error}</span>}
  </span>;
}

export function EditionNav({issue,revision,url,via,refresh,locked=false}:{issue:IssueSummary;revision?:string;url:string;via:string;refresh:Refresh;locked?:boolean}) {
  const catalog=React.useContext(OpenIssue);
  const [contents,setContents]=useState<Issue>();
  useEffect(()=>{
    if(!issue.number)return;
    if(catalog?.current?.id===issue.id){setContents(catalog.current);return;}
    let live=true;
    api<Issue>('issues/'+issue.id).then(result=>{
      if(!live)return;
      if(catalog)catalog.current=result;
      setContents(result);
    }).catch(()=>{ /* The article and its directory link still work independently. */ });
    return ()=>{live=false;};
  },[issue.id,issue.number,catalog]);
  const available=contents?.sources.filter(s=>via ? sourceUrl(contents,s,via) : inIssueContents(s))||[];
  const index=available.findIndex(s=>(revision && s.revision===revision) || s.url===url || Boolean(youtubeId(url) && youtubeId(url)===youtubeId(s.url)));
  const prev=index>0 && contents?sourceUrl(contents,available[index-1],via):'';
  const next=index>=0 && index+1<available.length && contents?sourceUrl(contents,available[index+1],via):'';
  function turn(direction:number) {
    const href=direction===1?next:prev;
    const page=document.querySelector<HTMLElement>('[data-spread] .folio-page');
    if(!href || locked || !page || document.querySelector('dialog[open]') || window.getSelection()?.toString())return;
    page.dataset.direction=direction===1?'next':'prev';
    location.hash=href;
  }
  useEffect(()=>{
    if(locked || !(prev||next))return;
    const interactive='button,a,input,select,textarea,dialog,video,audio,[contenteditable]';
    let start:Touch|undefined;
    function key(e:KeyboardEvent) {
      if(e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || (e.target as Element).closest?.(interactive))return;
      if(e.key==='ArrowRight'||e.key==='ArrowLeft')turn(e.key==='ArrowRight'?1:-1);
    }
    function down(e:TouchEvent) {
      const node=e.target as Element;
      start=e.touches.length===1 && node.closest('[data-spread]') && !node.closest(interactive)?e.touches[0]:undefined;
    }
    function up(e:TouchEvent) {
      if(!start)return;
      const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
      start=undefined;
      if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(dy)*2)turn(dx<0?1:-1);
    }
    window.addEventListener('keydown',key);
    window.addEventListener('touchstart',down,{passive:true});
    window.addEventListener('touchend',up);
    return ()=>{
      window.removeEventListener('keydown',key);
      window.removeEventListener('touchstart',down);
      window.removeEventListener('touchend',up);
    };
  },[prev,next,locked]);
  const shelf=via==='shelf';
  return <nav className="reader-issue" aria-label="本期翻阅">
    {shelf && <a href={shelfUrl(issue.id)} aria-disabled={locked} onClick={e=>{if(locked)e.preventDefault();}}>放回书架</a>}
    <span className="running-title">《{issue.title||issue.question}》</span>
    {index>=0 && available.length>1 && <div className="page-turns">
      <button type="button" disabled={!prev||locked} aria-label="上一页" onClick={()=>turn(-1)}>‹</button>
      <span>{index+1} / {available.length}</span>
      <button type="button" disabled={!next||locked} aria-label="下一页" onClick={()=>turn(1)}>›</button>
    </div>}
    {(!shelf || !issue.saved) && <SaveIssue issue={issue} refresh={refresh}/>}
  </nav>;
}

export function IssueGuide({issue,onShelf=false}:{issue:Issue;onShelf?:boolean}) {
  if(!issue.introduction)return null;
  return <p className={onShelf?'issue-letter':'intro'}>
    <small>编者导语 · AI 编选</small>{issue.introduction}
  </p>;
}

export function IssueOpening({issue,from,refresh,children}:{issue:Issue;from:string;refresh:Refresh;children?:React.ReactNode}) {
  const book=periodical(issue);
  const blurb=React.useRef<HTMLDivElement>(null);
  function showContents(){
    const contents=blurb.current?.querySelector('nav');
    contents?.focus({preventScroll:true});
    contents?.scrollIntoView?.({block:'start'});
  }
  const cover=<div className="issue-binding"><Volume book={book} href="" choose={showContents} solo/></div>;
  const title=<><small>回响文化杂志　／　№ {book.number}</small>
    <h1>{book.title}</h1>
    {issue.title && issue.title!==issue.question && <p className="issue-question">{issue.question}</p>}
    <IssueGuide issue={issue} onShelf/></>;
  if(children)return <section className="issue-opening directory-spread">
    <div className="issue-blurb">{cover}{title}</div>
    <div ref={blurb}>{children}</div>
  </section>;
  return <section className="issue-opening">
    {cover}
    <div className="issue-blurb" ref={blurb}>
      {title}
      <div className="issue-tools">
        {!issue.sources.some(s=>sourceUrl(issue,s,from)) &&
          <small>本期仅有来源预览或链接，请从下方访问原刊。</small>}
        <SaveIssue issue={issue} refresh={refresh}/>
      </div>
      <nav className="issue-contents" tabIndex={-1} aria-label="本期来源">
        {issue.sources.map((source,i)=>{
          const url=sourceUrl(issue,source,from);
          return <a key={source.url} href={url||source.url} target={url?undefined:'_blank'} rel="noreferrer">
            <small>{String(i+1).padStart(2,'0')}</small>
            <span>{source.title||source.publisher}</span>
            <small>{url?(source.paragraph_id?'读':source.kind):'原刊 ↗'}</small>
          </a>;
        })}
      </nav>
    </div>
  </section>;
}

export function SavedIssues({issues,selected,refresh}:{issues:IssueSummary[];selected:string;refresh:Refresh}) {
  const saved=issues.filter(item=>item.saved).sort((a,b)=>(b.saved_at||'').localeCompare(a.saved_at||''));
  const contents=(id:string)=>'#/issue/'+id+'?from=shelf';
  const open=(id:string)=>contents(id)+'&open=1';
  return <section className="saved-issues" aria-label="我的藏刊">
    {!saved.length ? <div className="empty-shelf">
      <h2>我的藏刊 <small>0</small></h2>
    </div> : <>
      <Rack books={saved.map(periodical)} selected={selected} link={contents} actions={id=>{
        const issue=saved.find(item=>item.id===id)!;
        return <>
          <a className={issue.resume_paragraph?'':'read-issue'} href={contents(id)}>本期目录</a>
          {issue.resume_paragraph && <a className="read-issue" href={open(id)}>接着读 →</a>}
          <SaveIssue key={id} issue={issue} refresh={refresh} remove/>
        </>;
      }}/>
    </>}
  </section>;
}

export function Notebooks({notes,selected}:{notes:Note[];selected:string}) {
  const link=(id:string)=>'#/study/note/'+id;
  return <section className="saved-issues" aria-label="思想手记">
    <Rack books={notes.map((note,i)=>notebook(note,notes.length-i))} selected={selected} link={link}
      actions={id=><><a className="read-issue" href={link(id)}>翻开手记 →</a><a href="#/study/note/new">写点什么</a></>}/>
  </section>;
}
