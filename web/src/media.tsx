import React,{useEffect,useRef,useState} from 'react';
import {api,go,sourceName,type Library,type Medium,type Run} from './data';
import {Byline,creditText} from './credit';
import {detectMedia,mediaLink,youtubeId} from './links';
import {Glyph} from './print';
import {cloudTest,isPreview} from './preview';
import {EditionNav,shelfUrl} from './issueShelf';
import {Spread} from './folio';
import './media.css';

type Cue={start:number;end:number;text:string;translation:string};
type RecordItem={url:string;title:string;medium:Medium;publisher:string;byline:string;
  playback:string;provenance:string;cues:Cue[];notice?:string};
function stamp(ms:number){
  return new Date(ms).toISOString().slice(11).replace(/^\d\d/,String(Math.floor(ms/3600000)).padStart(2,'0')).slice(0,-1);
}
export function subtitles(cues:Cue[],format:'srt'|'vtt'){
  const time=(ms:number)=>format==='srt'?stamp(ms).replace('.',','):stamp(ms);
  const plain=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/[\r\n]+/g,' ');
  return (format==='vtt'?'WEBVTT\n\n':'')+cues.map((cue,i)=>
    [String(i+1),time(cue.start)+' --> '+time(cue.end),plain(cue.text),plain(cue.translation)].filter(Boolean).join('\n')
  ).join('\n\n')+'\n';
}
function download(item:RecordItem,format:'srt'|'vtt'|'txt'){
  const content=format==='txt'?[item.title,creditText(item,item.medium),item.url,item.provenance,'',
    ...item.cues.map(c=>[stamp(c.start),c.text,c.translation,''].join('\n'))].join('\n'):subtitles(item.cues,format);
  const href=URL.createObjectURL(new Blob([content],{type:(format==='vtt'?'text/vtt':'text/plain')+';charset=utf-8'}));
  const a=document.createElement('a');
  a.href=href;a.download=item.title.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,95)+'.'+format;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(href),30000);
}

function embed(item:RecordItem,seek:number){
  const key=youtubeId(item.url);
  if(key)return 'https://www.youtube-nocookie.com/embed/'+key+'?playsinline=1&cc_load_policy=1'+(seek>=0?'&autoplay=1&start='+Math.floor(seek/1000):'');
  const u=new URL(item.url);
  const bv=u.hostname==='www.bilibili.com'&&u.pathname.match(/^\/video\/(BV\w{10})\/$/);
  if(bv)return 'https://player.bilibili.com/player.html?bvid='+bv[1]+'&autoplay=0&page='+(Number(u.searchParams.get('p'))||1);
  if(u.hostname==='podcasts.apple.com'&&u.pathname.includes('/podcast/'))return 'https://embed.podcasts.apple.com'+u.pathname+u.search;
  if(u.hostname==='open.spotify.com'&&/^\/episode\/[A-Za-z0-9]+$/.test(u.pathname))return 'https://open.spotify.com/embed'+u.pathname;
  if(u.hostname==='vimeo.com'&&/^\/\d+$/.test(u.pathname))return 'https://player.vimeo.com/video'+u.pathname+'#t='+Math.max(0,Math.floor(seek/1000))+'s';
  const src=[item.playback,item.url].find(s=>/^https:\/\/share\.transistor\.fm\/e\/[\w-]+(?:\?|$)/.test(s));
  return src||'';
}

function Player({item}:{item:RecordItem}){
  const [seek,setSeek]=useState(-1),[current,setCurrent]=useState(-1);
  const ref=useRef<HTMLMediaElement|null>(null);
  const frame=embed(item,seek);
  const native=!frame&&/^https?:\/\//i.test(item.playback);
  const jump=!!(native||youtubeId(item.url)||frame.startsWith('https://player.vimeo.com/'));
  const [track,setTrack]=useState('');
  useEffect(()=>{
    if(!native||!item.cues.length)return;
    const src=URL.createObjectURL(new Blob([subtitles(item.cues,'vtt')],{type:'text/vtt'}));
    setTrack(src);
    return ()=>URL.revokeObjectURL(src);
  },[item.cues,native]);
  const Tag=item.medium==='audio'?'audio':'video';
  return <div className="listening">
    <div className={'player '+item.medium}>
      {frame?<iframe title={item.title} src={frame} referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen/>:
       native?<Tag controls playsInline preload="metadata" src={item.playback}
        ref={el=>{ref.current=el;}} onTimeUpdate={e=>setCurrent(e.currentTarget.currentTime*1000)}>
          {track&&<track src={track} kind="subtitles" label="回响" srcLang="zh" default/>}
       </Tag>:null}
      <a href={item.url} target="_blank" rel="noreferrer">{native||frame?'在原站播放':'打开原始链接'} ↗</a>
    </div>
    {item.cues.length>0&&<div className="cue-sheet" tabIndex={0} aria-label="字幕">
      {item.cues.map((cue,index)=>{
        const time=stamp(cue.start).slice(0,8).replace(/^00:/,'');
        return <div key={index} className="cue" aria-current={current>=cue.start&&current<cue.end?true:undefined}>
          {jump?<button aria-label={'从 '+time+' 播放'} onClick={()=>{
            setCurrent(cue.start);setSeek(cue.start);
            if(ref.current){ref.current.currentTime=cue.start/1000;void ref.current.play().catch(()=>{});}
          }}>{time}</button>:<time>{time}</time>}
          <div>{cue.text}{cue.translation&&<p>{cue.translation}</p>}</div>
        </div>;
      })}
    </div>}
  </div>;
}

