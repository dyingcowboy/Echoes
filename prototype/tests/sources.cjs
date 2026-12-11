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
const run=(q,follow=false)=>{
 const form=follow?$('.askbox[data-follow=true]'):$('.finder')||$('.askbox');
 form.querySelector('input').value=q;form.querySelector('button').click()
};
const cases=[
 ['我想读《纽约客》的帕特森影评','n',0,'a poem in itself'],
 ['想读科恩兄弟谈《奥德赛》的访谈','f',3,'two movie versions'],
 ['想读科恩兄弟谈《奥德赛》的访谈','d',0,'start with Homer'],
 ['《醉乡民谣》里的猫有什么含义？','f',0,'in the doorway'],
 ['《醉乡民谣》里的猫有什么含义？','c',2,'lost the cat'],
 ['我想看科恩兄弟谈失败者的访谈','c',1,'your categories'],
 ['拍《血迷宫》的钱是怎么筹来的？','b',2,'a year'],
 ['《帕特森》怎样把日常写成诗？','p',1,'tiny detail'],
 ['想读《奥德赛》','d',2,'never actually read','他们到底读过原著吗？'],
 ['拍《血迷宫》的钱是怎么筹来的？','b',1,'camera','摄影师是怎么加入的？'],
 ['《帕特森》怎样把日常写成诗？','p',2,'anti-significance','再看关于意义的原话']
];
for (const [q,id,i,match,follow] of cases){
 win.close();win=init();run(q);if(follow)run(follow,true);
 const card=$('.result [data-act="read/'+id+'/'+i+'/jump"]');ok(card);ok(card.querySelector('.poster'));
 const frame=card.querySelector('.pressFrame');
 const photo=frame.querySelector('img');
 if(['f','d'].includes(id)){
  ok(!photo);ok(frame.textContent.includes('AI 插画 · 回响'))
 }else{
  ok(photo.dataset.pressPhoto===id);ok(photo.src.startsWith('data:image/jpeg;base64,'));
  if(id==='n')ok(frame.textContent.includes('Mary Cybulski'));
  photo.dispatchEvent(new win.Event('error'));
  ok(!frame.querySelector('img'));ok(frame.querySelector('small').textContent==='AI 插画 · 回响')
 }
 const en=card.querySelector('.quote').textContent,zh=card.querySelector('.excerpt span').textContent;
 ok(en.includes(match));ok(zh.length>2);ok(card.parentElement.querySelector('.source').href.startsWith('https://'));ok(!win.localStorage.getItem('echoes-review-01'));
 if(q.includes('失败者'))ok(text().includes('还没有导演'));
 card.click();ok(target==='r'+i);ok($('.lead .pressFrame').dataset.book===id);ok($('#r'+i+' .english').textContent===en);ok($('#r'+i+' .pair p+p').textContent===zh)
}
ok(!errors.length);win.close();console.log({cases:cases.length,checks,errors});
