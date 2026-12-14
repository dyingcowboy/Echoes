import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, type Issue, type Library, type Run } from './data';
import { OpenIssue } from './issueShelf';
import { captureFolio } from './folio';
import { Magazine, Roam } from './roam';
import { MediaDesk } from './media';
import { Reader } from './reader';

import { Study } from './study';
import { Talk } from './talk';
import { Invitations, Login } from './login';
import { Portrait } from './portrait';
import { Masthead } from './print';
import { cloudAI, cloudTest, invitedPreview, isPreview, unavailable } from './preview';
import { CloudSearch } from './cloudAI';
import './edition.css';

function App() {
  const [hash, setHash] = useState(location.hash);
  const [library, setLibrary] = useState<Library | null>(null);
  const [error, setError] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  const catalog = useRef<Issue|null>(null);
  const latest = useRef(0);
  const tab = useRef<BroadcastChannel | null>(null);
  const hasSession = useRef(false);

  async function refresh() {
    const request = ++latest.current;
    const result = await api<Library>('library');
    if (request === latest.current) { hasSession.current = true; setLibrary(result); setSignedOut(false); }
  }
  const run: Run = action => {
    setError('');
    void action().catch(reason => setError(reason instanceof Error ? reason.message : '请求失败，请重试。'));
  };
  useEffect(() => {
    const navigate = () => { captureFolio(); setHash(location.hash); setError(''); };
    window.addEventListener('hashchange', navigate);
    if (invitedPreview && 'BroadcastChannel' in window) {
      tab.current = new BroadcastChannel('echoes-session');
      tab.current.onmessage = () => { location.replace('/#/roam'); location.reload(); };
    }
    const signOut = () => {
      if (invitedPreview && hasSession.current) {
        tab.current?.postMessage('logout');
        location.hash = '#/roam';
      }
      catalog.current = null;
      hasSession.current = false; latest.current++; setSignedOut(true); setLibrary(null); setError('');
    };
    window.addEventListener('echoes-sign-out', signOut);
    run(refresh);
    return () => {
      tab.current?.close();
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
    if(!['issue','read','media'].includes(page))catalog.current=null;
    window.scrollTo(0, 0);
    const titles: Record<string, string> = {roam:'漫游', issue:'漫游专题', media:'音视频', read:'阅读', study:'书房', talk:'对谈', portrait:'文化画像'};
    document.title = (signedOut ? '登录' : firstVisit ? '初次见面' : titles[page] || '漫游') + ' · 回响 Echoes';
  }, [page, id, anchor, firstVisit, signedOut]);

  function content() {
    if (signedOut) return <Login onLogin={async () => {
      tab.current?.postMessage('login'); setError(''); await refresh();
    }} />;
    if (!library) return error ? <button onClick={() => run(refresh)}>重新连接</button> : <p>正在打开回响…</p>;
    if (invitedPreview && survey) return <Portrait firstVisit={firstVisit} {...props} />;
    if (cloudTest && page === 'roam') {
      const sample = library.visits.find(v=>v.url==='https://example.org/echoes/phase2') || (!invitedPreview && library.visits[0]);
      return <section className="roam-page">
        {invitedPreview ? <>
          <CloudSearch {...props}/>
          <p><a href="#/study/reunion">我的藏刊 →</a></p>
        </> : <h1>{sample && sample.title || '测试书房'}</h1>}
        {cloudAI && <p><a href="#/talk">与尤利西斯对谈 →</a></p>}
        {sample && <a className="open-pick" href={'#/read/' + sample.revision}>阅读样文，摘录或写手记 →</a>}
        <p><a href="#/study/thoughts">我的手记</a>　<a href="#/study/marks">我的摘录</a>　<a href="#/study/media">影音收藏</a></p>
        {invitedPreview && <p><a href="#/welcome">开始初访问卷</a>　<a href="#/portrait">我的文化画像</a></p>}
        <a href="#/study/settings">账号与退出</a>
        {invitedPreview && 'can_invite' in library && library.can_invite === true && <Invitations/>}
        {cloudAI && !invitedPreview && <CloudSearch {...props}/>}
      </section>;
    }
    if (cloudTest && !['study','read','media'].includes(page) && !(cloudAI && page==='talk') && !(invitedPreview && page==='issue')) {
      return <p>本次测试仅开放阅读和书房记录。 <a href="#/roam">返回样文</a></p>;
    }
    if (isPreview && (survey || !['roam','read','study','talk'].includes(page))) {
      return <p>{unavailable} <a href="#/roam">返回漫游</a></p>;
    }
    if (survey) return <Portrait firstVisit={firstVisit} {...props} />;
    switch (page) {
      case 'roam': return <Roam key={hash} library={library} {...props} />;
      case 'issue': return <Magazine key={hash} id={id} {...props} />;
      case 'media': return <MediaDesk key={hash} id={id} params={params} library={library} {...props}/>;
      case 'read': return <Reader key={hash} revision={id} anchor={anchor} archive={library}
        question={params.get('q') || ''} issue={params.get('issue') || ''} {...props} />;
      case 'study': return <Study key={id + '/' + anchor} library={library} section={id} record={anchor} params={params} {...props} />;
      case 'talk': return <Talk key={params.get('thought') || ''} library={library} anchor={id} params={params} {...props} />;
      default: return <p>找不到这个页面。<a href="#/roam">返回漫游</a></p>;
    }
  }
  const active = page==='media' && id ? 'study' : ['media','read','issue'].includes(page) ? 'roam' : page === 'portrait' ? 'study' : page;
  const reader = Boolean(library && !survey && page==='read');
  const navigation = Boolean(library && !firstVisit && !reader);
  return <div className={navigation ? 'journal with-tabs' : 'journal'}>
    {!reader && <Masthead active={active} navigate={navigation}/>}
    {cloudTest && <p style={{textAlign:'center',fontSize:13,color:'#805332'}}>云端测试书房 · {cloudAI
      ? (invitedPreview ? '初访回答、' : '') + '对谈、相关记忆、翻译和检索会发给 DeepSeek 计费。请只用测试资料。'
      : '请只用测试资料，手记和收藏会保存'}</p>}
    {isPreview && !reader && <p style={{textAlign:'center',fontSize:13,color:'#805332'}}>回响试读版 · 仅供浏览，未连接私人书房与 AI 服务</p>}
    <main className={survey ? 'page survey-page' : 'page'}>{error && !signedOut && <p role="alert">{error}</p>}<OpenIssue.Provider value={catalog}>{content()}</OpenIssue.Provider></main>
  </div>;
}

createRoot(document.getElementById('root')!).render(<App />);
