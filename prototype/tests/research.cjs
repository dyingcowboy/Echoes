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
const snap=()=>win.localStorage.getItem('echoes-review-01'), job=()=>JSON.parse(snap()).dossier;
const n=()=>win.document.querySelectorAll('.stack07 .result').length;
ok($('.door07'));click('ask');ok($('.door07'));click('paper/open');ok($('nav .here').textContent==='问回响');ok(n()===0);ok(job().step===0);
click('paper/pause');ok(job().hold==='pause');click('study');ok($('.door07').textContent.includes('已停止'));click('paper/open');ok(n()===0);click('paper/resume');await sleep(2200);ok(n()===1);ok(job().step===1);ok(!JSON.parse(snap()).visits.length);
const card=$('#leaf070 .item');click('paper/error');ok(job().hold==='error');ok(n()===1);ok(card===$('#leaf070 .item'));click('paper/resume');ok(job().hold==='');click('paper/advance');ok(n()===2);ok(card===$('#leaf070 .item'));ok(!$('.close07'));click('read/d/2/jump');ok(target==='r2');ok($('[data-state07]'));ok(JSON.parse(snap()).visits[0].q.includes('奥德赛'));ok(!JSON.parse(snap()).visits.find(v=>v.id==='f'));click('back');await sleep(100);ok(n()===2);click('paper/advance');ok(n()===2&&$('.close07'));ok(job().step===3);click('study');ok($('.door07').textContent.includes('专题已完成'));
const state=snap();win.close();win=init(state);click('paper/open');ok(n()===2&&$('.close07'));click('paper/replay');ok(job().step===0&&n()===0);ok(JSON.parse(snap()).visits.length===1);click('paper/advance');click('paper/pause');const saved=snap();win.close();win=init(saved);click('study');click('paper/open');ok(job().step===1&&job().hold==='pause'&&n()===1);click('paper/resume');click('read/d/2/jump');ok(target==='r2');await sleep(10100);ok(job().step===2);ok($('[data-state07]').textContent.includes('2 篇'));ok($('#r2'));click('study');ok($('.door07').textContent.includes('2 篇'));await sleep(8200);ok($('.door07').textContent.includes('专题已完成'));click('paper/open');ok($('.close07'));click('home');$('#issueQuery').value='科恩兄弟到底读过《奥德赛》吗';$('.go').click();ok(n()===2);click('read/f/3/jump');ok(target==='r3');click('back');await sleep(90);ok($('.close07'));click('ask');click('scope/old');ok(!$('.door07'));ok(!errors.length);console.log({checks,errors});win.close()
})().catch(e=>{console.error(errors,e,text().slice(0,600));win.close();process.exitCode=1})
