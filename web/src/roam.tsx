import React, {useEffect, useState} from 'react';
import {api, go, Issue, Library, Link, Run, sourceName} from './data';
import {PressArt, pressSources} from './pressArt';
import {SocialPreview} from './socialPreview';
import './roam.css';

export function ImportForm({url, issue, question, run}: {url: string; issue?: string; question?: string; run: Run}) {
  const [full, setFull] = useState(false), [pasted, setPasted] = useState(false);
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
            pasted ? {url, title, text} : {url, issue, question, keep_full: full});
          const params = new URLSearchParams();
          if (question) params.set('q', question);
          if (issue) params.set('issue', issue);
          go('read/' + output.revision + (params.size ? '?' + params : ''));
        } finally { setPending(false); }
      });
    }}>
      <label><input type="checkbox" checked={full} onChange={e => {setFull(e.target.checked); if (!e.target.checked) setPasted(false);}}/> 我有权保存这份正文</label>
      {full && <label><input type="checkbox" checked={pasted} onChange={e => setPasted(e.target.checked)}/> 使用我手边的原文</label>}
      {pasted && <><input aria-label="原文标题" value={title} required placeholder="原文标题" onChange={e => setTitle(e.target.value)}/>
        <textarea required aria-label="原文" placeholder="粘贴原文，空行分段" value={text} onChange={e => setText(e.target.value)}/></>}
      <button disabled={pending}>{pending ? '正在取得原刊…' : full ? '保存并阅读原文' : '打开来源预览'}</button>
    </form></section>;
}

function Today({taste, run}: {taste: string; run: Run}) {
  const [skipped, setSkipped] = useState(() => localStorage.getItem('echoes-daily-skip') === new Date().toLocaleDateString());
  const [pending, setPending] = useState(false);
  const key = taste.includes('血迷宫') ? 'b' : taste.includes('醉乡民谣') ? 'c' : 'p';
  const source = pressSources[key];
  const titles = {b: '在镜头第一次转动之前', c: '最后一支歌，开向哪里？', p: '开往诗里的公交车'};
  const reasons = {
    b: '初访时你选过《血迷宫》。从科恩兄弟和摄影师回顾第一部电影的访谈，读他们怎样拍出那个危险而荒诞的世界。',
    c: '初访时你选过《醉乡民谣》。跟着 Criterion 的这篇随笔，从片中的一支民谣重返电影。',
    p: '吉姆·贾木许在 Film Comment 谈《帕特森》。一位公交司机每天跑相同的路线，诗又从哪里来？'
  };
  function read() {
    if (pending) return;
    setPending(true);
    run(async () => {
      try {
        const out = await api<{revision: string}>('import', 'POST', {url:source.articleUrl});
        go('read/' + out.revision);
      } finally { setPending(false); }
    });
  }
  return <section className="daily-edition"><div className="edition-rule"><h1>今日推荐</h1><i lang="en">The Daily</i>
    <button className="quiet" onClick={() => {
      localStorage.setItem('echoes-daily-skip', skipped ? '' : new Date().toLocaleDateString());
      setSkipped(!skipped);
    }}>{skipped ? '恢复推荐' : '跳过'}</button></div>
    {skipped ? <p>今天先看到这里。你也可以发起漫游，或去书房翻翻。</p> :
      <div className="daily-spread"><PressArt url={source.articleUrl} open={read}/><article>
        <small>{source.publisher}　/　{key === 'c' ? '随笔' : '访谈'}</small><h2>{titles[key]}</h2>
        <p>{reasons[key]}</p><button onClick={read} disabled={pending}>{pending ? '正在打开…' : '打开选读 →'}</button>
        <a className="daily-origin" href={source.articleUrl} target="_blank" rel="noreferrer">原刊 ↗</a>
      </article></div>}</section>;
}

