// Local trial only. The exported HTML embeds the existing Echoes artwork and narration.
const assert = require('node:assert/strict');
const {existsSync,readFileSync,writeFileSync,mkdirSync} = require('node:fs');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const dir = process.env.DEMO_OUT || join(require('node:os').tmpdir(),'Echoes-magazine-preview');
const source = join(__dirname,'index.html');
const offline = join(dir,'Echoes-01.html');
const output = process.argv.includes('--export');
if(output){
  mkdirSync(dir,{recursive:true});
  const asset = name=>readFileSync(join(__dirname,'../roam-reading/assets',name));
  const html = readFileSync(source,'utf8')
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
  const click=s=>q(s).click();
  async function screen(name) {
    await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(img=>img.decode()))});
    if(output&&[1360,390].includes(width)&&name)await page.screenshot({path:join(dir,name+'-'+width+'.png')});
    assert.equal(await page.evaluate(()=>Math.max(document.documentElement.scrollWidth,document.querySelector('#viewport').scrollWidth)-innerWidth),0,name+' overflow '+width);
    if(await q('img').count())assert.match(await q('main figcaption').first().innerText(),/AI 生成/);
  }
  await page.goto(pathToFileURL(target).href+'?variant=A');
  await screen('cover');
  await click('.book');
  await screen('article');
  assert.match(await q('.extract').innerText(),/AI 试译/);
  assert.match(await q('.extract a').getAttribute('href'),/gq-magazine.*text=/);
  await click('.toggle');assert.ok(await q('.bridge').isHidden());
  await click('.jump');assert.ok(await q('.bridge').isHidden());
  await click('.toggle');assert.ok(await q('.bridge').isVisible());
  await click('.jump');await screen('ending');
  assert.equal(await q('.paired blockquote').count(),2);
  await q('.paired').scrollIntoViewIfNeeded();
  if(output&&width===1360)await page.screenshot({path:join(dir,'answers.png')});
  await click('.contents');await click('#inner [data-go="0"]');
  await click('main [data-go="C"]');
  await screen('lens');
  assert.equal(await q('.lab h1').evaluate(el=>getComputedStyle(el).color),'rgb(247, 237, 214)');
  for(const i of [1,2]){
    await click('[data-shot="'+i+'"]');await screen('lens'+i);
    assert.equal(await q('.frame').getAttribute('data-cam'),String(i));
  }
  await click('.bar [data-shift="1"]');await q('.spread').waitFor();
  await page.keyboard.press('ArrowRight');await screen('sources');
  assert.equal(await q('.source').count(),3);assert.equal(await q('.bridge').count(),0);
  assert.equal(await q('.source blockquote').count(),5);
  await page.reload();await q('.sources').waitFor();
  await click('.source:first-of-type .textlink');
  await click('.audiolink');await q('audio').waitFor();
  await page.waitForFunction(()=>document.querySelector('audio').readyState>=1);
  await click('[data-cue="5"]');
  await page.waitForFunction(()=>{const a=document.querySelector('audio');return !a.paused&&a.currentTime>=29.65});
  await screen('audio');await page.keyboard.press('Escape');await q('audio').waitFor({state:'detached'});
  await click('.brand');await click('footer button');await screen();
  await click('.close');await q('#sheet').waitFor({state:'hidden'});
  assert.deepEqual(errors,[]);
  console.log(width,'OK',target===offline?'offline':'project');
  await page.close();
}
(async()=>{
 const browser=await chromium.launch(existsSync(chromium.executablePath())?{}:{channel:'chrome'});
 try{
  for(const [w,h] of [[1360,900],[390,844],[320,680],[768,1024]])await check(browser,w,h,output&&w!==768?offline:source);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
