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
(async()=>{click('edition');
 const snap=()=>win.localStorage.getItem('echoes-review-01');
 ok($('.head08'));ok($('main.ed08 h1').textContent.includes('科恩兄弟与荷马'));ok($('.press08'));ok($('.sleep08'));
 ok(!snap());ok(win.document.querySelectorAll('.chapter08').length===3);
 ok(win.document.querySelectorAll('.chapter08 blockquote').length===2);ok($('.ref08').href.includes('darkhorizons'));
 ok($('#part081 a').href.includes('freshairarchive'));ok($('.chapter08 blockquote p').textContent.includes('never actually read'));
 click('ed/0');ok(target==='part080');ok(win.document.activeElement.id==='part080');
 $('.fold08').open=true;$('.fold08 [data-act="ed/1"]').click();ok(target==='part081');ok(!$('.fold08').open);ok($('[data-act="ed/1"]').getAttribute('aria-current')==='true');
 click('ed/2');ok(target==='part082');
 click('ed/save');ok($('.pin08').getAttribute('aria-pressed')==='true');ok(JSON.parse(snap()).onShelf08);ok(!JSON.parse(snap()).visits.length);
 click('read/d/2/jump');ok(target==='r2');ok($('.back').textContent.includes('返回特刊'));ok($('#r2').textContent.includes('never actually read'));click('back');await sleep(100);ok($('.head08'));click('read/f/3/jump');ok(target==='r3');click('back');await sleep(100);
 click('ed/ask');ok(win.document.activeElement===$('#next08 input'));const input=$('#next08 input');input.value='他们到底读过原著吗？';input.dispatchEvent(new win.Event('input',{bubbles:true}));$('.ask08 .go').click();ok($('.askpage .result'));ok(text().includes('接着上次的问题'));click('back');await sleep(100);ok($('#next08 input').value==='他们到底读过原著吗？');
 let printed=false;win.print=()=>printed=true;click('ed/print');ok(printed);
 let prev=snap();win.close();win=init(prev);click('edition');ok($('.pin08').getAttribute('aria-pressed')==='true');click('study');ok($('.edShelf08'));click('edition');ok($('.edTop').textContent.includes('返回书房'));click('ed/save');ok(!JSON.parse(snap()).onShelf08);click('back');await sleep(100);ok(!$('.edShelf08'));ok($('.reading-log'));click('home');ok($('.edShelf08'));
 click('paper/open');click('paper/advance');click('paper/advance');click('paper/advance');ok($('.release08 .edShelf08'));click('edition');ok($('.edTop').textContent.includes('返回专题'));click('back');await sleep(80);ok($('.close07'));
 ok(!errors.length);console.log({checks,errors});win.close()
})().catch(e=>{console.error(errors,e,text().slice(0,300));win.close();process.exitCode=1})
