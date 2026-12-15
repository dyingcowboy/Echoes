// Exercise the built application, with an in-memory API and a lost first POST response.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.resolve(process.argv[2] || 'web/dist');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const noteId = '77727ac3-381d-47fe-9ab7-6f0c185ccd96';
const thought = '他们是在一起讲笑话，还是一起拆穿一个故事？';
const library = {profile:{onboarding_complete:true}, visits:[], turns:[], notes:[], issues:[], placements:[]};
const turns = {}, messages = [], entries = [], writes = [];
const passage = {id:'scene', revision:'essay', title:'一次访谈', ordinal:0, marked:false,
  url:'https://example.org/interview', original:'一个人刚讲到一半，另一个人就接上了。', questions:[]};
const reply = (data, ok=true) => ({ok, json:async()=>structuredClone(data)});
async function fetch(route, {method, body}={}) {
  const request = body && JSON.parse(body);
  if (route === '/api/library') return reply(library);
  if (route === '/api/articles/essay') return reply({
    id:'essay', title:passage.title, url:passage.url, coverage:'full', paragraphs:[passage], notes:[]
  });
  if (route === '/api/visits/scene' && method === 'PUT') {
    library.visits=[passage];
    return reply({saved:true});
  }
  if (route === '/api/dialogue/recall') {
    assert.equal(request.thought_id,noteId);
    return reply({paragraphs:[],notes:[{id:noteId,body:entries[0].body,author:'我'}]});
  }
  if (route === '/api/dialogue?stream=true' && method === 'POST') {
    messages.push(request);
    const {question, previous, thought_id} = request;
    const id = String(messages.length);
    const candidate = id==='2' ? {thought,quotes:{'turn:1':turns['1'].question,'turn:2':question}} : null;
    const notes = thought_id ? [{id:thought_id, body:entries.at(-1).body, author:'我'}] : [];
    library.turns.unshift({id, question, has_moment:!!candidate});
    turns[id] = {id, question, answer:'回复'+id, notes, paragraphs:request.anchor ? [passage] : [], saved_note:null, candidate,
      earlier:previous ? [...turns[previous].earlier, turns[previous]] : []};
    return new Response(JSON.stringify({delta:turns[id].answer})+'\n'+JSON.stringify({turn:turns[id]})+'\n');
  }
  if (route==='/api/dialogue/2/keep' && method==='PUT') {
    library.notes.push({id:noteId, turn_id:'2', body:thought, personal:'', caption:'', saved_at:'2026-12-12T10:00:00Z'});
    turns['2'].saved_note=noteId;
    return reply({note_id:noteId});
  }
  if (route.startsWith('/api/dialogue/')) return reply(turns[route.split('/').at(-1)]);
  if (route==='/api/thoughts/'+noteId+'/trail') {
    if (method==='POST') {
      writes.push(request);
      if (!entries.some(row=>row.id===request.id)) {
        entries.push({...request,created_at:'2026-12-14T02:00:00Z'});
        library.notes[0].latest_thought=request.body;
      }
      if (writes.length===1) return reply({detail:'确认超时，请重试。'},false);
    }
    return reply({entries});
  }
  throw Error('Unexpected API route '+route);
}
let w;
function open(hash) {
  w?.close();
  w = new JSDOM(html,{url:'https://echoes.test/'+hash,runScripts:'outside-only',pretendToBeVisual:true}).window;
  w.fetch=fetch;
  w.TextDecoder=TextDecoder;
  w.scrollTo = w.scrollBy = w.HTMLElement.prototype.scrollIntoView = ()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  require('./web-entry.cjs')(w, root);
}
const find = selector => w.document.querySelector(selector);
const button = text => [...w.document.querySelectorAll('button')].find(b=>b.textContent===text);
async function until(test) {
  for(let i=0;i<150;i++) {
    if(test())return;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  throw Error('Timeout '+test+' '+w.location.hash+' '+w.document.body.textContent);
}
function type(selector, value) {
  const field=find(selector);
  Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype,'value').set.call(field,value);
  field.dispatchEvent(new w.Event('input',{bubbles:true}));
}
async function send(question) {
  await until(()=>find('.message-box textarea'));
  type('.message-box textarea',question);
  await until(()=>!find('.send-button').disabled);
  const expected=messages.length+1;
  find('.send-button').click();
  await until(()=>w.location.hash.includes('turn='+expected) && w.document.body.textContent.includes('回复'+expected));
}
(async()=>{
  open('#/read/essay/scene');
  await until(()=>find('[aria-label="带这段去对谈"]'));
  find('[aria-label="带这段去对谈"]').click();
  await until(()=>find('.talk-citation')?.textContent.includes(passage.original));
  await send('科恩兄弟怎么说起《奥德赛》的？');
  await send('我倒是突然注意到他们在互相接话。');
  assert.equal(messages[1].anchor,passage.id);
  const back=find('.talk-return');
  assert.ok(back && !back.closest('details'));
  assert.equal(back.hash,'#/read/essay/scene');
  assert.ok(back.textContent.includes(passage.title));
  find('.eureka-button').click();
  await until(()=>button('记下这一刻'));
  assert.equal(library.notes.length,0);
  button('记下这一刻').click();
  await until(()=>find('.moment a[href^="#/study/note/"]'));
  find('.moment a[href^="#/study/note/"]').click();
  await until(()=>button('继续写') && !button('继续写').disabled);
  assert.equal(entries.length,0);
  assert.equal(find('.thought-trail blockquote').textContent,thought);
  assert.ok(find('.thought-trail a[href^="#/talk?turn=2"]'));
  await until(()=>find('.thought-trail a[href^="#/read/essay/scene"]'));
  find('.thought-trail a[href^="#/read/essay/scene"]').click();
  await until(()=>find('#line-scene'));
  assert.ok(find('#line-scene').textContent.includes(passage.original));
  w.history.back();
  await until(()=>button('继续写') && !button('继续写').disabled);
  button('继续写').click();
  await until(()=>find('.thought-entry textarea'));
  assert.ok(button('加入轨迹').disabled);
  const first='吸引我的是两个人接话时的停顿。';
  type('.thought-entry textarea',first);
  await until(()=>!button('加入轨迹').disabled);
  button('加入轨迹').click();
  await until(()=>find('.thought-entry [role=alert]'));
  assert.equal(find('.thought-entry textarea').value,first);
  button('加入轨迹').click();
  await until(()=>find('.thought-actions a'));
  assert.equal(writes[0].id,writes[1].id);
  assert.equal(entries.length,1);
  open('#/study/note/'+noteId);
  await until(()=>find('.thought-trail li:nth-child(2)'));
  find('.thought-actions a').click();
  await until(()=>find('.talk-thought')?.textContent.includes(first));
  find('.partner-options input').click();
  type('.message-box textarea','之前那次停顿呢');
  await until(()=>!find('.send-button').disabled);
  find('.send-button').click();
  await until(()=>find('.recall-results')?.textContent.includes(first));
  assert.equal(messages.length,2);
  find('.local-mode').click();
  await send('你也留意到那一秒了吗？');
  assert.equal(messages[2].thought_id,noteId);
  assert.equal(messages[2].previous,null);
  await send('这和说话的人有关系吗？');
  assert.equal(messages[3].thought_id,noteId);
  assert.equal(messages[3].previous,'3');
  assert.equal(entries.length,1);
  find('.add-to-thought').click();
  await until(()=>find('.thought-entry textarea'));
  const second='停顿留给了另一个人插话的空间。';
  type('.thought-entry textarea',second);
  await until(()=>!button('加入轨迹').disabled);
  button('加入轨迹').click();
  await until(()=>find('.thought-trail li:nth-child(3)'));
  assert.equal(entries[1].turn_id,'4');
  assert.notEqual(entries[1].id,entries[0].id);
  assert.deepEqual(entries.map(row=>row.body),[first,second]);
  assert.equal(find('.thought-trail blockquote').textContent,thought);
  find('.thought-trail li:nth-child(3) a').click();
  await until(()=>find('.partner-line') && w.document.body.textContent.includes('回复4'));
  assert.ok(find('.memory-quote').textContent.includes(first));
  assert.ok(find('.talk-thought')?.textContent.includes(second));
  await send('那一拍会不会也是一种邀请？');
  assert.equal(messages.at(-1).previous,'4');
  assert.equal(messages.at(-1).thought_id,noteId);
  assert.ok(find('.memory-quote').textContent.includes(second));
  assert.ok(find('.add-to-thought'));
  assert.equal(entries.length,2);
  find('.talk-thought a').click();
  await until(()=>find('.thought-trail .conversation-evidence a'));
  assert.ok(find('.thought-trail .conversation-evidence a').hash.includes('thought='+noteId));
  find('.thought-trail a[href^="#/talk?turn=2"]').click();
  await until(()=>find('.partner-line') && w.document.body.textContent.includes('回复2'));
  assert.ok(find('.talk-thought')?.textContent.includes(second));
  assert.ok(find('.earlier-link').hash.includes('thought='+noteId));
  await send('回到最初聊起的接话。');
  assert.equal(messages.at(-1).previous,'2');
  assert.equal(messages.at(-1).thought_id,noteId);
  find('.add-to-thought').click();
  await until(()=>find('.thought-entry textarea'));
  type('.thought-entry textarea','他们给彼此留了余地。');
  await until(()=>!button('加入轨迹').disabled);
  button('加入轨迹').click();
  await until(()=>find('.thought-trail li:nth-child(4) a'));
  assert.equal(entries[2].turn_id,'6');
  find('.thought-trail li:nth-child(4) a').click();
  await until(()=>find('.talk-thought') && find('.partner-line'));
  find('.history-toggle').click();
  await until(()=>find('.talk-drawer nav a'));
  assert.ok(!find('.talk-drawer nav a[href^="#/talk?turn=4"]').hash.includes('thought='));
  button('新对话').click();
  await until(()=>find('.partner-welcome'));
  await send('今天想换个话题。');
  assert.ok(!('thought_id' in messages.at(-1)));
  assert.equal(messages.at(-1).previous,null);
  w.location.hash='#/talk?thought=removed';
  await until(()=>find('.message-box textarea')?.disabled);
  assert.match(find('[role="alert"]').textContent,/找不到/);
  console.log('Thought flow passed: read, discuss, keep, reopen source, retry, reload, recall, continue, append, revisit and detach.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>w?.close());