export function MediaDesk({params,id,library,refresh,run}:{params:URLSearchParams;id:string;library:Library;refresh:()=>Promise<void>;run:Run}){
  const url=params.get('url')||'',issue=params.get('issue');
  const [link,setLink]=useState(url),[mode,setMode]=useState<Medium>('video');
  const [item,setItem]=useState<RecordItem|null>(cloudTest&&!id ? {
    url:'https://example.org/echoes/station',title:'雨后的小站 · 测试音频',medium:'audio',
    publisher:'回响测试',byline:'',playback:'',provenance:'',cues:[]
  } : null);
  const [busy,setBusy]=useState(''),[status,setStatus]=useState(''),[saved,setSaved]=useState(id);
  const stop=useRef(false);
  const file=useRef<HTMLInputElement>(null);
  const via=params.get('via');
  const context=(via==='shelf'||via==='study')?via:'';
  const back=issue?'#/issue/'+encodeURIComponent(issue)+(context?'?from='+context:''):via==='shelf'?'#/study/reunion?row=media':id?'#/study/media?item='+encodeURIComponent(id):'#/roam';
  const backTitle=issue?'返回专题':via==='shelf'?'放回书架':id?'音视频收藏':'漫游';
  const medium=detectMedia(url)||(params.get('medium')==='audio'?'audio':'video');
  const known=library.media?.find(m=>m.url===url||(youtubeId(url)&&youtubeId(m.url)===youtubeId(url)));
  useEffect(()=>{
    if(cloudTest&&!id)return;
    stop.current=false;
    let active=true;
    if(!id&&known){go('media/'+known.id+(issue?'?issue='+encodeURIComponent(issue)+(context?'&via='+context:''):''));return;}
    if(!id&&!url)return;
    const fields={url,title:params.get('title')||'',medium,publisher:params.get('publisher')||'',byline:params.get('byline')||''};
    if(!id&&youtubeId(url))setItem({...fields,url:'https://www.youtube.com/watch?v='+youtubeId(url),
      title:fields.title||'YouTube 视频',playback:'',provenance:'',cues:[]});
    setBusy('load');
    run(async()=>{
      try{
        const out=id?await api<RecordItem>('media/'+encodeURIComponent(id)):await api<RecordItem>('media/resolve','POST',fields);
        if(active)setItem(out);
      }catch(error){
        if(active)setItem(null);
        throw error;
      }finally{if(active)setBusy('');}
    });
    return ()=>{active=false;stop.current=true;};
  },[id,url]);
  async function translate(start:RecordItem){
    stop.current=false;
    setBusy('translate');setStatus('');
    const cues=[...start.cues];
    try{
      let index=0;
      while(index<cues.length&&!stop.current){
        const ids:number[]=[];
        let size=0;
        while(index<cues.length&&ids.length<20&&size+cues[index].text.length<=5000){
          if(!cues[index].translation){ids.push(index);size+=cues[index].text.length;}
          index++;
        }
        if(!ids.length)continue;
        const {translations}=await api<{translations:string[]}>('media/translate','POST',{lines:ids.map(i=>cues[i].text)});
        ids.forEach((i,j)=>{cues[i]={...cues[i],translation:translations[j]};});
        setItem({...start,cues:[...cues]});
      }
      setStatus(stop.current?'已暂停，已译内容留在本页。':'双语字幕已生成，可导出或存入书房。');
    }catch(e){setStatus(e instanceof Error?e.message:'翻译中断，可以继续。');}
    finally{setBusy('');}
  }
  function change(next:RecordItem){setStatus('');setItem(next);}
  const total=item?.cues.length||0,done=item?.cues.filter(c=>c.translation).length||0;
  const edition=!cloudTest && !isPreview && issue && context?library.issues.find(s=>s.id===issue && (context==='study'||s.saved)):undefined;
  const nav=<div className="media-nav"><a href={back}><Glyph name="back"/>{backTitle}</a>
      {item&&!cloudTest?<a href="#/media">解析新链接</a>:<a href="#/study/media">音视频收藏 <Glyph name="arrow"/></a>}</div>;
  const content=<>
    {busy==='load'&&!item&&<div role="status" className="media-wait"><Glyph name="wave"/>{id?'正在翻开收藏…':'正在读取节目与公开字幕…'}
      {!id&&/^https?:\/\//i.test(url)&&<p><a href={url} target="_blank" rel="noreferrer">先去 {sourceName(url)} 播放 ↗</a></p>}</div>}
    {!item&&!busy&&<form className="media-entry" onSubmit={e=>{e.preventDefault();location.hash=mediaLink(link.trim(),detectMedia(link.trim())||mode);}}>
      <h1>解析音视频</h1>
      <p>贴入一段访谈或一期播客的链接，读取公开字幕，再生成双语对照。</p>
      <div className="mode-row">{(['video','audio'] as const).map(m=><button type="button" key={m} onClick={()=>setMode(m)} aria-pressed={mode===m}>
        <Glyph name={m==='video'?'play':'wave'}/>{m==='video'?'视频':'音频'}</button>)}</div>
      <div className="query-line"><input type="url" required aria-label="音视频链接" maxLength={2500} placeholder={mode==='video'?'YouTube 或视频链接':'播客或音频链接'}
        value={link} onChange={e=>{setLink(e.target.value);const type=detectMedia(e.target.value.trim());if(type)setMode(type);}}/>
        <button>解析 <Glyph name="arrow"/></button></div>
      <small>未取得字幕时，可导入 SRT 或 VTT 文件，或仅收藏原始链接。暂不支持从声音转写。</small>
    </form>}
    {item&&<>
      <div className="media-title"><small>{item.medium==='audio'?'听　／　音频':'看　／　视频'}</small>
        <h1>{item.title}</h1><Byline item={item} medium={item.medium}/>
      </div>
      {cloudTest?<p>仅保存测试链接与标题。未接入播放或字幕服务。</p>:<Player item={item}/>}
      {busy==='load'?<p role="status">正在读取节目与公开字幕…</p>:<div className="media-tools">
        {!cloudTest&&<><h2>字幕 <small>{total?item.provenance+' · 已译 '+done+' / '+total:'暂无时间轴'}</small></h2>
        {item.notice&&<p>{item.notice}</p>}
        <div className="media-actions">
          {total>done&&busy!=='translate'&&<button disabled={!!busy} className="solid" onClick={()=>void translate(item)}>{done?'继续翻译':'生成双语字幕'}</button>}
          {busy==='translate'&&<button onClick={()=>{stop.current=true;setStatus('正在完成本组翻译…');}}>暂停翻译</button>}
          <input ref={file} type="file" hidden accept=".srt,.vtt" onChange={e=>{
            const f=e.target.files?.[0];e.target.value='';
            if(!f||total&&!confirm('用这份字幕替换本页的时间轴？保存后才会更新书房。'))return;
            setBusy('file');
            run(async()=>{try{
              if(f.size>6000000)throw new Error('字幕过大，请分章节导入。');
              const {cues}=await api<{cues:Cue[]}>('media/subtitles','POST',{text:await f.text()});
              change({...item,cues,notice:'',provenance:'自行导入字幕'});
            }finally{setBusy('');}});
          }}/>
          <button disabled={!!busy} onClick={()=>file.current?.click()}>导入字幕</button>
          {!total&&<button disabled={!!busy} onClick={()=>{
            setBusy('retry');run(async()=>{try{
              const {url,title,medium,publisher,byline}=item;
              change(await api<RecordItem>('media/resolve','POST',{url,title,medium,publisher,byline}));
            }finally{setBusy('');}});
          }}>{busy==='retry'?'读取中…':'重试读取'}</button>}
        </div></>}
        <details><summary>编辑标题、来源与署名</summary>
          {(['title','publisher','byline'] as const).map(key=><label key={key}>{{title:'标题',publisher:'来源',byline:'作者或主创'}[key]}
            <input maxLength={key==='title'?360:160} disabled={!!busy} value={item[key]} onChange={e=>change({...item,[key]:e.target.value})}/></label>)}
        </details>
        <div className="media-actions">
          <button className="solid" disabled={!!busy||!item.title.trim()} onClick={()=>{
            setBusy('save');
            run(async()=>{try{
              const result=await api<{id:string}>('media','PUT',item);
              setSaved(result.id);setStatus('已存入书房。');await refresh();
            }finally{setBusy('');}});
          }}>{busy==='save'?'保存中…':saved?'更新收藏':'存入书房'}</button>
          {total>0&&<><button onClick={()=>download(item,'srt')}>导出 SRT</button><button onClick={()=>download(item,'vtt')}>VTT</button></>}
          <button onClick={()=>download(item,'txt')}>{total?'文稿 TXT':'导出链接'}</button>
          {saved&&<a href="#/study/media">查看收藏 →</a>}
        </div>
        <div role="status">{status}</div>
        {id&&<button className="delete-item" disabled={!!busy} onClick={()=>{
          if(confirm('从书房移除这条链接与字幕？'))run(async()=>{await api('media/'+encodeURIComponent(id),'DELETE');await refresh();go('study/media');});
        }}>移除收藏</button>}
      </div>}
    </>}
  </>;
  return <section className="media-desk">{nav}
    {edition && (item || url) ? <>
      <EditionNav issue={edition} url={item?.url||url} via={context} refresh={refresh} locked={busy==='translate'}/>
      <Spread id={edition.id} back={context==='shelf'?shelfUrl(edition.id):back}>
        <div className="folio-page">{content}</div>
      </Spread>
    </> : content}
  </section>;
}
