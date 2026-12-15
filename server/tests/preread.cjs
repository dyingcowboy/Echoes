// Exercise the built client with a synthetic library. No API or external page is contacted.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||'web/dist');
const origin='http://echoes.test';
const library={profile:{onboarding_complete:true},visits:[],notes:[],placements:[],issues:[],turns:[]};
const invited=process.argv.includes('--cloud');
if(invited)library.capabilities={registration:true,shared_budget:true,scheduled:true};
if(invited)Object.assign(library,{bulletin:null,can_invite:false});
const paragraphs=[{id:'p7',ordinal:7,original:'问：“车一直没来，你在等谁？”'},
  {id:'p8',ordinal:8,original:'答：“等你问我这句话。”'}];
const ready={status:'ready',revision:'r2',title:'在车站等一场雨',url:'https://example.org/interview',
  byline:'林舟',steps:['核对收藏中的原段'],paragraphs};

async function check(browser,mobile){
  const context=await browser.newContext({hasTouch:mobile,isMobile:mobile,
    viewport:mobile?{width:390,height:844}:{width:1440,height:900}});
  const page=await context.newPage(),errors=[],calls=[];
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>errors.push(e.message));
  let saved={preference:'神话改编',version:3,learning:true,learned:'',has_examples:false},stale=false,release;
  let result=new Promise(resolve=>{release=resolve;});
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==origin){errors.push(url.origin);return route.abort();}
    if(!url.pathname.startsWith('/api/')){
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      return file.startsWith(root+path.sep)?route.fulfill({path:file}):route.abort();
    }
    const key=request.method()+' '+url.pathname;
    if(key==='GET /api/library')return route.fulfill({json:library});
    const body=request.postDataJSON();
    calls.push([key,body]);
    if(key==='GET /api/pre-read')return route.fulfill({json:saved});
    if(key==='PUT /api/pre-read'){
      saved={...saved,preference:body.preference,version:saved.version+1,learned:'',has_examples:false};
      return route.fulfill({json:saved});
    }
    if(key==='POST /api/pre-read')return route.fulfill({json:await result});
    if(key==='POST /api/pre-read/feedback'){
      saved={...saved,version:saved.version+1,learned:body.helpful?'一问一答':'',has_examples:body.helpful};
      return route.fulfill({json:saved});
    }
    if(key==='PUT /api/pre-read/learning'){
      if(body.action==='forget')saved={...saved,learned:'',has_examples:false};
      else saved.learning=body.action==='resume';
      saved.version++;
      return route.fulfill({json:saved});
    }
    if(key==='POST /api/pre-read/source')return stale
      ?route.fulfill({status:409,json:{detail:'收藏已更改，请重新挑选。'}})
      :route.fulfill({json:{paragraphs:[{id:'p6',ordinal:6,original:'雨还没有停。'},...paragraphs]}});
    errors.push(key);
    return route.abort();
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  const open=()=>button('今晚读哪一段？').click(),close=()=>button('回到对谈').click();
  const dialog=page.getByRole('dialog'),field=dialog.getByRole('textbox');
  const fit=async stage=>{
    assert.doesNotMatch(await dialog.innerText(),/选填，限|默认只改|DeepSeek|本地额度|不会写入|底色标出|无法核实原段/);
    assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth && document.documentElement.scrollWidth<=innerWidth));
    if(await field.isVisible()){
      const input=await field.boundingBox(),primary=await button('挑一段').boundingBox();
      assert.equal(primary.x,input.x);
      assert.equal(primary.width,input.width);
    }
    if(process.env.ECHOES_READ_SHOTS)await page.screenshot({path:'output/playwright/preread-'+(mobile?'mobile':'desktop')+'-'+stage+'.png'});
  };
  if(invited)library.capabilities={registration:true,shared_budget:true,scheduled:true};