export function Roam({library, run, refresh}: {library: Library; run: Run; refresh: () => Promise<void>}) {
  const params = new URLSearchParams(location.hash.split('?')[1]);
  const initial = params.get('q') || '';
  const [q, setQ] = useState(initial), [url, setUrl] = useState(''), [pending, setPending] = useState(false);
  useEffect(() => { setQ(initial); setUrl(''); }, [initial]);
  const last = library.visits[0];
  return <div className="roam-page">
    <form className="roam-search" role="search" onSubmit={e => {
      e.preventDefault();
      const value = q.trim();
      if (!value || pending) return;
      if (/^https?:\/\//i.test(value)) { setUrl(value); return; }
      setPending(true);
      run(async () => {
        try {
          if (value.length > 500) throw new Error('请将问题缩短到 500 字以内。');
          const out = await api<{id: string}>('issues', 'POST', {question:value, origin:params.get('origin'),
            previous_question:params.get('previous_question') || ''});
          go('issue/' + out.id);
          await refresh();
        } finally { setPending(false); }
      });
    }}>
      <label htmlFor="roam-query">AI 搜索</label>
      <input id="roam-query" type="search" aria-label="搜索人物、作品或原刊链接" maxLength={2500} value={q}
        onChange={e => {setQ(e.target.value);setUrl('');}} placeholder="对什么感到好奇？或粘贴链接" required/>
      <button aria-label="提交问题、关键词或链接" disabled={pending}>{pending ? '…' : '→'}</button>
    </form>
    {url && <ImportForm key={url} url={url} run={run}/>}
    <SocialPreview title="去别人的书房做客" description="以后可以顺着一部共同喜欢的作品，去逛主人开放的书房，翻翻对方特意陈列的书影音。"/>
    {last && <a className="read-again" href={'#/read/' + last.revision + '/' + last.id}><small>接着读</small>
      <b>{last.title}</b><span>第 {last.ordinal + 1} 段 →</span></a>}
    <Today taste={library.profile?.taste || ''} run={run}/>
    {library.issues.length > 0 && <section className="past-issues"><h2>编过的专题</h2>{library.issues.map(s =>
      <a key={s.id} href={'#/issue/' + s.id}>{s.question} <span>翻阅 →</span></a>)}</section>}
  </div>;
}

function SourceCard({source: s, issue, run}: {source: Link; issue: Issue; run: Run}) {
  const [importing, setImporting] = useState(false);
  const href = s.revision && s.paragraph_id ? '#/read/' + s.revision + '/' + s.paragraph_id + '?' +
    new URLSearchParams({q:issue.question, issue:issue.id}) : '';
  return <article className="source-card">
    <small>{[s.kind, s.publisher || sourceName(s.url), s.byline && '原刊署名 · ' + s.byline, s.source_date && '来源日期 · ' + s.source_date].filter(Boolean).join('　/　')}</small>
    <h2>{s.title}</h2><PressArt url={s.url} imageUrl={s.image_url} caption={s.image_caption} readHref={href}/>
    {href ? <a className="source-quote" href={href}><small>原刊短摘 · 打开原段 ↗</small><blockquote>{s.quote}</blockquote></a> :
      <div className="source-preview"><small>{s.excerpt ? '搜索预览 · 原刊正文暂不可得' : '仅原刊链接'}</small>{s.excerpt && <p>{s.excerpt}</p>}</div>}
    {s.reason && <p className="editor-note"><b>入选理由</b>　{s.reason}</p>}
    <div className="source-actions">{href && <a href={href}>打开选读 →</a>}
      <a href={s.url} rel="noreferrer" target="_blank">原刊 ↗</a>
      <button className="quiet" onClick={() => setImporting(!importing)} aria-expanded={importing}>导入原刊</button></div>
    {importing && <ImportForm url={s.url} issue={issue.id} question={issue.question} run={run}/>}
  </article>;
}

export function Magazine({id, run}: {id: string; run: Run}) {
  const [issue, setIssue] = useState<Issue|null>(null), [error, setError] = useState(''), [reload, setReload] = useState(0);
  const [pending, setPending] = useState(false), [scope, setScope] = useState('全部');
  useEffect(() => {setIssue(null);setScope('全部');}, [id]);
  useEffect(() => {
    let live = true, timer = 0;
    async function poll() {
      try {
        const value = await api<Issue>('issues/' + id);
        if (!live) return;
        setError(''); setIssue(value);
        if (value.state === 'running') timer = window.setTimeout(poll, 400);
      } catch (e) { if (live) setError((e as Error).message); }
    }
    void poll(); return () => {live = false;clearTimeout(timer);};
  }, [id, reload]);
  const labels: Record<string,string> = {running:'正在研究', empty:'未找到可核查的来源', paused:'已停止', failed:'研究中断', partial:'部分材料可读', ready:'本期专题'};
  if (!issue && !error) return <p>正在打开专题…</p>;
  const readableCount = issue?.sources.filter(s => s.paragraph_id).length || 0;
  const stateLabel = issue && (issue.state === 'partial' || issue.state === 'ready') && !readableCount
    ? issue.sources.some(s => s.excerpt) ? '仅有来源预览' : '仅有原刊链接'
    : issue && labels[issue.state];
  const subset = issue?.sources.filter(s => scope === '全部' || (scope === '已读' ? s.visited : !s.visited)) || [];
  return <div className="magazine"><a href="#/roam">← 漫游</a>
    {error && <p role="alert">{error} <button onClick={() => setReload(n => n + 1)}>重试连接</button></p>}
    {issue && <><p className="eyeline">回响专题　/　{stateLabel}</p>
      <h1>{issue.title || issue.question}</h1>
      {issue.title && <p className="issue-question">本期的问题 · {issue.question}</p>}
      {issue.origin && <p>沿段追问　<a href={'#/read/' + issue.origin_revision + '/' + issue.origin +
        (issue.previous_question ? '?q=' + encodeURIComponent(issue.previous_question) : '')}>回到起点原段</a>
        {issue.previous_question && '　原问题 · ' + issue.previous_question}</p>}
      {issue.introduction && <p className="intro"><small>编者导语</small>{issue.introduction}</p>}
      <div className="issue-progress"><span role="status">{issue.state === 'running'
        ? issue.total_sources ? '正在核对原刊' : issue.search_query ? '正在查找与编排材料' : '正在整理检索词'
        : stateLabel}　·　{readableCount} 篇可读</span>
        {issue.state !== 'ready' && <button className="quiet" disabled={pending} onClick={() => {
          setPending(true);
          run(async () => {
            try { await api('issues/' + id + '/' + (issue.state === 'running' ? 'pause' : 'resume'), 'POST');
              setReload(n => n + 1); } finally {setPending(false);}
          });
        }}>{issue.state === 'running' ? '停止研究' : issue.state === 'paused' ? '继续研究' : issue.state === 'partial' ? '继续查找缺少的材料' : '重试这一步'}</button>}</div>
      {issue.error && <p role="alert">{issue.error}</p>}
      {issue.sources.length > 0 && <div className="source-filter" aria-label="选读范围">{['全部','已读','新材料'].map(s =>
        <button key={s} aria-pressed={scope === s} onClick={() => setScope(s)}>{s}</button>)}</div>}
      {subset.map(s => <SourceCard key={s.url} source={s} issue={issue} run={run}/>)}
      {!subset.length && scope !== '全部' && <p>这个范围还没有材料。<button onClick={() => setScope('全部')}>查看全部</button></p>}
    </>}</div>;
}
