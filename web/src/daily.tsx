import React,{useEffect,useRef,useState} from 'react';
import {Byline,creditText} from './credit';
import {api,go,type Library,type Medium,type Run} from './data';
import {PressArt,pressSources} from './pressArt';
import {Glyph} from './print';
import {youtubeId} from './links';
import {isPreview} from './preview';
import {bindingStyle,periodical} from './folio';
import type {IssueSummary} from './data';

type Format='text'|Medium;
type Pick={medium:Format;url:string;title:string;reason:string;publisher:string;byline?:string};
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

const feature = {title:'夜航三帖',question:'同一轮月，怎么照见三条不同的船？'};

function Recommendation({issues,open,busy}:{issues:IssueSummary[];open:(id?:string)=>void;busy:boolean}) {
  const special=issues.find(x=>x.title===feature.title && x.question===feature.question);
  const archive=issues.find(x=>x!==special && !x.saved && x.state==='ready' && x.lead_title);
  const issue=archive || special;
  const book=periodical(issue || {...feature,id:'',state:'ready'});
  return <article className="roam-pick" aria-label="推荐阅读" style={bindingStyle(book)}>
    <header><strong>{archive?'往期荐读':'AI 编选'}</strong><i lang="en">Echoes Review</i></header>
    <button type="button" disabled={busy} onClick={()=>open(issue?.id)}>
      <span className="pick-letter">
        <small>回响文化杂志{issue && '　№ '+book.number}</small>
        <strong>{book.title}</strong>
        <span>{archive?'首篇 · '+archive.lead_title:<>李白、张继、王安石<br/>三条船上的月亮。</>}</span>
        <b>{busy?'正在翻开…':'翻开本期'} <Glyph name="arrow"/></b>
      </span>
      <span className="folio-print" role="img" aria-label="本期主题版画"/>
    </button>
  </article>;
}

export function Daily({library,refresh,run}:{library:Library;refresh:()=>Promise<void>;run:Run}){
  const [busy,setBusy]=useState(false);
  if(isPreview)return <PreviewEdition library={library}/>;
  function open(id?:string){
    if(id){go('issue/'+id);return;}
    if(busy)return;
    const start=location.hash;
    setBusy(true);
    run(async()=>{
      try{
        const result=await api<{id:string}>('issues','POST',{question:feature.title,featured:true});
        if(location.hash===start)go('issue/'+result.id);
        await refresh();
      }finally{setBusy(false);}
    });
  }
  return <div className="roam-spread">
    <DailyEdition bulletin={library.bulletin} scheduled={library.can_invite!==undefined} run={run} refresh={refresh}>
      <Recommendation issues={library.issues} busy={busy} open={open}/>
    </DailyEdition>
    <aside className="roam-index"><ReadingLinks library={library}/></aside>
  </div>;
}

function DailyEdition({bulletin,refresh,run,children,scheduled}:{scheduled:boolean;
  bulletin:Library['bulletin'];refresh:()=>Promise<void>;run:Run;children?:React.ReactNode;
}){
  const busy=useRef(false);
  const enabled=!!bulletin;
  useEffect(()=>{
    if(!enabled)return;
    function reload(){if(!document.hidden)run(refresh);}
    if(scheduled){
      // Let the database sleep between visits. Check once after the morning edition in Shanghai.
      let timer:number;
      const schedule=()=>{
        const now=Date.now(),next=new Date(now);
        next.setUTCHours(23,45,0,0);
        if(next.getTime()<=now)next.setUTCDate(next.getUTCDate()+1);
        timer=window.setTimeout(()=>{reload();schedule();},next.getTime()-now);
      };
      schedule();
      document.addEventListener('visibilitychange',reload);
      return ()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',reload);};
    }
    const timer=window.setInterval(reload,60000);
    window.addEventListener('focus',reload);
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',reload);};
  },[enabled,scheduled]);
  const feature=bulletin?.feature;
  if(!feature && children)return <>{children}</>;
  function open(key:string){
    if(busy.current)return;
    busy.current=true;
    const start=location.hash;
    run(async()=>{
      try{
        const result=await api<{id:string}>('bulletin/'+key+'/open','POST');
        if(location.hash===start)go('issue/'+result.id);
        await refresh();
      }finally{busy.current=false;}
    });
  }
  return <section className={feature?'daily-edition':'daily-edition daily-space'} aria-labelledby="daily-title">
    <div className="edition-rule">
      <h2 id="daily-title">{feature&&!feature.today?'往期荐读':'今日精选'}</h2>
      {feature&&<time dateTime={feature.day}>{feature.day.replaceAll('-',' · ')}</time>}
    </div>
    {feature&&<button className="bulletin-cover" onClick={()=>open(feature.key)}>
      <img src="/reading-vignette.jpg" alt=""/>
      <strong>{feature.title}</strong>
      {feature.intro&&<span>{feature.intro}</span>}
      <span className="bulletin-credit">{feature.publisher}<b>翻开本期 · {feature.count} 则 →</b></span>
    </button>}
  </section>;
}

