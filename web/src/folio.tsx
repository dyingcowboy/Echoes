import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import type {IssueSummary, Note} from './data';

const inks = [
  ['#193c57','#f2ce86'], ['#a7472c','#ffe6b8'], ['#354d3e','#f7deb0'],
  ['#d7a347','#392a20'], ['#b33121','#ffe9bd'], ['#224e7a','#f7e9c5'],
  ['#cc682f','#251e1b'], ['#98aa89','#1e382f'], ['#592535','#edc49d']
];
const subjects = [/海洋|航海|船|海岸|大海/, /火车|列车|铁路/, /山|森林|信鸽/, /民谣|吉他|音乐|爵士/, /帕特森|公交|巴士/, /灯塔/, /猫/, /窗|房间|霍普/, /星空|宇宙|天文/];
const pad = (n:number)=>String(n).padStart(2,'0');

export function periodical(issue:Pick<IssueSummary,'id'|'title'|'question'|'number'>) {
  // A daily edition has a date before it has an issue number. Keep its print after opening.
  const day=/^每日选读 · \d{4}-\d{2}-(\d{2})$/.exec(issue.question);
  const n=day?Math.max(1,Number(day[1])):issue.number||1;
  const title=issue.title||issue.question;
  const art=subjects.findIndex(pattern=>pattern.test(day?title:issue.question));
  const rome=/罗马假日|只说给乔听的罗马|Roman Holiday/i.test(title+' '+issue.question);
  return {id:issue.id,title,number:issue.number?pad(issue.number):'',...(rome?{print:'rome'}:{}),
    art:art<0?(n-1)%inks.length:art,notebook:false};
}

export function notebook(note:Note, n:number) {
  const art=Array.from(note.id).reduce((a,b)=>(a*31+b.charCodeAt(0))%9,0);
  const title=note.caption || (note.personal||note.body).trim().split(/[\n。！？]/)[0].slice(0,18) || '尤里卡时刻';
  return {id:note.id, title, number:pad(n), art, notebook:true};
}

type Binding = ReturnType<typeof periodical> & {face?:React.ReactNode};
export function bindingStyle({art,notebook,print}:Binding) {
  if(print==='rome')return {'--cloth':'#152943','--foil':'#f8d7a1','--height':'95%',
    '--print':'url("'+new URL('./rome.webp',import.meta.url).href+'") center bottom / 100% auto'} as React.CSSProperties;
  const [cloth,foil]=inks[art];
  const offset=[.25,50,99.75];
  return {'--cloth':notebook?['#304e48','#633d40','#36445c'][art%3]:cloth,'--foil':notebook?'#f5d297':foil,
    '--px':offset[art%3]+'%', '--py':offset[Math.floor(art/3)]+'%',
    '--height':[92,96,93,95,96,94,96,91,95][art]+'%'} as React.CSSProperties;
}

const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
type Snapshot = {id:string; rect:DOMRect; face?:HTMLElement; page?:HTMLElement};
let departure:Snapshot|undefined;

// Capture before the router unmounts the old page. A shelf link may first resolve a resume paragraph.
export function captureFolio() {
  if(reduced() || !Element.prototype.animate){departure=undefined;return;}
  document.querySelectorAll('.folio-flight').forEach(node=>node.remove());
  const face=document.querySelector<HTMLElement>('.saved-issues .folio-current, .issue-opening .folio-current');
  const spread=document.querySelector<HTMLElement>('[data-spread]');
  if(!/^#\/(?:read\/|media\b|issue\/|study\/(?:reunion|thoughts|issues|note)\b)/.test(location.hash)) {
    departure=undefined;
    return;
  }
  if(face) departure={id:face.dataset.binding!,rect:face.getBoundingClientRect(),face};
  else if(spread) {
    const page=spread.querySelector<HTMLElement>('.folio-page') || spread;
    departure={id:spread.dataset.spread!,rect:page.getBoundingClientRect(),page};
  } else if(!location.hash.startsWith('#/read/') && !location.hash.startsWith('#/media')) departure=undefined;
}

