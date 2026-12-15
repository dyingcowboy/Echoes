import React, { useEffect, useState } from 'react';
import {creditText} from './credit';
import { api, go, sourceName, type Library, type Note, type Run, type Visit } from './data';
import { TalkSources, type Conversation } from './talk';
import { isPreview, physicalEditions } from './preview';
import { Invitations, leaveGuest } from './login';
import { newThoughtId, talkTurnLink, ThoughtTrail, type ThoughtEditor } from './thoughtTrail';
import './study.css';
import {Spread, bindingStyle, notebook} from './folio';
import {SavedIssues, Notebooks} from './issueShelf';
import {ArchiveRack,archiveItems,shelfNotes,StudyCollections} from './collections';
import {StudyScene} from './studyScene';
import {Glyph} from './print';

type Thought = Note & { references?: string[]; saved_at?: string };
type Common = { library: Library; run: Run; refresh: () => Promise<void> };
type StudyProps = Common & { section: string; record: string; params: URLSearchParams };
type Spot = 'shelf' | 'desk';
const spots: Record<Spot, string> = { shelf: '书架', desk: '书桌' };
function paragraphUrl(revision: string, id: string, question?: string, from=location.hash.slice(2)) {
  const query = new URLSearchParams({from});
  if (question) query.set('q', question);
  return '#/read/' + revision + '/' + id + '?' + query;
}
const readUrl = (v: Visit) => paragraphUrl(v.revision, v.id, v.questions[0]);
const noteUrl = (id: string) => '#/study/note/' + id;
const date = (v: string) => new Date(v).toLocaleDateString('zh-CN');
const textOf = (v: Visit) => v.translation || v.original;

function ThoughtLink({ note }: { note: Thought }) {
  const preview = note.latest_thought || note.personal || note.body;
  return <a href={noteUrl(note.id)}>{note.turn_id ? '尤里卡时刻' : '手记'} · {note.caption || preview.slice(0, 55)}</a>;
}

function Origin({ visit }: { visit: Visit }) {
  return <a href={readUrl(visit)}>{visit.title} · 第 {visit.ordinal + 1} 段 ↗</a>;
}

function Collection({ library, run, refresh }: Common) {
  const [choice, setChoice] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const options = library.visits.filter(v => !library.placements.some(p => p.paragraph_id === v.id)).sort((a,b) => Number(b.marked) - Number(a.marked));
  const picked = options.find(v => v.id === choice) || options[0];
  const occupied = (spot: Spot) => library.placements.some(p => p.spot === spot);
  const act = (spot: Spot, paragraph?: string) => run(async () => {
    setPending(true);
    try {
      await api('room/' + spot + (paragraph ? '/' + paragraph : ''), paragraph ? 'PUT' : 'DELETE');
      await refresh();
      setMessage(paragraph ? '已摆上' + spots[spot] : '已从房间撤下');
    } finally { setPending(false); }
  });
  return <>
    <div className="room-columns"><section><h2>一起打理</h2>
      {picked ? <><p>尤利西斯<br/>「你{picked.marked ? '摘下了' : '读过'}这段文字，要在房间里给它留个位置吗？」</p>
        <label>选一段读过的文字<select value={picked.id} onChange={e => setChoice(e.target.value)}>{options.map(v => <option key={v.id} value={v.id}>{v.title} · 第 {v.ordinal + 1} 段</option>)}</select></label>
        <blockquote>{textOf(picked)}</blockquote>
        {(Object.keys(spots) as Spot[]).filter(spot => !occupied(spot)).map(spot => <button key={spot} disabled={pending} onClick={() => act(spot, picked.id)}>摆上{spots[spot]}</button>)}
        {library.placements.length === 2 && <p>两个位置都有藏品，可先撤下一件。</p>}</> :
        <p>{library.visits.length ? '读过的这些段落已经摆好了。' : '读到喜欢的一段后，可以和尤利西斯一起把它摆进来。'} <a href="#/roam">去漫游 →</a></p>}
    </section><section><h2>我的陈列</h2>
      {!library.placements.length && <p>书架和书桌各留了一个位置。</p>}
      {library.placements.map(p => {
        const spot = p.spot as Spot, other: Spot = spot === 'shelf' ? 'desk' : 'shelf';
        const visit = library.visits.find(v => v.id === p.paragraph_id);
        return <article key={spot}><small>{spots[spot]} · {visit && sourceName(visit.url)}</small>
          {visit && <p><Origin visit={visit} /></p>}
          {!occupied(other) && <button disabled={pending} onClick={() => act(other, p.paragraph_id)}>移到{spots[other]}</button>}
          <button disabled={pending} onClick={() => act(spot)}>撤下</button></article>;
      })}
    </section></div><p role="status">{message}</p>
  </>;
}

