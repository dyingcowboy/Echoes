import React,{useEffect,useRef,useState} from 'react';
import {Byline,creditText} from './credit';
import {api,go,type Library,type Medium,type Run} from './data';
import {PressArt,pressSources} from './pressArt';
import {Glyph} from './print';
import {mediaLink,youtubeId} from './links';
import {isPreview} from './preview';

type Format='text'|Medium;
type Pick={medium:Format;url:string;title:string;reason:string;publisher:string;original?:string;image?:string;caption?:string;byline?:string};
type DailyResponse={state:'ready'|'running'|'failed';picks:Pick[]};
const labels={text:'读',video:'看',audio:'听'};
const typeNames={text:'文章',video:'视频',audio:'播客'};
const words={text:'打开选读',video:'观看视频',audio:'收听节目'};
const dateLabel=()=>new Date().toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Shanghai'});

function editorPicks(taste:string):Pick[]{
  const key=taste.includes('血迷宫')?'b':taste.includes('醉乡民谣')?'c':'p';
  const text=pressSources[key];
  const coens=key!=='p';
  const titles={b:'在镜头第一次转动之前',c:'同一首歌，三次告别',p:'开往诗里的公交车'};
  const notes={
    b:'科恩兄弟和摄影师回忆《血迷宫》。在电影开拍之前，他们先拍了一支预告片。',
    c:'《醉乡民谣》里，一首歌先从唱片里传来，后来在饭桌边中断。到了最后，勒维恩终于一个人唱完了它。',
    p:'吉姆·贾木许在 Film Comment 谈《帕特森》。一位公交司机每天跑相同的路线，诗又从哪里来？'
  };
  return [
    {medium:'text',url:text.articleUrl,title:titles[key],reason:notes[key],publisher:text.publisher,byline:{b:'Phil Hoad',c:'Nate Chinen',p:'Amy Taubin'}[key]},
    coens?{medium:'video',url:'https://www.youtube.com/watch?v=lri3xYFS3fM',title:'《醉乡民谣》的台前幕后',publisher:'YouTube',byline:'Film at Lincoln Center',
      reason:'把片尾的歌声留在耳边，再看纽约电影节的发布会。科恩兄弟、奥斯卡·伊萨克和约翰·古德曼坐到了一起。'}:
      {medium:'video',url:'https://www.youtube.com/watch?v=z1AcLiAVeFc',title:'亚当·德赖弗谈帕特森',publisher:'YouTube',byline:'SAG-AFTRA Foundation',
      reason:'从导演的访谈转到演员的视角。一个每天开车、写诗、遛狗的人，该怎样演？'},
    {medium:'audio',url:'https://www.filmcomment.com/film-comment-podcast-ballad-coen-brothers/',title:'科恩兄弟的三十年',publisher:'Film Comment Podcast',byline:'主持 Michael Koresky',
      reason:'从《巴斯特·斯克鲁格斯的歌谣》出发，四位影评人聊起科恩兄弟最响亮的作品，也聊那些容易被忘记的电影。'}
  ];
}

export function ProgramArt({url,image,caption,medium}:{url:string;image?:string;caption?:string;medium:Medium}){
  const [failed,fail]=useState(''),[loaded,load]=useState('');
  const video=youtubeId(url);
  const poster=image || (video&&!isPreview?'https://i.ytimg.com/vi/'+video+'/hqdefault.jpg':'');
  const show=poster&&poster!==failed;
  return <span className={'program-art '+medium}>
    {show&&<img className={loaded===poster?'':'loading-poster'} src={poster} alt={caption||''} referrerPolicy="no-referrer" onLoad={()=>load(poster)} onError={()=>fail(poster)}/>}
    {(!show||loaded!==poster)&&
      <><img src="/reading-vignette.jpg" alt=""/><span className="art-word" lang="en">{medium==='audio'?'Listening':'Cinema'}</span></>}
    <span className="play-mark"><Glyph name={medium==='audio'?'wave':'play'}/>{typeNames[medium]}</span>
  </span>;
}

