// Run against a fresh production build, with an isolated in-memory API.
const {JSDOM}=require('jsdom');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||'web/dist');
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const bundle=fs.readFileSync(path.join(root,index.match(/src="(\/assets\/[^"]+\.js)"/)[1]),'utf8');
const w=new JSDOM(index,{url:'https://echoes.test/#/roam',runScripts:'outside-only',pretendToBeVisual:true}).window;
const d=w.document,find=sel=>d.querySelector(sel);
const library={profile:{onboarding_complete:true,taste:'帕特森'},media:[],placements:[],notes:[],turns:[],
  visits:[{id:'p1',marked:true,original:'光从窗口照进来。',revision:'essay',title:'读过的访谈',url:'https://example.org/essay',ordinal:0,questions:[]},
    {id:'test',revision:'demo',marked:true,title:'测试样文',url:'https://example.org/echoes/phase2'}],
  issues:[{id:'unread',title:'旧刊名',question:'旧问题',state:'ready'}]};
let saved,exported,question;
let dailyRequests=0, opens=0, libraryReads=0;
const intervals=[],wakeups=[];
const nativeInterval=w.setInterval,nativeTimeout=w.setTimeout;
w.Date.now=()=>Date.parse('2026-12-15T06:45:00+08:00');
w.setInterval=(callback,ms,...args)=>{
  intervals.push(ms);
  return nativeInterval(callback,ms,...args);
};
w.setTimeout=(callback,ms,...args)=>{
  if(ms===3600000)wakeups.push(callback);
  return nativeTimeout(callback,ms,...args);
};
const automatic=[{name:'放映室',url:'https://film.example.org/feed'},{name:'剧场',url:'https://stage.example.org/feed'}];
let subscriptions={enabled:true,feeds:[],topics:[],muted:[],version:0};
library.bulletin={feature:null};
const invited=process.argv[3]==='--invited';
if(invited)library.capabilities={registration:true,shared_budget:true,scheduled:true};
if(invited)library.can_invite=false;
const issues=[], searches=[];
const issue={id:'morning',state:'ready',title:'一场长镜头',question:'每日选读',number:2,
  from_subscription:true,introduction:'',sources:[
    {kind:'订阅摘要',title:'岸边',publisher:'放映室',excerpt:'夜里的船',url:'https://example.org/bank',
      paragraph_id:'river',revision:'bank',coverage:'preview'},
    {kind:'音频',title:'江面上的船',publisher:'放映室',
      excerpt:'和导演聊摄影。',url:'https://example.org/podcast',reason:''}]};
const reads=[];
w.scrollTo=()=>{};
w.scrollBy=()=>{};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
w.HTMLDialogElement.prototype.close=function(){this.open=false;};
w.Blob=Blob;
w.URL.createObjectURL=blob=>{exported=blob;return 'blob:test';};
w.URL.revokeObjectURL=()=>{};
const click=w.HTMLAnchorElement.prototype.click;
w.HTMLAnchorElement.prototype.click=function(){if(!this.download)click.call(this);};
w.fetch=async (route,options)=>{
  const item=options.body&&JSON.parse(options.body);
  let data;
  if(route==='/api/library'){libraryReads++;data=library;}
  else if(route==='/api/bulletin/settings'){
    if(options.method==='PUT'){
      assert.equal(item.version,subscriptions.version);
      assert.deepEqual(Object.keys(item).sort(),['enabled','feeds','muted','topics','version']);
      subscriptions={...item,version:item.version+1};
      library.bulletin=item.enabled?{feature:{title:'一场长镜头',day:'2026-12-15',today:true,key:'morning',
        publisher:'放映室',intro:'从江面上的一条船说起。',count:2}}:null;
    }
    data={...subscriptions,
      following:automatic.filter(s=>subscriptions.enabled&&!subscriptions.muted.includes(s.url)),
      muted_names:Object.fromEntries(automatic.filter(s=>subscriptions.muted.includes(s.url)).map(s=>[s.url,s.name]))};
  }
  else if(route==='/api/bulletin/morning/open'&&options.method==='POST'){
    opens++; data={id:'morning'};
  }
  else if(route==='/api/issues/morning')data=issue;
  else if(route==='/api/issues/morning/shelf'&&options.method==='PUT'){
    data={saved:true}; issue.saved=true; library.issues.unshift(issue);
  }
  else if(route==='/api/articles/bank')data={...issue.sources[0],id:'bank',feed_excerpt:true,notes:[],
    paragraphs:[{id:'river',ordinal:0,original:'夜里的船',translation:'A boat in the night.'}]};
  else if(route==='/api/visits/river'&&options.method==='PUT'){reads.push(item);data={};}
  else if(route==='/api/study/topics'||route==='/api/wiki')data=[];
  else if(route==='/api/issues'){issues.push(item);question=item.question;data={id:'new'};}
  else if(route==='/api/roam/search'){searches.push(item.query);data=[];}
  else if(route==='/api/issues/new')data={id:'new',state:'ready',title:'专题',question,sources:[]};
  else if(route==='/api/daily'){dailyRequests++;data={state:'ready',picks:[]};}
  else if(route==='/api/media/resolve')data={...item,byline:'Archive',title:'Interview',playback:'',provenance:'来源字幕',
    cues:[{start:1075,end:3004,text:'One',translation:''},{start:3004,end:4500,text:'Two',translation:''}]};
  else if(route==='/api/media/translate')data={translations:['一','二']};
  else if(route==='/api/media'&&options.method==='PUT'){saved=item;data={id:'clip'};library.media=[{...saved,id:'clip',count:2},
    {id:'demo',url:'https://example.org/echoes/video',title:'测试收藏 aabbccdd',medium:'video'},
    {id:'song',url:'https://music.163.com/song?id=1',title:'回响',medium:'audio'},
    {id:'cast',url:'https://www.xiaoyuzhoufm.com/episode/1',title:'音乐播客',medium:'audio'}];}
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
const button=label=>[...d.querySelectorAll('button')].find(el=>el.textContent===label);
function typeText(selector,text){
  const input=find(selector);
  Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(input,text);
  input.dispatchEvent(new w.Event('input',{bubbles:true}));
}
(async()=>{
  w.eval(bundle.replaceAll('import.meta.url','"https://echoes.test/assets/module.js"'));
  const submitFocus=()=>find('.focus-actions button[type=submit]');
  const skipFocus=()=>find('.focus-actions button[type=button]');
  async function openFocus(){
    await wait(()=>find('.focus-open'));
    find('.focus-open').click();
    await wait(()=>find('#focus-detail'));
    assert.ok(submitFocus().disabled);
  }
  if(process.argv[3]==='--cloud'){
    await wait(()=>find('#cloud-query'));
    assert.equal(find('.roam-motto').textContent,'让每一次好奇都有回响');
    assert.equal(find('.roam-motto').control,find('#cloud-query'));
    const topic=text=>typeText('#cloud-query',text);
    topic('🌙');
    await wait(()=>find('#topic-form button').disabled);
    assert.ok(!find('.focus-open'));
    topic('好'.repeat(121));
    await wait(()=>find('[role=alert]'));
    assert.ok(find('#topic-form button').disabled);
    topic('张爱玲');
    await openFocus();
    assert.match(find('.focus-choices').textContent,/给朋友的信/);
    assert.doesNotMatch(find('.topic-focus').textContent,/编刊|编一期/);
    typeText('#focus-detail','书'.repeat(117));
    await wait(()=>find('.topic-focus [role=alert]'));
    assert.ok(submitFocus().disabled);
    assert.deepEqual(searches,[]);
    const words='书'.repeat(115)+'🌙';
    typeText('#focus-detail',words);
    await wait(()=>!submitFocus().disabled);
    submitFocus().click();
    await wait(()=>d.body.textContent.includes('没有找到可核对的来源'));
    assert.deepEqual(searches,['张爱玲 '+words]);
    skipFocus().click();
    await wait(()=>searches.length===2 && !find('#focus-detail'));
    assert.equal(searches[1],'张爱玲');
    topic('四天工作制');
    await wait(()=>!find('#topic-form button').disabled);
    find('#topic-form button').click();
    await wait(()=>searches.length===3);
    assert.equal(searches[2],'四天工作制');
    assert.deepEqual(issues,[]);
    console.log('OK: cloud search, optional focus, skip, direct search, 120-character limit, no issue requests.');
    return;
  }
  await wait(()=>find('#roam-query'));
  const typeQuery=text=>typeText('#roam-query',text);
  const motto=find('.roam-motto');
  assert.equal(motto.textContent,'让每一次好奇都有回响');
  assert.equal(motto.nextElementSibling.textContent,'随时从好奇心启程，开启一场漫游。');
  assert.equal(find('.roam-slogan').nextElementSibling,find('.roam-search'));
  assert.ok(motto.control===find('#roam-query'));
  assert.equal(find('#roam-query').placeholder,'最近对什么感兴趣？AI 为你编一期文化杂志');
  assert.equal(find('.roam-field span').textContent,find('#roam-query').placeholder);
  assert.equal(find('#roam-query').value,'');
  assert.ok(!find('.opening-quote'));
  assert.equal(find('.roam-search button'),null);
  assert.equal(find('.roam-media').hash,'#/media');
  assert.equal(find('.roam-search + .roam-media'),find('.roam-media'));
  assert.ok(find('.visit-room'));
  assert.match(find('.roam-pick').textContent,/夜航三帖/);
  assert.ok(find('.roam-pick .folio-current:only-child .folio-face .folio-print'));
  assert.equal(find('.roam-pick .folio-imprint small,.roam-pick .rack-index button'),null);
  assert.doesNotMatch(d.body.textContent,/云端测试|检索节选编成|文化画像|初访问卷|阅读样文|我的藏刊|我的手记|我的摘录|影音收藏|账号与退出|邀请新读者/);
  if(invited)library.capabilities={registration:true,shared_budget:true,scheduled:true};
if(invited){
      await wait(()=>wakeups.length===1);
      assert.equal(intervals.includes(60000),false);
      assert.equal(libraryReads,1);
      wakeups[0]();
      assert.equal(libraryReads,2);
      Object.defineProperty(d,'hidden',{configurable:true,value:true});
      d.dispatchEvent(new w.Event('visibilitychange'));
      assert.equal(libraryReads,2);
      delete d.hidden;
      d.dispatchEvent(new w.Event('visibilitychange'));
      assert.equal(libraryReads,3);
  }
  assert.equal(find('.daily-index, [aria-roledescription="轮播"]'),null);
  assert.equal(dailyRequests,0);
  assert.equal(find('.read-again').hash,'#/read/essay/p1');
  typeQuery('旅行');
  await openFocus();
  typeText('#focus-detail','想搭一次夜车');
  await wait(()=>!submitFocus().disabled);
  typeQuery('https://youtu.be/lri3xYFS3fM');
  await wait(()=>find('.roam-search button'));
  assert.ok(!find('.roam-field span'));
  assert.ok(!find('.focus-open'));
  assert.equal(find('.roam-motto').textContent,'让每一次好奇都有回响');
  assert.equal(find('.roam-media'),null);
  assert.ok(!find('#focus-detail'));
  assert.equal(issues.length,0);
  assert.equal(find('.roam-search button').getAttribute('aria-label'),'打开音视频');
  find('.roam-search button').click();
  await wait(()=>find('.media-tools'));
  assert.equal(new URLSearchParams(w.location.hash.split('?')[1]).get('url'),'https://youtu.be/lri3xYFS3fM');
  w.location.hash='#/roam';
  await wait(()=>find('#roam-query'));
  typeQuery('https://example.org/essay');
  await wait(()=>find('.roam-search button').getAttribute('aria-label')==='导入文章');
  assert.ok(!find('.focus-open'));
  assert.ok(find('.roam-search + .roam-media').hash.includes('medium=video'));
  find('.roam-search button').click();
  await wait(()=>find('.import-form'));
  typeQuery('诗从哪里来？');
  await wait(()=>!find('.import-form'));
  assert.equal(find('.roam-media'),null);
  assert.equal(find('.compile-direct').textContent,'直接编一期');
  find('.roam-search').requestSubmit();
  await wait(()=>find('.magazine h1'));
  assert.equal(question,'诗从哪里来？');
  w.location.hash='#/roam?'+new URLSearchParams({q:'《一切如你所见》',origin:'para',previous_question:'旧问题'});
  await openFocus();
  const option=[...d.querySelectorAll('.focus-choices button')].find(el=>el.textContent==='第三台摄影机');
  option.click();
  await wait(()=>find('#focus-detail').value==='第三台摄影机');
  typeText('#focus-detail','书'.repeat(500));
  await wait(()=>find('.topic-focus [role=alert]'));
  assert.ok(submitFocus().disabled);
  assert.equal(issues.length,1);
  typeText('#focus-detail','  第三台摄影机拍下了什么？  ');
  await wait(()=>!submitFocus().disabled);
  submitFocus().click();
  await wait(()=>find('.magazine h1'));
  assert.deepEqual(issues[1],{question:'《一切如你所见》 · 我更想了解「第三台摄影机拍下了什么？」',origin:'para',previous_question:'旧问题'});
  w.location.hash='#/roam';
  await wait(()=>find('#roam-query'));
  typeQuery('阅读与散步');
  await openFocus();
  typeText('#focus-detail','草稿');
  await wait(()=>!submitFocus().disabled);
  skipFocus().click();
  await wait(()=>find('.magazine h1'));
  assert.deepEqual(issues[2],{question:'阅读与散步',origin:null,previous_question:''});
  assert.deepEqual(searches,[]);
  w.location.hash='#/roam';
  await wait(()=>find('#roam-query'));
  assert.ok(!d.body.textContent.includes('旧刊名'));
  assert.equal(dailyRequests,0);
  typeQuery('https://youtu.be/z1AcLiAVeFc');
  await wait(()=>find('.roam-search button'));
  find('.roam-search button').click();
  await wait(()=>find('.media-tools'));
  assert.match(find('.media-title').textContent,/Archive/);
  find('.media-actions button.solid').click();
  await wait(()=>find('.cue p'));
  button('导出 SRT').click();
  assert.match(await exported.text(),/00:00:01,075 --> 00:00:03,004\nOne\n一/);
  button('文稿 TXT').click();
  assert.match(await exported.text(),/YouTube · 频道 Archive/);
  button('存入书房').click();
  await wait(()=>saved&&find('.media-actions a'));
  find('.media-actions a').click();
  await wait(()=>find('.archive-rack'));
  assert.match(find('.archive-rack').textContent,/Archive/);
  find('button[aria-label="搜索收藏"]').click();
  await wait(()=>find('.archive-media input'));
  assert.equal(find('.archive-media input').placeholder,'搜索节目或来源');
  assert.ok(find('.folio-current .film'));
  assert.ok(find('.folio-volume .music'));
  assert.ok(find('.folio-volume .podcast'));
  assert.doesNotMatch(d.body.textContent,/测试收藏|收藏测试链接/);
  typeText('.archive-media input','音乐播客');
  await wait(()=>find('.folio-current .podcast'));
  find('a[href="#/study/issues"]').click();
  await wait(()=>find('a[href="#/issue/unread?from=study"]'));
  assert.match(find('.archive-rack').textContent,/旧刊名.*旧问题/);
  w.location.hash='#/media/clip';
  await wait(()=>find('.cue p'));
  assert.equal(find('.cue p').textContent,'一');
  w.location.hash='#/study';
  await wait(()=>find('.room-stage'));
  assert.doesNotMatch(d.body.textContent,/文化地图|文化画像/);
  assert.equal(find('.room-toolbar a[href="#/portrait"]').textContent,'文艺人格');
  button('布置').click();
  await wait(()=>find('.room-panel[open]'));
  assert.ok(find('.room-panel input[name=room-light]'));
  find('.room-panel button[aria-label=关闭]').click();
  find('.target-shelf').click();
  await wait(()=>find('.bookcase'));
  assert.equal(find('.shelf-book,.shelf-filters,.empty-shelf a,.empty-shelf p,.bookcase>header a[href="#/study/issues"]'),null);
  assert.doesNotMatch(d.body.textContent,/阅读足迹|测试样文|测试收藏/);
  assert.equal(find('.shelf-quote strong').textContent,'读过的访谈');
  assert.ok(find('.shelf-album .film') && find('.shelf-album .music') && find('.shelf-album .podcast'));
  assert.ok(find('#row-issues .shelf-magazine .folio-print'));
  assert.deepEqual([...d.querySelectorAll('.shelf-row h2 a')].map(a=>a.hash),
    ['#/study/thoughts','#/study/marks','#/study/media','#/study/issues']);
  find('.shelf-row a[href="#/study/media"]').click();
  await wait(()=>find('.archive-rack')?.textContent.includes('Archive'));
  find('.reading-archive nav a[href="#/study/marks"]').click();
  await wait(()=>find('.folio-current .memo'));
  assert.match(find('.folio-current .memo').textContent,/读过的访谈.*光从窗口照进来/);
  find('.reading-archive nav a[href="#/study/issues"]').click();
  await wait(()=>find('.archive-rack')?.textContent.includes('旧刊名'));
  for(const route of ['#/study/map','#/study?q=访谈']){
    w.location.hash=route;
    await wait(()=>find('.room-stage'));
    assert.doesNotMatch(d.body.textContent,/文化地图|查书房/);
    find('a[aria-label=设置]').click();
    await wait(()=>find('.study-settings'));
    assert.ok(button('退出登录'));
    assert.equal(find('.study-settings a[href="#/study/thoughts"]').textContent,'阅读档案');
    assert.equal(find('a[href="#/portrait"]'),null);
  }
  w.location.hash='#/study/wiki';
  await wait(()=>find('.study-archive h1')?.textContent==='知识条目');
  assert.equal(find('.study-archive a').hash,'#/study');
  await checkBulletin(invited);
  console.log('OK: shared recommendation, no daily request, prompts, links, focus, skip, media exports, archive, reunion, legacy routes.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>w.close());

async function checkBulletin(invited){
  w.location.hash='#/study/settings';
  await wait(()=>find('.subscriptions summary'));
  find('.subscriptions summary').click();
  await wait(()=>button('暂停每日选读'));
  assert.equal(subscriptions.version,0);
  assert.match(find('.subscriptions').textContent,/自动跟踪.*放映室.*剧场/);
  const action=label=>find('.subscriptions button[aria-label="'+label+'"]');
  action('停跟 放映室').click();
  await wait(()=>action('恢复 放映室'));
  assert.deepEqual(subscriptions.muted,[automatic[0].url]);
  assert.ok(action('停跟 剧场'));
  button('暂停每日选读').click();
  await wait(()=>button('开启每日选读'));
  assert.equal(subscriptions.enabled,false);
  action('恢复 放映室').click();
  await wait(()=>!action('恢复 放映室') && !button('开启每日选读').disabled);
  assert.deepEqual(subscriptions.muted,[]);
  assert.equal(subscriptions.enabled,false);
  button('开启每日选读').click();
  await wait(()=>action('停跟 放映室'));
  assert.equal(subscriptions.enabled,true);
  assert.deepEqual(subscriptions.feeds,[]);
  const address='.subscriptions input[type=url]',topics='.subscriptions input[name=topics]';
  assert.equal(find('.chosen-sources').open,false);
  assert.doesNotMatch(find('.subscriptions > summary').textContent,/RSS/);
  find('.chosen-sources summary').click();
  await wait(()=>button('RSS')?.getAttribute('aria-pressed')==='true');
  const choose=async platform=>{
    button(platform).click();
    await wait(()=>button(platform).getAttribute('aria-pressed')==='true');
  };
  const add=async url=>{
    typeText(address,url);
    await wait(()=>!button('添加').disabled);
    button('添加').click();
  };
  const rss='https://example.org/feed';
  const jike='https://web.okjike.com/topic/56ab01234567897812345678';
  const podcast='https://www.xiaoyuzhoufm.com/podcast/56ab01234567897812345678';
  const version=subscriptions.version;
  for(const [platform,url] of [['即刻',podcast],['小宇宙',rss],['即刻',jike.replace('.com','.com.invalid')]]){
    await choose(platform);
    await add(url);
    await wait(()=>find('.chosen-sources [role=alert]')?.textContent.includes(platform));
  }
  assert.equal(subscriptions.version,version);
  find('.subscription-topics summary').click();
  typeText(topics,'长镜头、 电影');
  for(const [platform,url] of [['RSS',rss],['即刻',jike],['小宇宙',podcast]]){
    await choose(platform);
    await add(url+(platform==='RSS'?'':'?tracking=ignore'));
    await wait(()=>subscriptions.feeds.includes(url)&&find(address).value===''&&!find(address).disabled);
    assert.deepEqual(subscriptions.topics,[]);
  }
  assert.deepEqual(subscriptions.feeds,[rss,jike,podcast]);
  assert.match(find('.chosen-sources').textContent,/即刻圈子.*小宇宙播客/);
  assert.equal(find('.chosen-sources a').href,jike);
  assert.doesNotMatch(find('.study-settings').textContent,/书房仅自己可见/);
  typeText(address,'https://example.org/private-draft');
  button('保存关键词').click();
  await wait(()=>subscriptions.topics.length>0 && !find(address).disabled);
  assert.deepEqual(subscriptions.topics,['长镜头','电影']);
  assert.deepEqual(subscriptions.feeds,[rss,jike,podcast]);
  for(const remaining of [[rss,jike],[rss]]){
    const last=()=>Array.from(d.querySelectorAll('.chosen-sources button[aria-label^="移除 "]')).at(-1);
    await wait(()=>!last().disabled);
    last().click();
    await wait(()=>d.querySelectorAll('.chosen-sources button[aria-label^="移除 "]').length===remaining.length);
    assert.deepEqual(subscriptions.feeds,remaining);
  }
  const beforeReturn=libraryReads;
  w.location.hash='#/roam';
  await wait(()=>find('.bulletin-cover'));
  if(invited)library.capabilities={registration:true,shared_budget:true,scheduled:true};
if(invited)assert.equal(libraryReads,beforeReturn+1);
  assert.match(find('.daily-edition').textContent,/今日精选.*一场长镜头.*一条船/);
  assert.equal(find('.roam-pick'),null);
  {
    assert.ok(find('.roam-index'));
    typeText('#roam-query','夜航');
    await wait(()=>!find('.bulletin-cover'));
    typeText('#roam-query','');
    await wait(()=>find('.bulletin-cover'));
  }
  assert.equal(opens,0);
  assert.ok(find('.daily-edition .folio-face .folio-print'));
  find('.daily-edition .folio-current button').click();
  find('.bulletin-cover').click();
  await wait(()=>find('.magazine'));
  assert.equal(w.location.hash,'#/issue/morning');
  assert.match(find('.magazine').textContent,/节目简介.*和导演聊摄影/);
  assert.doesNotMatch(find('.magazine').textContent,/AI 编选|双语字幕|检索预览/);
  assert.equal(opens,1);
  assert.deepEqual(reads,[]);
  assert.equal(issue.saved,undefined);
  assert.equal(find('.program-card a').href,issue.sources[1].url);
  assert.equal(find('.program-card a').target,'_blank');
  button('保存到书架').click();
  await wait(()=>find('.shelf-control [role=status]'));
  assert.equal(issue.saved,true);
  assert.deepEqual(reads,[]);
  w.location.hash='#/issue/morning?from=shelf';
  await wait(()=>find('.issue-contents a'));
  assert.equal(find('.issue-contents a[target=_blank]').href,issue.sources[1].url);
  find('.issue-contents a').click();
  await wait(()=>find('.reader-issue'));
  assert.match(find('.reader-lead').textContent,/订阅摘要/);
  assert.equal(find('.page-turns'),null);
  assert.deepEqual(reads,[{question:'每日选读',issue:'morning'}]);
  library.bulletin.feature.today=false;
  w.location.hash='#/roam';
  await wait(()=>find('.daily-edition')?.textContent.includes('往期荐读'));
  assert.equal(find('.daily-edition time').dateTime,'2026-12-15');
  w.location.hash='#/study/settings';
  await wait(()=>find('.subscriptions summary'));
  find('.subscriptions summary').click();
  await wait(()=>button('暂停每日选读') && !button('暂停每日选读').disabled);
  find('.chosen-sources summary').click();
  find('.subscription-topics summary').click();
  typeText(address,'unfinished');
  typeText(topics,'没有保存的关键词');
  button('暂停每日选读').click();
  await wait(()=>!subscriptions.enabled);
  assert.deepEqual(subscriptions.feeds,['https://example.org/feed']);
  assert.deepEqual(subscriptions.topics,['长镜头','电影']);
  w.location.hash='#/roam';
  await wait(()=>find('.roam-pick'));
  assert.equal(find('.bulletin-cover'),null);
  assert.equal(dailyRequests,0);
}