type Subscription = {enabled:boolean;version:number;feeds:string[];topics:string[];muted:string[];
  following:{name:string;url:string}[];muted_names:Record<string,string>};
type Changes = Partial<Pick<Subscription,'enabled'|'feeds'|'topics'|'muted'>>;
const channels=['RSS','即刻','小宇宙'] as const;
type Channel=typeof channels[number];
const prompts={RSS:'公开 RSS / Atom 地址',即刻:'即刻圈子或个人主页链接',小宇宙:'小宇宙播客或单集链接'};
const channelNames:Record<string,string>={
  'web.okjike.com/topic':'即刻圈子','web.okjike.com/u':'即刻主页',
  'm.okjike.com/topics':'即刻圈子','m.okjike.com/users':'即刻主页',
  'www.xiaoyuzhoufm.com/podcast':'小宇宙播客','www.xiaoyuzhoufm.com/episode':'小宇宙单集',
  'xiaoyuzhoufm.com/podcast':'小宇宙播客','xiaoyuzhoufm.com/episode':'小宇宙单集'
};

function SourceLabel({url}:{url:string}){
  const address=url.replace(/^https:\/\//,'');
  const name=channelNames[address.slice(0,address.lastIndexOf('/'))];
  return name?<a href={url} target="_blank" rel="noreferrer" title={url}>{name} · {address.slice(-6)} ↗</a>
    :<span>{address}</span>;
}

function publicChannel(channel:Channel,text:string) {
  try{
    const url=new URL(text);
    if(url.protocol!=='https:'||url.username||url.password||url.port||/[\\\s]/.test(text))return '';
    const host=url.hostname,path=url.pathname.replace(/\/$/,'');
    if(channel==='RSS')return /(^|\.)(okjike|xiaoyuzhoufm)\.com$/.test(host)?'':text;
    const matches=channelNames[host+path.slice(0,path.lastIndexOf('/'))]?.startsWith(channel);
    // Sharing parameters are unnecessary for a public channel. The server validates its ID.
    return matches?url.origin+path:'';
  }catch{return '';}
}

function AddSource({feeds,pending,add}:{feeds:string[];pending:boolean;add:(url:string,clear:()=>void)=>void}){
  const [channel,setChannel]=useState<Channel>('RSS');
  const [address,setAddress]=useState(''),[error,setError]=useState('');
  function clear(){setAddress('');setError('');}
  return <form noValidate onSubmit={e=>{
    e.preventDefault();
    const url=publicChannel(channel,address.trim());
    if(!url)setError('请粘贴'+prompts[channel]+'。');
    else if(feeds.includes(url))setError('已添加这个来源。');
    else add(url,clear);
  }}>
    <div className="source-types" role="group" aria-label="来源类型">
      {channels.map(name=><button type="button" key={name} aria-pressed={channel===name} disabled={pending}
        onClick={()=>{if(name!==channel){setChannel(name);clear();}}}>{name}</button>)}
    </div>
    <div className="subscription-line">
      <input type="url" autoComplete="off" maxLength={2048} value={address} disabled={pending}
        aria-label={prompts[channel]} placeholder={prompts[channel]} onChange={e=>{setAddress(e.target.value);setError('');}}/>
      <button disabled={pending||!address.trim()}>添加</button>
    </div>
    {error&&<span role="alert">{error}</span>}
  </form>;
}

function Subscriptions({run,refresh}:Pick<Common,'run'|'refresh'>) {
  const [current,setCurrent]=useState<Subscription|null>(null);
  const [keywords,setKeywords]=useState('');
  const [pending,setPending]=useState(false);
  function update(changes?:Changes,done?:()=>void){
    if(pending)return;
    setPending(true);
    run(async()=>{
      try{
        const path='bulletin/settings';
        // Only the submitted action joins the saved settings. Other edits stay on the device.
        const value=changes && current ? await api<Subscription>(path,'PUT',{
          version:current.version,enabled:current.enabled,feeds:current.feeds,
          topics:current.topics,muted:current.muted,...changes
        }) : await api<Subscription>(path);
        setCurrent(value);
        if(!changes || changes.topics || changes.enabled!==undefined)setKeywords(value.topics.join('、'));
        done?.();
        if(changes)await refresh();
      }finally{setPending(false);}
    });
  }
  return <details className="subscriptions" onToggle={e=>{
    if(e.target===e.currentTarget && e.currentTarget.open)update();
  }}>
    <summary>每日选读</summary>
    {current&&<>
      <div className="subscription-line">
        <strong>{current.enabled?'自动跟踪':'已暂停'}</strong>
        <button type="button" disabled={pending} onClick={()=>update({enabled:!current.enabled})}>
          {current.enabled?'暂停每日选读':'开启每日选读'}
        </button>
      </div>
      {current.following.map(({name,url})=><div className="subscription-line" key={url}>
        <span>{name}</span>
        <button type="button" aria-label={'停跟 '+name} disabled={pending}
          onClick={()=>update({muted:[...current.muted,url]})}>停跟</button>
      </div>)}
      {current.muted.map(url=>{
        const name=current.muted_names[url]||sourceName(url);
        return <div className="subscription-line" key={url}>
          <span className="muted">{name}</span>
          <button type="button" aria-label={'恢复 '+name} disabled={pending}
            onClick={()=>update({muted:current.muted.filter(item=>item!==url)})}>恢复</button>
        </div>;
      })}
      <details className="chosen-sources">
        <summary>自选来源{current.feeds.length>0 && ' · '+current.feeds.length+'/8'}</summary>
        {current.feeds.map(url=><div className="subscription-line" key={url}>
          <SourceLabel url={url}/>
          <button type="button" aria-label={'移除 '+url} disabled={pending}
            onClick={()=>update({feeds:current.feeds.filter(item=>item!==url)})}>移除</button>
        </div>)}
        {current.feeds.length<8 && <AddSource key={String(current.enabled)} feeds={current.feeds} pending={pending}
          add={(url,clear)=>update({feeds:[...current.feeds,url]},clear)}/>}
      </details>
      <details className="subscription-topics">
        <summary>关注的关键词</summary>
        <form onSubmit={e=>{e.preventDefault();update({topics:keywords.split(/[,，、\n]/).map(t=>t.trim()).filter(Boolean)});}}>
          <div className="subscription-line">
            <input name="topics" aria-label="关注的关键词" value={keywords} disabled={pending}
              placeholder="用逗号分隔" onChange={e=>setKeywords(e.target.value)}/>
            <button disabled={pending||keywords===current.topics.join('、')}>保存关键词</button>
          </div>
        </form>
      </details>
    </>}
  </details>;
}

function Settings({library,run,refresh}: Common) {
  return <section className="study-settings">
    <a href="#/study">← 书房</a><h1>设置</h1>
    <h2>书房</h2>
    <nav aria-label="书房收藏" className="room-menu">
      <a href="#/study/reunion">书架</a>
      <a href="#/study/thoughts">阅读档案</a>
      <a href="#/study/room">布置与陈列</a>
    </nav>
    {physicalEditions && 'bulletin' in library && <Subscriptions run={run} refresh={refresh}/>}
    <h2>账号与退出</h2>
    {!physicalEditions && <p>书房仅自己可见。</p>}
    {library.can_invite === true && <Invitations/>}
    {library.guest_expires_at ? <>
      <p>游客书房 · {new Date(library.guest_expires_at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})} 到期</p>
      <button onClick={()=>run(leaveGuest)}>退出体验并清空书房</button>
    </> : !isPreview && <button onClick={()=>run(async()=>{
      await api('session','DELETE');window.dispatchEvent(new Event('echoes-sign-out'));
    })}>退出登录</button>}
  </section>;
}

