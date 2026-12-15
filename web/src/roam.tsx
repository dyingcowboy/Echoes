import React, {useEffect, useState} from 'react';
import {api, go, Issue, Library, Link, Run, sourceName} from './data';
import {Byline, creditText} from './credit';
import {PressArt} from './pressArt';
import {Daily,ProgramArt} from './daily';
import {detectMedia,mediaLink} from './links';
import { Glyph } from './print';
import {isPreview, physicalEditions} from './preview';
import {bindingStyle,periodical} from './folio';
import {inIssueContents, IssueGuide, IssueOpening, OpenIssue, resumeUrl, SaveIssue, sourceUrl} from './issueShelf';
import './roam.css';
import {focusedQuery, TopicFocus} from './topicFocus';

export function ImportForm({url, issue, question, run}: {url: string; issue?: string; question?: string; run: Run}) {
  const [full, setFull] = useState(false), [pasted, setPasted] = useState(false);
  const [byline,setByline]=useState(''),[publisher,setPublisher]=useState('');
  const [title, setTitle] = useState(''), [text, setText] = useState(''), [pending, setPending] = useState(false);
  return <section className="import-form"><small>原刊导入</small>
    <p><a target="_blank" rel="noreferrer" href={url}>{sourceName(url)} ↗</a></p>
    <form onSubmit={e => {
      e.preventDefault();
      if (pending) return;
      setPending(true);
      run(async () => {
        try {
          const output = await api<{revision: string}>(pasted ? 'import/text' : 'import', 'POST',
            pasted ? {url, title, text, byline, publisher} : {url, issue, question, keep_full: full});
          const params = new URLSearchParams();
          if (question) params.set('q', question);
          if (issue) {
            params.set('issue', issue);
            const via=new URLSearchParams(location.hash.split('?')[1]).get('from');
            if (via==='shelf'||via==='study') params.set('via',via);
          }
          go('read/' + output.revision + (params.size ? '?' + params : ''));
        } finally { setPending(false); }
      });
    }}>
      <label><input type="checkbox" checked={full} onChange={e => {setFull(e.target.checked); if (!e.target.checked) setPasted(false);}}/> 我有权保存这份正文</label>
      {full && <label><input type="checkbox" checked={pasted} onChange={e => setPasted(e.target.checked)}/> 使用我手边的原文</label>}
      {pasted && <><input aria-label="原文标题" value={title} required placeholder="原文标题" onChange={e => setTitle(e.target.value)}/>
        <input aria-label="来源" placeholder={'来源 · '+sourceName(url)} maxLength={160} value={publisher} onChange={e=>setPublisher(e.target.value)}/>
        <input aria-label="作者" placeholder="作者（可选）" maxLength={160} value={byline} onChange={e=>setByline(e.target.value)}/>
        <textarea required aria-label="原文" placeholder="粘贴原文，空行分段" value={text} onChange={e => setText(e.target.value)}/></>}
      <button disabled={pending}>{pending ? '正在取得原刊…' : full ? '保存并阅读原文' : '打开来源预览'}</button>
    </form></section>;
}

const searchHint = ['最近对什么感兴趣？', 'AI 为你编一期文化杂志'];