if(invited){
    library.bulletin={feature:{today:true,day:'2026-12-15',key:'daily',count:2,
      title:'一场修复放映和她的十年'.repeat(3),intro:'从一张电影票说起。'.repeat(10),
      publisher:'journal'.repeat(10)+'.example.org'}};
    await page.goto(origin+'/#/roam');
    const cover=page.locator('.bulletin-cover');
    await cover.waitFor();
    assert.equal(await page.locator('.roam-pick').count(),0);
    assert(await cover.evaluate(el=>el.scrollWidth<=el.clientWidth && document.documentElement.scrollWidth<=innerWidth));
    library.bulletin=null;
  }
  await page.goto(origin+'/#/talk');
  await button('今晚读哪一段？').waitFor();
  assert.deepEqual(calls,[]);
  await open();
  await dialog.getByText('平时的选法 · 神话改编').waitFor();
  await fit('start');
  const info=dialog.getByLabel('预读用量与数据');
  await info.click();
  await dialog.getByText(/DeepSeek/).waitFor();
  assert.match(await dialog.innerText(),invited?/共享额度/:/本地额度/);
  await info.click();
  assert.deepEqual(calls.splice(0),[['GET /api/pre-read',null]]);
  const preference='两人互相接话的幽默',focus='今晚只看车站';
  await field.fill(preference);
  await button('保存为平时的选法').click();
  await dialog.getByText('平时的选法 · '+preference).waitFor();
  await close();
  await page.reload();
  await open();
  await dialog.getByText('平时的选法 · '+preference).waitFor();
  assert.deepEqual(calls.splice(0),[['PUT /api/pre-read',{preference,version:3}],['GET /api/pre-read',null]]);
  await field.fill(focus);
  await fit('choose');
  const pending=page.waitForRequest(r=>r.method()==='POST');
  await button('挑一段').dblclick();
  await pending;
  await close();
  await open();
  await dialog.getByRole('status').waitFor();
  assert(await button('挑一段').isDisabled());
  release(ready);
  await button('看原段').waitFor();
  const {request_id}=calls[0][1];
  assert.ok(request_id);
  assert.deepEqual(calls.splice(0),[['POST /api/pre-read',{focus,version:4,request_id}]]);
  await fit('pick');
  await dialog.getByText('查看预读过程').click();
  await dialog.getByText('仅这一次 · '+focus).waitFor();
  await dialog.getByText(ready.steps[0]).waitFor();
  await dialog.getByText('查看预读过程').click();
  await button('看原段').click();
  await dialog.getByText('雨还没有停。').waitFor();
  assert.deepEqual(await dialog.locator('mark').allTextContents(),paragraphs.map(p=>p.original));
  assert.deepEqual(calls.splice(0),[['POST /api/pre-read/source',{request_id,version:4,revision:'r2',paragraph_ids:['p7','p8']}]]);
  await fit('source');
  await close();
  await page.locator('dialog mark').first().waitFor({state:'detached'});
  await open();
  await dialog.getByText('平时的选法 · '+preference).waitFor();
  assert.equal(await field.inputValue(),'');
  stale=true;
  await field.fill(focus);
  await button('挑一段').click();
  await button('看原段').click();
  await dialog.getByRole('alert').filter({hasText:'收藏已更改，请重新挑选。'}).waitFor();
  assert.ok(!(await dialog.innerText()).includes(paragraphs[0].original));
  await button('重新读取选法').click();
  assert.equal(await field.inputValue(),focus);
  assert.deepEqual(calls.splice(0).map(([key])=>key),['GET /api/pre-read','POST /api/pre-read','POST /api/pre-read/source','GET /api/pre-read']);
  await field.fill('');
  const ids=new Set([request_id]);
  for(const [data,caption] of [
    [{status:'empty'},'书架上还没有文章'],
    [{status:'insufficient'},'还没找到合适的段落'],
    [{status:'preview',preview:'车站旁的访谈摘要'},'车站旁的访谈摘要'],
    [{status:'links',links:[{title:'只剩链接',url:ready.url}]},'只剩链接']
  ]){
    result={...data,steps:[]};
    await button('挑一段').click();
    await dialog.getByText(caption).waitFor();
    if(data.status==='preview')await dialog.getByText('预览',{exact:true}).waitFor();
    assert.equal(await button('看原段').count(),0);
    const id=calls[0][1].request_id;
    assert.ok(id && !ids.has(id));
    ids.add(id);
    assert.deepEqual(calls.splice(0),[['POST /api/pre-read',{focus:'',version:4,request_id:id}]]);
    await button('换一种选法').click();
  }
  await button('清除平时的选法').click();
  await dialog.getByText('平时的选法 · '+preference).waitFor({state:'detached'});
  await fit('blank');
  assert.deepEqual(calls.splice(0),[['PUT /api/pre-read',{preference:'',version:4}]]);
  stale=false;
  result={...ready,feedback_format:'一问一答'};
  await button('挑一段').click();
  await button('喜欢一问一答').waitFor();
  await fit('feedback');
  await button('喜欢一问一答').click();
  await dialog.getByRole('status').filter({hasText:'下次优先选一问一答'}).waitFor();
  await button('看原段').click();
  await dialog.getByText('雨还没有停。').waitFor();
  const receipt={request_id:calls.shift()[1].request_id,revision:'r2',paragraph_ids:['p7','p8']};
  assert.deepEqual(calls.splice(0),[
    ['POST /api/pre-read/feedback',{...receipt,version:5,helpful:true}],
    ['POST /api/pre-read/source',{...receipt,version:6}]
  ]);
  await button('换一种选法').click();
  const learned=dialog.getByText('优先选一问一答',{exact:true});
  await learned.waitFor();
  await fit('learned');
  await info.click();
  await button('暂停学习选法').click();
  await button('恢复学习选法').waitFor();
  await learned.waitFor({state:'hidden'});
  await button('恢复学习选法').click();
  await learned.waitFor();
  await info.click();
  await button('忘记学到的选法').click();
  await learned.waitFor({state:'detached'});
  assert.deepEqual(calls.splice(0),['pause','resume','forget'].map((action,i)=>
    ['PUT /api/pre-read/learning',{action,version:6+i}]));
  await button('挑一段').click();
  await button('不喜欢一问一答').click();
  await dialog.getByRole('status').filter({hasText:'已记下'}).waitFor();
  assert.equal(await button('喜欢一问一答').count(),0);
  const pick=calls.shift()[1];
  assert.deepEqual(calls,[['POST /api/pre-read/feedback',
    {...receipt,request_id:pick.request_id,version:9,helpful:false}]]);
  await context.close();
  assert.deepEqual(errors,[]);
  console.log('OK',mobile?'touch':'desktop','pre-read, correction, temporary focus, source, feedback, pause, resume, forget, stale and limited material');
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{for(const mobile of [false,true])await check(browser,mobile);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