function ReunionTabs({ section }: { section: string }) {
  return <><a href="#/study">← 书房首页</a><p className="eyeline">书房　/　阅读档案</p><h1>重逢</h1>
    <nav className="room-menu" aria-label="重逢视图">{[['reunion','书架'], ['marks','摘录'], ['thoughts','思想'], ['issues','专题'], ['media','影音']].map(([key,label]) =>
      <a key={key} aria-current={section === key ? 'page' : undefined} href={'#/study/' + key}>{label}</a>)}</nav></>;
}

function ShelfRow({section,title,count,children}:{section:string;title:string;count:number;children:React.ReactNode}) {
  return <section className="shelf-row" id={'row-'+section}>
    <h2><a href={'#/study/'+section} aria-label={title}>{title}<small>{count}</small><Glyph name="next"/></a></h2>
    {count>0 && <div className="shelf-items">{children}</div>}
  </section>;
}

function Bookcase({library,refresh,params}:Pick<StudyProps,'library'|'refresh'|'params'>) {
  const notes=shelfNotes(library.notes);
  const row=params.get('row');
  useEffect(()=>{
    if (!row) return;
    const frame=requestAnimationFrame(()=>document.getElementById('row-'+row)?.scrollIntoView?.({block:'center'}));
    return ()=>cancelAnimationFrame(frame);
  },[row]);
  return <div className="bookcase">
    <header><a href="#/study"><Glyph name="back"/>书房</a><h1>书架</h1></header>
    <SavedIssues issues={library.issues} selected={params.get('issue')||''} refresh={refresh}/>
    <ShelfRow section="thoughts" title="我的手记" count={notes.length}>
      {notes.map((note,i)=>{
        const book=notebook(note,notes.length-i);
        return <a key={note.id} className="shelf-journal" href={noteUrl(note.id)+'?from=shelf'} style={bindingStyle(book)}>
          <small>№ {book.number}</small><strong>{book.title}</strong><span className="folio-print"/>
        </a>;
      })}
    </ShelfRow>
    {(['marks','media','issues'] as const).map(section=>{
      const rows=archiveItems(library,section,true);
      return <ShelfRow key={section} section={section} count={rows.length}
        title={{marks:'我的摘录',media:'影音收藏',issues:'往期专题'}[section]}>
        {rows.map(({book,face,href})=><a key={book.id} href={href} aria-label={book.title} style={bindingStyle(book)}
          className={{marks:'shelf-quote',media:'shelf-album',issues:'shelf-magazine'}[section]}>{face}</a>)}
      </ShelfRow>;
    })}
  </div>;
}

