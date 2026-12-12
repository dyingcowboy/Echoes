import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, type Library, type Run } from './data';
import { Magazine, Roam } from './roam';
import { Reader } from './reader';

import { Study } from './study';
import { Talk } from './talk';
import { Login } from './login';
import { Portrait } from './portrait';

function App() {
  const [hash, setHash] = useState(location.hash);
  const [library, setLibrary] = useState<Library | null>(null);
  const [error, setError] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  const latest = useRef(0);

  async function refresh() {
    const request = ++latest.current;
    const result = await api<Library>('library');
    if (request === latest.current) { setLibrary(result); setSignedOut(false); }
  }
  const run: Run = action => {
    setError('');
    void action().catch(reason => setError(reason instanceof Error ? reason.message : '请求失败，请重试。'));
  };
  useEffect(() => {
    const navigate = () => { setHash(location.hash); setError(''); };
    window.addEventListener('hashchange', navigate);
    const signOut = () => { latest.current++; setSignedOut(true); setLibrary(null); setError(''); };
    window.addEventListener('echoes-sign-out', signOut);
    run(refresh);
    return () => {
      window.removeEventListener('hashchange', navigate);
      window.removeEventListener('echoes-sign-out', signOut);
    };
  }, []);

  const [path, query] = hash.slice(1).split(/\?(.*)/s, 2);
  const [page = 'roam', id = '', anchor = ''] = path.split('/').filter(Boolean);
  const firstVisit = Boolean(library) && (page === 'welcome' || !library?.profile?.onboarding_complete);
  const survey = firstVisit || page === 'portrait';
  const params = new URLSearchParams(query);
  const props = { refresh, run };

  useEffect(() => {
    window.scrollTo(0, 0);
    const titles: Record<string, string> = {roam:'漫游', issue:'漫游专题', read:'阅读', study:'书房', talk:'对谈', portrait:'文化画像'};
    document.title = (signedOut ? '登录' : firstVisit ? '初次见面' : titles[page] || '漫游') + ' · 回响 Echoes';
  }, [page, id, anchor, firstVisit, signedOut]);

  function content() {
    if (signedOut) return <Login onLogin={async () => { setError(''); await refresh(); }} />;
    if (!library) return error ? <button onClick={() => run(refresh)}>重新连接</button> : <p>正在打开回响…</p>;
    if (survey) return <Portrait firstVisit={firstVisit} {...props} />;
    switch (page) {
      case 'roam': return <Roam key={hash} library={library} {...props} />;
      case 'issue': return <Magazine id={id} run={run} />;
      case 'read': return <Reader key={id + '/' + anchor} revision={id} anchor={anchor}
        question={params.get('q') || ''} issue={params.get('issue') || ''} {...props} />;
      case 'study': return <Study key={id + '/' + anchor} library={library} section={id} record={anchor} params={params} {...props} />;
      case 'talk': return <Talk key={hash} library={library} anchor={id} params={params} {...props} />;
      default: return <p>找不到这个页面。<a href="#/roam">返回漫游</a></p>;
    }
  }
  const active = ['read','issue'].includes(page) ? 'roam' : page === 'portrait' ? 'study' : page;
  return <>
    <header className="masthead"><a className="brand" href="#/roam" aria-label="回响 · 漫游">
      <img src="/ulysses.png" alt="" />回响 <i lang="en">Echoes</i></a>
      {library && !firstVisit && <nav aria-label="一级导航">
        {([['roam','漫游'],['talk','对谈'],['study','书房']]).map(([route,label]) =>
          <a href={'#/' + route} aria-current={active === route ? 'page' : undefined} key={route}>{label}</a>)}
      </nav>}
      {library && !firstVisit && page === 'study' && <button className="logout" onClick={() => run(async () => {
        await api('session', 'DELETE');
        window.dispatchEvent(new Event('echoes-sign-out'));
      })}>退出登录</button>}
    </header>
    <main className={survey ? 'page survey-page' : 'page'}>{error && !signedOut && <p role="alert">{error}</p>}{content()}</main>
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
