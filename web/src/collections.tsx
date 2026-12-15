import React,{useState} from 'react';
import {creditText} from './credit';
import {sourceName,sampleUrl,type Library,type MediaSummary,type Note} from './data';
import {periodical,Rack} from './folio';
import {resumeUrl} from './issueShelf';
import {Glyph} from './print';

const states:Record<string,string>={running:'编选中',paused:'已暂停',partial:'待补充',failed:'可重试',empty:'未找到材料'};
export function StudyCollections({library,section}:{library:Library;section:'issues'|'media'}){
  const [query,setQuery]=useState('');
  const issues=section==='issues';
  const rows=issues ? library.issues.map((item,i)=>({
    id:item.id,href:'#/issue/'+item.id+'?from=study',title:item.title||item.question,
    detail:item.title?item.question:'',label:'第 '+(item.number??(library.issues.length-i))+' 期'+(item.saved?' · 已在书架':'')+(states[item.state]?' · '+states[item.state]:'')
  })) : (library.media||[]).map(item=>({
    id:item.id,href:'#/media/'+item.id,title:item.title,detail:creditText(item,item.medium),
    label:(item.medium==='audio'?'音频':'视频')+' · '+(item.count?item.count+' 条字幕':'已存链接')
  }));
  const hits=rows.filter(item=>(item.title+' '+item.detail+' '+item.label).toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="study-collection">
    <h2>{issues?'往期专题':'音视频收藏'} <small>{rows.length}</small></h2>
    {rows.length>0&&<input type="search" aria-label="查找收藏" placeholder={issues?'搜索刊名或当时的问题':'搜索节目或来源'} value={query} onChange={e=>setQuery(e.target.value)}/>}
    {hits.map(item=><a href={item.href} key={item.id}>
      <span><small>{item.label}</small><strong>{item.title}</strong>{item.detail&&<span>{item.detail}</span>}</span><Glyph name="arrow"/>
    </a>)}
    {!hits.length&&<p>{rows.length?'没有匹配的记录。':issues?'在漫游提一个问题，编好的专题会留在这里。':'解析音视频后，点「存入书房」即可收藏链接和字幕。'}</p>}
    <a className="collection-start" href={issues?'#/roam':'#/media'}>{issues?'去漫游提问':'解析音视频'} <Glyph name="arrow"/></a>
  </section>;
}

// These identifiers belong to the synthetic phase-2 smoke test. Never filter by domain alone.
export function shelfNotes(notes:Note[]) {
  return notes.filter(n=>n.latest_thought || n.personal || !(
    (n.id==='05b56a24-cbc1-53df-9f24-7c33f1f09edf' && /^段落测试 [a-f0-9]{8}$/.test(n.body) && !n.caption) ||
    (n.id==='91d7a4ec-7fa6-558e-8dd2-4da780feafaa' && /^手记测试 [a-f0-9]{8}$/.test(n.body) && n.caption==='云端试写')
  ));
}

function format(item:MediaSummary) {
  if(item.medium==='video')return 'film';
  if(/podcast|播客|xiaoyuzhou/i.test(item.url+' '+item.title))return 'podcast';
  return /(?:music\.163\.com|y\.qq\.com|music\.apple\.com|music\.youtube\.com|open\.spotify\.com\/(?:track|album)|bandcamp\.com|soundcloud\.com)/i.test(item.url)
    || /歌曲|单曲|演唱|专辑|交响曲|乐章|纯音乐|音乐|\b(?:album|song|track)\b/i.test(item.title)?'music':'podcast';
}

function Album({item}:{item:MediaSummary}) {
  const kind=format(item);
  return <span className={'sleeve '+kind}>
    <svg viewBox="0 0 64 54" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
      {kind==='film'?<path d="M10 21h44v26H10zM10 29h44M17 29l6-8m7 8 6-8m7 8 6-8M10 21 8 13l42-9 2 8zM18 11l7 6m6-9 7 6M17 37h14m7 0h9"/>:
        kind==='music'?<><path d="M24 40V15l25-6v25M24 21l25-6"/><g fill="currentColor"><ellipse cx="17" cy="41" rx="7" ry="5"/><ellipse cx="42" cy="35" rx="7" ry="5"/></g></>:
        <><circle cx="32" cy="27" r="20"/><ellipse cx="32" cy="27" rx="31" ry="10" transform="rotate(-30 32 27)"/><circle cx="53" cy="10" r="3" fill="currentColor"/></>}
    </svg>
    <strong>{item.title}</strong>
    {kind==='podcast'?<i aria-hidden="true">{[4,10,6,12,18,8,4,10,8,16,22,14,6,12,8,4,10,6,4].map((height,i)=><b style={{height}} key={i}/>)}</i>:
      <small>{kind==='music'?'音　乐':'影　像'}</small>}
  </span>;
}

export function archiveItems(library:Library,section:'issues'|'marks'|'media',shelf=false) {
  if(section==='issues')return library.issues.map((item,i)=>{
    const book=periodical({...item,number:item.number??library.issues.length-i});
    return {book,href:'#/issue/'+item.id+'?from=study',action:'翻开本期',
      detail:[item.title!==item.question && item.question,states[item.state],item.saved && '已在书架'].filter(Boolean).join(' · '),
      face:<><small>回响　№ {book.number}</small><strong>{book.title}</strong><span className="folio-print"/></>};
  });
  if(section==='marks')return library.visits.filter(v=>v.marked && v.url!==sampleUrl).map((v,i)=>{
    const title=v.title?.trim() || v.publisher || sourceName(v.url);
    const from=shelf?'study/reunion?row=marks':'study/marks?item='+encodeURIComponent(v.id);
    const params=new URLSearchParams({from});
    if(v.questions[0])params.set('q',v.questions[0]);
    const face=<span className="memo"><strong>{title}</strong><span>{v.translation||v.original}</span><small>{v.translation && 'AI 译文 · '}第 {v.ordinal+1} 段</small></span>;
    return {book:{id:v.id,number:String(i+1).padStart(2,'0'),art:i%9,notebook:false,title,face},face,
      action:'回到原段',href:'#/read/'+v.revision+'/'+v.id+'?'+params,detail:creditText(v)+' · 第 '+(v.ordinal+1)+' 段'};
  });
  return (library.media||[]).filter(item=>item.url!=='https://example.org/echoes/station' &&
    !(item.url==='https://example.org/echoes/video' && /^测试收藏 [a-f0-9]{8}$/.test(item.title))).map((item,i)=>{
    const face=<Album item={item}/>;
    return {book:{id:item.id,title:item.title,number:String(i+1).padStart(2,'0'),art:i%9,notebook:false,face},face,
      href:'#/media/'+item.id+(shelf?'?via=shelf':''),action:item.medium==='audio'?'打开音频':'打开视频',
      detail:creditText(item,item.medium)+(item.count?' · '+item.count+' 条字幕':'')};
  });
}

export function ArchiveRack({library,section,params,searching}:{library:Library;section:'marks'|'issues'|'media';params:URLSearchParams;searching:boolean}) {
  const [query,setQuery]=useState('');
  const items=archiveItems(library,section);
  const label={marks:'我的摘录',issues:'往期专题',media:'影音收藏'}[section];
  const param=section==='issues'?'issue':'item';
  const hits=!searching?items:items.filter(({book,detail})=>(book.title+' '+detail+' '+book.number).toLowerCase().includes(query.trim().toLowerCase()));
  return <section className={'saved-issues archive-rack archive-'+section} aria-label={label}>
    {searching && <input autoFocus type="search" aria-label="查找收藏" placeholder={section==='issues'?'搜索刊名或当时的问题':'搜索节目或来源'} value={query} onChange={e=>setQuery(e.target.value)}/>}
    {hits.length?<Rack books={hits.map(row=>row.book)} label={label} param={param} selected={params.get(param)||''}
      link={id=>hits.find(row=>row.book.id===id)!.href} actions={id=>{
        const row=hits.find(item=>item.book.id===id)!;
        const issue=section==='issues' && library.issues.find(item=>item.id===id);
        const resume=issue && resumeUrl(issue,'study');
        return <>{row.detail && <small>{row.detail}</small>}
          <a className={resume?'':'read-issue'} href={row.href}>{row.action} →</a>
          {resume && <a className="read-issue" href={resume}>接着读 →</a>}
        </>;
      }}/> : <div className="empty-shelf"><h2>{items.length?'没有匹配的记录':label+'　0'}</h2></div>}
    {section==='media' && <a className="new-media" href="#/media">解析音视频 <Glyph name="arrow"/></a>}
  </section>;
}
