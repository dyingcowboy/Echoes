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
 const set=q=>{let v=$('#issueQuery');v.value=q;v.dispatchEvent(new win.Event('input',{bubbles:true}))};
 ok($('main.issue'));ok(!$('.resume'));ok($('.daily img[data-press-photo="p"]'));ok($('.edition h1').textContent==='今日发现');ok($('label[for="issueQuery"]').textContent==='问回响');ok($('.daily .btn').dataset.act===$('.daily .cover').dataset.act);
 set('');$('.go').click();ok($('#toast').textContent);ok(win.document.activeElement===$('#issueQuery'));
 set('"><svg id="bad"></svg>');click('skip');ok(!$('.cover')&&!$('#bad'));ok($('#issueQuery').value.includes('bad'));click('skip');ok($('.cover'));ok(!$('#bad'));
 set('《帕特森》怎样把日常写成诗？');$('.go').click();ok($('.askbox input').value.includes('帕特森'));ok($('.result .quote'));click('back');await sleep(60);ok($('#issueQuery').value.includes('写成诗'));
 $('.cover').click();ok($('#r1').textContent.includes('红色手推车'));click('back');await sleep(80);ok($('.resume'));ok($('#issueQuery').value.includes('写成诗'));ok($('.resume').nextElementSibling.querySelector('h1'));$('.after06 button').click();ok($('.askbox input').value.includes('帕特森'));click('read/p/1/jump');click('home');ok($('.resume').textContent.includes('红色手推车'));$('.resume').click();ok(target==='r1');click('home');click('skip');$('.after06 button').click();ok($('.askbox input').value.includes('猫'));ok(!errors.length);console.log({checks,errors});win.close()
})().catch(e=>{console.error(errors,e,text().slice(0,320));win.close();process.exitCode=1})
