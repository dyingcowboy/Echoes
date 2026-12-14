// Local trial only. The exported HTML embeds the existing Echoes artwork and narration.
const assert = require('node:assert/strict');
const {existsSync,readFileSync,writeFileSync,mkdirSync} = require('node:fs');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const dir = process.env.DEMO_OUT || join(require('node:os').tmpdir(),'Echoes-magazine-preview');
const source = join(__dirname,'index.html');
const interviews=process.argv.includes('--interviews');
const offline = join(dir,interviews?'Echoes-02.html':'Echoes-01.html');
const output = process.argv.includes('--export');
const interviewsDir=join(__dirname,'novelists');
const issue=interviews?JSON.parse(readFileSync(join(interviewsDir,'issue.json'),'utf8')):null;
if(interviews){
  assert.ok(output,'--interviews requires --export');
  mkdirSync(dir,{recursive:true});
  issue.art='data:image/jpeg;base64,'+readFileSync(join(interviewsDir,'cover.jpg')).toString('base64');
  assert.equal(issue.number,'02');
  assert.match(issue.art,/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/);
  assert.equal(new URL(issue.artUrl).protocol,'https:');
  assert.deepEqual(issue.works.map(w=>w.paragraphs.length),[15,17]);
  for(const w of issue.works){
    assert.equal(new URL(w.url).origin,'https://en.wikinews.org');
    assert.equal(w.license,'https://creativecommons.org/licenses/by/2.5/');
    assert.equal(w.paragraphs.filter(p=>p.prompt).length,5);
    assert.ok(w.paragraphs.every(p=>p.en.trim()&&p.zh.trim()&&!p.quote));
    assert.match(w.paragraphs[w.focus].en,/What inspires you to write/);
  }
  const data=JSON.stringify(issue).replaceAll('<','\\u003c');
  const html=readFileSync(source,'utf8')
    .replace('<script src="../roam-reading/assets/cues.js"></script>','')
    .replace('<script src="../roam-reading/stories.js"></script>',()=>'<script>window.issue='+data+';window.stories=window.issue.works;</script>')
    .replace('../roam-reading/assets/cover.png','')
    .replace('../roam-reading/assets/guide.mp3','');
  assert.ok(!html.includes('../roam-reading/'));
  writeFileSync(offline,html);
}else if(output){
  mkdirSync(dir,{recursive:true});
  const asset = name=>readFileSync(join(__dirname,'../roam-reading/assets',name));
  const html = readFileSync(source,'utf8')
    .replace('<script src="../roam-reading/stories.js"></script>',()=>'<script>'+readFileSync(join(__dirname,'../roam-reading/stories.js'),'utf8')+'</script>')
    .replace('<script src="../roam-reading/assets/cues.js"></script>',()=>'<script>'+asset('cues.js')+'</script>')
    .replace('../roam-reading/assets/cover.png','data:image/png;base64,'+asset('cover.png').toString('base64'))
    .replace('../roam-reading/assets/guide.mp3','data:audio/mpeg;base64,'+asset('guide.mp3').toString('base64'));
  assert.ok(!html.includes('../roam-reading/'));
  writeFileSync(offline,html);
}
async function check(browser,width,height,target){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<=390});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().startsWith('http'))errors.push(r.url())});
  page.setDefaultTimeout(5500);
  const q=s=>page.locator(s);
  const wait=()=>page.waitForFunction(()=>!document.querySelector('.flight,.turn-scene'));
  const click=async s=>{await q(s).click();await wait()};
  async function screen(name) {
    await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(img=>img.decode()))});
    if(output&&[1360,390].includes(width)&&name)await page.screenshot({path:join(dir,name+'-'+width+'.png')});
    assert.equal(await page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.querySelector('#viewport').scrollWidth)-innerWidth),0,name+' overflow '+width);
    assert.doesNotMatch(await q('main').innerText(),/AI 生成|AI 试译|点击封面|导语|试读|试刊/);
  }
  await page.goto(pathToFileURL(target).href);
  await screen('cover');
  assert.equal(await q('header:visible,footer:visible,.toc:visible,.bar,.lead').count(),0);
  assert.equal(await q('.book .spine').count(),1);
  if(interviews){
    assert.equal(await q('.book strong').innerText(),'动笔之前');
    await click('.book');
    await screen('index');
    assert.equal(await q('.audiolink:visible,.divider:visible').count(),0);
    assert.equal(await q('.toc button').count(),2);
    assert.equal(await q('main .passage,.modes:visible').count(),0);
    assert.deepEqual(await q('.toc button').evaluateAll(rows=>rows.map(row=>row.querySelector('span').firstChild.textContent)),
      issue.works.map(w=>w.tocTitle));
    assert.deepEqual(await q('.toc .guest').allInnerTexts(),issue.works.map(w=>w.name));
    await click('.info');
    assert.match(await q('dialog').innerText(),/CC BY 2.5/);
    assert.match(await q('dialog').innerText(),/梵高/);
    await click('.close');
    assert.equal(await q('.preface button').count(),0);
    await click('.tools .save-issue');
    assert.equal(await q('.tools .save-issue').getAttribute('aria-label'),'已在书架');
    assert.equal(await q('.toc').isVisible(),true);
    await page.reload();
    await click('.tools .save-issue.saved');
    assert.equal(await q('.shelf-entry').innerText(),issue.title);
    await click('.shelf-entry');
    await click('.toc [data-go="1"]');
    assert.equal(await q('main .pages').getAttribute('data-index'),'1');
    await click('.references .save-issue.saved');
    await click('[data-remove]');
    assert.equal(await q('.tools .save-issue').getAttribute('aria-label'),'保存到书架');
    await click('main .passage .cross');
    for(const [i,w] of issue.works.entries()){
      assert.equal(await q('main .pages').getAttribute('data-index'),String(i));
      const prompt=q('[data-paragraph="'+w.focus+'"]').first();
      assert.ok(await prompt.evaluate(el=>Math.abs(el.getBoundingClientRect().top-document.querySelector('header').offsetHeight-16)<3));
      await screen('focus'+i);
      await click('[data-mode="zh"]');
      assert.ok(await prompt.evaluate(el=>Math.abs(el.getBoundingClientRect().top-document.querySelector('header').offsetHeight-16)<4));
      await click('[data-mode="both"]');
      if(!i)await click('main .passage .cross');
    }
    await page.reload();
    await q('.passage').first().waitFor();
    assert.equal(await q('main .pages').getAttribute('data-index'),'1');
    await click('.contents');
    for(const [i,w] of issue.works.entries()){
      await click('.toc [data-go="'+i+'"]');
      assert.equal(await page.evaluate(()=>scrollY),0);
      assert.equal(await q('main .pages').getAttribute('aria-label'),w.title);
      assert.equal(await q('main .passage').first().getAttribute('data-paragraph'),'0');
      assert.equal(await q('.references a').first().getAttribute('href'),w.url);
      if(!i){
        await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
        const position=await page.evaluate(()=>[scrollY,location.hash]);
        await click('.references .save-issue');
        assert.deepEqual(await page.evaluate(()=>[scrollY,location.hash]),position);
        assert.equal(await q('.tools .save-issue.saved,.references .save-issue.saved').count(),2);
        await click('.tools .save-issue');
        await click('[data-remove]');
        await page.evaluate(()=>window.scrollTo(0,0));
      }
      for(const mode of ['both','zh','en']){
        await click('[data-mode="'+mode+'"]');
        await screen('article'+i+'-'+mode);
        for(const l of ['en','zh']){
          const reader=await q('main .passage p[lang="'+l+'"]').allTextContents();
          const original=w.paragraphs.map(p=>l==='en'?p.en.replace(/^\(\((Wikinews|WN)\)\)\s*:/,'$1:'):p.zh);
          assert.deepEqual(reader,mode===l||mode==='both'?original:[]);
        }
        await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
        await screen(i===0&&mode==='zh'?'ending':null);
        await page.evaluate(()=>window.scrollTo(0,0));
      }
      await click('[data-mode="both"]');
      await click('.contents');
    }
    await click('.brand');
    assert.ok(await q('.book').isVisible());
    assert.deepEqual(errors,[]);
    console.log(width,'OK interviews');
    await page.close();
    return;
  }
  assert.equal(await q('.book strong').innerText(),'第三台摄影机');
  if(width===1360){
    const before=await q('.volume').evaluate(el=>getComputedStyle(el).transform);
    await q('.book').hover({position:{x:60,y:72}});
    await page.waitForTimeout(320);
    assert.notEqual(await q('.volume').evaluate(el=>getComputedStyle(el).transform),before);
    await screen('tilt');
  }
  await q('.book').click();
  assert.ok(await q('.flight').count());
  if(output&&width===1360){await page.waitForTimeout(340);await page.screenshot({path:join(dir,'hinge.png')})}
  await wait();
  await screen('index');
  assert.ok(await q('.preface .question').isVisible());
  assert.equal(await q('.preface .question').innerText(),'拍一场谈话，从约访到剪辑，导演怎样决定我们能看见什么？');
  assert.deepEqual(await q('.toc button').evaluateAll(rows=>rows.map(row=>row.querySelector('span').firstChild.textContent)),
    ['魔术城堡里的一个名字','为什么需要第三台摄影机？','七百小时，留下哪些瞬间？']);
  const threads=await q('.toc .thread').allInnerTexts();
  assert.match(threads[0],/片方.*收手/);
  assert.match(threads[1],/提问.*镜头.*反应/);
  assert.match(threads[2],/三个机位.*剪辑室.*意见/);
  await click('.info');
  assert.doesNotMatch(await q('dialog').innerText(),/AI 生成|AI 插画|AI 版画|AI 试译/);
  assert.match(await q('dialog').innerText(),/回响的三篇电影手记.*根据主创访谈与报道编写/);
  assert.match(await q('dialog').innerText(),/引语由 AI 译成中文/);
  await click('#inner [data-go="C"]');
  await screen('lens');
  assert.equal(await q('.lab h1').evaluate(el=>getComputedStyle(el).color),'rgb(247, 237, 214)');
  for(const i of [1,2]){
    await click('[data-shot="'+i+'"]');await screen('lens'+i);
    assert.equal(await q('.frame').getAttribute('data-cam'),String(i));
  }
  await click('.contents');await click('.info');await click('#inner [data-go="B"]');await screen('sources');
  assert.equal(await q('.source').count(),3);assert.equal(await q('.bridge').count(),0);
  assert.equal(await q('.source blockquote').count(),5);
  await page.reload();await q('.sources').waitFor();
  assert.match(await q('.source:first-of-type a').getAttribute('href'),/gq-magazine.*text=/);
  await click('.contents');
  await click('.audiolink');await q('audio').waitFor();
  await page.waitForFunction(()=>document.querySelector('audio').readyState>=1);
  await click('[data-cue="5"]');
  await page.waitForFunction(()=>{const a=document.querySelector('audio');return !a.paused&&a.currentTime>=29.65});
  await screen('audio');await page.keyboard.press('Escape');await q('audio').waitFor({state:'detached'});
  await click('.toc [data-go="0"]');
  assert.equal(await q('[data-mode="both"]').getAttribute('aria-pressed'),'true');
  await screen('article');
  if(width===390){
    const anchor=q('[data-paragraph="2"]').first();
    await anchor.evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().top-75));
    await click('[data-mode="en"]');
    assert.ok(Math.abs(await anchor.evaluate(el=>el.getBoundingClientRect().top)-75)<5);
    await click('[data-mode="both"]');
  }
  await click('.pager button:last-child');await wait();assert.equal(await q('.pages').getAttribute('data-index'),'1');
  await page.keyboard.press('ArrowLeft');await wait();assert.equal(await q('.pages').getAttribute('data-index'),'0');
  await click('.contents');await q('.catalogue').waitFor();
  await page.goBack();await wait();assert.equal(await q('.pages').getAttribute('data-index'),'0');
  await page.keyboard.press('Escape');await wait();await q('.book').waitFor();
  await q('.book').focus();await page.keyboard.press('Enter');await q('.flight').waitFor();
  await page.keyboard.press('Escape');await wait();await q('.book').waitFor();
  await page.keyboard.press('ArrowRight');await wait();
  await page.keyboard.press('ArrowRight');await wait();assert.equal(await q('.pages').getAttribute('data-index'),'0');
  await page.keyboard.press('Escape');await wait();
  await page.emulateMedia({reducedMotion:'reduce'});
  await q('.book').click();assert.equal(await q('.flight').count(),0);
  await q('.pages').evaluate(el=>{
    for(const [name,x] of [['pointerdown',230],['pointerup',74]]){
      el.dispatchEvent(new PointerEvent(name,{pointerId:10,isPrimary:true,pointerType:'touch',clientX:x,clientY:190,bubbles:true}));
    }
  });
  assert.equal(await q('.pages').getAttribute('data-index'),'0');
  assert.equal(await q('.turn-scene').count(),0);
  await click('.contents');
  for(let i=0;i<3;i++){
    await click('.toc [data-go="'+i+'"]');
    assert.equal(await q('.pages').getAttribute('data-index'),String(i));
    const pairs=await page.evaluate(i=>window.stories[i].paragraphs,i);
    assert.equal(pairs.length,6);
    for(const lang of ['en','zh','both']){
      await click('[data-mode="'+lang+'"]');
      assert.equal(await q('[data-mode="'+lang+'"]').getAttribute('aria-pressed'),'true');
      for(const l of ['en','zh']){
        const values=await q('.passage p[lang="'+l+'"]').allTextContents();
        assert.deepEqual(values,lang===l||lang==='both'?pairs.map(p=>p[l]):[]);
      }
      await screen(i===1?'camera-'+lang:null);
    }
    assert.match(await q('.references a').first().getAttribute('href'),/^https:\/\//);
    if(width>880){
      assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.left .passage')].every((el,j)=>
        Math.abs(el.offsetTop-document.querySelectorAll('.right .passage')[j].offsetTop)<2)),true);
    }
    await click('.contents');
  }
  await click('.toc [data-go="2"]');
  await click('.pager button:last-child');
  assert.ok(await q('.catalogue').isVisible());
  await click('.brand');await q('.book').waitFor();
  assert.deepEqual(errors,[]);
  console.log(width,'OK',target===offline?'offline':'project');
  await page.close();
}
(async()=>{
 const browser=await chromium.launch(existsSync(chromium.executablePath())?{}:{channel:'chrome'});
 try{
  for(const [w,h] of [[1360,900],[390,844],[320,680],[768,1024]])await check(browser,w,h,output&&(interviews||w!==768)?offline:source);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
