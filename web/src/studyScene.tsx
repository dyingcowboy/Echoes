import React,{useEffect,useRef,useState} from 'react';
import {api,type Library,type RoomDecor,type Run} from './data';
import {physicalEditions} from './preview';
import './scene.css';

const lights={sun:'午后',rain:'雨窗',dusk:'暮色'};
const prints={none:'不摆',cat:'灯下的猫',window:'窗边小景'};
const printImages={cat:'/reading-vignette.jpg',window:'/study.jpg'};
const asides=[
  '这一页，借我趴一会儿。','有人在书里夹了一阵风。','看，窗外那朵云像条鱼。',
  '你读出声，我装睡。','书签归你，流苏归我。','刚才有个逗号跑到桌下了。',
  '窗边这个位子，分你一半。','翻慢一点，我也在读。','今天想听个没有结尾的故事。'
];
const quietKey='echoes.room.quiet';
function savedQuiet(){
  try{return localStorage.getItem(quietKey)==='1';}catch{return false;}
}
function CatAside(){
  const [line,setLine]=useState('');
  useEffect(()=>{
    let next=Math.floor(Math.random()*asides.length);
    function speak(){
      setLine(asides[next]);
      next=(next+1)%asides.length;
      timer=window.setTimeout(()=>{
        setLine('');
        timer=window.setTimeout(speak,30000+Math.random()*18000);
      },6000);
    }
    let timer=window.setTimeout(speak,4500);
    return ()=>window.clearTimeout(timer);
  },[]);
  return line?<span className="cat-aside">{line}</span>:null;
}
const destinations=[
  {key:'shelf',label:'书架',href:'#/study/reunion'},
  {key:'desk',label:'思想',href:'#/study/thoughts'},
  {key:'cat',label:'尤利西斯',href:'#/talk?from=study'}
];
function fromProfile(profile:Library['profile']):RoomDecor{
  return {light:profile?.room_light || 'sun',print:profile?.room_print || 'none',spot:profile?.print_spot || 'desk'};
}

