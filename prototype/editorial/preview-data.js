// Only the standalone review file and its tests load these in-memory examples.
// The web app continues to call its usual endpoints.
const localStorage=new Map();
localStorage.getItem=key=>localStorage.get(key)??null;
localStorage.setItem=(key,value)=>localStorage.set(key,String(value));
localStorage.removeItem=key=>localStorage.delete(key);
const profile={taste:'醉乡民谣',onboarding_complete:true,room_light:'sun',room_print:'none',print_spot:'desk'};
const library={profile,visits:[],issues:[],notes:[],turns:[],placements:[]};
const articles={}, conversations={}, editions={}, changes={};
const stamp=()=>new Date().toISOString();
const entry=(id)=>Object.values(articles).flatMap(a=>a.paragraphs).find(p=>p.id===id);
const info=(p)=>({...p,...{title:articles[p.revision].title,url:articles[p.revision].url}});
let counter=0, portrait=null;
function addArticle(id,url,title,lines,coverage='preview') {
  articles[id]={id,url,title,coverage,notice:coverage==='preview'?'本页选取几处短摘，可打开原刊读全文。':'',
    paragraphs:lines.map(([original,translation],ordinal)=>({id:id+'-'+ordinal,article_id:id,revision:id,original,translation,ordinal,questions:[],marked:false}))};
}
for(const [key,page] of Object.entries(pages))addArticle(key,press[key].articleUrl,page.title,page.lines);
function visit(p,q) {
  if(!p)return;
  if(q&&!p.questions.includes(q))p.questions.unshift(q);
  p.visited_at=stamp();
  library.visits=[info(p),...library.visits.filter(v=>v.id!==p.id)];
}
function createIssue(question,origin,previous_question,keys){
  const id='issue-'+(++counter);
  const selected=keys||(/诗|贾木许|帕特森|paterson/i.test(question)?['p','n']:['c','b']);
  const sources=selected.map(k=>{
    const {url,paragraphs,title}=articles[k],page=pages[k];
    return {url,title,kind:page.type,byline:page.author,publisher:press[k].publisher,source_date:page.year,revision:k,
      paragraph_id:paragraphs[0].id,reason:page.reason,quote:paragraphs[0].original};
  });
  const issue={id,question,state:'ready',origin,origin_revision:entry(origin)?.revision,previous_question,sources,
    introduction:'离线样刊 · 从四篇电影访谈与随笔里选出两篇，试试从原段出发，读下一个问题。'};
  editions[id]=issue;
  library.issues.unshift({id,question,state:'ready'});
  return {id};
}
visit(entry('p-1'),'每天都走同一条路，诗从哪里来？');
entry('p-1').marked=true;
visit(entry('p-1'));
createIssue('银幕上的诗人，真的独自写作吗？',null,'',['n','p']);
createIssue('科恩兄弟如何拍一场告别？',null,'',['c','b']);
const sampleQuestion='电影里，反复出现的东西为什么让人难过？';
function answer({question,anchor,previous}) {
  const id='turn-'+(++counter), old=conversations[previous];
  const ref=entry(anchor)||entry('c-1');
  const paragraphs=[ref,entry(ref.revision==='p'?'c-1':'p-1')].map(info);
  const thought='勒维恩还在唱两个人的歌，帕特森依然每天写诗。一个人退场之后，留在原处的动作反而叫我们想起他。';
  const turn={id,question,answer:old?'如果把那个人的声音拿走，旋律还一样吗？我想再听你说说，哪一处停顿让你在意。':
    ref.revision==='p'?'帕特森很少给别人看他的诗。要是永远没有读者，他会停笔吗？':'第一次听，你听见两个人。饭桌上有人想接着唱，才让你听见缺了谁。你记得的是唱出来的那句，还是突然停下的地方？',
    earlier:old?[...old.earlier,{id:old.id,question:old.question,answer:old.answer}]:[],paragraphs,notes:[],
    candidate:{thought,quotes:Object.fromEntries(paragraphs.map(p=>[p.id,p.original])),reader_rating:null},saved_note:null};
  library.turns.unshift({id,question,has_moment:true});
  conversations[id]=turn;return turn;
}
answer({question:sampleQuestion});
function memo(id,body) {
  const note=library.notes.find(n=>n.id===id)||{id};
  Object.assign(note,body,{saved_at:stamp()});
  library.notes=[note,...library.notes.filter(n=>n.id!==id)];
  return {note_id:id};
}
function respond(route,method,data) {
  const [kind,id,action]=route.split('/'), del=method==='DELETE';
  const p=entry(id);
  switch(kind) {
    case 'library':return library;
    case 'articles':return {...articles[id],notes:library.notes.filter(n=>n.revision===id)};
    case 'issues':{
      if(!id)return createIssue(data.question,data.origin,data.previous_question);
      const issue=editions[id]; if(!issue)break;
      return {...issue,sources:issue.sources.map(s=>({...s,visited:library.visits.some(v=>v.revision===s.revision)}))};
    }
    case 'import':{
      const url=new URL(data.url);if(!['http:','https:'].includes(url.protocol))break;
      const known=Object.values(articles).find(a=>a.url===url.href);
      if(known&&id!=='text')return {revision:known.id};
      if(id!=='text')throw Error('离线样刊可打开内置原刊。其他链接可使用自己手边的原文。');
      const key='own'+(++counter);
      addArticle(key,url.href,data.title,data.text.trim().split(/\n\s*\n/).map(s=>[s,null]),'supplied');
      return {revision:key};
    }
    case 'visits':
      if(!del)visit(p,data.question);
      else {
        library.visits=library.visits.filter(v=>v.id!==id);p.marked=false;p.questions=[];
        library.placements=library.placements.filter(v=>v.paragraph_id!==id);
      }
      return {};
    case 'marks':p.marked=!del;visit(p);return {marked:p.marked};
    case 'translations':if(p.translation)return {translation:p.translation};throw Error('离线样刊仅提供预置译文。');
    case 'notes':{
      if(del){
        library.notes=library.notes.filter(n=>n.id!==id);
        for(const t of Object.values(conversations))if(t.saved_note===id)t.saved_note=null;
        return {};
      }
      const para=entry(data.paragraph);visit(para);
      return memo(id,{body:data.body,paragraph_id:para.id,revision:para.revision,title:articles[para.revision].title});
    }
    case 'thoughts':return memo(id,library.notes.find(n=>n.id===id)?.turn_id?{personal:data.body,caption:data.caption}:data);
    case 'dialogue':{
      if(!id)return answer(data);
      if(id==='recall'){
        const includes=text=>text.toLowerCase().includes(data.question.toLowerCase());
        return {paragraphs:library.visits.filter(v=>includes([v.original,v.title,v.translation].join(' '))),
          notes:library.notes.filter(n=>includes(n.body)).map(n=>({...n,author:'我'}))};
      }
      const t=conversations[id];if(!t)break;
      if(action==='feedback'){t.candidate.reader_rating=data.rating;return {reader_rating:data.rating};}
      if(action==='keep'){t.saved_note='saved-'+id;return memo(t.saved_note,{turn_id:id,body:t.candidate.thought});}
      return t;
    }
    case 'room':
      if(id==='decor')Object.assign(profile,{room_light:data.light,room_print:data.print,print_spot:data.spot});
      else {
        library.placements=library.placements.filter(v=>v.spot!==id);
        if(!del)library.placements.push({spot:id,paragraph_id:action,revision:entry(action).revision,original:entry(action).original});
      }
      return {};
    case 'study':return Object.entries(pages).map(([article_id,page])=>({article_id,kind:page.type,theme:page.film}));
    case 'wiki':
      if(!id)return [...new Map(library.visits.map(v=>[v.article_id,v])).values()];
      changes[id]??=[];
      if(method!=='GET')changes[id].unshift({withdrawn:del,summary:data.summary,created_at:stamp()});
      return {changes:changes[id],sources:library.visits.filter(v=>v.article_id===id)};
    case 'session':throw Error('离线样刊没有登录账号。刷新网页可重置样例。');
    case 'profile':return {saved:true};
    case 'onboarding':
      if(id==='douban')throw Error('离线样刊不联网，可直接填写作品名或选择卡片。');
      if(id==='follow-up')return {question:'再看一次《'+data.work+'》，你会先留意什么？',choices:['声音','表情','停顿']};
      profile.taste=data.work;
      portrait={source:'conversation',trait:'echo',title:'余韵收藏家',conversation:data,greeting:'下次见面，我们再接着聊《'+data.work+'》里让你惦记的那个瞬间。'};
      return portrait;
  }
  throw Error('这个入口需要连接个人试用版。');
}
window.fetch=async (path,opts={})=>{
  try {
    if(!String(path).startsWith('/api/'))throw Error('离线样刊不联网。');
    const out=respond(path.slice(5),opts.method||'GET',JSON.parse(opts.body||'{}'));
    const json=JSON.stringify(out);
    return {ok:true,status:200,json:async()=>JSON.parse(json)};
  } catch(e){return {ok:false,status:400,json:async()=>({detail:e.message})};}
};
for(const key of ['SpeechRecognition','webkitSpeechRecognition'])Object.defineProperty(window,key,{value:undefined});

