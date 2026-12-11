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
ok($('.daily svg'));click('skip');ok(!$('.daily'));click('skip');click('read/p/0');ok(text().includes('红色手推车'));click('home');click('study');click('marks');ok(text().includes('还没有标记'));click('home');
await query('《醉乡民谣》');click('read/v/0');ok(text().includes('全文不可用'));click('back');await sleep(50);ok($('input').value==='《醉乡民谣》');
await query('科恩兄弟');click('read/f/0');ok(win.document.querySelectorAll('.pair').length===6);ok($('.more').textContent.includes('无需先标记'));click('mode/en');ok(!$('#r2').textContent.includes('特里'));click('mark/2');click('mode/zh');ok($('#r2.marked')&&!$('.english'));ok($('.question').textContent.includes('逃狱三王'));click('mode/bi');ok($('#r2 .pair'));click('more');ok(target==='explore');$('.question').click();ok($('h1').textContent.includes('逃犯'));click('home');ok($('.trail'));click('trail');ok(target==='r2');click('study');click('marks');$('.item').click();ok(target==='r2');click('mark/2');ok(!$('.marked'));click('mark/4');ok($('.question').textContent.includes('筹钱'));click('compare');ok(win.document.querySelectorAll('.compare .question').length===6);click('read/f/4');click('mode/en');click('home');let persisted=win.localStorage.getItem('echoes-review-01');win.close();win=init(persisted);$('.resume').click();ok(target==='r4'&&$('#r4.marked')&&!$('.pair'));click('study');click('marks');$('.item').click();ok(target==='r4');$('.question').click();ok(text().includes('预告片'));click('home');await query('https://www.theguardian.com/film/2017/nov/06/how-we-made-blood-simple-coen-brothers-barry-sonnenfeld');ok(text().includes('预告片'));click('home');await query('不存在<>');ok(text().includes('暂无匹配'));click('find/科恩兄弟');await sleep(300);click('read/f/0');$('.question:last-of-type')?.click();let fallback=$('#explore button[data-act^="find/"]');ok(fallback);fallback.click();await sleep(300);ok(text().includes('暂无匹配')&&$('input').value.includes('意见不合'));ok(!errors.length);console.log({checks,errors});win.close()
})().catch(e=>{console.error(errors,e,text().slice(-400));process.exitCode=1})
