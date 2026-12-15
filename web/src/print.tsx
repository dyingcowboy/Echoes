import React from 'react';

const paths = {
  wave: 'M2 10v4m4-8v12m4-15v18m4-14v10m4-12v14m4-9v4',
  play: 'M7 4v16l13-8Z',
  next: 'm9 5 7 7-7 7',
  roam: 'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM7 17l3.3-6.7L17 7l-3.3 6.7Z M10.5 10.5l3 3',
  talk: 'M16 10.5c0 3.7-3.2 6.5-7.2 6.5l-2-.2L3 18.5l1-3a6.5 6.5 0 0 1-2.5-5C1.5 6.7 4.8 4 8.8 4S16 6.7 16 10.5ZM10 17.2a8 8 0 0 0 7.8 2.2l3.6 1.6-1.2-3c4-3.5 2.2-10-4.4-10.8',
  study: 'M2 4h4v16H2ZM7 3h4v17H7Zm5 3 4-1 5 14-4 1zM1 21h22M2 8h4m1 9h4m3-7 3.5-1',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16.2 16.2l5 5',
  arrow: 'M2 12h19m-6-6 6 6-6 6',
  back: 'm15 5-7 7 7 7', menu:'M2 8h20M2 16h20', close:'M5 5l14 14M5 19 19 5',
  settings:'M10 2h4l.6 2.6 2 .9 2.4-1.3 2.8 3-1.4 2.3.7 2L23 12v2l-2.4.8-.9 2 1 2-2.8 2.4-2.1-1.2-1.4.5L14 23h-4l-.5-2.5-1.8-.8-2.2 1.1-2.6-2.9 1.2-2.1-.8-2L1 13v-2l2.4-.8.8-2-1.1-2.1 2.8-2.7 2.3 1.3 1.3-.5L10 2ZM15.6 12a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 1 1 7.2 0Z',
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

export function Masthead({active,navigate,visiting,endGuest}:{endGuest?:()=>void;active:string;navigate:boolean;visiting?:boolean}) {
  return <header className="masthead">
    {navigate ? <a className="cat-link" href="#/talk" aria-label="找尤利西斯"><img src="/ulysses.png" alt=""/></a>
      : <img className="cat-stamp" src="/ulysses.png" alt=""/>}
    <a className="brand" href="#/roam" aria-label="回响 · 漫游">回响 <i lang="en">Echoes</i></a>
    {endGuest && <button type="button" className="guest-leave" onClick={endGuest}>退出体验</button>}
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
