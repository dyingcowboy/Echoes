import React, {useEffect, useRef, useState} from 'react';
import {api, type Issue, type IssueSummary, type Link} from './data';
import {mediaLink} from './links';
import './issueShelf.css';

const ink = ['#203e52','#873e2b','#354f41','#794823','#403654','#395260','#255a54','#684438','#663545'];
const title = (issue: IssueSummary) => issue.title || issue.question;
const shelfUrl = (id: string) => '#/study/reunion?' + new URLSearchParams({issue:id});

function readUrl(issue: IssueSummary, revision: string, paragraph: string, from: string) {
  const params = new URLSearchParams({issue:issue.id, q:issue.question});
  if (from) params.set('via', from);
  return '#/read/' + revision + '/' + paragraph + '?' + params;
}

export function sourceUrl(issue: Issue, source: Link, from: string) {
  if (source.revision && source.paragraph_id)
    return readUrl(issue,source.revision,source.paragraph_id,from);
  if (source.kind === '视频' || source.kind === '音频') {
    const link=mediaLink(source.url, source.kind==='视频'?'video':'audio', source.title, issue.id, source.publisher, source.byline);
    return from ? link+'&via='+encodeURIComponent(from) : link;
  }
  return '';
}

export function openingUrl(issue: Issue, from: string) {
  if (issue.resume_revision && issue.resume_paragraph) {
    try {
      const local = JSON.parse(localStorage.getItem('echoes.issue.position.'+issue.id) || 'null');
      if (local?.revision === issue.resume_revision && local.base === issue.resume_paragraph &&
          typeof local.paragraph === 'string' && /^[a-zA-Z0-9_-]+$/.test(local.paragraph))
        return readUrl(issue,issue.resume_revision,local.paragraph,from);
    } catch { /* The server keeps the last explicit visit. */ }
    return readUrl(issue,issue.resume_revision,issue.resume_paragraph,from);
  }
  for (const source of issue.sources) {
    const href=sourceUrl(issue,source,from);
    if (href) return href;
  }
  return '';
}

// Illustration and period number are stable across the result and the reader's shelf.
function Cover({issue,href}:{issue:IssueSummary;href:string}) {
  const index = ((issue.number || 1) - 1) % ink.length;
  const style = {'--cloth':ink[index], '--px':(index%3)*50+'%', '--py':Math.floor(index/3)*50+'%'} as React.CSSProperties;
  const face = <span className="issue-cover" style={style}>
    <span className="issue-imprint">回响　<i>Echoes</i><small>№ {String(issue.number || 1).padStart(2,'0')}</small></span>
    <span className="issue-engraving" aria-hidden="true" />
    <strong>{title(issue)}</strong>
  </span>;
  return <div className="issue-binding">
    {href ? <a href={href} aria-label={(issue.resume_paragraph?'续读':'翻开')+'《'+title(issue)+'》'}>{face}</a> : face}
    <small>封面版画 · AI 生成</small>
  </div>;
}

type Refresh = () => Promise<void>;
export function SaveIssue({issue,refresh,remove=false}:{issue:IssueSummary;refresh:Refresh;remove?:boolean}) {
  const [pending,setPending]=useState(false);
  const [error,setError]=useState('');
  const [confirmed,setConfirmed]=useState<boolean|null>(null);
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
    {saved && !remove ? <a href={shelfUrl(issue.id)}>已在书架 ↗</a> :
      <button type="button" onClick={change} disabled={pending || (remove && !saved)}>
        {pending?'正在更新…':remove?(saved?'从书架取下':'已取下'):'保存到书架'}
      </button>}
    {error && <span role="alert">{error}</span>}
  </span>;
}

export function IssueOpening({issue,from,refresh}:{issue:Issue;from:string;refresh:Refresh}) {
  const href=openingUrl(issue,from);
  return <section className="issue-opening">
    <Cover issue={issue} href={href}/>
    <div className="issue-blurb">
      <h1>{title(issue)}</h1>
      {issue.title && <p className="issue-question">{issue.question}</p>}
      <div className="issue-tools">
        {href ? <a className="read-issue" href={href}>{issue.resume_paragraph?'接着读':'翻开本期'} →</a> :
          <small>本期仅有来源预览或链接，请从下方目录访问原刊。</small>}
        <SaveIssue issue={issue} refresh={refresh}/>
      </div>
    </div>
  </section>;
}

export function SavedIssues({issues,selected,refresh}:{issues:IssueSummary[];selected:string;refresh:Refresh}) {
  const saved=issues.filter(item=>item.saved).sort((a,b)=>(b.saved_at||'').localeCompare(a.saved_at||''));
  const [index,setIndex]=useState(0);
  const [current,setCurrent]=useState(selected);
  const touch=useRef<[number,number] | null>(null);
  useEffect(()=>{setCurrent(selected);setIndex(0);},[selected]);
  const matched=saved.findIndex(item=>item.id===current);
  const position=matched>=0?matched:Math.min(index,saved.length-1);
  const issue=saved[position];
  function shift(delta:number) {
    const target=(position+delta+saved.length)%saved.length;
    setIndex(target);
    setCurrent(saved[target].id);
  }
  const heading=<h2>我的藏刊 <small>{saved.length}</small></h2>;
  if(!issue)return <section className="saved-issues">{heading}<p>在漫游中点「保存到书架」，就能在这里找到整期杂志。 <a href="#/study/issues">浏览往期专题 ↗</a></p></section>;
  const contents='#/issue/'+issue.id+'?from=shelf';
  return <section className="saved-issues" aria-label="我的藏刊" onKeyDown={e=>{
    if(saved.length<2 || e.altKey || e.ctrlKey || e.metaKey)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();shift(e.key==='ArrowRight'?1:-1);}
  }}>
    {heading}
    <div className="issue-rack" onTouchStart={event=>{
      const point=event.touches[0];
      touch.current=event.touches.length===1?[point.clientX,point.clientY]:null;
    }} onTouchCancel={()=>{touch.current=null;}} onTouchEnd={event=>{
      const start=touch.current; touch.current=null;
      if(!start || saved.length<2)return;
      const x=event.changedTouches[0].clientX-start[0], y=event.changedTouches[0].clientY-start[1];
      if(Math.abs(x)>36 && Math.abs(x)>Math.abs(y)*1.5)shift(x>0?-1:1);
    }}>
      <button aria-label="上一期" disabled={saved.length<2} onClick={()=>shift(-1)}>‹</button>
      <Cover key={issue.id} issue={issue} href={contents+'&open=1'}/>
      <button aria-label="下一期" disabled={saved.length<2} onClick={()=>shift(1)}>›</button>
    </div>
    <div className="rack-index" aria-live="polite">
      <span>{position+1} / {saved.length}</span> <strong>{title(issue)}</strong>
    </div>
    <div className="issue-tools">
      <a href={contents+'&open=1'}>{issue.resume_paragraph?'接着读':'翻开本期'} →</a>
      <a href={contents}>本期目录</a>
      <SaveIssue key={issue.id} issue={issue} refresh={refresh} remove/>
    </div>
    <small>取下后仍可在「往期专题」找到，阅读足迹与摘录会保留。</small>
  </section>;
}
