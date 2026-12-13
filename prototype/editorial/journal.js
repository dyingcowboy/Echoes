(() => {
'use strict';
const $ = (sel,root=document) => root.querySelector(sel);
const app=$('#app'), sheet=$('#sheet'), toast=$('#toast');
const esc = s => String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sources=JSON.parse($('#sources').textContent);
const pages={
 c:{title:'同一首歌，三次告别', name:'The Valedictory Anthem That Takes Us Inside Inside Llewyn Davis',author:'Nate Chinen',year:'2020.08.03',type:'随笔',film:'醉乡民谣',tags:'科恩兄弟 民谣 音乐 电影 告别 重复 歌曲 勒维恩 Inside Llewyn Davis 纽约',
 dek:'《醉乡民谣》里，一首歌先从唱片里传来，后来在饭桌边中断。到了最后，勒维恩终于一个人唱完了它。',
 reason:'从这首歌的三次出场，听见搭档迈克留下的空缺。',
 lines:[['The first instance reveals an absence …','第一次听到这首歌时，我们察觉到一个人的缺席。'],['“It’s Mike’s part,” she answers helplessly.','“那是迈克的声部。”她无助地答道。'],['What if that had been enough?','要是这样就已经足够了呢？']],
 prompts:['为什么勒维恩不肯让别人唱和声？','科恩兄弟怎样拍出一个人的孤独？']},
 p:{title:'开往诗里的公交车',name:'Jim Jarmusch on Paterson and Gimme Danger',author:'Amy Taubin',year:'2016.11–12',type:'访谈',film:'帕特森',tags:'贾木许 公交车 诗 诗歌 重复 日常 电影 创作 Jim Jarmusch Paterson',
 dek:'同一条线路，同一辆公交车。吉姆·贾木许谈《帕特森》里那些反复出现的日常，和写给某一个人的诗。',
 reason:'听贾木许自己说，拍一部电影和写一封短信有什么相似之处。',
 lines:[['Because their poems are funny, their poems are personal.','因为他们的诗很有趣，也很私人。'],['I write poetry now and then. I don’t really show it to people.','我偶尔写诗，但很少拿给别人看。']],
 prompts:['贾木许为什么把电影比作一封信？','《帕特森》里的诗是谁写的？']},
 n:{title:'一个诗人，真的独自写作吗？',name:'Jim Jarmusch’s “Paterson” and the Myth of the Solitary Artist',author:'Richard Brody',year:'2016.12.30',type:'影评',film:'帕特森',tags:'帕特森 艺术家 贾木许 诗人 诗歌 生活 电影 创作 Paterson',
 dek:'帕特森在车上写诗，也在午休时写诗。影评人理查德·布罗迪把目光转向他身边那些容易被忽略的人。',
 reason:'换个角度，看看布罗迪为什么质疑电影里的孤独诗人形象。',
 lines:[['The poems that Paterson thinks and writes are actually by Ron Padgett','帕特森构思和写下的那些诗，其实出自罗恩·帕吉特之手。']],
 prompts:['《帕特森》里的诗是谁写的？']},
 b:{title:'科恩兄弟的第一部电影',name:'How we made Blood Simple',author:'Phil Hoad',year:'2017.11.06',type:'访谈',film:'血迷宫',tags:'科恩兄弟 血迷宫 摄影 电影 初作 Coen Blood Simple',
 dek:'一台二手摄影机，一支用来筹钱的预告片。多年后，摄影师巴里·索南菲尔德回忆《血迷宫》的起点。',
 reason:'从一段片场回忆，倒回科恩兄弟还在为第一部电影筹钱的日子。',
 lines:[['I said: “I own a camera.” Joel said: “You’re hired.”','我说：“我有一台摄影机。”乔尔说：“你被录用了。”']],
 prompts:['科恩兄弟的第一部电影怎么拍的？']}
};
const seed=()=>({
  seen:{p:1,c:0,b:0}, last:'p',marks:['p:1'],notes:[{key:'p:1',body:'他明明很少给别人看，为什么还要每天写呢？'}],
  mode:'双语',size:19,skip:false,placements:{},rating:'',saved:false,supplement:'',
  threads:[{q:'电影里，反复出现的东西为什么让人难过？',origin:'c:0',moment:true,reply:'唱片里有两个人的声音。到了饭桌旁，只要有人跟着唱，你就会想到原来唱这一句的人。'}]
});
const icons={
 mic:'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>',
 roam:'<circle cx="12" cy="12" r="9.6"/><path d="m16.8 7.2-3.1 6.5-6.5 3.1 3.1-6.5z"/><path d="m16.7 7.3-4.7 4.7-1.7-1.7z" fill="currentColor"/>',
 talk:'<path d="M16.4 10.5c0 3.7-3.4 6.8-7.4 6.8a7 7 0 0 1-2.1-.3l-4 1.7 1.2-3.2a6.7 6.7 0 0 1-2.5-5c0-3.8 3.3-6.8 7.4-6.8s7.4 3 7.4 6.8Z"/><path d="M10.3 17.6c1.1 1.4 3.1 2.3 5.2 2.3l2.1-.3 3.7 1.5-1.2-3.1c1.6-1.3 2.4-2.9 2.4-4.7 0-3.3-2.5-5.9-6.5-6.5"/>',
 study:'<path d="M2.5 3h4v17h-4zM7 5h4v15H7zm5.4.7 3.8-1.1 4.1 14.2-3.8 1.1zM1 21h22M3 7h3m1 9h4m3-6 3.5-1"/>',
 search:'<circle cx="10.5" cy="10.5" r="7.8"/><path d="m16.4 16.4 5 5"/>',
 menu:'<path d="M2 8h20M2 16h20"/>',arrow:'<path d="M2 12h19m-6-6 6 6-6 6"/>',next:'<path d="m9 5 7 7-7 7"/>',back:'<path d="m15 5-7 7 7 7"/>',close:'<path d="m5 5 14 14M5 19 19 5"/>',
 up:'<path d="M12 21V3M5 10l7-7 7 7"/>',mark:'<path d="M5 3h14v18l-7-5-7 5z"/>',kept:'<path fill="currentColor" d="M5 3h14v18l-7-5-7 5z"/>',
 pen:'<path d="m4 16 13-13 4 4L8 20l-5 1zM14 6l4 4M4 16l4 4"/>',
 spark:'<path d="M12 0v24M0 12h24M4 4l16 16M20 4 4 20"/><path fill="currentColor" d="m12 5 1.4 5.6L19 12l-5.6 1.4L12 19l-1.4-5.6L5 12l5.6-1.4z"/>',
 past:'<path d="M3 10a9 9 0 1 1 1.2 7M3 4v6h6M12 6v6l4 2"/>',mobile:'<rect x="5" y="1.5" width="14" height="21" rx="2.4"/><path d="M10 19h4"/>',
};
const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[k]}</svg>`;
const goLink=(target,html,cls='',extra='')=>`<a href="#${esc(encodeURI(target))}" data-to="${esc(target)}" class="${cls}" ${extra}>${html}</a>`;
const act=(action,html,cls='',extra='')=>`<button type="button" data-act="${esc(action)}" class="${cls}" ${extra}>${html}</button>`;
const out=(url,label,cls='')=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="${cls}">${label}</a>`;
const labelled=(action,i,label,cls='')=>act(action,icon(i),'icon '+cls,`aria-label="${label}"`);
const navs={roam:'漫游',talk:'对谈',study:'书房'};
const num=i=>String(i).padStart(2,'0');
const toc=(dest,title,hint='',pre='')=>goLink(dest,`${pre}<span class="fill">${title}${hint?`<small>${hint}</small>`:''}</span>${icon('next')}`,'aside-link');
const order=n=>`<i class="no">${num(n)}</i>`;
const etch='<span class="etch" role="img" aria-label="伏在书上的黑猫，回响 AI 版画"></span>';
const cat='<span class="cat" aria-hidden="true"></span>';
const sub=(label,title,subtext='')=>`<header class="sub-top">${label?`<div class="kicker">${label}</div>`:''}<h1>${title}</h1>${subtext?`<p class="fine">${subtext}</p>`:''}</header>`;
const empty=(txt,extra='')=>`<div class="empty">${txt}<br>${extra}</div>`;
const narrow=body=>`<main class="wrap narrow">${body}</main>`;
const toggled=b=>`aria-pressed="${b}"`;
const titleLink=k=>out(sources[k].articleUrl,'原刊 ↗','text-link');
const img=k=>`<img src="${sources[k].src}" alt="${esc(sources[k].alt)}">`;
const figure=k=>`<figure class="lead">${goLink('read/'+k,img(k),'',`aria-label="阅读${pages[k].title}"`)}<figcaption>${out(sources[k].imageUrl,[sources[k].kind+' · 《'+pages[k].film+'》',sources[k].credit||sources[k].publisher].join('　')+' ↗')}</figcaption></figure>`;
const media=(k,detail='',anchor='')=>goLink('read/'+k+anchor,`${img(k)}<span class="fill"><h3>${pages[k].title}</h3><small>${detail||sources[k].publisher+' · '+pages[k].type}</small></span>${icon('arrow')}`,'media');
const topics=['电影里的日常，怎样变成诗？','从《血迷宫》到《醉乡民谣》'];
const issueLink=q=>'issue/'+encodeURIComponent(q);
const searchBar=(kind='roam',value='')=>`<form class="search" data-form="${kind}" role="search">${icon('search')}<input name="q" type="search" autocomplete="off" aria-label="${kind==='local'?'查书房':'漫游搜索'}" value="${esc(value)}" maxlength="500" required placeholder="${kind==='local'?'篇名、原句或关键词':'搜索人物、作品，或粘贴链接'}"><button class="icon" aria-label="搜索">${icon('arrow')}</button></form>`;
const social=(title,txt)=>`<details class="social"><summary>${title}<small>敬请期待</small></summary><p>${txt}</p></details>`;

// A review board hosts the same self-contained document at three real mobile viewport sizes.
const inside=document.body.dataset.start;
const host=inside?parent:window;
const data=host.__sample||(host.__sample=seed());
function safeHash(){try{return decodeURI(location.hash.slice(1))}catch{return 'roam'}}
const initial=inside?'':document.documentElement.outerHTML;
const desktop=matchMedia('(min-width: 900px)');
let view=inside?'app':desktop.matches&&!location.hash?'proof':'app';
let current=inside||safeHash()||'roam';
let historyList=[], selected=0, reveal=false, toastTimer, draft='', localOnly=false;
let selectedMovie='c', answerText='',filter='全部', noteDraft={};
const readKey=()=>current.split('/')[1]+':'+selected;
const clip=(key,translated=false)=>{const [k,i]=key.split(':');return pages[k].lines[i][+translated]};
const sourceRow=key=>{const [k,i]=key.split(':');return goLink('read/'+k+'/'+i,`<p lang="en">${esc(clip(key))}</p><small>${sources[k].publisher} · ${pages[k].title} · 短摘 ${Number(i)+1} ↗</small>`,'source')};
const notify=msg=>{clearTimeout(toastTimer);toast.textContent=msg;toastTimer=setTimeout(()=>toast.textContent='',2200)};
function change(){
  if(!inside)return;
  for(const f of host.document.querySelectorAll('iframe')) if(f.contentWindow!==window) f.contentWindow.dispatchEvent(new Event('journal:update'));
}
function proof(mode='proof'){
  view=mode;
  document.body.className='review';
  const groups=mode==='proof'?Object.keys(navs):['roam'];
  app.innerHTML=`<div class="proof"><header><h1>回响 <i>Echoes</i></h1><small class="fine">版式评审　0.25</small><span class="fill"></span>${act('proof','手机三屏','',toggled(mode==='proof'))}${act('single','单屏体验','',toggled(mode==='single'))}${act('desktop','桌面版')}${act('reset','重置样例')}</header><div class="proof-stage"></div><footer>每一屏都能点击，三屏共用一间样例书房。检索和对谈使用预置内容。</footer></div>`;
  const stage=$('.proof-stage');
  for(const start of groups){
    const frame=document.createElement('iframe'), box=document.createElement('div');
    box.className='window';frame.title=navs[start]+' · 手机预览';
    frame.srcdoc='<!doctype html>'+initial.replace('<body>',`<body data-start="${start}">`);
    box.append(frame);stage.append(box);
  }
  fitProof();
}
function fitProof(){
  if(view==='app')return;
  const stage=$('.proof-stage'), n=stage.children.length;
  const scale=Math.min(1.25,(stage.clientHeight-22)/844,(stage.clientWidth-40-parseFloat(getComputedStyle(stage).gap)*(n-1))/(390*n));
  for(const w of stage.children){w.style.width=390*scale+'px';w.style.height=844*scale+'px';w.firstChild.style.transform='scale('+scale+')'}
}
window.addEventListener('resize',fitProof);
desktop.addEventListener('change',e=>{if(!inside&&!e.matches&&view!=='app'){view='app';render()}});
function navigation(active){
  return `<nav class="mainnav" aria-label="一级导航">${Object.entries(navs).map(([k,v])=>goLink(k,icon(k)+v,'',k===active?'aria-current="page"':'')).join('')}</nav>`;
}
function mast(route){
  const active=['roam','issue'].includes(route)?'roam':['talk','history'].includes(route)?'talk':'study';
  const primary=route in navs, intro=['login','welcome','choose'].includes(route);
  const left=primary||route==='login'?goLink('talk',cat,'icon','aria-label="找尤利西斯"'):labelled('back','back','返回');
  return `<header class="mast wrap"><div class="bar">${left}${goLink('roam','回响 <i>Echoes</i>','name','aria-label="回响首页"')}${!intro?navigation(active):'<span class="fill"></span>'}${act('proof',icon('mobile')+'手机预览','desktop-preview desk-only')}${labelled('menu','menu','目录')}</div></header>`;
}
function home(){
  const k='c',p=pages[k],s=sources[k],r=data.last, now=new Date();
  return `<main class="wrap home">${searchBar()}<div class="home-grid"><section>${data.skip?empty('今日选读已收起。',act('skip','恢复选读','text-link')):`
    <div class="folio"><h2>今日选读</h2><time>${now.getFullYear()} 年 ${now.getMonth()+1} 月 ${now.getDate()} 日</time></div>
    ${figure(k)}
    ${goLink('read/c',`<h1>${p.title}</h1><p class="dek">${p.dek}</p><div class="between by"><span><i>${s.publisher}</i>　·　${p.author}</span>${icon('arrow')}</div>`,'hero')}`}
    </section><aside>
      ${r?`<section class="continue"><h2 class="rubric">接着读</h2>${media(r,sources[r].publisher+' · 短摘 '+(data.seen[r]+1),'/' +data.seen[r])}</section>`:''}
      <section class="continue past"><h2 class="rubric">往期专题</h2>${topics.map((q,i)=>toc(issueLink(q),q,'',order(i+1))).join('')}</section>
      ${social('去别人的书房做客','将来可以从共同喜欢的作品，走进主人主动开放的陈列。')}
      <div class="between endnote"><small>${act('about','关于本期')}</small>${act('skip',data.skip?'恢复选读':'跳过今日选读','text-link')}</div>
    </aside></div></main>`;
}
function matches(q,local=false){
  const s=q.toLowerCase().trim();
  const entries=local?Object.keys(data.seen):Object.keys(pages);
  if(!s)return entries;
  if(q===topics[0])return ['p','n'];
  if(q===topics[1])return ['c','b'];
  const tokens=s.split(/[\s，、]+/).filter(Boolean);
  return entries.filter(k=>{
    const p=pages[k];
    const words=[p.title,p.name,p.film,p.author,p.tags,p.dek,p.type,sources[k].publisher,...p.lines.flat(),...p.prompts].join(' ').toLowerCase();
    return tokens.every(w=>words.includes(w))||[p.film,...p.tags.split(' ').filter(w=>w.length>1)].some(t=>s.includes(t.toLowerCase()));
  });
}
function issue(q,origin){
  const isUrl=/^https?:\/\//i.test(q);
  if(isUrl){
    let url; try{url=new URL(q)}catch{return narrow(sub('漫游','链接格式有误')+searchBar('roam',q))}
    const found=Object.keys(sources).find(k=>sources[k].articleUrl===url.href);
    return narrow(sub('漫游 · 原刊导入',esc(url.hostname),'此版本仅演示链接预览，不会上传正文。')+searchBar('roam',q)+
    (found?media(found):empty('样例库未收录这篇文章。'))+out(url.href,'打开原刊 ↗','text-link'));
  }
  const keys=matches(q), filtered=keys.filter(k=>filter==='全部'||(filter==='已读')===(k in data.seen));
  const header=sub('漫游　/　专题',esc(q),keys.length?'回响选编 · '+keys.length+' 篇原刊短摘':'本次仅在四篇样例中查找。');
  const search=searchBar('roam',q);
  const from=origin?`<div class="spaced">${sourceRow(origin)}</div>`:'';
  if(!keys.length)return narrow(header+search+from+empty('样例中没有匹配的材料。')+toc(issueLink('科恩兄弟'),'试试「科恩兄弟」')+toc(issueLink('帕特森'),'试试「帕特森」'));
  const tabs=`<div class="tabs spaced">${['全部','已读','新材料'].map(t=>act('filter/'+t,t,'',toggled(filter===t))).join('')}</div>`;
  return narrow(header+search+from+tabs+(filtered.map(k=>{
    const p=pages[k],s=sources[k];
    return `<article class="article-row">
    <div class="between"><small><i>${s.publisher}</i> · ${p.type}　${p.year}</small>${titleLink(k)}</div>
    ${goLink('read/'+k,`<div class="media">${img(k)}<div class="fill"><h2>${p.title}</h2><small>${p.author}　·　回响拟题</small></div></div><p>${p.name}</p><p>${p.reason}</p>`)}
    ${goLink('read/'+k+'/0',`<span class="fine">原刊短摘　↗</span><i>“${esc(p.lines[0][0])}”</i>`,'marginal')}
    </article>`;
  }).join('')||empty('这个范围暂时没有材料。',act('filter/全部','查看全部','text-link'))));
}
function readerActions(){
  const marked=data.marks.includes(readKey());
  return `<div class="reader-actions" aria-label="当前短摘操作">
    ${act('mark',icon(marked?'kept':'mark')+(marked?'已摘录':'摘录'),'',toggled(marked))}
    ${act('write',icon('pen')+'写想法')}
    ${act('discuss',icon('talk')+'对谈')}
    ${act('explore',icon('search')+'追问')}</div>`;
}
function reading(k){
  const p=pages[k],s=sources[k];
  const back=historyList.at(-1)?.path.split('/')[0];
  return `<header class="read-bar"><div class="between wrap">
    ${act('back',icon('back')+(navs[back]||({issue:'专题',shelf:'书架',marks:'摘录',notes:'思想',room:'房间',wiki:'条目',local:'查找',entry:'条目',map:'地图'}[back]||'返回')),'back')}
    <div class="modes" role="group" aria-label="阅读语言">${['原文','双语','译文'].map(t=>act('mode/'+t,t,'',toggled(t===data.mode))).join('')}</div>
    ${act('type','Aa','icon end-icon','aria-label="字号和段落"')}</div><div class="r-progress"></div></header>
    <main class="wrap reading" style="--size:${data.size}px"><section class="read-lead">
      <div class="kicker">${s.publisher}　/　${p.type}</div><h1>${p.title}</h1>
      <p class="original-title" lang="en">${p.name}</p>
      <div class="between"><span>${p.author}　·　${p.year}</span>${titleLink(k)}</div>
      ${figure(k)}<p class="read-intro">${p.reason}</p>
      <small class="endnote">中文标题与导读由回响拟写　·　以下为 ${p.lines.length} 则原刊短摘</small>
    </section>
    ${p.lines.map(([en,zh],i)=>{
      const key=k+':'+i, marked=data.marks.includes(key);
      return `<article class="para${i===selected?' active':''}${marked?' marked':''}" data-para="${i}" tabindex="0" aria-label="短摘 ${i+1}" ${i===selected?'aria-current="location"':''}>
      <div class="meta"><span>${num(i+1)}　/　${data.mode==='双语'?'原文 · AI 译文':data.mode==='原文'?'原文':'AI 译文'}</span>${marked?icon('kept'):''}</div>
      <div class="pair">${data.mode==='译文'?'':`<p lang="en">${esc(en)}</p>`}${data.mode==='原文'?'':`<p>${zh}</p>`}</div>
      ${data.notes.map((note,index)=>note.key===key?goLink('note/'+index,'我的手记　'+esc(note.body),'marginal'):'').join('')}
      </article>`;
    }).join('')}
    <section class="reader-end"><div class="between"><small>阅读全文请前往 ${s.publisher}</small>${titleLink(k)}</div>
    <h2 class="spaced">接着往哪儿读？</h2>${p.prompts.map(q=>toc(issueLink(q)+'/'+k+':'+(p.lines.length-1),q)).join('')}
    ${media(k==='c'?'p':'c','延伸阅读 · '+sources[k==='c'?'p':'c'].publisher)}</section>${readerActions()}</main>`;
}
function activePara(i,save=true){
  selected=i;const k=current.split('/')[1];
  document.querySelectorAll('.para').forEach((p,j)=>{p.classList.toggle('active',i===j);if(i===j)p.setAttribute('aria-current','location');else p.removeAttribute('aria-current')});
  $('.r-progress').style.width=(100*(i+1)/pages[k].lines.length)+'%';
  $('.reader-actions').outerHTML=readerActions();
  if(save&&(data.seen[k]!==i||data.last!==k)){data.seen[k]=i;data.last=k;change()}
}
function pinLine(action){
  const i=selected,prev=$('.para.active').getBoundingClientRect().top;
  action();repaint();
  const pos=$('.para.active').getBoundingClientRect().top;
  if(prev<innerHeight-63)window.scrollBy(0,pos-prev);
  activePara(i);
}
function jump(i){
  const p=$('.para[data-para="'+i+'"]');if(!p)return;
  activePara(i);p.scrollIntoView({block:'start'});p.focus({preventScroll:true});
}
let watching=false;
addEventListener('scroll',()=>{
  if(watching||!current.startsWith('read/')||!$('.reading')||sheet.open)return;
  watching=true;requestAnimationFrame(()=>{
    watching=false;
    const a=[...document.querySelectorAll('.para')];
    if(!a.length)return;
    const bounds=a[selected]?.getBoundingClientRect();
    if(bounds&&bounds.bottom>86&&bounds.top<innerHeight-90)return;
    const i=a.findIndex(p=>p.getBoundingClientRect().bottom>86&&p.getBoundingClientRect().top<innerHeight-90);
    if(i>=0)activePara(i);
  });
});
const momentTitle='歌和诗，写给哪一个人？';
const momentText='贾木许很少把诗给人看，勒维恩却曾和另一个人合唱。把两句话放在一起，我开始好奇，创作时心里那个特定的听众，和坐在台下的听众，究竟有什么不同？';
function moment(){
  return `<h2>${momentTitle}</h2><p>${momentText}</p><div class="stack spaced">${sourceRow('c:1')}${sourceRow('p:1')}</div>`;
}
function talk(origin,id){
  const turn=data.threads[id], has=turn?.moment||false;
  const start=!turn&&!origin;
  return `<main class="wrap chat">
   ${start?`<section class="intro-cat">${etch}<h1>尤利西斯 <i>Ulysses</i></h1><p>《醉乡民谣》里，哪一次歌声停下来的时候，你最舍不得？</p></section>`:`
     <div class="between">${act('back',icon('back')+(origin?'回到原段':'返回'),'back')}${goLink('talk','新的对谈','text-link')}</div>
     ${origin?`<div class="stack">${sourceRow(origin)}</div>`:''}
     ${turn?`<section class="ask"><small>我</small><h2>${esc(turn.q)}</h2></section>
       <article class="answer"><div class="row">${cat}<b>尤利西斯</b><small>对谈样例</small></div><p>${esc(turn.reply)}</p>
       ${turn.origin&&!origin?sourceRow(turn.origin):''}</article>`:`<h2 class="spaced">从这句话聊起</h2><p class="spaced">${esc(clip(origin,true))}</p>`}`}
   ${start?`<div class="chat-links">
    ${act('lastMoment',icon('spark')+'<span class="fill">尤里卡时刻</span><small>回看上次</small>'+icon('next'),'aside-link')}
    ${toc('history','过去的对谈','',icon('past'))}</div>
    ${social('和好友的 AI 对谈','好友的共读者仍在筹备中。现在只有你和尤利西斯。')}`:`<section class="aha">
    ${act('reveal',icon('spark')+'<span class="fill">尤里卡时刻</span>'+(has?icon('next'):'<small>尚未点亮</small>'),'spark',has?`aria-expanded="${reveal}"`:'disabled')}
    ${has&&reveal?`<div class="moment">${moment()}<div class="row feedback">${['有启发','没感觉'].map(t=>act('rate/'+t,t,'',toggled(data.rating===t))).join('')}</div>
    <div class="row">${data.saved?goLink('ticket','已记下 · 去思想查看 →','text-link'):act('keep','记下这一刻','cta')}${act('reveal','收起','text-link')}</div></div>`:''}</section>`}
    <div class="composer"><form data-form="talk"><div class="compose-mode"><label><input type="checkbox" id="only" ${localOnly?'checked':''}>只查书房</label><span class="fill"></span>${goLink('wiki','知识条目 ↗')}</div>
    <div class="compose-line"><textarea rows="1" aria-label="写下你的问题" name="q" placeholder="${localOnly?'在书房里找找':turn?'接着聊…':'想聊点什么？'}" maxlength="500" required>${esc(draft)}</textarea>${labelled("previewVoice","mic","语音输入")}<button class="send" aria-label="发送">${icon('up')}</button></div></form></div>
   </main>`;
}
function historyPage(){
  return narrow(sub('对谈','过去的对谈')+data.threads.map((t,i)=>toc('talk/-/'+i,esc(t.q),t.moment?'尤里卡时刻':'与尤利西斯对谈')).reverse().join(''));
}
function roomArt(full=false){
  return `<div class="room" role="group" aria-label="窗边书房和黑猫，回响 AI 版画">${!full?goLink('room','','','aria-label="进入房间"'):''}
    ${goLink('talk','','cat-hit','aria-label="和尤利西斯聊聊"')}
    ${Object.entries(data.placements).map(([spot,key])=>goLink('read/'+key.replace(':','/'),icon('mark'),'spot '+spot,`aria-label="读${spot==='desk'?'桌上':'架上'}的短摘"`)).join('')}</div>`;
}
function study(){
  const k=data.last;
  return `<main class="wrap">
    <div class="between study-title"><div><h1>我的书房</h1><i>Ex Libris</i></div>${goLink('local',icon('search'),'icon','aria-label="查书房"')}</div>
    <div class="study-grid"><section>${roomArt()}<div class="room-caption between">${goLink('room','进入房间'+icon('arrow'))}${goLink('talk','和尤利西斯聊聊','fine')}</div></section>
    <aside><div class="contents">${toc('shelf','重逢','书架 · 摘录 · 思想',order(1))}${toc('map','文化地图','文化画像 · 知识条目',order(2))}</div>
    <div class="between">${goLink('settings','公开设置','text-link')}<small>仅自己可见</small></div>
    ${k?`<section class="continue"><h2 class="rubric">最近读到</h2>${media(k,sources[k].publisher+' · 短摘 '+(data.seen[k]+1),'/'+data.seen[k])}</section>`:''}</aside></div></main>`;
}
function room(){
  const keys=Object.keys(data.seen).map(k=>k+':'+data.seen[k]);
  return `<main class="wrap">${sub('书房','我的房间')}<div class="room-pane"><section>${roomArt(true)}<div class="between"><small>AI 版画 · 回响</small>${goLink('talk','和尤利西斯聊聊','text-link')}</div></section>
    <div class="spaced"><h2>一起打理</h2><p class="fine">选一段读过的话，摆在书架或书桌上。</p>
    ${['shelf','desk'].map((spot,i)=>{
      const key=data.placements[spot];
      return `<section class="shelf-item"><h3>${i?'书桌':'书架'}</h3>${key?`${sourceRow(key)}<div>${act('unplace/'+spot,'撤下','text-link')}</div>`:`<form data-form="place"><input type="hidden" name="spot" value="${spot}"><label class="field"><select name="key" aria-label="选择${i?'书桌':'书架'}陈列">${keys.filter(k=>!Object.values(data.placements).includes(k)).map(k=>`<option value="${k}">${esc(clip(k,true))}</option>`).join('')}</select></label><button class="text-link">摆在${i?'书桌':'书架'}上 →</button></form>`}</section>`;
    }).join('')}</div></div></main>`;
}
function notes(q=''){
  const saved=data.saved&&(!q||[momentTitle,momentText,data.supplement].join(' ').includes(q))?toc('ticket',momentTitle,'尤里卡时刻 · 已记下',icon('spark')):'';
  return saved+data.notes.map((n,i)=>n.body.includes(q)?`<article class="shelf-item">${goLink('note/'+i,`<small>手记　·　${n.key?pages[n.key[0]].title:'独立写作'}</small><p>${esc(n.body)}</p>`)}</article>`:'').reverse().join('');
}
function archive(route){
  const head=sub('书房　/　阅读档案','重逢');
  const tabs=`<nav class="tabs">${Object.entries({shelf:'书架',marks:'摘录',notes:'思想'}).map(([k,v])=>goLink(k,v,'',k===route?'aria-current="page"':'')).join('')}<span class="fill"></span>${goLink('local',icon('search'),'icon end-icon','aria-label="查书房"')}</nav>`;
  let body;
  const keys=[data.last,...Object.keys(data.seen).filter(k=>k!==data.last)].filter(Boolean);
  if(route==='shelf')body=keys.map(k=>media(k,sources[k].publisher+' · 短摘 '+(data.seen[k]+1),'/'+data.seen[k])).join('')||empty('还没有读过的文章。',goLink('roam','去漫游','text-link'));
  if(route==='marks')body=data.marks.map(key=>`<div class="shelf-item">${sourceRow(key)}<p>${esc(clip(key,true))}</p>${act('unmark/'+key,'取消摘录','text-link')}</div>`).reverse().join('')||empty('读到想留下的话，点「摘录」就能在这里找到。');
  if(route==='notes')body=`<div class="between"><small>手记与主动留下的联想</small>${act('new','写点什么','text-link')}</div>`+(notes()||empty('还没有留下想法。'));
  return narrow(head+tabs+body);
}
function notebook(id){
  const n=data.notes[id];
  return narrow(!n?empty('这条手记已移除。',goLink('notes','回到思想','text-link')):sub('重逢　/　思想','我的手记')+
    `<div class="shelf-item"><p>${esc(n.body)}</p><div class="row">${act('edit/'+id,'继续写','text-link')}${act('remove/'+id,'移除','text-link')}</div></div>${n.key?`<div class="spaced"><h3>当时的原段</h3>${sourceRow(n.key)}</div>`:''}`);
}
function local(q){
  const rows=q?matches(q,true).map(k=>{
    const i=pages[k].lines.findIndex(pair=>pair.join(' ').toLowerCase().includes(q.toLowerCase()));
    return media(k,sources[k].publisher,'/'+(i<0?data.seen[k]:i))}).join('')+notes(q):'';
  return narrow(sub('书房','查书房')+searchBar('local',q)+(q?rows||empty('书房里没有找到。',goLink(issueLink(q),'带去漫游 →','text-link')):`<div class="spaced">${toc('marks','我的摘录')}${toc('notes','我的思想')}</div>`));
}
function mapPage(tag){
  const keys=['电影','贾木许','日常','科恩兄弟','民谣','帕特森','醉乡民谣','诗歌','告别'];
  return narrow(sub('书房','文化地图','点一个词，回看与它有关的阅读。')+
    `<div class="cloud">${keys.map((t,i)=>act('topic/'+t,t,'',toggled(t===tag)+` style="font-size:${[31,19,21,29,20,24,27,17,23][i]}px"`)).join('')}</div>
    ${tag?`<div class="spaced"><h2>${esc(tag)}</h2>${matches(tag,true).map(k=>media(k)).join('')||empty('还没有相关足迹。')}${goLink(issueLink(tag),'继续漫游 →','text-link')}</div>`:''}
    <section class="contents spaced">${toc('portrait','文化画像','查看藏书票，或再做一次初访',order(1))}${toc('wiki','知识条目','从读过的材料回查出处',order(2))}</section>`);
}
function wiki(k){
  if(!k)return narrow(sub('文化地图','知识条目')+Object.keys(data.seen).map(k=>toc('entry/'+k,pages[k].film,sources[k].publisher+' · '+pages[k].title)).join(''));
  return narrow(sub('知识条目',pages[k].film)+`<div class="stack"><p class="serif">${esc(data['rev'+k]||pages[k].dek)}</p><small>${data['rev'+k]?'我的修订':'回响整理 · 样例'}</small>
    <div class="row">${act('revise/'+k,'修订条目','text-link')}${data['rev'+k]?act('undo/'+k,'撤销修订','text-link'):''}</div><h2>原文依据</h2>${sourceRow(k+':'+data.seen[k])}</div>`);
}
function first(route){
  if(route==='portrait')return narrow(sub('文化地图','文化画像')+`<section class="portrait">${etch}<h2>${selectedMovie==='p'?'日常的观察者':'故事的寻根者'}</h2>
    <p>${selectedMovie==='p'?'同一班车开过许多次，你会留意今天谁坐在了窗边。':'你常常在故事讲完之后，又折回去听它开头的那句话。'}</p>
    ${answerText?`<small class="spaced">你写下的片刻</small><p>${esc(answerText)}</p>`:''}<small class="spaced">藏书票样例　·　AI 版画</small></section>
    <div class="between">${goLink('welcome','重新初访','text-link')}${goLink('roam','去漫游 →','text-link')}</div>`);
  if(route==='login')return narrow(`<div class="login"><div class="room"></div>${sub('回响　/　登录','登录你的书房','版式预览使用样例账号，无需输入真实密码。')}
    <form class="stack" data-form="login"><label class="field">书房账号<input disabled value="样例读者"></label><label class="field">密码<input type="password" disabled value="sample"></label>
    <label class="field">MBTI · 选填<select><option>略过</option>${['INT','INF','IST','ISF','ENT','ENF','EST','ESF'].flatMap(x=>['J','P'].map(y=>`<option>${x+y}</option>`)).join('')}</select></label><button class="cta">登录回响 →</button></form></div>`);
  if(route==='welcome')return narrow(`<div class="spaced">${etch}</div>${sub('初次见面','从一部作品聊起','我是尤利西斯。你想怎样开始？')}${toc('choose/pick','挑几个答案','从三部电影中选一部。')}${toc('choose/tell','多聊两句','写下一个你还记得的片刻。')}${goLink('roam','先去漫游','text-link')}`);
  return narrow(sub('初次见面 · 版式样例','哪一部让你想再看一遍？')+`<form data-form="choose" class="stack">
    <div class="choices">${['c','p','b'].map(k=>act('movie/'+k,img(k)+pages[k].film,'',toggled(selectedMovie===k))).join('')}</div>
    ${current.endsWith('tell')?'<label class="field">还记得哪个片刻？<textarea name="line" placeholder="可以只写一句" rows="3"></textarea></label>':''}
    <button class="cta">翻开藏书票 →</button></form>${goLink('roam','先去漫游','text-link')}`);
}
function screen(){
  const [route,arg='',extra='']=current.split('/');
  let s;
  try{s=decodeURIComponent(arg)}catch{s=arg}
  switch(route){
    case 'roam':return home();
    case 'issue':return issue(s,extra);
    case 'read':return reading(arg);
    case 'talk':return talk(arg==='-'?'':arg,extra);
    case 'history':return historyPage();
    case 'study':return study();
    case 'room':return room();
    case 'local':return local(s);
    case 'shelf':case 'marks':case 'notes':return archive(route);
    case 'note':return notebook(arg);
    case 'map':return mapPage(arg);
    case 'wiki':case 'entry':return wiki(arg);
    case 'ticket':return narrow(!data.saved?empty('这张票根已撤下。',goLink('notes','回到思想','text-link')):sub('重逢　/　思想','尤里卡时刻')+moment()+
      `<div class="spaced"><small>我的补记</small><p class="serif">${esc(data.supplement)||'还没有写下补记。'}</p></div><div class="row">${act('supplement','写下我的想法','text-link')}${act('remove/ticket','撤销收藏','text-link')}</div>`);
    case 'settings':return narrow(sub('书房','公开设置')+'<p>书房仅自己可见。阅读、摘录、手记和房间陈列都不会公开。</p>'+toc('room','查看我的私人陈列'));
    case 'login':case 'welcome':case 'choose':case 'portrait':return first(route);
    default:return narrow(empty('找不到这一页。',goLink('roam','返回漫游','text-link')));
  }
}
function render(){
  document.body.className='';
  const route=current.split('/')[0];
  try{
    app.innerHTML=(route==='read'?'':mast(route))+screen();
  }catch(e){current='roam';app.innerHTML=mast('roam')+home();notify('此样例已失效，回到漫游。');console.warn(e)}
  document.title=($('.wrap h1')?.textContent||navs[route]||'漫游')+' · 回响 Echoes';
  if($('.reading'))activePara(selected);
  if($('.compose-line textarea'))resizeInput($('.compose-line textarea'));
}
function repaint(){
  const y=scrollY;render();scrollTo(0,y);
}
function show(path,record){
  if(sheet.open)sheet.close();
  toast.textContent='';
  const [route,arg,anchor]=path.split('/');
  current=path;view='app';reveal=record?.reveal||false;filter=record?.filter||'全部';
  selected=record?.selected??(route==='read'?Math.min(Math.max(0,Number(anchor)||0),(pages[arg]?.lines.length||1)-1):0);
  render();
  scrollTo(0,record?.y||0);
  if(route==='read'&&!record&&anchor!==undefined)jump(selected);
  if(reveal&&!record) $('.aha')?.scrollIntoView({block:'start'});
  if(route==='local'&&!arg)$('main input')?.focus({preventScroll:true});
}
function go(path){
  if(current===path){if(sheet.open)sheet.close();scrollTo(0,0);return}
  historyList.push({path:current,y:scrollY,filter,selected,reveal});
  if(!inside)history.pushState({depth:historyList.length,path},'', '#'+encodeURI(path));
  show(path);
}
function back(){
  if(!inside&&historyList.length){history.back();return}
  const record=historyList.pop();
  if(record)show(record.path,record);else if(current!=='roam')go('roam');
}
window.addEventListener('popstate',e=>{
  if(inside)return;
  const depth=e.state?.depth||0;
  const record=historyList[depth];
  if(depth<historyList.length)historyList.length=depth;
  else historyList.push({path:current,y:scrollY,filter,selected,reveal});
  show(e.state?.path||'roam',record)
});
window.addEventListener('journal:update',()=>{
  if(view==='app'&&!sheet.open&&!$('input:focus,textarea:focus')&&['roam','study','room','shelf','notes','marks','ticket','history','wiki','map'].includes(current.split('/')[0]))repaint();
});
function modal(title,content,focus){
  sheet.innerHTML=`<header class="between sheet-title"><h2 id="sheet-title">${title}</h2>${labelled('close','close','关闭','end-icon')}</header><div class="sheet-body">${content}</div>`;
  if(!sheet.open)sheet.showModal();
  sheet.scrollTop=0;
  if(focus)$(focus,sheet)?.focus();
}
function menu(){
  modal('目录',`<nav>${toc('roam','漫游','今日选读、检索与专题',order(1))}${toc('talk','对谈','尤利西斯与过去的对谈',order(2))}${toc('study','书房','重逢、文化地图与我的房间',order(3))}
    ${toc('local','查书房')}${toc('login','登录与初访样例')}
    ${act('about','关于这份原型'+icon('next'),'aside-link')}</nav>`);
}
function typeMenu(){
  const k=current.split('/')[1];
  modal('阅读设置',`<h3>正文字号</h3><div class="tabs">${[17,19,22,25].map((n,i)=>act('size/'+n,['小','标准','大','特大'][i],'',toggled(n===data.size))).join('')}</div>
    <h3 class="spaced">跳到短摘</h3>${pages[k].lines.map((line,i)=>act('jump/'+i,order(i+1)+'<span class="fill">'+line[1]+'</span>','aside-link')).join('')}`);
}
function edit(kind,id,key,body){
  const label={note:'写想法',supplement:'我的补记',revise:'修订条目'}[kind];
  const memo=kind+'/'+id+'/'+key;
  modal(label,`<form data-form="${kind}" data-id="${id}" data-key="${key}" class="stack">${key?`<small>${pages[key[0]].title}　·　短摘 ${Number(key.split(':')[1])+1}</small>`:''}
    <textarea class="editor" name="body" rows="4" data-memo="${memo}" required aria-label="${label}" placeholder="写下这一刻的想法…">${esc(noteDraft[memo]??body)}</textarea>
    <div class="between">${act('close','取消','text-link')}<button class="cta">${kind==='note'?'保存手记':'保存'}</button></div></form>`,'textarea');
}
function onAction(action){
  const [a,b]=action.split('/');
  switch(a){
    case 'close':sheet.close();break;
    case 'back':back();break;
    case 'previewVoice':modal('语音对谈','<p>这是语音入口的版式样例，不会调用麦克风。请用下方文字输入框试聊。</p>');break;
    case 'menu':menu();break;
    case 'about':modal('回响 · 0.25',`<div class="stack"><p>这是手机优先的排版样例。检索只用四篇原刊短摘，回答来自预置对谈，样例记录在刷新后重置。</p>
      <p>原刊文字为非连续短摘。中文标题、导读和翻译由回响编写。点图注看原图，点「原刊」读完整文章。黑猫与书房为 AI 版画。</p>${act('reset','重置样例','text-link')}</div>`);break;
    case 'proof':case 'single':proof(a);break;
    case 'desktop':view='app';historyList=[];show('roam');break;
    case 'reset':modal('重置样例？','<p>本页的手记、摘录与对谈将恢复为初始样例。</p><div class="between spaced">'+act('close','取消','text-link')+act('confirmReset','重置','cta')+'</div>');break;
    case 'confirmReset':sheet.close();host.location.reload();break;
    case 'skip':data.skip=!data.skip;render();change();scrollTo(0,0);break;
    case 'filter':filter=b;repaint();break;
    case 'type':typeMenu();break;
    case 'jump':sheet.close();jump(+b);break;
    case 'mode':case 'size':if(sheet.open)sheet.close();pinLine(()=>{if(a==='mode')data.mode=b;else data.size=+b});break;
    case 'mark':{
      const key=readKey(),kept=data.marks.includes(key);
      pinLine(()=>{data.marks=kept?data.marks.filter(s=>s!==key):[...data.marks,key]});
      change();notify(kept?'已取消摘录':'已收入「重逢 · 摘录」');break;
    }
    case 'unmark':data.marks=data.marks.filter(k=>k!==b);repaint();change();notify('已取消摘录');break;
    case 'write':edit('note','new',readKey(),'');break;
    case 'new':edit('note','new','','');break;
    case 'edit':edit('note',b,data.notes[b].key,data.notes[b].body);break;
    case 'discuss':go('talk/'+readKey());break;
    case 'explore':{
      const k=current.split('/')[1];
      modal('沿这一段追问',`<form class="stack" data-form="explore"><label class="field">${esc(clip(readKey(),true))}<input name="q" value="${pages[k].prompts[0]}" maxlength="500" required></label><button class="cta">去漫游查找 →</button></form>`);break;
    }
    case 'lastMoment':{
      const i=data.threads.findLastIndex(t=>t.moment);
      if(i<0){notify('还没有可回看的联想');break}
      go('talk/-/'+i);reveal=true;render();$('.aha').scrollIntoView({block:'start'});break;
    }
    case 'reveal':reveal=!reveal;repaint();$('.aha').scrollIntoView({block:'start'});break;
    case 'rate':data.rating=data.rating===b?'':b;repaint();notify(data.rating?'已记录这次反馈':'已撤销反馈');break;
    case 'keep':data.saved=true;repaint();change();notify('已收入「重逢 · 思想」');break;
    case 'supplement':edit('supplement','ticket','',data.supplement);break;
    case 'remove':modal('移除这条记录？',`<p>${b==='ticket'?'同时移除读者补记。原对谈保留。':'原刊短摘保留。'}</p><div class="between spaced">${act('close','取消','text-link')}${act('delete/'+b,'移除','cta')}</div>`);break;
    case 'delete':if(b==='ticket'){data.saved=false;data.supplement=''}else data.notes.splice(+b,1);sheet.close();change();go('notes');break;
    case 'unplace':delete data.placements[b];repaint();change();break;
    case 'topic':go(current==='map/'+b?'map':'map/'+b);break;
    case 'revise':edit('revise',b,'',data['rev'+b]||pages[b].dek);break;
    case 'undo':delete data['rev'+b];repaint();change();break;
    case 'movie':selectedMovie=b;document.querySelectorAll('.choices button').forEach(el=>el.setAttribute('aria-pressed',el.dataset.act===action));break;
  }
}
document.addEventListener('click',e=>{
  const link=e.target.closest('[data-to]'),button=e.target.closest('[data-act]'),p=e.target.closest('[data-para]');
  if(link){e.preventDefault();go(link.dataset.to);return}
  if(button){onAction(button.dataset.act);return}
  if(p) activePara(+p.dataset.para);
  if(e.target===sheet){
    const rect=sheet.getBoundingClientRect();
    if(e.clientY<rect.top||e.clientY>rect.bottom||e.clientX<rect.left||e.clientX>rect.right)sheet.close();
  }
});
document.addEventListener('keydown',e=>{
  if(e.target.matches('.para')&&['Enter',' '].includes(e.key)){e.preventDefault();activePara(+e.target.dataset.para)}
});
function resizeInput(el){el.style.height='32px';el.style.height=Math.min(112,el.scrollHeight)+'px'}
document.addEventListener('input',e=>{
  if(e.target.matches('.compose-line textarea')){draft=e.target.value;resizeInput(e.target)}
  if(e.target.dataset.memo)noteDraft[e.target.dataset.memo]=e.target.value;
  if(e.target.id==='only'){localOnly=e.target.checked;$('.compose-line textarea').placeholder=localOnly?'在书房里找找':'想聊点什么？'}
  e.target.setCustomValidity?.('');
});
document.addEventListener('submit',e=>{
  e.preventDefault();
  const form=e.target,{form:type,id,key}=form.dataset;
  const d=new FormData(form),q=String(d.get('q')||'').trim(),body=String(d.get('body')||'').trim();
  if((d.has('q')&&!q)||(d.has('body')&&!body)){
    const input=$('input:not([type=hidden]),textarea',form);
    input.setCustomValidity('请先写一些内容。');input.reportValidity();return;
  }
  switch(type){
    case 'roam':case 'local':case 'explore':
      go(type==='local'?'local/'+encodeURIComponent(q):issueLink(q)+(type==='explore'?'/'+readKey():''));break;
    case 'talk':{
      draft='';
      if(localOnly){go('local/'+encodeURIComponent(q));break}
      const [,ref,old]=current.split('/'),origin=ref&&ref!=='-'?ref:data.threads[old]?.origin;
      const movie=origin?.[0]||matches(q)[0];
      const momentReady=['c','p'].includes(movie)&&/歌|诗|告别|重复|联系|孤独|失去|相似|迈克|和声/.test(q);
      const response={
        c:'饭桌上的和声一响，勒维恩就停了。你觉得他更在意的是别人唱了迈克的声部，还是自己也跟着唱下去的那一瞬间？',
        p:'帕特森把诗写进小本子里，贾木许也说自己的诗很少给人看。假如没有人读，这些日常的记录会变得不一样吗？',
        n:'如果把目光从帕特森的笔记本移向他身边的人，哪些人也参与了这首诗的诞生？',
        b:'在摄影师的回忆里，一句“我有一台摄影机”就拿到了这份工作。你更好奇他们怎样筹钱，还是怎样拍第一场戏？'
      }[movie]||'这份样例只准备了几段电影对谈。可以问我《醉乡民谣》里的和声，或者《帕特森》里的诗。';
      const idx=data.threads.push({q,origin:origin||(movie?movie+':0':''),moment:momentReady,reply:response})-1;
      change();go('talk/'+(origin||'-')+'/'+idx);break;
    }
    case 'note':case 'supplement':case 'revise':{
      if(type==='note'){if(id==='new')data.notes.push({body,key});else data.notes[id].body=body}
      if(type==='supplement')data.supplement=body;
      if(type==='revise')data['rev'+id]=body;
      delete noteDraft[$('textarea',form).dataset.memo];
      sheet.close();repaint();change();notify(type==='note'?'手记已收入「重逢 · 思想」':'已保存');break;
    }
    case 'place':data.placements[d.get('spot')]=d.get('key');repaint();change();notify('已经摆好');break;
    case 'login':go('welcome');break;
    case 'choose':answerText=String(d.get('line')||'').trim();go('portrait');break;
  }
});
if(!inside)history.replaceState({path:current,depth:0},'');
if(view==='proof')proof();else show(current);
})();
