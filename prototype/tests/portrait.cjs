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
 const snap=()=>win.localStorage.getItem('echoes-review-01'),state=()=>JSON.parse(snap());
 click('study');click('later');ok(!$('.welcome'));click('meet');click('intro/work0');click('intro/pick0');ok(text().includes('细节的侦探'));click('intro/share');ok($('.plate p'));click('intro/line');ok(!$('.plate p'));click('intro/result');click('intro/name');click('intro/use1');ok($('.naming input').value==='Llewyn');$('.naming input').value='    ';$('.naming .bind').click();ok($('.naming'));$('.naming input').value=' <b>阿猫</b> ';$('.naming .bind').click();ok(text().includes('<b>阿猫</b>')&&!$('h1 b'));click('intro/tone2');click('intro/save');ok($('.welcome').textContent.includes('剧本'));const persisted=snap();win.close();win=init(persisted);click('study');ok($('.welcome').textContent.includes('<b>阿猫</b>'));click('meet');click('intro/share');ok(!text().includes('阿猫'));click('intro/result');click('intro/works');click('intro/work2');click('intro/pick0');click('later');ok($('.welcome').textContent.includes('细节的侦探'));
 for(const [i,row] of [['c2','c0','c1'],['p1','p0','p2'],['d1','d0','f3']].entries()){
 for(const [j,[id,k]] of row.entries()){
 click('meet');click('intro/works');click('intro/work'+i);click('intro/pick'+j);ok($('.plate h2'));click('intro/finish');ok(target==='r'+k&&$('#r'+k+'.focused'));ok(state().portrait.name==='<b>阿猫</b>'&&state().portrait.tone===2);ok(state().last.id===id);click('back');await sleep(75);ok($('.welcome'));
 }}
 click('meet');click('intro/name');click('intro/use0');$('.naming .bind').click();click('intro/tone1');click('intro/save');ok(state().portrait.name==='Ulysses'&&state().portrait.tone===1);ok(!errors.length);console.log({checks,errors});win.close()
})().catch(e=>{console.error(errors,e,text().slice(0,350));win.close();process.exitCode=1})