export function Daily({library,run}:{library:Library;run:Run}){
  const [response,setResponse]=useState<DailyResponse>({state:'running',picks:[]});
  const [deferred,setDeferred]=useState<DailyResponse|null>(null);
  const inUse=useRef(false);
  const [index,setIndex]=useState(0),[pending,setPending]=useState('');
  const touch=useRef<{x:number;y:number}|null>(null);
  const [day,setDay]=useState(dateLabel);
  useEffect(()=>{
    function today(){setDay(dateLabel());}
    window.addEventListener('focus',today);
    return ()=>window.removeEventListener('focus',today);
  },[]);
  useEffect(()=>{
    if(isPreview)return;
    let active=true,timer=0;
    async function poll(){
      try {
        const r=await api<DailyResponse>('daily','POST');
        if(!active)return;
        if(inUse.current&&r.state==='ready'&&r.picks.length){
          setDeferred(r);
        }else setResponse(r);
        if(r.state==='running')timer=window.setTimeout(()=>poll(),3500);
      }catch{if(active)setResponse({state:'failed',picks:[]});}
    }
    inUse.current=false;
    setDeferred(null);
    setResponse({state:'running',picks:[]});
    void poll();
    return ()=>{active=false;clearTimeout(timer);};
  },[day]);
  const picks=editorPicks(library.profile?.taste||'').map(fallback=>response.picks.find(p=>p.medium===fallback.medium)||fallback);
  const item=picks[index],last=library.visits[0];
  function choose(delta:number){inUse.current=true;setIndex(i=>(i+delta+picks.length)%picks.length);}
  function read(){
    if(pending)return;
    if(isPreview){
      if(item.medium==='text')go('read/paterson');
      else window.open(item.url,'_blank','noopener,noreferrer');
      return;
    }
    inUse.current=true;
    if(item.medium!=='text'){location.hash=mediaLink(item.url,item.medium,item.original||item.title,'',item.publisher,item.byline);return;}
    setPending(item.url);
    const here=location.hash;
    run(async()=>{
      try {
        const out=await api<{revision:string}>('import','POST',{url:item.url});
        if(location.hash===here)go('read/'+out.revision);
      }finally{setPending('');}
    });
  }
  return <div className="roam-spread">
    <section className="daily-edition" aria-label="今日推荐" aria-roledescription="轮播" tabIndex={0}
      onKeyDown={e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();choose(e.key==='ArrowRight'?1:-1);}}}>
      <div className="edition-rule"><h2>今日精选</h2><time>{day}</time>
        <div className="carousel-nav">
          <button aria-label="上一则" onClick={()=>choose(-1)}><Glyph name="back"/></button>
          <output aria-live="polite">0{index+1} / 03</output>
          <button aria-label="下一则" onClick={()=>choose(1)}><Glyph name="next"/></button>
        </div>
      </div>
      <div className="daily-feature" key={item.url}
        onTouchStart={e=>{const finger=e.touches[0];touch.current=e.touches.length===1?{x:finger.clientX,y:finger.clientY}:null;}}
        onTouchCancel={()=>touch.current=null}
        onTouchEnd={e=>{
          const start=touch.current;touch.current=null;
          if(!start||e.touches.length)return;
          const dx=e.changedTouches[0].clientX-start.x,dy=e.changedTouches[0].clientY-start.y;
          if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.4)choose(dx<0?1:-1);
        }}>
        {item.medium==='text'&&(!item.original||item.image)?
          <PressArt url={item.url} imageUrl={item.image} caption={item.caption} open={read}/>:
          <button className="program-open" onClick={read} aria-label={words[item.medium]}>
            {item.medium==='text'?<span className="text-plate"><img src="/study.jpg" alt="书房版画"/></span>:
              <ProgramArt url={item.url} image={item.image} caption={item.caption} medium={item.medium}/>}
          </button>}
        <article>
          <div className="pick-tag">{labels[item.medium]} <i>／</i> {response.picks.includes(item)?'AI 为你编选':'编辑选荐'}</div>
          <h1><button type="button" disabled={!!pending} onClick={read}>{item.title}</button></h1>
          <p>{item.reason}</p>
          <div className="daily-credit">
            <Byline item={item} medium={item.medium}/>
            <button className="open-pick" onClick={read} disabled={!!pending}>{isPreview?(item.medium==='text'?'打开双语样文':'前往原站 ↗'):pending===item.url?'正在打开…':words[item.medium]} <Glyph name="arrow"/></button>
          </div>
        </article>
      </div>
      <div className="pick-tabs" aria-label="切换今日推荐">{picks.map((pick,i)=><button key={pick.medium} aria-pressed={i===index} onClick={()=>{inUse.current=true;setIndex(i);}}>
        <span>{labels[pick.medium]}</span>{typeNames[pick.medium]}</button>)}</div>
      {deferred&&<button className="daily-state" onClick={()=>{setResponse(deferred);setDeferred(null);}}>今天的编选已备好，点击换上 →</button>}
    </section>
    <aside className="roam-index">
      <section className="daily-index"><h2>今日目录</h2>
        {picks.map((pick,i)=><button key={pick.medium} aria-pressed={index===i} onClick={()=>{inUse.current=true;setIndex(i);}}>
          <i>0{i+1}</i><span><small>{typeNames[pick.medium]} · {creditText(pick,pick.medium)}</small><strong>{pick.title}</strong></span><Glyph name="next"/>
        </button>)}
      </section>
      {last&&<section className="next-read"><h2>接着读</h2>
        <a className="read-again" href={'#/read/'+last.revision+'/'+last.id}>
          <PressArt url={last.url} thumbnail/>
          <span><strong>{last.title}</strong><small>{creditText(last)} · 第 {last.ordinal+1} 段</small></span><Glyph name="arrow"/>
        </a>
      </section>}
      <div className="social-preview"><strong>去别人的书房做客</strong><small>敬请期待</small></div>
    </aside>
  </div>;
}
