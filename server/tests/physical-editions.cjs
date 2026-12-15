// Browser regression against the built UI. All requests stay in this disposable context.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||'web/dist');
const origin='http://echoes.test';
const library={profile:{onboarding_complete:true},visits:[],notes:[],placements:[],issues:[],turns:[]};
const volume=n=>({id:'v'+n,number:n,title:'城市与河流 · '+n,question:'每天走过的路如何成为诗？',saved:true,state:'ready',shelf_readable:true});
const sources=['a','b'].map(revision=>({url:'https://example.org/'+revision,kind:'文章',title:'河流 '+revision,
  revision,coverage:'full',first_paragraph:revision+0,paragraph_id:revision+3,publisher:'Echoes',quote:'选段'}));
const paragraphs=revision=>Array.from({length:50},(_,ordinal)=>({ordinal,id:revision+ordinal,
  original:'I keep walking along the river. '.repeat(8),translation:'沿河一直向前走。'.repeat(8)}));
const visits=[],errors=[];

async function serve(route) {
  const request=route.request();
  const url=new URL(request.url());
  if(url.origin!==origin)return route.abort();
  const name=url.pathname;
  if(!name.startsWith('/api/')) {
    const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
  }
  const reply=json=>route.fulfill({json});
  if(name==='/api/library')return reply(library);
  if(name==='/api/study/topics')return reply([]);
  const key=name.split('/').pop();
  if(name.startsWith('/api/issues/'))return reply({...library.issues.find(x=>x.id===key),sources});
  if(name.startsWith('/api/articles/'))return reply({...sources.find(s=>s.revision===key),id:key,
    coverage:'supplied',paragraphs:paragraphs(key),notes:[]});
  if(name.startsWith('/api/visits/')&&request.method()==='PUT') {
    visits.push(key);
    return reply({saved:true});
  }
  errors.push(name);
  return route.abort();
}