function ReadingArchive({section,library,params}:Pick<StudyProps,'section'|'library'|'params'>) {
  const [searching,setSearching]=useState(false);
  const notes=shelfNotes(library.notes);
  const canSearch=section==='media'||section==='issues';
  return <div className="bookcase reading-archive">
    <header><a href={'#/study/reunion?row='+section}><Glyph name="back"/>书架</a><h1>阅读档案</h1>
      {canSearch && <button type="button" aria-expanded={searching} aria-label={searching?'关闭搜索':'搜索收藏'} onClick={()=>setSearching(!searching)}>
        <Glyph name={searching?'close':'search'}/>
      </button>}
    </header>
    <nav aria-label="阅读档案分类">
      {[['thoughts','思想'],['marks','摘录'],['media','影音'],['issues','专题']].map(([key,title])=>
        <a key={key} aria-current={section===key?'page':undefined} href={'#/study/'+key}>{title}</a>)}
    </nav>
    {section==='marks'||section==='media'||section==='issues'?
      <ArchiveRack section={section} library={library} params={params} searching={searching}/>:
      notes.length?<Notebooks notes={notes} selected={params.get('note')||''}/>:
        <section className="saved-issues"><div className="empty-shelf"><h2>思想手记　0</h2></div>
          <div className="issue-tools"><a className="read-issue" href="#/study/note/new">写点什么</a></div></section>}
  </div>;
}