export function Roam({library, run, refresh}: {library: Library; run: Run; refresh: () => Promise<void>}) {
  const params = new URLSearchParams(location.hash.split('?')[1]);
  const initial = params.get('q') || '';
  const [q, setQ] = useState(initial), [url, setUrl] = useState(''), [pending, setPending] = useState(false);
  const [detail, setDetail] = useState<string|null>(null);
  const value=q.trim();
  const isLink=/^https?:\/\//i.test(value);
  const medium=isLink?detectMedia(value):undefined;
  React.useLayoutEffect(() => { setQ(initial); setUrl(''); setDetail(null); }, [initial]);

  function compile(question: string) {
    if (!question || pending) return;
    const start = location.hash;
    setPending(true);
    run(async () => {
      try {
        if (Array.from(question).length > 500) throw new Error('请将问题缩短到 500 字以内。');
        const out = await api<{id: string}>('issues', 'POST', {question, origin:params.get('origin'),
          previous_question:params.get('previous_question') || ''});
        if (location.hash===start) go('issue/' + out.id);
        await refresh();
      } finally { setPending(false); }
    });
  }

  return <div className="roam-page">
    <label className="roam-motto" htmlFor="roam-query">让每一次好奇都有回响</label>
    {!isPreview && <><p className="roam-slogan">随时从好奇心启程，开启一场漫游。</p>
    <form id="topic-form" className="roam-search" role="search" onSubmit={e => {
      e.preventDefault();
      if (!value || pending) return;
      if (isLink) {
        if(medium)location.hash=mediaLink(value,medium);
        else setUrl(value);
        return;
      }
      if (detail===null || detail.trim()) compile(focusedQuery(value,detail));
    }}>
      <Glyph name="search"/>
      <div className="roam-field">
        <input id="roam-query" type="search" aria-label="漫游提问" placeholder={searchHint.join('')} enterKeyHint="go" maxLength={2500} value={q}
          onChange={e=>{setQ(e.target.value);setUrl('');setDetail(null);}} readOnly={pending} required/>
        {!q && <span aria-hidden="true">{searchHint.map(part => <span key={part}>{part}</span>)}</span>}
      </div>
      {value && detail===null && <button type="submit" className={isLink?'':'compile-direct'} disabled={pending}
        aria-label={pending?'正在编选':medium?'打开音视频':isLink?'导入文章':'直接编一期'}>
        {pending?'…':<>{!isLink && '直接编一期'}<Glyph name="arrow"/></>}
      </button>}
    </form>
    {value && !isLink && <TopicFocus topic={value} busy={pending} detail={detail} change={setDetail} submit={compile}/>}
    {(!value||(isLink&&!medium))&&<a className="roam-media" href={isLink?mediaLink(value,'video'):'#/media'}>
      {isLink?'作为音视频打开':'粘贴音视频链接，提取字幕'}<Glyph name="arrow"/>
    </a>}
    {url && <ImportForm key={url} url={url} run={run}/>}</>}
    {!value && <Daily library={library} refresh={refresh} run={run}/>}
  </div>;
}

function IssueFront({issue}:{issue:Issue}) {
  const book=periodical(issue);
  const title=book.title.endsWith('…') ? issue.question : book.title;
  return <header className="issue-front" style={bindingStyle(book)}>
    <div>
      <p className="eyeline">回响文化杂志　／　№ {book.number}</p>
      <h1 className={title.length>18?'long-question':undefined}>{title}</h1>
      <i lang="en">A Cultural Review</i>
    </div>
    <figure><span className="folio-print" role="img" aria-label="本期主题版画"/></figure>
    {title!==issue.question && <p className="issue-question">{issue.question}</p>}
  </header>;
}

function SourceCard({source: s, issue, run, from}: {source: Link; issue: Issue; run: Run; from: string}) {
  const [importing, setImporting] = useState(false);
  if(!s.paragraph_id && ['视频','音频'].includes(s.kind)){
    const medium=s.kind==='视频'?'video':'audio';
    if(issue.from_subscription)return <article className="source-card program-card">
      <small>播客　／　<Byline item={s} medium={medium}/>{s.source_date&&"　·　"+s.source_date}</small>
      <h2><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></h2>
      {s.excerpt&&<div className="source-preview"><small>节目简介</small><p>{s.excerpt}</p></div>}
      <div className="source-actions"><a href={s.url} target="_blank" rel="noreferrer">收听节目 ↗</a></div>
    </article>;
    const target=sourceUrl(issue,s,from);
    return <article className="source-card program-card">
      <small>{s.kind}　／　<Byline item={s} medium={medium}/>　·　检索预览</small>
      <h2><a href={target}>{s.title}</a></h2>
      <a className="program-open" href={target}><ProgramArt url={s.url} image={s.image_url} caption={s.image_caption} medium={medium}/></a>
      {s.reason&&<p className="editor-note"><b>入选理由</b>　{s.reason}</p>}
      <div className="source-actions"><a href={target}>{medium==='video'?'观看视频':'收听节目'} · 双语字幕 →</a><a href={s.url} target="_blank" rel="noreferrer">打开来源 ↗</a></div>
    </article>;
  }
  const href = sourceUrl(issue,s,from);
  const full = inIssueContents(s);
  const editorial = s.coverage==='editorial';
  return <article className="source-card">
    <small>{s.kind!=='检索节选' && (s.kind||'文章')+'　／　'}{editorial?'回响 · 尤利西斯':<Byline item={s}/>}{s.source_date&&"　·　"+s.source_date}</small>
    <h2>{href?<a href={href}>{s.title}</a>:s.title}</h2>{!editorial && <PressArt url={s.url} imageUrl={s.image_url} caption={s.image_caption} readHref={href}/>}
    {href ? <a className="source-quote" href={sourceUrl(issue,s,from,'quote')}>{!['检索节选','订阅摘要'].includes(s.kind) && <small>{full?'定位原段':'原刊短摘 · 打开原段'} ↗</small>}<blockquote>{s.quote || s.excerpt}</blockquote></a> :
      <div className="source-preview"><small>{s.excerpt ? '搜索预览 · 原刊正文暂不可得' : '仅原刊链接'}</small>{s.excerpt && <p>{s.excerpt}</p>}</div>}
    {s.reason && <p className="editor-note"><b>入选理由</b>　{s.reason}</p>}
    <div className="source-actions">{href && <a href={href}>{full?'读全文':'打开选读'} →</a>}
      <a href={s.url} rel="noreferrer" target="_blank">{editorial?'参考原刊':'原刊'} ↗</a>
      {!full && <button className="quiet" onClick={() => setImporting(!importing)} aria-expanded={importing}>导入原刊</button>}</div>
    {importing && <ImportForm url={s.url} issue={issue.id} question={issue.question} run={run}/>}
  </article>;
}

