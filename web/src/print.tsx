import React from 'react';

const paths = {
  wave: 'M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4',
  play: 'M7 4v16l13-8Z',
  next: 'm9 5 7 7-7 7',
  roam: 'm1 5 7-3 8 3 7-3v17l-7 3-8-3-7 3zM8 2v17M16 5v17',
  talk: 'M16 10.5c0 3.7-3.2 6.5-7.2 6.5l-2-.2L3 18.5l1-3a6.5 6.5 0 0 1-2.5-5C1.5 6.7 4.8 4 8.8 4S16 6.7 16 10.5ZM10 17.2a8 8 0 0 0 7.8 2.2l3.6 1.6-1.2-3c4-3.5 2.2-10-4.4-10.8',
  study: 'M1 8 15 2l8 3-14 6zM1 8v3l8 3 14-6V5M4 12l-3 1.5V16l8 3 14-6v-2.5l-3-1M4 17l-3 1.5 8 3 14-6-3-1',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16.2 16.2l5 5',
  arrow: 'M2 12h19m-6-6 6 6-6 6',
  back: 'm15 5-7 7 7 7', menu:'M2 8h20M2 16h20', close:'M5 5l14 14M5 19 19 5',
  settings:'M10 2h4l.6 2.6 2 .9 2.4-1.3 2.8 3-1.4 2.3.7 2L23 12v2l-2.4.8-.9 2 1 2-2.8 2.4-2.1-1.2-1.4.5L14 23h-4l-.5-2.5-1.8-.8-2.2 1.1-2.6-2.9 1.2-2.1-.8-2L1 13v-2l2.4-.8.8-2-1.1-2.1 2.8-2.7 2.3 1.3 1.3-.5L10 2ZM15.6 12a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 1 1 7.2 0Z',
  return: 'M9 6 3 12l6 6m-6-6h11q7 0 7 6',
  quill: 'M2 22 18 6M5 19C6 11 8 6 23 2l-4 7-3 1 1 1c-3 4-7 6-12 8Z',
  mark: 'M5 3h14v18l-7-5-7 5Z', pen: 'm4 16 13-13 4 4L8 20l-5 1zM14 6l4 4M4 16l4 4',
};

export function Glyph({name}:{name:keyof typeof paths}) {
  return <svg className="glyph" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

const tabs = [['roam','漫游'],['talk','对谈'],['study','书房']] as const;

function VisitRoom() {
  const [notice, setNotice] = React.useState(false);
  React.useEffect(()=>{
    if(!notice)return;
    const timer=window.setTimeout(()=>setNotice(false),2400);
    return ()=>window.clearTimeout(timer);
  },[notice]);
  return <div className="visit-room">
    <button type="button" aria-label="逛逛别人的书房" onClick={()=>setNotice(true)}>
      逛逛<span>别人的书房</span>
    </button>
    <span role="status">{notice?'敬请期待':''}</span>
  </div>;
}

export function Masthead({active,navigate,visiting,endGuest,replaying}:{endGuest?:()=>void;replaying?:boolean;active:string;navigate:boolean;visiting?:boolean}) {
  return <header className="masthead">
    {navigate ? <a className="cat-link" href="#/talk" aria-label="找尤利西斯">{visiting ? <span className="cat-print"/> : <img src="/ulysses.png" alt=""/>}</a>
      : <img className="cat-stamp" src="/ulysses.png" alt=""/>}
    <a className="brand" href="#/roam" aria-label="回响 · 漫游">回响 <i lang="en">Echoes</i></a>
    {replaying ? <a className="guest-leave" href="#/guest">退出问卷</a> : endGuest && <button type="button" className="guest-leave" onClick={endGuest}>退出体验</button>}
    {navigate && <>
      <nav aria-label="一级导航">
        {tabs.map(([route,label]) => <a href={'#/' + route} aria-current={active === route ? 'page' : undefined}
          key={route}><Glyph name={route}/>{label}</a>)}
      </nav>
      {visiting && <VisitRoom/>}
      <a href="#/study/settings" className="settings-link" aria-label="设置" title="设置"><Glyph name="settings"/></a>
    </>}
  </header>;
}
