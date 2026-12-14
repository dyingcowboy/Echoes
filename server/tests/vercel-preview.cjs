// Exercise the actual static build without granting it an API or a session.
const {JSDOM}=require('jsdom');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||'web/dist-preview');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const script=html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
const bundle=fs.readFileSync(path.join(root,script),'utf8');
const w=new JSDOM(html,{url:'https://preview.test/',runScripts:'outside-only',pretendToBeVisual:true}).window;
const d=w.document,find=selector=>d.querySelector(selector);
const requests=[];
w.scrollBy=w.scrollTo=()=>{};
w.fetch=async url=>{ requests.push(url); throw Error('Unexpected network request'); };
async function wait(test){
  for(let i=0;i<150;i++){
    if(test())return;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  throw Error(d.body.textContent.slice(0,240));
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
  w.eval(bundle.replaceAll('import.meta.url',JSON.stringify(w.location.origin+script)));
  await wait(()=>find('.open-pick'));
  assert.match(d.body.textContent,/试读版/);
  assert.equal(find('.roam-search'),null);
  assert.equal(d.querySelectorAll('.pick-tabs button').length,3);
  assert.match(find('.daily-credit').textContent,/Amy Taubin/);
  swipe(175,325);swipe(69,106);
  await wait(()=>find('output').textContent.includes('02'));
  assert.match(find('.daily-credit').textContent,/SAG-AFTRA Foundation/);
  find('.daily-edition').dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
  await wait(()=>find('output').textContent.includes('03'));
  assert.match(find('.daily-credit').textContent,/Michael Koresky/);
  find('[aria-label="下一则"]').click();
  await wait(()=>find('.open-pick').textContent.includes('双语样文'));
  find('[aria-label="下一则"]').click();
  await wait(()=>find('.open-pick').textContent.includes('前往原站'));
  find('[aria-label="上一则"]').click();
  await wait(()=>find('.open-pick').textContent.includes('双语样文'));
  find('.open-pick').click();
  await wait(()=>find('.translated'));
  assert.match(d.body.textContent,/原创双语样文/);
  assert.doesNotMatch(find('.reader-lead').textContent,/Amy Taubin|原刊短摘/);
  assert.equal(d.querySelectorAll('.reader-copy').length,3);
  assert.equal(find('.reader-actions'),null);
  find('button[aria-label="原文"]').click();
  await wait(()=>!find('.translated'));
  find('button[aria-label="译文"]').click();
  await wait(()=>find('.translated')&&!find('.original'));
  find('[aria-label="选中第 2 段"]').click();
  await wait(()=>w.location.hash==='#/read/paterson/sample-1');
  w.location.hash='#/portrait';
  await wait(()=>d.body.textContent.includes('请在本机版'));
  assert.equal(find('iframe'),null);
  w.location.hash='#/read/private-id';
  await wait(()=>find('[role="alert"]'));
  assert.equal(find('.reader-copy'),null);
  assert.deepEqual(requests,[]);
  console.log('OK: static preview, carousel, bilingual sample, paragraph, private routes, zero API requests.');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>w.close());