function Shelf({ library, refresh, run, params }: Common & {params: URLSearchParams}) {
  const [topics, setTopics] = useState<{article_id:string; kind:string; theme:string}[]>([]);
  useEffect(() => { let active = true; run(async () => {const result = await api<typeof topics>('study/topics'); if (active) setTopics(result);}); return () => { active = false; }; }, []);
  const groups = new Map<string, Visit[]>();
  library.visits.forEach(v => groups.set(v.article_id, [...(groups.get(v.article_id) || []), v]));
  const theme = params.get('theme') || '', kind = params.get('kind') || '', order = params.get('order') || '';
  const books = Array.from(groups.values()).map(visits => {
    const tags = topics.filter(t => t.article_id === visits[0].article_id);
    return {visits, kinds: [...new Set(tags.map(t => t.kind).filter(Boolean))], themes: [...new Set([...tags.map(t => t.theme), ...visits.flatMap(v => v.questions)].filter(Boolean))]};
  });
  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    go('study/reunion?' + next);
  }
  const visible = books.filter(b => (!theme || b.themes.includes(theme)) && (!kind || (b.kinds.length ? b.kinds : ['未标注']).includes(kind)));
  if (order === 'older') visible.reverse();
  const notes: Thought[] = library.notes;
  return <>
    <h2>阅读足迹</h2><p>展开一篇读过的文章，找回原段、摘录和想法。</p>
    {books.length > 0 && <div className="shelf-filters">
      <label>体裁<select value={kind} onChange={e=>change('kind',e.target.value)}><option value="">全部体裁</option>{[...new Set(books.flatMap(b=>b.kinds.length?b.kinds:['未标注']))].map(k=><option key={k}>{k}</option>)}</select></label>
      <label>主题<select value={theme} onChange={e=>change('theme',e.target.value)}><option value="">全部主题</option>{[...new Set(books.flatMap(b=>b.themes))].map(k=><option key={k}>{k}</option>)}</select></label>
      <label>阅读时间<select value={order} onChange={e=>change('order',e.target.value)}><option value="">最近读过</option><option value="older">最早读过</option></select></label>
    </div>}
    {!visible.length && <p>{books.length ? '没有符合筛选的文章。' : '还没有阅读足迹。'} <a href={books.length?'#/study/reunion':'#/roam'}>{books.length?'清空筛选':'去漫游'}</a></p>}
    {visible.map(({visits}) => {const recent = visits[0]; return <details className="shelf-book" key={recent.article_id}>
      <summary><small>{creditText(recent)} · {date(recent.visited_at)}</small><strong>{recent.title}</strong>
        <span>上次读到第 {recent.ordinal+1} 段 · {visits.length} 段足迹 · {visits.filter(v=>v.marked).length} 处摘录</span></summary>
      <p><a href={readUrl(recent)}>接着读第 {recent.ordinal+1} 段 →</a></p>
      {visits.map(v=><article key={v.id}><small>{v.marked?'已摘录':'已读'} · 第 {v.ordinal+1} 段</small><blockquote>{textOf(v)}</blockquote><Origin visit={v}/>
        {v.questions.map(q=><p key={q}>当时的问题 · <a href={'#/talk/'+v.id+'?q='+encodeURIComponent(q)}>{q}</a></p>)}
        {notes.filter(n=>n.references?.includes(v.id) || n.paragraph_id === v.id).map(n=><p key={n.id}><ThoughtLink note={n}/></p>)}
        <p><button className="quiet" onClick={()=>{if(window.confirm('移除这段足迹？该段摘录、问题关联和房间陈列也会移除，写过的手记会保留。')) run(async()=>{await api('visits/'+v.id,'DELETE');await refresh();});}}>移除这段足迹</button></p>
      </article>)}
    </details>;})}
  </>;
}

