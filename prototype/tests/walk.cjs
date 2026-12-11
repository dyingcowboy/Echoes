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
click('study');click('walk');ok(text().includes('示例票根'));click('place/route');ok($('#steps').textContent.includes('荷马'));click('sample/0');ok(text().includes('待出发'));click('place/lit');ok(text().includes('还没有足迹'));click('ask');
click('ask/想读科恩兄弟谈《奥德赛》的访谈');ok(text().includes('还可以读')&&!text().includes('有足迹的段落'));click('scope/old');ok(text().includes('暂时没有'));click('scope/all');click('read/f/3/jump');ok(target==='r3');click('mark/3');click('back');await sleep(80);ok(text().includes('有足迹的段落')&&text().includes('已标记'));click('scope/new');ok(!text().includes('Fresh Air'));click('scope/all');click('follow/他们到底读过原著吗？');ok(text().includes('伊桑'));click('read/d/2/jump');ok(target==='r2');click('study');click('walk');ok(text().includes('母题追踪者')&&!text().includes('示例票根'));click('place/route');ok($('#steps').textContent.includes('他们到底读过'));click('place/lit');click('read/f/3/jump');ok(target==='r3');click('ask');$('.askbox input').value='<test>未知';$('.askbox button').click();ok(text().includes('暂时答不了'));click('ask/《帕特森》怎样把日常写成诗？');ok(text().includes('红色手推车'));let state=win.localStorage.getItem('echoes-review-01');win.close();win=init(state);click('study');click('walk');ok(text().includes('母题追踪者'));ok(!errors.length);console.log({checks,errors});win.close()
})().catch(e=>{console.error(errors,e,text().slice(-400));process.exitCode=1})
