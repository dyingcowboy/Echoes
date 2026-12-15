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
import { Login, leaveGuest } from './login';
import { Portrait } from './portrait';
import { Masthead } from './print';
import { isPreview, unavailable } from './preview';
import './edition.css';

function App() {
  const [hash, setHash] = useState(location.hash);
  const [library, setLibrary] = useState<Library | null>(null);
  const [error, setError] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  const [registration, setRegistration] = useState(false);
  const [guestEntry, setGuestEntry] = useState(false);
  const catalog = useRef<Issue|null>(null);
  const readingSpot = useRef<{path:string;top:number}|null>(null);
  const latest = useRef(0);
  const tab = useRef<BroadcastChannel | null>(null);
  const hasSession = useRef(false);

  async function refresh() {
    const request = ++latest.current;
    const result = await api<Library>('library');
    if (result.guest_expires_at) result.is_guest = true;
    if (request === latest.current) { hasSession.current = true; setRegistration(result.capabilities?.registration === true); setGuestEntry(result.capabilities?.guest === true); setLibrary(result); setSignedOut(false); }
  }
  const run: Run = action => {
    setError('');
    void action().catch(reason => setError(reason instanceof Error ? reason.message : '请求失败，请重试。'));
  };
  useEffect(() => {
    const navigate = () => {
      captureFolio(); setHash(location.hash); setError('');
      if (hasSession.current && /^#\/roam(?:\?|$)/.test(location.hash)) run(refresh);
    };
    window.addEventListener('hashchange', navigate);
    if ('BroadcastChannel' in window) {
      tab.current = new BroadcastChannel('echoes-session');
      tab.current.onmessage = () => {
        if (location.hash !== '#/guest') location.replace('/#/roam');
        location.reload();
      };
    }
    const signOut = (event: Event) => {
      if (event instanceof CustomEvent && typeof event.detail?.registration === 'boolean')
        setRegistration(event.detail.registration);
      if (event instanceof CustomEvent && typeof event.detail?.guest === 'boolean')
        setGuestEntry(event.detail.guest);
      if (hasSession.current) {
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
  const guestLanding = page === 'guest' && guestEntry;
  const firstVisit = Boolean(library) && !guestLanding && (page === 'welcome' || !library?.profile?.onboarding_complete);
  const survey = firstVisit || (Boolean(library) && page === 'portrait');
  const params = new URLSearchParams(query);
  const props = { refresh, run };

  useEffect(() => {
    if(!['issue','read','media'].includes(page))catalog.current=null;
    if(!['read','talk'].includes(page)||signedOut)readingSpot.current=null;
    window.scrollTo(0, 0);
    const titles: Record<string, string> = {roam:'漫游', issue:'漫游专题', media:'音视频', read:'阅读', study:id==='settings'?'设置':id==='reunion'?'书架':'书房', talk:'对谈', portrait:'文艺人格'};
    if (!signedOut) document.title = (firstVisit ? '初次见面' : page==='guest' ? '游客尝鲜' : titles[page] || '漫游') + ' · 回响 Echoes';
  }, [page, id, anchor, firstVisit, signedOut]);

  function content() {
    if (signedOut || guestLanding || (page==='guest' && !library)) return <Login registration={registration} guest={guestEntry}
      completed={!!library?.profile?.onboarding_complete} connecting={!signedOut && !library} failed={!!error}
      active={library ? library.is_guest ? 'guest' : 'reader' : undefined} onLogin={async () => {
      tab.current?.postMessage('login'); setError(''); await refresh();
      if (page==='guest') location.hash = '#/roam';
    }} />;
    if (!library) return error ? <button onClick={() => run(refresh)}>重新连接</button> : <p>正在打开回响…</p>;
    if (isPreview && (survey || !['roam','read','study','talk'].includes(page))) {
      return <p>{unavailable} <a href="#/roam">返回漫游</a></p>;
    }
    if (survey) return <Portrait firstVisit={firstVisit} {...props} />;
    switch (page) {
      case 'roam': return <Roam key={hash} library={library} {...props} />;
      case 'issue': return <Magazine key={hash} id={id} {...props} />;
      case 'media': return <MediaDesk key={hash} id={id} params={params} library={library} {...props}/>;
      case 'read': return <Reader key={hash} revision={id} anchor={anchor} archive={library} readingSpot={readingSpot}
        question={params.get('q') || ''} issue={params.get('issue') || ''} {...props} />;
      case 'study': return <Study key={id + '/' + anchor} library={library} section={id} record={anchor} params={params} {...props} />;
      case 'talk': return <Talk key={params.get('thought') || ''} library={library} anchor={id} params={params} {...props} />;
      default: return <p>找不到这个页面。<a href="#/roam">返回漫游</a></p>;
    }
  }
  const inStudy = page==='portrait' || (page==='media' && id) ||
    (page==='issue' && ['shelf','study'].includes(params.get('from')||''));
  const active = inStudy ? 'study' : ['media','read','issue'].includes(page) ? 'roam' : page;
  const reader = Boolean(library && !survey && page==='read');
  const navigation = Boolean(library && !guestLanding && !firstVisit && !reader);
  return <div className={navigation ? 'journal with-tabs' : 'journal'}>
    {!reader && <Masthead active={active} navigate={navigation}
      replaying={firstVisit && library?.is_guest && library.profile?.onboarding_complete}
      endGuest={firstVisit && library?.is_guest ? ()=>run(leaveGuest) : undefined} visiting={!isPreview && page==='roam'}/>}
    {isPreview && !reader && <p style={{textAlign:'center',fontSize:13,color:'#805332'}}>回响试读版 · 仅供浏览，未连接私人书房与 AI 服务</p>}
    <main className={survey ? 'page survey-page' : 'page'}>{error && !signedOut && (library || page!=='guest') && <p role="alert">{error}</p>}<OpenIssue.Provider value={catalog}>{content()}</OpenIssue.Provider></main>
  </div>;
}

createRoot(document.getElementById('root')!).render(<App />);
