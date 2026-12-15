// Run against the built local edition. A new DOM has no previous browser storage.
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const {JSDOM}=require('jsdom');
const root=path.resolve(process.argv[2]||'web/dist');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const url='https://example.org/interview';
const issue={id:'film',number:4,title:'城堡里的魔术',question:'为什么是这座城堡？',state:'ready',saved:false,shelf_readable:true,
  introduction:'魔术师请观众说出一个名字。\n\n1 条来源仅提供预览或原刊链接。'};
const other={...issue,id:'reading',title:'另一册',number:8,saved:true,saved_at:'2026-12-10'};
const hidden={...other,id:'old',title:'旧空刊',shelf_readable:false,saved_at:'2026-12-15'};
const library={profile:{onboarding_complete:true},issues:[hidden,other,issue],visits:[],turns:[],notes:[],placements:[]};
const paragraphs=['first','end'].map((id,ordinal)=>({id,ordinal,original:'段落 '+id,translation:'译文',marked:false}));
const source={paragraph_id:'end',first_paragraph:'first',coverage:'full',revision:'essay',url,title:'访谈',kind:'文章',quote:'段落 end'};
const reply=(data,ok=true)=>({ok,json:async()=>structuredClone(data)});
const writes=[],unexpected=[];
async function fetch(route,{method,body}={}) {
  if(route==='/api/library')return reply(library);
  if(route==='/api/study/topics')return reply([]);
  if(route==='/api/issues/film')return reply({...issue,sources:[source]});
  if(route==='/api/issues/reading')return reply({...other,sources:[source]});
  if(route==='/api/issues/old')return reply({...hidden,sources:[{...source,revision:null,paragraph_id:null}]});
  if(route==='/api/issues/film/shelf'){
    writes.push(method);
    if(writes.length===1)return reply({detail:'连接中断'},false);
    issue.saved=method==='PUT';
    issue.saved_at=issue.saved?'2026-12-14':null;
    return reply({saved:issue.saved});
  }
  if(route==='/api/articles/essay')return reply({id:'essay',title:'访谈',url,coverage:'full',notes:[],paragraphs});
  if(route.startsWith('/api/visits/')&&method==='PUT'){
    const para=paragraphs.find(p=>p.id===route.split('/').at(-1));
    assert.deepEqual(JSON.parse(body),{question:issue.question,issue:'film'});
    issue.resume_revision='essay';issue.resume_paragraph=para.id;
    library.visits=[{...para,questions:[issue.question],revision:'essay',article_id:'article',url,title:'访谈',visited_at:'2026-12-14'}];
    return reply({saved:true});
  }
  unexpected.push(route);
  throw Error(route);
}
let w;
function open(hash) {
  w?.close();
  w=new JSDOM(html,{url:'https://echoes.test/'+hash,runScripts:'outside-only',pretendToBeVisual:true}).window;
  w.fetch=fetch;
  w.scrollTo=w.scrollBy=w.HTMLElement.prototype.scrollIntoView=()=>{};
  require('./web-entry.cjs')(w, root);
}
const find=selector=>w.document.querySelector(selector);
async function until(test) {
  for(let i=0;i<180;i++){
    if(test())return;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  throw Error('Timed out: '+test+' '+w.location.hash+' '+w.document.body.textContent.slice(0,350));
}
(async()=>{
  open('#/issue/film');
  await until(()=>find('.source-card h2 a'));
  assert.equal(find('.issue-sources').open,false);
  assert.equal(find('.magazine-contents a').hash,find('.source-card h2 a').hash);
  assert.equal(issue.resume_paragraph,undefined);
  find('.issue-sources summary').click();
  assert.match(find('.issue-blurb>small').textContent,/№ 04/);
  assert.match(find('.issue-letter small').textContent,/AI 编选/);
  assert.ok(find('.issue-letter').textContent.endsWith(issue.introduction));
  assert.equal(find('.source-quote blockquote').textContent,source.quote);
  assert.match(find('.source-quote').hash,/read\/essay\/end\?/);
  assert.match(find('.source-actions a').textContent,/读全文/);
  assert.equal(find('.source-actions a').hash,find('.source-card h2 a').hash);
  assert.equal(find('.source-actions button'),null);
  const printStyle=find('.issue-binding .folio-volume').style;
  assert.ok(find('.issue-cover .folio-print'));
  assert.ok(find('.issue-binding button'));
  assert.equal(issue.resume_paragraph,undefined);
  assert.equal(find('.issue-blurb .read-issue'),null);
  find('.issue-binding button').click();
  assert.equal(w.document.activeElement,find('.magazine-contents'));
  find('.magazine-contents a').click();
  await until(()=>find('#line-first') && issue.resume_paragraph==='first');
  assert.deepEqual(writes,[]);
  assert.equal(find('.reader-issue .shelf-control button').textContent,'保存到书架');
  assert.ok(find('.reader-page .press-vignette'));
  assert.equal(find('.press-vignette figcaption'),null);
  assert.ok(find('.folio-spread .reader-stream'));
  assert.equal(find('.page-turns'),null);
  find('#line-end .reader-folio button').click();
  await until(()=>issue.resume_paragraph==='end');
  find('.reader-back').click();
  await until(()=>find('.magazine .shelf-control button'));
  assert.equal(find('.magazine-contents .shelf-control button').textContent,'保存到书架');
  find('.shelf-control button').click();
  await until(()=>find('.shelf-control [role=alert]'));
  assert.equal(issue.saved,false);
  assert.equal(find('.shelf-control a'),null);
  find('.shelf-control button').click();
  await until(()=>find('.shelf-control [role=status]'));
  assert.equal(find('.shelf-control a'),null);
  assert.equal(w.location.hash,'#/issue/film?selected=essay');
  find('.masthead nav a[href="#/study"]').click();
  await until(()=>find('.target-shelf'));
  find('.target-shelf').click();
  await until(()=>find('.issue-rack'));
  assert.equal(find('a[href*="/issue/old"]'),null);
  assert.equal(w.document.querySelectorAll('#row-issues .shelf-magazine').length,2);
  const cover=find('.issue-cover').outerHTML;
  assert.match(cover,/№ 04/);
  for(const key of ['--cloth','--foil','--px','--py']){
    assert.ok(printStyle.getPropertyValue(key));
    assert.equal(find('.folio-current').style.getPropertyValue(key),printStyle.getPropertyValue(key));
  }
  assert.equal(find('.shelf-book,.shelf-filters'),null);
  assert.equal(issue.resume_paragraph,'end');
  find('.issue-rack a').dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
  await until(()=>find('.rack-index strong').textContent===other.title);
  find('.issue-rack a').click();
  await until(()=>find('.magazine-contents a'));
  open('#/issue/old?from=shelf');
  await until(()=>find('.issue-blurb'));
  assert.match(find('.issue-blurb').textContent,/仅有来源预览或链接/);
  assert.equal(find('.shelf-control'),null);
  assert.equal(find('.magazine-contents'),null);
  assert.equal(find('.issue-binding a'),null);
  find('.issue-binding button').click();
  assert.equal(w.document.activeElement,find('.issue-contents'));
  assert.equal(find('.read-issue'),null);
  open('#/study/reunion?issue=film');
  await until(()=>find('.issue-rack a'));
  find('.issue-rack a').click();
  await until(()=>find('.magazine-contents a'));
  assert.match(find('.magazine-contents a').hash,/essay\/first/);
  assert.ok(find('.issue-binding button'));
  assert.equal(issue.resume_paragraph,'end');
  assert.equal(find('.issue-blurb .read-issue'),null);
  find('.magazine>a').click();
  await until(()=>find('.saved-issues .read-issue'));
  find('.saved-issues .read-issue').click();
  await until(()=>find('#line-end') && w.location.hash.startsWith('#/read/essay/end?'));
  assert.match(find('.reader-back').hash,/from=shelf/);
  assert.equal(find('.reader-lead .folio-print').getAttribute('aria-label'),'本期主题版画');
  find('.reader-back').click();
  await until(()=>find('.magazine .issue-cover'));
  assert.equal(find('.issue-cover').outerHTML,cover);
  assert.equal(find('.issue-binding>small'),null);
  assert.match(find('.issue-letter small').textContent,/AI 编选/);
  assert.ok(find('.issue-letter').textContent.endsWith(issue.introduction));
  assert.equal(find('.issue-blurb .read-issue'),null);
  find('.magazine>a').click();
  await until(()=>find('.saved-issues button:not([aria-label])'));
  find('.shelf-control button').click();
  await until(()=>find('.rack-index strong')?.textContent===other.title);
  assert.equal(issue.saved,false);
  assert.equal(library.visits[0].id,'end');
  assert.deepEqual(writes,['PUT','PUT','DELETE']);
  assert.deepEqual(unexpected,[]);
  library.visits=[];
  open('#/study/reunion');
  await until(()=>find('.issue-rack'));
  assert.doesNotMatch(w.document.body.textContent,/阅读足迹/);
  assert.ok(find('#row-issues .shelf-magazine'));
  assert.equal(find('.rack-index strong').textContent,other.title);
  assert.equal(other.resume_paragraph,undefined);
  open('#/study/issues');
  await until(()=>find('.archive-issues .folio-current'));
  assert.equal(find('a[href*="/issue/old"]'),null);
  assert.equal(hidden.saved,true);
  console.log('OK: cover, explicit save and retry, unread shelf, links, resume after reopen, remove without losing visits.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>w?.close());