function arrive(id:string, target:HTMLElement, cover:boolean) {
  const origin=departure;
  departure=undefined;
  if(!origin || origin.id!==id || reduced() || !target.animate) return;
  const flight=document.createElement('div');
  flight.className='folio-flight';
  flight.inert=true;
  const bounds=target.getBoundingClientRect();
  const face=cover?target:origin.face;
  let frames:Keyframe[];
  if(face) {
    if(cover && origin.face)return;
    const rect=cover?bounds:origin.rect;
    const page=cover?origin.rect:bounds;
    if(rect.bottom<=0 || rect.top>=innerHeight)return;
    if(cover)flight.classList.add('folio-closing');
    const h=Math.min(innerHeight*.7,rect.height*1.32);
    const w=Math.min(page.width,h*.79);
    const top=(innerHeight-h)/2, left=page.left;
    const copy=face.querySelector('.folio-face')!.cloneNode(true) as HTMLElement;
    copy.classList.remove('issue-cover');
    flight.style.cssText=face.style.cssText;
    flight.style.removeProperty('z-index');
    if(face.classList.contains('folio-notebook'))flight.classList.add('folio-notebook');
    Object.assign(flight.style,{left:rect.left+'px',top:rect.top+'px',height:rect.height+'px',width:rect.width+'px',fontSize:rect.height+'px'});
    flight.append(copy);
    const at='translate3d('+(left-rect.left)+'px,'+(top-rect.top)+'px,0) scale('+w/rect.width+','+h/rect.height+') ';
    frames=[{transform:'perspective(2200px) rotateY(0deg)'},
      {transform:'perspective(2200px) '+at+'rotateY(-18deg)',offset:.42},
      {transform:'perspective(2200px) '+at+'rotateY(-98deg)'}];
  } else {
    if(!origin.page)return;
    const rect=origin.rect;
    const reverse=origin.page.dataset.direction==='prev';
    const sheet=origin.page.cloneNode(true) as HTMLElement;
    sheet.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
    sheet.querySelectorAll('video,audio,iframe,dialog,form').forEach(el=>el.remove());
    flight.classList.add('folio-turn','reader-page');
    const top=Math.max(0,rect.top);
    Object.assign(flight.style,{left:rect.left+'px',top:top+'px',height:Math.min(innerHeight-top,rect.bottom-top)+'px',
      width:rect.width+'px',transformOrigin:reverse?'right center':'left center'});
    flight.style.setProperty('--reader-size',origin.page.closest<HTMLElement>('.reader-page')?.style.getPropertyValue('--reader-size')||'18px');
    sheet.style.marginTop=rect.top-top+'px';
    flight.append(sheet);
    frames=[{transform:'perspective(1800px) rotateY(0deg)'},{transform:'perspective(1800px) rotateY('+(reverse?104:-104)+'deg)'}];
  }
  document.body.append(flight);
  const animation=flight.animate(frames,{duration:face?600:480,direction:cover?'reverse':'normal',easing:'cubic-bezier(.28,.08,.22,1)'});
  animation.oncancel=animation.onfinish=()=>flight.remove();
}

export function Spread({id,children,back,style}:{id:string;children:React.ReactNode;back:string;style?:React.CSSProperties}) {
  const ref=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const root=ref.current!;
    arrive(id,root.querySelector('.folio-page')||root,false);
  },[id]);
  useEffect(()=>{
    function close(e:KeyboardEvent) {
      if(e.key==='Escape' && !e.defaultPrevented && !document.querySelector('dialog[open],textarea') &&
         !(e.target as HTMLElement)?.closest?.('input,[contenteditable]')) location.hash=back;
    }
    window.addEventListener('keydown',close);
    return ()=>window.removeEventListener('keydown',close);
  },[back]);
  return <div ref={ref} className="folio-spread" data-spread={id} style={style}>{children}</div>;
}