export function Magazine({id, run, refresh}: {id: string; run: Run; refresh:()=>Promise<void>}) {
  const params = new URLSearchParams(location.hash.split('?')[1]);
  const from = params.get('from')==='shelf'?'shelf':params.get('from')==='study'?'study':'';
  const catalog=React.useContext(OpenIssue);
  const open = params.get('open')==='1' && from==='shelf';
  const selected = params.get('selected');
  const selectedEntry = React.useRef<HTMLAnchorElement>(null);
  const [issue, setIssue] = useState<Issue|null>(null), [error, setError] = useState(''), [reload, setReload] = useState(0);
  const [pending, setPending] = useState(false), [scope, setScope] = useState('全部');
  useEffect(() => {setIssue(null);setScope('全部');}, [id]);
  useEffect(() => {
    let live = true, timer = 0, advancing = false, wasRunning = false;
    async function poll() {
      try {
        const value = await api<Issue>('issues/' + id);
        if (!live) return;
        if(catalog)catalog.current=value.state==='running'?null:value;
        if (open && value.saved && value.state!=='running') {
          const href=resumeUrl(value,from);
          if(href){location.replace(href);return;}
        }
        setError(''); setIssue(value);
        if (value.state === 'running') {
          wasRunning = true;
          if (value.needs_worker && !advancing) {
            advancing = true;
            void api('issues/' + id + '/advance','POST')
              .catch(e=>{if(live)setError((e as Error).message);})
              .finally(()=>{advancing=false;});
          }
          timer = window.setTimeout(poll, value.needs_worker !== undefined ? 2200 : 400);
        } else if (wasRunning) {
          await refresh();
        }
      } catch (e) { if (live) setError((e as Error).message); }
    }
    void poll(); return () => {live = false;clearTimeout(timer);};
  }, [id, reload, from, open]);
  useEffect(()=>{
    if(selected && issue?.id===id){
      selectedEntry.current?.focus({preventScroll:true});
      selectedEntry.current?.scrollIntoView?.({block:'nearest'});
    }
  },[selected,id,issue?.id]);
  const emptyMessages = {
    no_results:'这次没找到可核对的原刊。',
    unavailable:'找到了网页，但没能读到完整正文。',
    restricted:'暂时没找到能在回响读完的版本。',
    unselected:'读到了全文，但没有选出切题的文章。'
  };
  const labels: Record<string,string> = {running:'正在研究', empty:issue?.empty_reason ? emptyMessages[issue.empty_reason] : '这次没找到合适的材料。', paused:'已停止', failed:'研究中断', partial:'部分材料可读', ready:'本期专题'};
  if (!issue && !error) return <p>正在打开专题…</p>;
  const readableCount = issue?.sources.filter(s => s.paragraph_id).length || 0;
  const programCount=issue?.sources.filter(s=>!s.paragraph_id&&['音频','视频'].includes(s.kind)).length||0;
  const back=from==='shelf'?'#/study/reunion?issue='+encodeURIComponent(id):from==='study'?'#/study/issues?issue='+encodeURIComponent(id):'#/roam';
  const progress=issue?.translation_progress;
  const canOpen=!!issue && (issue.state!=='running' || issue.collection===true || !!progress) && issue.sources.length>0;
  const stateLabel = issue && !programCount && (issue.state === 'partial' || issue.state === 'ready') && !readableCount
    ? issue.sources.some(s => s.excerpt) ? '仅有来源预览' : '仅有原刊链接'
    : issue && labels[issue.state];
  const editQuery = issue && new URLSearchParams({q:issue.question});
  if (editQuery && issue?.origin) editQuery.set('origin',issue.origin);
  if (editQuery && issue?.previous_question) editQuery.set('previous_question',issue.previous_question);
  const subset = issue?.sources.filter(s => scope === '全部' || (scope==='文章'?!['视频','音频'].includes(s.kind):scope==='视频'||scope==='音频'?s.kind===scope:scope === '已读' ? s.visited : !s.visited)) || [];
  const articles=canOpen ? issue.sources.filter(inIssueContents) : [];
  const bound=canOpen && physicalEditions && (articles.length>0 || from==='study' || (from==='shelf' && issue.saved));
  const contents=issue && articles.length>0 ? <nav className="magazine-contents" tabIndex={-1} aria-label="本期目录">
    <div className="contents-heading">
      <h2>本期目录 <i lang="en">Contents</i></h2>
      <SaveIssue key={issue.id} issue={issue} refresh={refresh}/>
    </div>
    {articles.map((source,index)=><a key={source.url} href={sourceUrl(issue,source,from)}
      ref={selected && source.revision===selected ? selectedEntry : undefined}>
      <i>{String(index+1).padStart(2,'0')}</i>
      <span><strong>{source.title || source.publisher}</strong>
        {source.coverage==='editorial' ? '回响 · 编者影评' : source.byline ? creditText(source) : source.publisher || sourceName(source.url)}
        {source.reason && <span className="selection">{source.reason}</span>}
      </span>
      <span aria-hidden="true">→</span>
    </a>)}
  </nav> : null;
  const sources=issue && <>
    {issue.sources.length > 0 && <div className="source-filter" aria-label="选读范围">{(programCount?['全部',...(['文章','视频','音频'].filter(format=>issue.sources.some(s=>format==='文章'?!['视频','音频'].includes(s.kind):s.kind===format)))]:['全部','已读','新材料']).map(s =>
      <button key={s} aria-pressed={scope === s} onClick={() => setScope(s)}>{s}</button>)}</div>}
    {subset.map(s => <SourceCard key={s.url} source={s} issue={issue} run={run} from={from}/>)}
    {!subset.length && scope !== '全部' && <p>这个范围还没有材料。<button onClick={() => setScope('全部')}>查看全部</button></p>}
  </>;
  return <div className="magazine"><a href={back}>← {from==='shelf'?'我的书架':from==='study'?'往期专题':'漫游'}</a>
    {error && <p role="alert">{error} <button onClick={() => setReload(n => n + 1)}>重试连接</button></p>}
    {issue && <>
      {bound ? <IssueOpening issue={issue} from={from} refresh={refresh}>{contents}</IssueOpening> :
        canOpen ? <><IssueFront issue={issue}/>{contents}</> : <h1>{issue.question}</h1>}
      {canOpen && !contents && !bound && <IssueGuide issue={issue}/>}
      {issue.origin && <p>沿段追问　<a href={'#/read/' + issue.origin_revision + '/' + issue.origin +
        (issue.previous_question ? '?q=' + encodeURIComponent(issue.previous_question) : '')}>回到起点原段</a>
        {issue.previous_question && '　原问题 · ' + issue.previous_question}</p>}
      <div className="issue-progress"><span role="status">{issue.state === 'running'
        ? progress && progress.done<progress.total ? '正在翻译 · '+progress.done+' / '+progress.total+' 段'
          : issue.collection && !progress ? '正在查找并核对原刊全文'
          : issue.total_sources ? '正在编排本期目录' : issue.search_query ? '正在查找并核对原刊全文' : '正在梳理本期问题'
        : issue.sources.some(s=>s.kind==='检索节选') ? '检索节选' : stateLabel}
        {readableCount>0 && ' · '+readableCount+' 篇可读'}{programCount>0 && ' · '+programCount+' 则音视频'}</span>
        {issue.state==='empty' && <a href={'#/roam?'+editQuery}>修改问题</a>}
        {canOpen && !bound && !contents && <SaveIssue issue={issue} refresh={refresh}/>}
        {issue.state !== 'ready' && <button className="quiet" disabled={pending} onClick={() => {
          setPending(true);
          run(async () => {
            try { await api('issues/' + id + '/' + (issue.state === 'running' ? 'pause' : 'resume'), 'POST');
              setReload(n => n + 1); } finally {setPending(false);}
          });
        }}>{issue.state === 'running' ? '暂停编选' : issue.state === 'paused' ? '继续编选' : issue.state === 'partial'
          ? progress && !progress.more_sources ? '继续翻译' : '继续查找缺少的材料' : '重新查找'}</button>}</div>
      {issue.error && <p role="alert">{issue.error}</p>}
      {contents ? <details className="issue-sources" key={issue.id}>
        <summary>{programCount?'影音与出处':!bound && issue.introduction?'编者导语与出处':'引文与出处'}</summary>
        {!bound && <IssueGuide issue={issue}/>}
        {sources}
      </details> : issue.state==='running' ? null : sources}
    </>}</div>;
}