function NoteDetail({ library, record, refresh, run, params }: StudyProps) {
  const note: Thought | undefined = library.notes.find(n=>n.id===record);
  const isNew=record==='new', ticket=Boolean(note?.turn_id);
  const withTrail = physicalEditions && !isNew;
  const [editor,setEditor]=useState<ThoughtEditor>(isNew?'original':null);
  const [body,setBody]=useState(ticket?note?.personal || '':note?.body || '');
  const [title,setTitle]=useState(note?.caption || ''),[busy,setBusy]=useState(false);
  const [turn,setTurn]=useState<Conversation|null>(null);
  const [id]=useState(()=>isNew ? newThoughtId() : record);
  useEffect(()=>{let active=true;if(note?.turn_id)run(async()=>{const result=await api<Conversation>('dialogue/'+note.turn_id);if(active)setTurn(result);});return()=>{active=false;};},[note?.turn_id]);
  if(!isNew && !note)return <p>这条想法已移除。<a href="#/study/thoughts">回到思想</a></p>;
  const v=library.visits.find(v=>v.id===note?.paragraph_id);
  const editLabel = ticket ? (note?.personal ? '编辑补记' : '写下我的想法') : '编辑手记';

  function saveOriginal(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    run(async () => {
      try {
        await api('thoughts/'+id,'PUT',{body,caption:title});
        await refresh();
        setEditor(null);
        go('study/note/'+id);
      } finally { setBusy(false); }
    });
  }

  function cancelOriginal() {
    if (isNew) return go('study/thoughts');
    setEditor(null);
    setBody(ticket ? note?.personal || '' : note?.body || '');
    setTitle(note?.caption || '');
  }

  const original = <>
    {editor==='original' ? <form onSubmit={saveOriginal}>
      {!ticket && <label>标题（选填）<input value={title} disabled={busy} onChange={e=>setTitle(e.target.value)} maxLength={240}/></label>}
      <label>{ticket?'我的补记':'我的想法'}<textarea value={body} disabled={busy} onChange={e=>setBody(e.target.value)} maxLength={18000} autoFocus/></label>
      <div>
        <button disabled={busy || (!ticket && !body.trim())}>保存想法</button>
        <button type="button" disabled={busy} onClick={cancelOriginal}>取消</button>
      </div>
    </form> : <section>
      {(!ticket || note?.personal) && <>
        <small>{ticket?'我 · 读者补记':'我 · 读者手记'}</small>
        <p className="thought-prose">{ticket?note?.personal:note?.body}</p>
      </>}
      {!editor && <button className="quiet" onClick={()=>setEditor('original')}>{editLabel}</button>}
    </section>}
    {ticket && <section><small>尤利西斯 · 当时的联想</small><blockquote>{note?.body}</blockquote>
      {turn&&<><p>当时的问题 · {turn.question}</p><TalkSources turn={turn} thoughtId={withTrail ? record : undefined}/></>}
      {withTrail && turn && turn.paragraphs.length>0 && Object.keys(turn.candidate?.quotes || {}).some(key=>key.startsWith('turn:')) &&
        <details><summary>当时聊到的原段</summary>
          {turn.paragraphs.map(p=><p key={p.id}><a href={paragraphUrl(p.revision,p.id)}>{p.title} · 第 {p.ordinal+1} 段 ↗</a></p>)}
        </details>}
      {withTrail && note?.turn_id && <a href={talkTurnLink(note.turn_id,{thought:record})}>回到最初的对谈 ↗</a>}
    </section>}
    {note?.paragraph_id && note.revision && <section><h2>当时的原段</h2>{v&&<blockquote>{textOf(v)}</blockquote>}<a href={paragraphUrl(note.revision,note.paragraph_id)}>{note.title} · 回到原段 ↗</a></section>}
  </>;
  const shelf=params.get('from')==='shelf';
  const back=shelf?'#/study/reunion?row=thoughts':'#/study/thoughts'+(isNew?'':'?note='+encodeURIComponent(record));
  const notes=shelfNotes(library.notes);
  const journal=note && physicalEditions ? notebook(note,notes.length-notes.indexOf(note)) : null;
  const head=<><p className="eyeline">{ticket?'尤里卡时刻':'读者手记'}{note?.saved_at?' · '+date(note.saved_at):''}</p>
    <h1>{isNew?'写点什么':note?.caption || (ticket?'记下的那一刻':journal?.title||'我的想法')}</h1></>;
  const entries=<>
    {withTrail ? <ThoughtTrail noteId={record} editor={editor} setEditor={setEditor} refresh={refresh} run={run}>{original}</ThoughtTrail> : original}
    {!editor && <button className="quiet" onClick={()=>{
      if(window.confirm(withTrail?'移除整条思想和所有续写？':'从思想中移除这条记录？'))run(async()=>{await api('notes/'+record,'DELETE');await refresh();go('study/thoughts');});
    }}>{withTrail?'移除整条思想':'移除这一条'}</button>}
  </>;
  return <><a href={back}>{shelf?'← 放回书架':'← 重逢 · 思想'}</a>
    {journal ? <Spread id={record} back={back} style={bindingStyle(journal)}>
      <header>{head}<span className="folio-print"/></header>
      <div className="folio-page">{entries}</div>
    </Spread> : <>{head}{entries}</>}
  </>;
}

