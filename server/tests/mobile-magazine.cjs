// Run against a fresh production build, with an isolated in-memory API.
const {JSDOM}=require('jsdom');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||'web/dist');
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const bundle=fs.readFileSync(path.join(root,index.match(/src="(\/assets\/[^"]+\.js)"/)[1]),'utf8');
const w=new JSDOM(index,{url:'https://echoes.test/#/roam',runScripts:'outside-only',pretendToBeVisual:true}).window;
const d=w.document,find=sel=>d.querySelector(sel);
const library={profile:{onboarding_complete:true,taste:'帕特森'},visits:[],media:[],placements:[],notes:[],turns:[],
  issues:[{id:'unread',title:'旧刊名',question:'旧问题',state:'ready'}]};
let saved,exported,question;
w.scrollTo=()=>{};
w.Blob=Blob;
w.URL.createObjectURL=blob=>{exported=blob;return 'blob:test';};
w.URL.revokeObjectURL=()=>{};
const click=w.HTMLAnchorElement.prototype.click;
w.HTMLAnchorElement.prototype.click=function(){if(!this.download)click.call(this);};
w.fetch=async (route,options)=>{
  const item=options.body&&JSON.parse(options.body);
  let data;
  if(route==='/api/library')data=library;
  else if(route==='/api/issues'){question=item.question;data={id:'new'};}
  else if(route==='/api/issues/new')data={id:'new',state:'ready',title:'专题',question,sources:[]};
  else if(route==='/api/daily')data={state:question?'ready':'failed',picks:[]};
  else if(route==='/api/media/resolve')data={...item,byline:'Archive',title:'Interview',playback:'',provenance:'来源字幕',
    cues:[{start:1075,end:3004,text:'One',translation:''},{start:3004,end:4500,text:'Two',translation:''}]};
  else if(route==='/api/media/translate')data={translations:['一','二']};
  else if(route==='/api/media'&&options.method==='PUT'){saved=item;data={id:'clip'};library.media=[{...saved,id:'clip',count:2}];}
  else if(route==='/api/media/clip')data=saved;
  else throw Error('unexpected request '+route);
  return {ok:true,json:async()=>data};
};
async function wait(test){
  for(let i=0;i<100;i++){
    if(test())return;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  throw Error('State: '+d.body.textContent.slice(0,260));
}
function swipe(x,y){
  const target=find('.daily-feature');
  for(const [kind,pos] of [['touchstart',[200,100]],['touchend',[x,y]]]){
    const ev=new w.Event(kind,{bubbles:true});
    const points=[{clientX:pos[0],clientY:pos[1]}];
    Object.assign(ev,{touches:kind==='touchend'?[]:points,changedTouches:points});
    target.dispatchEvent(ev);
  }
}
(async()=>{
  w.eval(bundle.replaceAll('import.meta.url','"https://echoes.test/assets/module.js"'));
  await wait(()=>find('.daily-feature'));
  function typeQuery(text){
    const input=find('#roam-query');
    Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(input,text);
    input.dispatchEvent(new w.Event('input',{bubbles:true}));
  }
  const motto=find('.roam-motto');
  assert.equal(motto.textContent,'每一次好奇，都有回响');
  assert.ok(motto.nextElementSibling===find('.roam-search'));
  assert.ok(motto.control===find('#roam-query'));
  assert.equal(find('#roam-query').placeholder,'最近对什么感兴趣？AI 为你编一期文化杂志');
  assert.equal(find('.roam-field span').textContent,find('#roam-query').placeholder);
  assert.equal(find('#roam-query').value,'');
  assert.ok(!find('.opening-quote'));
  assert.equal(find('.roam-search button'),null);
  assert.equal(find('.roam-media').hash,'#/media');
  assert.equal(find('.roam-search + .roam-media'),find('.roam-media'));
  assert.equal(find('.social-preview').textContent,'去别人的书房做客敬请期待');
  assert.equal(find('details.social-preview, .daily-state'),null);
  assert.doesNotMatch(d.body.textContent,/重新编选|暂时使用编辑选荐/);
  assert.match(find('.pick-tag').textContent,/编辑选荐/);
  typeQuery('https://youtu.be/lri3xYFS3fM');
  await wait(()=>find('.roam-search button'));
  assert.ok(!find('.roam-field span'));
  assert.equal(find('.roam-motto').textContent,'每一次好奇，都有回响');
  assert.equal(find('.roam-media'),null);
  assert.equal(find('.roam-search button').getAttribute('aria-label'),'打开音视频');
  find('.roam-search button').click();
  await wait(()=>find('.media-tools'));
  assert.equal(new URLSearchParams(w.location.hash.split('?')[1]).get('url'),'https://youtu.be/lri3xYFS3fM');
  w.location.hash='#/roam';
  await wait(()=>find('#roam-query'));
  typeQuery('https://example.org/essay');
  await wait(()=>find('.roam-search button').getAttribute('aria-label')==='导入文章');
  assert.ok(find('.roam-search + .roam-media').hash.includes('medium=video'));
  find('.roam-search button').click();
  await wait(()=>find('.import-form'));
  typeQuery('诗从哪里来？');
  await wait(()=>!find('.import-form'));
  assert.equal(find('.roam-media'),null);
  find('.roam-search').requestSubmit();
  await wait(()=>find('.magazine h1'));
  assert.equal(question,'诗从哪里来？');
  w.location.hash='#/roam';
  await wait(()=>find('.daily-feature'));
  assert.equal(d.querySelectorAll('.pick-tabs button').length,3);
  assert.ok(!d.body.textContent.includes('旧刊名'));
  assert.match(find('.daily-credit').textContent,/Amy Taubin/);
  swipe(175,325);swipe(69,106);
  await wait(()=>find('output').textContent.includes('02'));
  assert.match(find('.daily-credit').textContent,/SAG-AFTRA Foundation/);
  find('.daily-edition').dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
  await wait(()=>find('output').textContent.includes('03'));
  assert.match(find('.daily-credit').textContent,/Michael Koresky/);
  find('[aria-label="上一则"]').click();
  await wait(()=>find('output').textContent.includes('02'));
  find('.open-pick').click();
  await wait(()=>find('.media-tools'));
  assert.match(find('.media-title').textContent,/Archive/);
  find('.media-actions button.solid').click();
  await wait(()=>find('.cue p'));
  const button=label=>[...d.querySelectorAll('button')].find(el=>el.textContent===label);
  button('导出 SRT').click();
  assert.match(await exported.text(),/00:00:01,075 --> 00:00:03,004\nOne\n一/);
  button('文稿 TXT').click();
  assert.match(await exported.text(),/YouTube · 频道 Archive/);
  button('存入书房').click();
  await wait(()=>saved&&find('.media-actions a'));
  find('.media-actions a').click();
  await wait(()=>find('.study-collection'));
  assert.match(find('.study-collection').textContent,/Archive/);
  find('a[href="#/study/issues"]').click();
  await wait(()=>find('a[href="#/issue/unread?from=study"]'));
  assert.match(find('.study-collection').textContent,/旧刊名旧问题/);
  w.location.hash='#/media/clip';
  await wait(()=>find('.cue p'));
  assert.equal(find('.cue p').textContent,'一');
  console.log('OK: prompt, links, submit, swipe, keyboard, source credits, bilingual exports, saved media, unread issue.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>w.close());

