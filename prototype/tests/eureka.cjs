const fs=require('fs'), {JSDOM}=require('jsdom'), assert=require('node:assert/strict');
const html=fs.readFileSync('prototype/index.html','utf8');
let errors=[],checks=0,target='';function init(persist=null){
const {window:w}=new JSDOM(html,{url:'https://echoes.invalid/',runScripts:'dangerously',beforeParse(win){
win.addEventListener('error',e=>errors.push(e.message));win.HTMLElement.prototype.scrollIntoView=function(){target=this.id};win.scrollTo=win.scrollBy=()=>{};if(persist)win.localStorage.setItem('echoes-review-01',persist)
}});return w}
let win=init(),$=s=>win.document.querySelector(s),text=()=>$('#app').textContent;
function ok(expr){assert.ok(expr);checks++}
const click=a=>{let b=$('[data-act="'+a+'"]');ok(b);b.click()},sleep=n=>new Promise(r=>setTimeout(r,n));
const query=async q=>{$('input').value=q;$('.go').click();ok(text().includes('正在查找'));await sleep(300)};
(async()=>{
 ok(win.document.querySelectorAll('nav button').length===3);click('study');ok(text().includes('一只猫'));ok($('#evidence').hidden);
 click('eureka');ok(text().includes('还没有记下'));click('study');click('spark/evidence');ok(!$('#evidence').hidden);ok(win.document.querySelectorAll('#evidence .quote').length===2);
 ok(!win.localStorage.getItem('echoes-review-01'));click('read/f/0/jump');ok(target==='r0');click('mark/0');ok($('nav').textContent.includes('我的书房'));click('back');await sleep(80);ok(!$('#evidence').hidden);click('read/p/1/jump');ok(target==='r1');click('back');await sleep(80);ok(text().includes('本机足迹'));click('spark/hide');ok(!$('.spark'));click('spark/reset');click('spark/save');click('eureka');ok(text().includes('取消收藏'));const snap=win.localStorage.getItem('echoes-review-01');win.close();win=init(snap);click('study');click('eureka');ok(text().includes('一只猫'));click('spark/reset');ok(text().includes('还没有记下'));click('marks');ok(text().includes('门口就有一只猫'));click('walk');ok($('.town'));ok(!errors.length);console.log({checks,errors});win.close()
})().catch(e=>{console.error(errors,e,text().slice(-400));process.exitCode=1})