type OpenVolume=string|(()=>void);
export function Volume({book,d=0,open,choose,solo=false}:{book:Binding;d?:number;open?:OpenVolume;choose?:()=>void;solo?:boolean}) {
  const ref=useRef<HTMLDivElement>(null);
  const last=useRef(d);
  useLayoutEffect(()=>{
    const el=ref.current!;
    // A wrapped spine jumps between the outer ends without crossing the selected cover.
    if(last.current*d<0) {
      el.classList.add('folio-jump');
      void el.offsetWidth;
      el.classList.remove('folio-jump');
    }
    el.style.removeProperty('--tiltX');el.style.removeProperty('--tiltY');
    if(!d)arrive(book.id,el,true);
    last.current=d;
  },[book.id,d]);
  const {title,number,notebook}=book;
  const short=title.split(/[：:｜]/)[0].trim();
  const work=!notebook && short.length>10 && short.match(/《([^》]+)》/g);
  const heading=work && work.length===1?work[0].slice(1,-1):short.length>=3?short:title;
  const size=Array.from(heading).reduce((a,b)=>a+(/[ -~]/.test(b) ? .54 : 1),0);
  const line=notebook ? .51 : book.print ? .65 : .56;
  const font=size<=10 ? Math.min(.096,line/size) : Math.max(.039,Math.min(.056,1/size));
  const style={...bindingStyle(book),zIndex:9-Math.abs(d),'--d':d,'--side':Math.sign(d)} as React.CSSProperties;
  const subtitle=notebook?'Personal Journal':'A Cultural Review';
  return <div className={'folio-volume'+(d?'':' folio-current')+(notebook?' folio-notebook':'')} data-binding={book.id}
    style={style} ref={ref} onPointerMove={e=>{
      if(d || e.pointerType!=='mouse' || e.buttons || reduced())return;
      const el=e.currentTarget, rect=el.getBoundingClientRect();
      el.style.setProperty('--tiltX',((solo?-4:0)+(.5-(e.clientY-rect.top)/rect.height)*9)+'deg');
      el.style.setProperty('--tiltY',((solo?12:0)+((e.clientX-rect.left)/rect.width-.5)*12)+'deg');
    }} onPointerLeave={e=>{
      e.currentTarget.style.removeProperty('--tiltX');e.currentTarget.style.removeProperty('--tiltY');
    }}>
    <span className="folio-solid" aria-hidden="true">
      <span className="folio-reverse"/><span className="folio-paper"/><span className="folio-edge"/>
      <span className="folio-spine"><b>{number}</b><strong style={{fontSize:Math.max(.034,Math.min(.054,.435/size))+'em'}}>{heading}</strong>{!book.face && size<=6 && <i>{notebook?'Journal':'Review'}</i>}
        <em>{notebook?'✳':['✧','❦','✳','✥','✦','✧','✴','✤','✦'][book.art]}</em><small>Echoes</small></span>
      <span className={'folio-face'+(!d?' issue-cover':'')}>
        {book.face || <><span className="folio-imprint"><span>回响 <i>Echoes</i></span>{number && <small>{notebook?'手记':'№'} {number}</small>}</span>
        <strong style={{fontSize:font+'em'}}>{heading}</strong>
        {!book.print && <i>{subtitle}</i>}<span className={book.print?'folio-print cover-art':'folio-print'}/></>}
      </span>
    </span>
    {d ? <button type="button" tabIndex={-1} aria-label={'选中《'+title+'》'} onClick={choose}/> :
      solo && choose ? <button type="button" aria-label={'查看《'+title+'》目录'} onClick={choose}/> :
      typeof open==='function' ? <button type="button" aria-label={'翻开《'+title+'》'} onClick={open}/> :
      open && <a href={open} aria-label={'翻开《'+title+'》'} draggable={false}/>}
  </div>;
}

export function Rack({books,selected,link,actions,label,param}:{books:Binding[];selected:string;link:(id:string)=>string;
  label?:string;param?:string;
  actions:(id:string)=>React.ReactNode}) {
  const [current,setCurrent]=useState(selected);
  useEffect(()=>setCurrent(selected),[selected]);
  const pos=Math.max(0,books.findIndex(book=>book.id===current));
  const item=books[pos];
  if(!item)return null;
  function select(index:number) {
    const next=books[index];
    const params=new URLSearchParams(location.hash.split('?')[1]);
    params.set(param || (item.notebook?'note':'issue'),next.id);
    history.replaceState(history.state,'',location.hash.split('?')[0]+'?'+params);
    setCurrent(next.id);
  }
  return <>
    <VolumeRack books={books} pos={pos} onSelect={select} open={link(item.id)} pageKeys label={label || (item.notebook?'思想手记':'我的藏刊')}/>
    <div className="issue-tools">{actions(item.id)}</div>
  </>;
}

