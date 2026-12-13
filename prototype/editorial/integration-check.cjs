// Run after integrated.cjs. All writes stay inside the preview, never in a reader's account.
const {JSDOM,VirtualConsole}=require('../../web/node_modules/jsdom');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync(__dirname+'/../../releases/0.25/Echoes-Integrated-0.25.html','utf8');
const errors=[];
const channel=new VirtualConsole();
channel.on('jsdomError',e=>{if(!/Could not parse CSS stylesheet/.test(e.message))errors.push(e.message.slice(0,200));});
const dom=new JSDOM(html,{url:'https://echoes.test/#/roam',pretendToBeVisual:true,runScripts:'dangerously',virtualConsole:channel,
  beforeParse(w) {
    w.scrollTo=w.scrollBy=w.HTMLElement.prototype.scrollIntoView=()=>{};
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
    w.HTMLDialogElement.prototype.close=function(){this.open=false;};
    w.confirm=()=>true;
  }
});
const w=dom.window, doc=w.document, $=sel=>doc.querySelector(sel);
const tick=()=>new Promise(r=>setTimeout(r,8));
async function find(css) {
  for(let i=0;i<45&&!$(css)&&!errors.length;i++)await tick();
  assert.ok($(css),[css,w.location.hash,doc.querySelector('#root').textContent.slice(0,180),...errors].join(' · '));
  return $(css);
}
const click=async css=>{(await find(css)).click();await tick();await tick();};
const fill=async (css,text)=>{
  const node=await find(css);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node),'value').set.call(node,text);
  node.dispatchEvent(new w.Event('input',{bubbles:true}));await tick();
};
(async()=>{
  await find('.daily-edition');
  assert.equal(doc.querySelectorAll('.masthead nav a').length,3);
  assert.match($('.daily-edition img').src,/^data:image\/jpeg/);
  assert.match($('.daily-edition h1').textContent,/三次告别/);
  await click('.daily-edition .press-open');
  await find('#line-c-1');
  assert.ok(!$('.masthead'));
  await click('#line-c-1 .reader-folio button');
  await find('#line-c-1[aria-current]');
  await click('.reader-type');await find('.print-sheet[open]');
  await click('.size-options button:nth-child(3)');
  assert.equal($('.reader-page').style.getPropertyValue('--reader-size'),'22px');
  await click('[aria-label="原文"]');assert.ok(!$('.translated'));
  await click('[aria-label="双语对照"]');assert.match($('.translated').textContent,/迈克/);
  await click('[aria-label="摘录这段"]');await find('[aria-label="取消摘录"]');
  await click('.reader-actions button:nth-child(2)');
  await fill('#source-note','试读手记');await click('.reader-writing button:last-child');
  await find('#line-c-1 .reader-notes a');
  const line=w.location.hash;
  await click('.reader-actions a');await find('.talk-citation');
  assert.match($('.talk-citation').textContent,/Mike/);
  await fill('textarea','为什么他突然不唱了？');await click('.send-button');
  await click('.eureka-button:enabled');await find('.moment');
  await click('.eureka-feedback button');await find('.eureka-feedback [aria-pressed=true]');
  await click('.moment>div:last-of-type button');await find('.moment a[href*="study/note"]');
  await fill('textarea','后来呢？');await click('.send-button');await find('.earlier-link');
  await click('.talk-stream>.talk-citation a');await find('#line-c-1[aria-current]');
  assert.equal(w.location.hash,line);
  await click('[aria-label="沿这段追问"]');await fill('#follow-up','什么是告别？');
  await click('.reader-writing button:last-child');await find('.source-quote');
  assert.ok($('.magazine a[href*="read/c/c-1"]'));
  await click('.masthead nav a[href="#/study"]');await find('.room-stage');
  assert.match($('.room-world source').srcset,/^data:image\/webp/);
  await click('.room-sign button');assert.equal(doc.querySelectorAll('.show-label').length,3);
  await click('.room-toolbar button');await click('fieldset label:nth-of-type(2) input');await click('.decor-save');
  await find('.light-rain');await click('.room-toolbar button:nth-child(2)');await find('.room-panel[open] .room-menu');
  await click('.room-panel .room-menu a');await find('.shelf-book');
  await click('.room-menu a[href="#/study/marks"]');
  assert.match($('.mark-link').textContent,/迈克/);
  await click('.mark-link');await find('#line-c-1[aria-current]');
  await click('.reader-back');await find('.mark-link');
  await click('.masthead nav a[href="#/study"]');await click('.target-desk');
  await find('.archive-entry');assert.match($('.study-archive').textContent,/试读手记/);
  assert.match($('.study-archive').textContent,/尤里卡时刻/);
  await click('.masthead nav a[href="#/study"]');await click('.target-cat');await find('.partner-welcome');
  await click('.print-menu');await click('.print-sheet[open] a[href="#/roam"]');
  await fill('#roam-query','贾木许');await click('.roam-search button');
  await find('.source-quote');assert.match($('.magazine').textContent,/诗/);
  await click('.source-quote');await find('.reader-copy');await click('.reader-actions a');
  await click('.talk-citation a');await find('.reader-back[aria-label="返回专题"]');
  await click('.reader-back');await find('.magazine');
  await click('.masthead nav a[href="#/roam"]');await click('.preview-note a');
  const survey=await find('iframe.survey');
  assert.ok(!$('.masthead nav'));assert.match(survey.srcdoc,/mode-intro/);
  // jsdom doesn't execute iframe srcdoc, so exercise its markup in its own window.
  const welcome=new JSDOM(survey.srcdoc,{url:w.location.href,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:channel,
    beforeParse(frame){
      Object.defineProperty(frame,'frameElement',{value:survey});
      Object.defineProperty(frame,'parent',{value:w});
      frame.scrollTo=frame.HTMLElement.prototype.scrollIntoView=()=>{};
    }});
  const intro=welcome.window.document;
  assert.ok(intro.querySelector('.mode-intro'),errors.join(' · '));
  intro.querySelector('[data-visit=words]').click();
  const title=intro.querySelector('.own-title input');
  title.value='醉乡民谣';
  title.form.requestSubmit();await tick();
  const reply=intro.querySelector('.chat-reply textarea');
  reply.value='我想知道他为什么突然停下来。';reply.form.requestSubmit();await tick();
  assert.match(intro.querySelector('.intro-chat h1').textContent,/再看一次/);
  const again=intro.querySelector('.chat-reply textarea');
  again.value='注意他的表情。';again.form.requestSubmit();await tick();
  assert.ok(intro.querySelector('.culture-flip'),errors.join(' · '));
  welcome.window.close();
  w.dispatchEvent(new w.MessageEvent('message',{origin:w.location.origin,source:survey.contentWindow,data:{type:'echoes-survey-done',path:'talk'}}));
  await find('.message-box textarea');assert.match($('.message-box textarea').value,/初次见面/);
  assert.deepEqual(errors,[]);
  console.log('PASS · toolbar, marks, notes, continued talk, insight, origin return, follow-up, room decoration, archives, search, survey hand-off');
})().catch(e=>{console.error(e.stack.slice(0,650),errors.slice(0,2));process.exitCode=1;}).finally(()=>w.close());
