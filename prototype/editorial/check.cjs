// Run from project root with node prototype/editorial/check.cjs.
// This checks the DOM of the compiled document. No real requests or browser permissions.
const {JSDOM}=require('../../web/node_modules/jsdom');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const bundle=fs.readFileSync(__dirname+'/../../releases/0.25/Echoes-Web-0.25.html','utf8');
let checks=0;
const errors=[];
const ok=(test,msg)=>{assert.ok(test,msg);checks++};
function launch(html,width=390,host){
  const win=new JSDOM(html,{url:'https://echoes.test/',pretendToBeVisual:true,runScripts:'dangerously',beforeParse(w){
    w.scrollTo=w.scrollBy=w.HTMLElement.prototype.scrollIntoView=()=>{};
    w.matchMedia=()=>({matches:width>=900,addEventListener:()=>{}});
    w.innerWidth=width;w.innerHeight=844;
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
    w.HTMLDialogElement.prototype.close=function(){this.open=false};
    w.addEventListener('error',e=>{errors.push(e.message);e.preventDefault()});
    if(host)Object.defineProperty(w,'parent',{value:host});
  }}).window;
  const $=sel=>win.document.querySelector(sel);
  const click=sel=>{const el=$(sel);ok(el&&!el.disabled,'missing '+sel+' on '+win.document.title);el.click()};
  const act=a=>click('[data-act="'+a+'"]'),to=p=>click('a[data-to="'+p+'"]');
  const see=text=>ok($('#app').textContent.includes(text),'expected '+text+' on '+win.document.title);
  function submit(type,value){
    const f=$('form[data-form="'+type+'"]');ok(f,'form '+type);
    if(value){const i=f.querySelector('input[type=search],textarea,input[name=q]');i.value=value;i.dispatchEvent(new win.Event('input',{bubbles:true}))}
    f.requestSubmit();
  }
  return {win,$,click,act,to,see,submit,close:()=>win.close()};
}
const desktop=launch(bundle,1280);
const frames=Array.from(desktop.win.document.querySelectorAll('.window iframe'));
ok(frames.length===3,'3 phone frames');
const phones=frames.map(f=>launch(f.srcdoc,390,desktop.win));
phones[0].see('今日选读');phones[1].see('尤利西斯');phones[2].see('我的书房');
const [read,talk,study]=phones;
read.click('.hero');read.click('[data-para="1"]');read.act('mode/译文');
ok(!read.$('.pair [lang=en]'),'translation only');
read.act('mode/双语');read.act('type');read.act('size/22');read.act('mark');read.act('write');
read.submit('note','这句和声，是留给迈克的位置。');
ok(read.$('.para.active.marked .marginal'),'marked segment with note');
study.to('shelf');study.to('marks');study.see('Mike’s part');study.to('notes');study.see('这句和声');
study.to('note/1');study.to('read/c/1');ok(study.$('[data-para="1"].active'),'anchored');
read.act('discuss');read.see('Mike’s part');read.submit('talk','和声为什么停下？');
read.act('reveal');read.see('歌和诗');read.act('rate/有启发');read.act('keep');read.to('ticket');read.act('supplement');
read.submit('supplement','想起一句没有寄出的问候。');read.see('没有寄出');read.to('read/p/1');read.act('back');read.see('没有寄出');
talk.act('lastMoment');talk.see('歌和诗');talk.to('talk');talk.click('#only');talk.submit('talk','这句和声');talk.see('留给迈克');
study.act('back');study.to('study');study.to('room');study.submit('place');study.act('unplace/shelf');study.to('study');
study.to('map');study.act('topic/民谣');study.see('同一首歌');study.to('wiki');study.to('entry/c');study.act('revise/c');study.submit('revise','读者修订');study.see('读者修订');study.act('undo/c');
study.act('menu');study.to('login');study.submit('login');study.to('choose/tell');study.act('movie/p');study.submit('choose','出发时朝窗外望去');study.see('出发时');study.to('roam');
study.submit('roam','科恩兄弟');study.see('2 篇原刊');study.act('filter/新材料');study.see('没有材料');study.act('filter/全部');study.to('read/b');study.act('explore');study.submit('explore','帕特森');study.see('开往诗里');
study.submit('roam','没有匹配的作品');study.see('样例中没有匹配');study.submit('roam','https://example.org/');study.see('未收录');
desktop.act('desktop');desktop.see('今日选读');desktop.act('skip');desktop.see('已收起');desktop.act('skip');desktop.act('proof');desktop.act('single');
ok(desktop.win.document.querySelectorAll('iframe').length===1,'single preview');
const phone=launch(bundle);
phone.see('今日选读');phone.click('.hero');phone.act('type');phone.act('jump/2');ok(phone.$('.para.active[data-para="2"]'),'jump');phone.act('mark');phone.act('mark');
phone.act('write');phone.submit('note','<b>原样保留</b>');phone.see('<b>原样保留</b>');ok(!phone.$('.marginal b'),'escaped user text');
ok(!errors.length,errors.join('\\n'));
for (const page of [desktop,...phones,phone])page.close();
console.log(checks+' DOM checks passed. Layout and native input require browser review.');
