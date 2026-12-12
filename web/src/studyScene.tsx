import React,{useEffect,useRef,useState} from 'react';
import {api,type Library,type RoomDecor,type Run} from './data';
import './scene.css';

const lights={sun:'午后',rain:'雨窗',dusk:'暮色'};
const prints={none:'不摆',cat:'灯下的猫',window:'窗边小景'};
const printImages={cat:'/reading-vignette.jpg',window:'/study.jpg'};
const destinations=[
  {key:'shelf',label:'书架',href:'#/study/reunion'},
  {key:'desk',label:'思想',href:'#/study/thoughts'},
  {key:'cat',label:'尤利西斯',href:'#/talk?from=study'}
];
function fromProfile(profile:Library['profile']):RoomDecor{
  return {light:profile?.room_light || 'sun',print:profile?.room_print || 'none',spot:profile?.print_spot || 'desk'};
}

export function StudyScene({library,run,refresh,arrange,archive,collection}:{library:Library;run:Run;refresh:()=>Promise<void>;
  arrange:boolean;archive:React.ReactNode;collection:React.ReactNode}){
  const [panel,setPanel]=useState<'decor'|'archive'|null>(arrange?'decor':null);
  const [draft,setDraft]=useState<RoomDecor>(()=>fromProfile(library.profile));
  const [busy,setBusy]=useState(false),[labels,setLabels]=useState(false);
  const [saveError,setSaveError]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);
  const decor=panel==='decor'?draft:fromProfile(library.profile);
  useEffect(()=>{if(panel && !dialog.current?.open)dialog.current?.showModal();else if(!panel)dialog.current?.close();},[panel]);
  function close(){dialog.current?.close();setPanel(null);}
  function save(){
    setBusy(true);setSaveError('');run(async()=>{try{
      await api('room/decor','PUT',draft);await refresh();close();
    }catch(error){setSaveError(error instanceof Error?error.message:'布置没能保存，请再试一次。');
    }finally{setBusy(false);}});
  }
  return <div className={'room-stage light-'+decor.light} aria-label="我的书房">
    <div className="room-world">
      <picture><source media="(max-width:680px) and (orientation:portrait)" srcSet="/study-portrait.webp"/>
        <img className="room-background" src="/study.jpg" alt="窗边的木书房，左手是书架，尤利西斯守在书桌旁。"/></picture>
      <div className="room-light" aria-hidden="true"/><div className="window-air" aria-hidden="true"/>
      {decor.print!=='none' && <div className={'framed-print placed-'+decor.spot} aria-hidden="true"><img src={printImages[decor.print]} alt=""/></div>}
      {destinations.map(d=><a key={d.key} className={'furniture target-'+d.key+(labels?' show-label':'')} href={d.href}
        aria-label={{shelf:'打开书架',desk:'到书桌看思想',cat:'与尤利西斯开启对谈'}[d.key]}><i aria-hidden="true"/><span>{d.label}</span></a>)}
      {library.placements.map(p=><a key={p.spot} className={'placed-page page-'+p.spot}
        aria-label={'打开'+(p.spot==='shelf'?'书架':'书桌')+'上的藏品'} title={p.original}
        href={'#/read/'+p.revision+'/'+p.paragraph_id+'?from=study'}><i aria-hidden="true">❧</i></a>)}
    </div>
    <div className="room-toolbar"><button onClick={()=>{setSaveError('');setDraft(fromProfile(library.profile));setPanel('decor');}}>布置</button>
      <button onClick={()=>setPanel('archive')}>档案</button></div>
    <div className="room-sign"><h1>我的书房</h1><button aria-pressed={labels} onClick={()=>setLabels(!labels)}>{labels?'收起标记':'看入口'}</button></div>
    <dialog ref={dialog} className="room-panel" aria-label={panel==='archive'?'书房档案':'布置书房'} onCancel={e=>{if(busy)e.preventDefault();}}
      onClose={()=>setPanel(null)} onClick={e=>{if(e.target===dialog.current && !busy){const r=dialog.current.getBoundingClientRect();if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)close();}}}>
      {panel && <><header><h2>{panel==='archive'?'书房档案':'布置书房'}</h2><button aria-label="关闭" disabled={busy} onClick={close}>×</button></header>
      {panel==='archive'?archive:<>
        <fieldset disabled={busy}><legend>窗边光景</legend>{(Object.keys(lights) as RoomDecor['light'][]).map(light=>
          <label key={light}><input type="radio" name="room-light" checked={draft.light===light} onChange={()=>setDraft({...draft,light})}/>{lights[light]}</label>)}</fieldset>
        <fieldset disabled={busy}><legend>藏书票</legend>{(Object.keys(prints) as RoomDecor['print'][]).map(print=>
          <label key={print}><input type="radio" name="room-print" checked={draft.print===print} onChange={()=>setDraft({...draft,print})}/>{prints[print]}</label>)}</fieldset>
        {draft.print!=='none' && <fieldset disabled={busy}><legend>摆在哪里</legend>{(['desk','shelf'] as const).map(spot=>
          <label key={spot}><input type="radio" name="room-spot" checked={draft.spot===spot} onChange={()=>setDraft({...draft,spot})}/>{spot==='desk'?'书桌':'书架'}</label>)}</fieldset>}
        <button className="decor-save" disabled={busy} onClick={save}>{busy?'正在保存…':'保存布置'}</button>
        {saveError && <p role="alert">{saveError}</p>}
        <details className="room-collection"><summary>陈列我的阅读藏品</summary>{collection}</details>
      </>}</>}
    </dialog>
  </div>;
}