export function VolumeRack({books,pos,onSelect,open,label,pageKeys=false}:{books:Binding[];pos:number;onSelect:(index:number)=>void;
  open:OpenVolume;label?:React.ReactNode;pageKeys?:boolean}) {
  const rack=useRef<HTMLDivElement>(null);
  const grip=useRef<{x:number;y:number;drag:boolean}|null>(null);
  const suppress=useRef(false);
  const n=books.length,item=books[pos];
  function select(index:number) {
    onSelect((index+n)%n);
  }
  useEffect(()=>{
    function key(e:KeyboardEvent) {
      if(e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented || !item ||
         (e.target as HTMLElement)?.closest?.('input,textarea,select,dialog,[contenteditable]'))return;
      const stage=rack.current!;
      if(!pageKeys && !(e.target instanceof Node && stage.contains(e.target)))return;
      if(stage.getBoundingClientRect().bottom<0 || document.querySelector('dialog[open]'))return;
      if(n>1 && (e.key==='ArrowRight'||e.key==='ArrowLeft')){
        e.preventDefault();select(pos+(e.key==='ArrowRight'?1:-1));
        stage.focus({preventScroll:true});
      } else if(e.key==='Enter' && (e.target===stage || e.target===document.body)){
        if(typeof open==='function')open();
        else location.hash=open;
      }
    }
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  });
  if(!item)return null;
  function reset(el:HTMLDivElement) {
    grip.current=null;
    el.classList.remove('moving');el.style.removeProperty('--drag');
  }
  return <>
    <div className="folio-stage">
      <div className="issue-rack" tabIndex={-1} ref={rack} aria-label="左右方向键切换，回车翻开"
        onPointerDown={e=>{
          suppress.current=false;
          if(n>1 && e.isPrimary && e.button===0)grip.current={x:e.clientX,y:e.clientY,drag:false};
        }}
        onPointerMove={e=>{
          const g=grip.current;if(!g || !e.isPrimary)return;
          const dx=e.clientX-g.x,dy=e.clientY-g.y;
          if(!g.drag && Math.abs(dy)>Math.max(8,Math.abs(dx)))return reset(e.currentTarget);
          if(!g.drag && Math.abs(dx)<8)return;
          if(!g.drag){g.drag=true;e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.classList.add('moving');}
          e.currentTarget.style.setProperty('--drag',Math.max(-96,Math.min(96,dx*.45))+'px');
        }}
        onPointerCancel={e=>reset(e.currentTarget)}
        onPointerUp={e=>{
          const g=grip.current;if(!g || !e.isPrimary)return;
          reset(e.currentTarget);suppress.current=g.drag;
          if(g.drag && Math.abs(e.clientX-g.x)>36)select(pos+(e.clientX<g.x?1:-1));
        }}
        onClickCapture={e=>{if(suppress.current && e.detail){e.stopPropagation();e.preventDefault();suppress.current=false;}}}>
        {books.map((book,i)=>{
          const half=Math.floor(n/2);
          const d=(i-pos+n+half)%n-half;
          return Math.abs(d)<=7 && <Volume key={book.id} book={book} d={d} open={open} choose={()=>select(i)}/>;
        })}
      </div>
    </div>
    <div className="rack-index">
      {n>1 && <button type="button" aria-label={item.notebook?'上一本':item.face?'上一条':'上一期'} onClick={()=>select(pos-1)}>←</button>}
      <div aria-live="polite">{label && <span>{label}　{pad(pos+1)} / {pad(n)}</span>}<strong>{item.title}</strong></div>
      {n>1 && <button type="button" aria-label={item.notebook?'下一本':item.face?'下一条':'下一期'} onClick={()=>select(pos+1)}>→</button>}
    </div>
  </>;
}
