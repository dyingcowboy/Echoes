// Check the built client with a private in-memory transcript and simulated browser voice input.
const {JSDOM}=require('jsdom');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2] || 'web/dist');
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const bundle=fs.readFileSync(path.join(root,index.match(/src="(\/assets\/[^"]+\.js)"/)[1]),'utf8');
const w=new JSDOM(index,{url:'https://echoes.test/#/talk',runScripts:'outside-only',pretendToBeVisual:true}).window;
const d=w.document,find=sel=>d.querySelector(sel);
w.TextDecoder=TextDecoder;
w.scrollTo=()=>{};
w.HTMLElement.prototype.scrollIntoView=function(){};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
w.SpeechRecognition=class {start(){} abort(){}};
w.SpeechSynthesisUtterance=class {};
w.speechSynthesis={};
const library={profile:{onboarding_complete:true},visits:[],turns:[]};
const transcript={},thought='镜头没有动，观众却在跟着等待。';
w.fetch=async (route,options)=>{
  let data;
  if(route==='/api/library')data=library;
  else if(route==='/api/dialogue?stream=true' && options.method==='POST'){
    const {question,previous}=JSON.parse(options.body);
    const id=String(library.turns.length+1);
    const candidate=previous?{thought,quotes:{'turn:1':transcript[previous].question,'turn:2':question},reader_rating:null}:null;
    library.turns.unshift({id,question,has_moment:!!candidate});
    data=transcript[id]={id,question,answer:'第'+id+'次回答',earlier:previous?[transcript[previous]]:[],
      paragraphs:[],notes:[],candidate,saved_note:null};
    return new Response(JSON.stringify({delta:data.answer})+'\n'+JSON.stringify({turn:data})+'\n');
  }else if(route.startsWith('/api/dialogue/'))data=transcript[route.split('/').pop()];
  assert.ok(data,route);
  return {ok:true,json:async()=>data};
};
async function wait(test){
  for(let i=0;i<100;i++){
    if(test())return;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  throw Error(d.body.textContent);
}
const openHistory=async()=>{
  find('.history-toggle').click();
  await wait(()=>find('.talk-drawer[open]'));
};
async function send(text,id){
  const field=find('.message-box textarea');
  Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype,'value').set.call(field,text);
  field.dispatchEvent(new w.Event('input',{bubbles:true}));
  await wait(()=>!find('.send-button').disabled);
  field.focus();
  assert.equal(find('.send-button').dispatchEvent(new w.MouseEvent('mousedown',{bubbles:true,cancelable:true})),false);
  find('.send-button').click();
  await wait(()=>w.location.hash==='#/talk?turn='+id && !field.value && d.body.textContent.includes('第'+id+'次回答'));
}
(async()=>{
  w.eval(bundle.replaceAll('import.meta.url','"https://echoes.test/assets/module.js"'));
  await wait(()=>find('.partner-print'));
  assert.equal(find('.partner-welcome a'),null);
  assert.ok(!d.body.textContent.includes('我的思想伙伴'));
  assert.ok(find('.eureka-button').disabled);
  find('.partner-print').click();
  await wait(()=>find('[data-petted=true]'));
  find('.partner-header h1 button').click();
  assert.ok(find('.partner-picker[open] button[aria-current]'));
  assert.match(find('.partner-picker button:disabled').textContent,/其他书房.*敬请期待/);
  find('.partner-picker button[aria-current]').click();
  find('.call-button').click();
  await wait(()=>find('.call-button[aria-label="挂断通话"]') && find('[data-listening=true]'));
  find('.call-button').click();
  await wait(()=>find('.call-button[aria-label="和尤利西斯语音通话"]'));
  await openHistory();
  assert.equal(find('.talk-drawer nav a'),null);
  find('[aria-label="关闭侧边栏"]').click();
  await send('我注意到镜头一直没有移动。','1');
  assert.ok(find('.eureka-button').disabled);
  await send('我一直在等画面外的人回来。','2');
  assert.ok(!find('.eureka-button').disabled);
  assert.ok(!d.body.textContent.includes(thought));
  find('.eureka-button').click();
  await wait(()=>find('.moment'));
  assert.equal(find('.moment p').textContent,thought);
  await openHistory();
  await wait(()=>d.querySelectorAll('.talk-drawer nav a').length===2);
  find('.talk-drawer nav a[href="#/talk?turn=1"]').click();
  await wait(()=>find('.eureka-button').disabled && find('.chat-exchange'));
  assert.equal(find('.moment'),null);
  await openHistory();
  find('.history-filters button:last-child').click();
  await wait(()=>find('.talk-drawer a[href$="moment=1"]'));
  assert.equal(d.querySelectorAll('.talk-drawer nav a').length,1);
  find('.talk-drawer nav a').click();
  await wait(()=>find('.moment'));
  assert.equal(find('.moment p').textContent,thought);
  await openHistory();
  await wait(()=>find('.talk-drawer nav a[href="#/talk?turn=2"]'));
  find('.talk-drawer nav a[href="#/talk?turn=2"]').click();
  await wait(()=>!find('.moment') && !find('.eureka-button').disabled);
  await openHistory();
  find('.talk-drawer header button').click();
  await wait(()=>find('.partner-welcome'));
  assert.ok(!find('.partner-welcome a') && find('.eureka-button').disabled);
  assert.equal(library.turns.length,2);
  console.log('OK: animated companion, voice controls, roles, chat history, gated Eureka, revisit and new chat.');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>w.close());