function PreviewEdition({library}:{library:Library}){
  const [index,setIndex]=useState(0);
  const touch=useRef<{x:number;y:number}|null>(null);
  const [day,setDay]=useState(dateLabel);
  useEffect(()=>{
    function today(){setDay(dateLabel());}
    window.addEventListener('focus',today);
    return ()=>window.removeEventListener('focus',today);
  },[]);
  const picks=editorPicks(library.profile?.taste||'');
  const item=picks[index];
  function choose(delta:number){setIndex(i=>(i+delta+picks.length)%picks.length);}
  function read(){
    if(item.medium==='text')go('read/paterson');
    else window.open(item.url,'_blank','noopener,noreferrer');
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
        {item.medium==='text'?
          <PressArt url={item.url} open={read}/>:
          <button className="program-open" onClick={read} aria-label={words[item.medium]}>
            <ProgramArt url={item.url} medium={item.medium}/>
          </button>}
        <article>
          <div className="pick-tag">{labels[item.medium]} <i>／</i> 编辑选荐</div>
          <h1><button type="button" onClick={read}>{item.title}</button></h1>
          <p>{item.reason}</p>
          <div className="daily-credit">
            <Byline item={item} medium={item.medium}/>
            <button className="open-pick" onClick={read}>{item.medium==='text'?'打开双语样文':'前往原站 ↗'} <Glyph name="arrow"/></button>
          </div>
        </article>
      </div>
      <div className="pick-tabs" aria-label="切换今日推荐">{picks.map((pick,i)=><button key={pick.medium} aria-pressed={i===index} onClick={()=>setIndex(i)}>
        <span>{labels[pick.medium]}</span>{typeNames[pick.medium]}</button>)}</div>
    </section>
    <aside className="roam-index">
      <section className="daily-index"><h2>今日目录</h2>
        {picks.map((pick,i)=><button key={pick.medium} aria-pressed={index===i} onClick={()=>setIndex(i)}>
          <i>0{i+1}</i><span><small>{typeNames[pick.medium]} · {creditText(pick,pick.medium)}</small><strong>{pick.title}</strong></span><Glyph name="next"/>
        </button>)}
      </section>
      <ReadingLinks library={library}/>
    </aside>
  </div>;
}

function ReadingLinks({library}:{library:Library}){
  const last=library.visits.find(v=>v.url!=='https://example.org/echoes/phase2');
  return <>
    {last&&<section className="next-read"><h2>接着读</h2>
      <a className="read-again" href={'#/read/'+last.revision+'/'+last.id}>
        <PressArt url={last.url} thumbnail/>
        <span><strong>{last.title}</strong><small>{creditText(last)} · 第 {last.ordinal+1} 段</small></span><Glyph name="arrow"/>
      </a>
    </section>}
    {isPreview && <div className="social-preview"><strong>去别人的书房做客</strong><small>敬请期待</small></div>}
  </>;
}
