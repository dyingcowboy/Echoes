import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, type Library, type Run, type Turn } from './data';
import { Magazine, Roam } from './roam';
import { Reader } from './reader';

function Study({ library }: { library: Library }) {
  const marks = library.visits.filter(visit => visit.marked);
  return <>
    <h1>书房</h1>
    <h2>我的摘录</h2>
    {marks.length === 0 && <p>阅读时点「摘录这段」，就能在这里回到原句。</p>}
    {marks.map(mark => <article key={mark.id}>
      <blockquote>{mark.original}</blockquote>
      <a href={`#/read/${mark.revision}/${mark.id}`}>{mark.title} · 回到第 {mark.ordinal + 1} 段</a>
    </article>)}
  </>;
}

function Talk({ anchor, run }: { anchor: string; run: Run }) {
  const [question, setQuestion] = useState('');
  const [turn, setTurn] = useState<Turn | null>(null);
  const [pending, setPending] = useState(false);
  return <>
    <h1>与尤利西斯对谈</h1>
    {anchor && <p>这次对谈将带上刚读的原段。</p>}
    <form onSubmit={event => {
      event.preventDefault();
      if (pending || !question.trim()) return;
      setPending(true);
      run(async () => {
        try {
          setTurn(await api<Turn>('dialogue', 'POST', { question, anchor: anchor || null }));
          setQuestion('');
        } finally { setPending(false); }
      });
    }}>
      <textarea aria-label="想聊些什么" value={question} required maxLength={500} onChange={event => setQuestion(event.target.value)} />
      <button disabled={pending}>{pending ? '等待回应…' : '发送'}</button>
    </form>
    {turn && <article><h2>{turn.question}</h2><p>{turn.answer}</p>
      {turn.paragraphs.map(p => <p key={p.id}><a href={`#/read/${p.revision}/${p.id}`}>{p.title} · 回到原段</a></p>)}
    </article>}
  </>;
}

function App() {
  const [hash, setHash] = useState(location.hash);
  const [library, setLibrary] = useState<Library | null>(null);
  const [error, setError] = useState('');
  const latest = useRef(0);

  async function refresh() {
    const request = ++latest.current;
    const result = await api<Library>('library');
    if (request === latest.current) setLibrary(result);
  }
  const run: Run = action => {
    setError('');
    void action().catch(reason => setError(reason instanceof Error ? reason.message : '请求失败，请重试。'));
  };
  useEffect(() => {
    const navigate = () => { setHash(location.hash); setError(''); };
    window.addEventListener('hashchange', navigate);
    run(refresh);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  const [path, query] = hash.slice(1).split(/\?(.*)/s, 2);
  const [page = 'roam', id = '', anchor = ''] = path.split('/').filter(Boolean);
  function content() {
    if (!library) return error ? <button onClick={() => run(refresh)}>重新连接</button> : <p>正在打开回响…</p>;
    switch (page) {
      case 'roam': return <Roam library={library} refresh={refresh} run={run} />;
      case 'issue': return <Magazine id={id} run={run} />;
      case 'read': return <Reader key={id + "/" + anchor} revision={id} anchor={anchor} question={new URLSearchParams(query).get('q') || ''} run={run} refresh={refresh} />;
      case 'study': return <Study library={library} />;
      case 'talk': return <Talk key={id} anchor={id} run={run} />;
      default: return <p>找不到这个页面。<a href="#/roam">返回漫游</a></p>;
    }
  }
  return <>
    <header><strong>回响 Echoes</strong><nav aria-label="主导航">
      <a href="#/roam">漫游</a><a href="#/talk">对谈</a><a href="#/study">书房</a>
    </nav></header>
    <main>{error && <p role="alert">{error}</p>}{content()}</main>
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