export function StudyScene({library,run,refresh,arrange,collection}:{library:Library;run:Run;refresh:()=>Promise<void>;
  arrange:boolean;collection:React.ReactNode}){
  const [arranging,setArranging]=useState(arrange);
  const [draft,setDraft]=useState<RoomDecor>(()=>fromProfile(library.profile));
  const [busy,setBusy]=useState(false),[labels,setLabels]=useState(false);
  const [quiet,setQuiet]=useState(savedQuiet),[still,setStill]=useState(document.hidden);
  const [saveError,setSaveError]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);
  const decor=arranging?draft:fromProfile(library.profile);
  useEffect(()=>{
    const motion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    function sync(){setStill(document.hidden || !!motion?.matches);}
    sync();
    document.addEventListener('visibilitychange',sync);
    motion?.addEventListener('change',sync);
    return ()=>{
      document.removeEventListener('visibilitychange',sync);
      motion?.removeEventListener('change',sync);
    };
  },[]);
  function toggleQuiet(){
    setQuiet(!quiet);
    try{localStorage.setItem(quietKey,quiet?'0':'1');}catch{/* 本次停留仍可暂停。 */}
  }
  useEffect(()=>{
    if(arranging)dialog.current?.showModal();
    else if(dialog.current?.open)dialog.current.close();
  },[arranging]);
  function close(){setArranging(false);}
  function save(){
    setBusy(true);setSaveError('');run(async()=>{try{
      await api('room/decor','PUT',draft);await refresh();close();
    }catch(error){setSaveError(error instanceof Error?error.message:'布置没能保存，请再试一次。');
    }finally{setBusy(false);}});
  }
  const paused=still || quiet || arranging;
  const action=quiet?'恢复书房动效和猫咪说话':'暂停书房动效和猫咪说话';
  return <div className={'room-stage light-'+decor.light} aria-label="我的书房" data-paused={paused}>
    <div className="room-world">
      <picture><source media="(orientation:portrait)" srcSet="/study-portrait.webp"/>
        <img className="room-background" src="/study.jpg" alt="窗边的木书房，左手是书架，尤利西斯守在书桌旁。"/></picture>
      <div className="cat-blink" aria-hidden="true"/>
      <div className="room-light" aria-hidden="true"/><div className="window-air" aria-hidden="true"/>
      <svg className="tea-steam" viewBox="0 0 50 90" aria-hidden="true">
        <path d="M18 90C35 64 -6 53 20 26T11 0"/><path d="M30 90C48 58 16 58 35 29Q46 13 38 0"/>
      </svg>
      {!paused && !labels && <CatAside/>}
      {decor.print!=='none' && <div className={'framed-print placed-'+decor.spot} aria-hidden="true"><img src={printImages[decor.print]} alt=""/></div>}
      {destinations.map(d=><a key={d.key} className={'furniture target-'+d.key+(labels || d.key==='shelf'?' show-label':'')} href={d.href}
        aria-label={{shelf:'打开书架',desk:'到书桌看思想',cat:'与尤利西斯开启对谈'}[d.key]}><i aria-hidden="true"/><span>{d.label}</span></a>)}
      {library.placements.map(p=><a key={p.spot} className={'placed-page page-'+p.spot}
        aria-label={'打开'+(p.spot==='shelf'?'书架':'书桌')+'上的藏品'} title={p.original}
        href={'#/read/'+p.revision+'/'+p.paragraph_id+'?from=study'}><i aria-hidden="true">❧</i></a>)}
    </div>
    <div className="room-toolbar"><a href="#/study/reunion">重逢</a>
      <button onClick={()=>{setSaveError('');setDraft(fromProfile(library.profile));setArranging(true);}}>布置</button>
      {physicalEditions && <a href="#/portrait">文艺人格</a>}</div>
    <div className="room-sign"><h1>我的书房</h1>
      <button className="room-quiet" aria-label={action} title={action} onClick={toggleQuiet}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d={quiet?'M3 1L14 8 3 15Z':'M3 2H6V14H3ZM10 2H13V14H10Z'}/>
        </svg>
      </button>
      <button aria-pressed={labels} onClick={()=>setLabels(!labels)}>{labels?'收起标记':'看入口'}</button></div>
    <dialog ref={dialog} className="room-panel" aria-label="布置书房" onCancel={e=>{if(busy)e.preventDefault();}}
      onClose={close} onClick={e=>{if(e.target===dialog.current && !busy){const r=dialog.current.getBoundingClientRect();if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)close();}}}>
      {arranging && <><header><h2>布置书房</h2><button aria-label="关闭" disabled={busy} onClick={close}>×</button></header>
        <fieldset disabled={busy}><legend>窗边光景</legend>{(Object.keys(lights) as RoomDecor['light'][]).map(light=>
          <label key={light}><input type="radio" name="room-light" checked={draft.light===light} onChange={()=>setDraft({...draft,light})}/>{lights[light]}</label>)}</fieldset>
        <fieldset disabled={busy}><legend>藏书票</legend>{(Object.keys(prints) as RoomDecor['print'][]).map(print=>
          <label key={print}><input type="radio" name="room-print" checked={draft.print===print} onChange={()=>setDraft({...draft,print})}/>{prints[print]}</label>)}</fieldset>
        {draft.print!=='none' && <fieldset disabled={busy}><legend>摆在哪里</legend>{(['desk','shelf'] as const).map(spot=>
          <label key={spot}><input type="radio" name="room-spot" checked={draft.spot===spot} onChange={()=>setDraft({...draft,spot})}/>{spot==='desk'?'书桌':'书架'}</label>)}</fieldset>}
        <button className="decor-save" disabled={busy} onClick={save}>{busy?'正在保存…':'保存布置'}</button>
        {saveError && <p role="alert">{saveError}</p>}
        <details className="room-collection"><summary>陈列我的阅读藏品</summary>{collection}</details>
      </>}
    </dialog>
  </div>;
}
