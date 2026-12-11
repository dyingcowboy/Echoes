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
const snap=()=>win.localStorage.getItem('echoes-review-01');
const find=q=>{$('#lookup09').value=q;$('.shelf09 .go').click();ok($('#lookup09').value===q.trim())};
const count=()=>win.document.querySelectorAll('.hit09').length;
const submit=q=>{$('.askbox input').value=q;$('.askbox button').click()};
click('study');find('伊桑 没读过');ok(!count()&&$('.empty09'));ok(!snap());click('wipe09');ok(!$('.empty09'));
click('ask');submit('《醉乡民谣》里的猫有什么含义？');click('read/f/0/jump');ok(target==='r0');click('ask');submit('想读科恩兄弟谈《奥德赛》的访谈');click('scope/old');ok(!$('.result')&&text().includes('暂时没有'));click('scope/new');ok($('.result [data-act="read/f/3/jump"]'));click('scope/all');click('read/f/3/jump');ok(target==='r3');click('ask');submit('想看科恩兄弟的访谈');click('read/f/3/jump');
click('study');find('待读书单');ok(count()===1);ok(win.document.querySelectorAll('.past09 button').length===2);ok($('.past09').textContent.includes('想看科恩兄弟'));ok($('.past09').textContent.includes('奥德赛'));
find('doorway');ok(count()===1&&$('.hit09 h3').textContent==='唱片上的猫');find('拍成 两部');ok(count()===1);find('Terry  two');ok(count()===1);find('两部电影 how');ok(count()===0);find('<img onerror=alert()>');ok(!$('.empty09 img'));
click('ask');submit('他们到底读过荷马原著吗？');click('read/d/2/jump');ok(target==='r2');ok(!JSON.parse(snap()).marks.length);const persisted=snap();win.close();win=init(persisted);
click('study');find('伊桑 没读过');ok(count()===1);ok($('.hit09').textContent.includes('We never actually read it'));ok($('.hit09').textContent.includes('他们到底读过荷马原著吗'));ok($('.hit09 a').href.includes('darkhorizons'));click('read/d/2/jump');ok(target==='r2');click('back');await sleep(90);ok($('#lookup09').value==='伊桑 没读过');ok(count()===1);click('ask/他们到底读过荷马原著吗？');ok($('.askbox input').value==='他们到底读过荷马原著吗？');click('back');await sleep(90);ok(count()===1);
find('独眼巨人');ok(!count());click('wipe09');ok($('.welcome'));ok(!errors.length);console.log({checks,errors});win.close()
})().catch(e=>{console.error(errors,e,text().slice(0,390));win.close();process.exitCode=1})