async function swipe(page,x,y,delta) {
  const client=await page.context().newCDPSession(page);
  const touch=(type,dx)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+dx,y}]});
  await touch('touchStart',0);
  for(let step=1;step<=10;step++)await touch('touchMove',delta*step/10);
  await touch('touchEnd',delta);
  await client.detach();
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    for(const mobile of [false,true]) {
      const context=await browser.newContext({hasTouch:mobile,isMobile:mobile,
        viewport:mobile?{width:390,height:844}:{width:1440,height:900}});
      const p=await context.newPage();
      p.setDefaultTimeout(5000);
      await p.route('**/*',serve);
      p.on('pageerror',e=>errors.push(e.message));
      const el=s=>p.locator(s);
      const active=id=>el('.folio-current[data-binding="'+id+'"]').waitFor();
      const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      visits.length=0;
      const past=n=>({...volume(n),saved:false,lead_title:'第 '+n+' 期首篇'});
      library.issues=[volume(4),{...past(5),state:'failed'},past(3),past(2),past(1),{...past(6),shelf_readable:false}];
      await p.goto(origin+'/#/roam');
      await active('v3');
      assert.equal(await el('.roam-shelf .folio-volume').count(),3);
      await fit();
      await el('#roam-query').focus();
      await p.keyboard.press('ArrowLeft');
      await active('v3');
      if(mobile){
        const box=await el('.folio-current').boundingBox();
        await swipe(p,box.x+box.width/2,box.y+box.height/2,-100);
      }else{
        await el('.folio-current button').focus();
        await p.keyboard.press('ArrowRight');
      }
      await active('v2');
      assert.equal(await el('.rack-index strong').textContent(),'城市与河流 · 2');
      assert.match(await el('.pick-letter').textContent(),/第 2 期首篇/);
      assert.equal(p.url(),origin+'/#/roam');
      assert.deepEqual(visits,[]);
      if(mobile)await el('.folio-current button').tap();
      else await p.keyboard.press('Enter');
      await el('.magazine-contents').waitFor();
      assert.equal(p.url(),origin+'/#/issue/v2');
      assert.deepEqual(visits,[]);
      library.issues=[];
      await p.goto(origin+'/#/study/reunion');
      await p.reload();
      await el('.empty-shelf').waitFor();
      assert.equal(await el('.folio-volume').count(),0);
      library.issues=[volume(1)];
      await p.reload();
      await active('v1');
      assert.equal(await el('.rack-index button').count(),0);
      assert.equal(await el('.folio-volume').count(),1);
      library.issues=Array.from({length:21},(_,i)=>volume(i+1));
      await p.reload();
      await active('v1');
      await fit();
      if(mobile) {
        await swipe(p,240,300,-100);
      } else {
        await p.mouse.move(800,350);
        await p.mouse.down();
        await p.mouse.move(650,360,{steps:10});
        await p.mouse.up();
      }
      await active('v2');
      await p.reload();
      await active('v2');
      assert.deepEqual(visits,[]);
      await el('[data-binding="v3"] button').click();
      await active('v3');
      await p.keyboard.press('ArrowLeft');
      await active('v2');
      await p.keyboard.press('Enter');
      await el('.magazine-contents').waitFor();
      assert.equal(await el('.magazine-contents a').count(),2);
      assert(await el('.magazine-contents a i').evaluateAll(numbers=>
        numbers.every(n=>n.offsetHeight<=Math.ceil(parseFloat(getComputedStyle(n).lineHeight)))));
      assert.doesNotMatch(await el('.magazine-contents').innerText(),/未署名/);
      assert.deepEqual(visits,[]);
      assert.equal(await el('.issue-sources[open],.reader-copy').count(),0);
      await fit();
      const coverLink=el('.issue-binding button');
      if(mobile)await coverLink.tap();else await coverLink.click();
      assert(await el('.magazine-contents').evaluate(node=>node===document.activeElement));
      assert.deepEqual(visits,[]);
      await el('.magazine-contents a').first().click();
      await el('#line-a0').waitFor();
      await el('.folio-flight').waitFor({state:'detached'});
      await fit();
      assert.deepEqual(visits,['a0']);
      assert.equal(await el('.reader-copy').count(),50);
      const left=el('button[aria-label="上一页"]'),right=el('button[aria-label="下一页"]');
      await right.waitFor();
      assert(await left.isDisabled());
      if(!mobile){
        for(const width of [539,900,1440]){
          await p.setViewportSize({width,height:900});
          const sheet=await el('.folio-spread').boundingBox(),a=await left.boundingBox(),b=await right.boundingBox();
          assert(a.x>=0 && a.x+a.width<=sheet.x && b.x>=sheet.x+sheet.width && b.x+b.width<=width);
          assert(Math.abs(b.y+b.height/2-450)<3);
          await fit();
        }
      }
      await el('.reader-type').click();
      await el('.reader-jump select').selectOption('a32');
      await el('#line-a32[aria-current]').waitFor();
      // Selecting a paragraph marks it before the next animation frame scrolls it into view.
      await p.waitForFunction(()=>{
        const line=document.querySelector('#line-a32[aria-current]')?.getBoundingClientRect();
        return line && line.top>=document.querySelector('.reader-toolbar').getBoundingClientRect().bottom &&
          line.top<document.querySelector('.reader-actions').getBoundingClientRect().top;
      });
      await el('.reader-actions button:has-text("写想法")').click();
      await el('#source-note').fill('保留草稿');
      assert(await right.isDisabled());
      await p.keyboard.press('ArrowRight');
      await p.keyboard.press('Escape');
      assert.equal(await el('#source-note').inputValue(),'保留草稿');
      await el('.reader-writing button:has-text("取消")').click();
      if(mobile)await swipe(p,260,300,-130);
      else await right.click();
      await el('#line-b0').waitFor();
      await el('.folio-turn').waitFor({state:'attached'});
      await el('.folio-turn').waitFor({state:'detached'});
      assert(await right.isDisabled());
      await left.click();
      await el('#line-a0').waitFor();
      await el('.folio-turn').waitFor({state:'detached'});
      assert(await left.isDisabled());
      await p.keyboard.press('Escape');
      await active('v2');
      await el('.folio-flight').waitFor({state:'detached'});
      await p.emulateMedia({reducedMotion:'reduce'});
      await p.keyboard.press('ArrowLeft');
      await active('v1');
      assert.equal(await el('.folio-current .folio-solid').evaluate(n=>getComputedStyle(n).transitionDuration),'0s');
      await el('.issue-rack a').click();
      await el('.magazine-contents a').nth(1).click();
      await el('#line-b0').waitFor();
      assert.equal(visits.at(-1),'b0');
      assert.equal(await el('.folio-flight').count(),0);
      await context.close();
      assert.deepEqual(errors,[]);
      console.log('OK',mobile?'touch':'desktop','empty, single, 21 editions, drag, keys, reload, 50 paragraphs, drafts, turn, return, reduced motion');
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