type WikiPage = { sources:Visit[]; changes:{id:number;summary:string;withdrawn:boolean;created_at:string}[] };

function Wiki({run,record}:Common & {record:string}) {
  const [page,setPage]=useState<WikiPage|null>(null),[editor,setEditor]=useState(false),[draft,setDraft]=useState('');
  const [busy,setBusy]=useState(false);
  const [entries,setEntries]=useState<{article_id:string;title:string;url:string}[]|null>(null);
  const [search,setSearch]=useState('');
  useEffect(()=>{let active=true;run(async()=>{
    if(record){const next=await api<WikiPage>('wiki/'+record);if(active)setPage(next);}
    else {const next=await api<NonNullable<typeof entries>>('wiki');if(active)setEntries(next);}
  });return()=>{active=false;};},[record]);
  if(!record){
    const words=search.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const visible=entries?.filter(v=>words.every(word=>(v.title+' '+v.url).toLowerCase().includes(word)));
    return <><a href="#/study">← 书房首页</a><p className="eyeline">书房　/　知识条目</p><h1>知识条目</h1>
      <label>查找条目<input type="search" placeholder="篇名或出处" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <h2>来自阅读的材料知识</h2>{!entries?<p>正在整理条目…</p>:!visible?.length&&<p>{search?'没有匹配的条目。':'这里还没有可查阅的条目。'}</p>}
      {visible?.map(v=><p key={v.article_id}><a href={'#/study/wiki/'+v.article_id}>{v.title}</a> <small>· {creditText(v)}</small></p>)}</>;
  }
  if(!page)return <p>正在打开条目…</p>;
  const latest=page.changes[0],withdrawn=latest?.withdrawn;
  const update=(remove=false)=>{setBusy(true);run(async()=>{try{await api('wiki/'+record,remove?'DELETE':'PUT',remove?undefined:{summary:draft});setPage(await api('wiki/'+record));setEditor(false);}finally{setBusy(false);}});};
  return <><a href="#/study/wiki">← 知识条目</a><p className="eyeline">书房　/　知识条目</p><h1>{page.sources[0]?.title || '阅读条目'}</h1>
    {withdrawn?<p>这条知识记录已撤销。保留历史修订与原文依据。</p>:<><small>根据已读原段自动整理 · 原文依据</small><blockquote>{page.sources[0] && textOf(page.sources[0])}</blockquote>
      {latest&&<section><h2>我的修订</h2><p className="thought-prose">{latest.summary}</p></section>}</>}
    {editor?<form onSubmit={e=>{e.preventDefault();update();}}><label>修订内容<textarea required maxLength={4000} value={draft} onChange={e=>setDraft(e.target.value)}/></label><div><button disabled={busy || !draft.trim()}>保存修订</button><button type="button" onClick={()=>setEditor(false)}>取消</button></div></form>:
      <p><button onClick={()=>{setDraft(latest?.summary || (page.sources[0] ? textOf(page.sources[0]):''));setEditor(true);}}>{withdrawn?'重新编写':'修订条目'}</button>
      {!withdrawn && <button disabled={busy} onClick={()=>{if(confirm('撤销这一条知识记录？原文与修订历史会保留。'))update(true);}}>撤销条目</button>}</p>}
    <h2>原文依据</h2>{page.sources.map(v=><p key={v.id}><Origin visit={v}/></p>)}
    {page.changes.length>0 && <details><summary>修订历史</summary>{page.changes.map(c=><article key={c.id}><small>{date(c.created_at)} · {c.withdrawn?'读者撤销':'读者修订'}</small><p>{c.summary}</p></article>)}</details>}
  </>;
}

