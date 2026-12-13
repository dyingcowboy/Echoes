import React, { useRef } from 'react';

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
  mark: 'M5 3h14v18l-7-5-7 5Z', pen: 'm4 16 13-13 4 4L8 20l-5 1zM14 6l4 4M4 16l4 4',
};

export function Glyph({name}:{name:keyof typeof paths}) {
  return <svg className="glyph" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

const tabs = [['roam','漫游'],['talk','对谈'],['study','书房']] as const;
const contents = [
  ['roam','漫游','今日精选 · 专题 · 音视频'],
  ['talk','对谈','与尤利西斯接着聊'],
  ['study','书房','布置与阅读档案'],
  ['study/reunion','重逢','书架 · 摘录 · 思想 · 专题 · 影音'],
  ['study/map','文化地图','文化画像 · 知识条目'],
  ['study/settings','公开设置','个人账号与退出登录'],
];

export function Masthead({active,navigate}:{active:string;navigate:boolean}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <header className="masthead">
    {navigate ? <a className="cat-link" href="#/talk" aria-label="找尤利西斯"><img src="/ulysses.png" alt=""/></a>
      : <img className="cat-stamp" src="/ulysses.png" alt=""/>}
    <a className="brand" href="#/roam" aria-label="回响 · 漫游">回响 <i lang="en">Echoes</i></a>
    {navigate && <>
      <nav aria-label="一级导航">
        {tabs.map(([route,label]) => <a href={'#/' + route} aria-current={active === route ? 'page' : undefined}
          key={route}><Glyph name={route}/>{label}</a>)}
      </nav>
      <button type="button" className="print-menu" aria-label="目录" aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}><Glyph name="menu"/></button>
      <dialog ref={dialog} className="print-sheet" aria-label="目录" onClick={e=>{if(e.target===dialog.current)dialog.current.close();}}>
        <div>
          <header><h2>目录 <i>Contents</i></h2><button type="button" aria-label="关闭目录" onClick={()=>dialog.current?.close()}><Glyph name="close"/></button></header>
          {contents.map(([path,label,hint],i)=><a key={path} href={'#/'+path} onClick={()=>dialog.current?.close()}>
            <i>0{i+1}</i><span>{label}<small>{hint}</small></span><Glyph name="arrow"/>
          </a>)}
        </div>
      </dialog>
    </>}
  </header>;
}