export function Study(props:StudyProps) {
  const {library,run,refresh,section,record,params}=props;
  const notes:Thought[]=library.notes;
  let content:React.ReactNode;
  if(section==='note') content=<NoteDetail key={record} {...props}/>;
  else if(section==='wiki') content=<Wiki key={record} {...props}/>;
  else if(section==='settings') content=<Settings {...props}/>;
  else if(physicalEditions && section==='reunion') content=<Bookcase library={library} refresh={refresh} params={params}/>;
  else if(physicalEditions && ['thoughts','issues','marks','media'].includes(section)) content=<ReadingArchive {...props}/>;
  else if(section==='issues'||section==='media') content=<><ReunionTabs section={section}/><StudyCollections library={library} section={section}/></>;
  else if(['reunion','marks','thoughts'].includes(section)) content=<><ReunionTabs section={section}/>
    {section==='reunion'?<Shelf library={library} run={run} refresh={refresh} params={params}/>:
     section==='marks'?<><p>点一条摘录，回到当时读到的那一段。</p>{!library.visits.some(v=>v.marked)&&<p>阅读时点「摘录」，就能把它留在这里。</p>}
       {library.visits.filter(v=>v.marked).map(v=><article className="archive-entry" key={v.id}>
         <a href={readUrl(v)} className="mark-link">
         <small>{creditText(v)} · 第 {v.ordinal+1} 段 · {date(v.visited_at)} 读过</small>
         <blockquote className={/[a-z]/i.test(v.original) && !/\p{Script=Han}/u.test(v.original)?'latin-quote':undefined}>{v.original}</blockquote>
         {v.translation && <p className="translation"><small>AI 译文　</small>{v.translation}</p>}
         <span>{v.title} · 回到原段 ↗</span>
         </a>
       </article>)}</>:
     <><p>自己写下的文字，和想留住的尤里卡时刻。</p><a className="study-button" href="#/study/note/new">写点什么</a>
       {notes.map(n=><article className="archive-entry" key={n.id}><small>{n.turn_id?(n.latest_thought||n.personal?'我 · 尤里卡时刻':'尤利西斯 · 尤里卡时刻'):'我 · 读者手记'}{n.saved_at?' · '+date(n.saved_at):''}</small><p><ThoughtLink note={n}/></p></article>)}</>}
    </>;
  else return <div className={'study-pages ' + (section==='room' ? 'study-room' : 'study-home')}>
    <StudyScene library={library} run={run} refresh={refresh} arrange={section==='room'}
      collection={<Collection {...props}/>}/>
  </div>;
  return <div className="study-pages study-archive">{content}</div>;
}
