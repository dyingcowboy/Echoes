const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '../Echoes-Web-0.23.html'), 'utf8');
const key='echoes-book-0.23';
const errors=[];
let w;
function open(query, state, oldKey=key){
  w?.close();
  w=new JSDOM(html,{url:'https://echoes.test/?'+query,runScripts:'dangerously',pretendToBeVisual:true,beforeParse(win){
    win.scrollTo=win.HTMLElement.prototype.scrollIntoView=()=>{};
    win.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
    win.HTMLDialogElement.prototype.close=function(){this.open=false;};
    win.addEventListener('error',e=>errors.push(e.message));
    if(state)win.localStorage.setItem(oldKey,JSON.stringify(state));
  }}).window;
}
const el=(s)=>w.document.querySelector(s);
const all=(s)=>[...w.document.querySelectorAll(s)];
function click(action,scope='main'){
  const button=el(scope+' [data-act="'+action+'"]');
  assert.ok(button,action);button.click();
}
const survey=()=>el('main .starter-form');
const book=()=>JSON.parse(w.localStorage.getItem(key));
function search(q){
  click('home','header');const form=el('form.finder');form.elements.q.value=q;form.requestSubmit();
}
function select(key,value){
  const field=el('[data-shelf-select="'+key+'"]');field.value=value;
  field.dispatchEvent(new w.Event('change',{bubbles:true}));
}
try{
  open('start=onboarding');
  survey().querySelector('[value="film"]').click();survey().requestSubmit();
  let tries=0;
  while(!el('input[name="work"][value="blood"]')&&tries++<20)click('survey18/swap');
  assert.ok(el('input[name="work"][value="blood"]'));
  el('input[name="work"][value="blood"]').click();survey().requestSubmit();
  for(let i=0;i<2;i++){el('input[name="work"]').click();survey().requestSubmit();}
  el('input[name="route"]').click();survey().requestSubmit();
  click('home','header');
  assert.match(el('.daily').textContent,/初访时你选过/);
  search('科恩兄弟');
  assert.match(el('main').textContent,/本期导读/);
  assert.ok(el('.result [data-act^="read/b/"]'));
  assert.match(el('.result button').dataset.act,/^read\/b\//);
  search('科恩兄弟到底读过《奥德赛》原著吗');
  assert.match(el('.result button').dataset.act,/^read\/d\/2/);
  assert.doesNotMatch(el('main').textContent,/从你的初访读起/);
  click('read/d/2/jump');click('mark/2');click('thoughts/new/2');
  const editor=el('.thought-editor22');
  editor.elements.body.value='我想再听一遍伊桑提到漫画时的停顿。';
  editor.elements.body.dispatchEvent(new w.Event('input',{bubbles:true}));editor.requestSubmit();
  const note=w.history.state.arg;
  search('科恩兄弟到底读过《奥德赛》原著吗');
  click('read/f/3/jump');
  search('想读科恩兄弟谈奥德赛的访谈');
  click('read/d/0/jump');
  click('study','nav');click('revisit');
  assert.equal(all('.shelf-article23').length,2);
  const d=el('[data-book="d"]');assert.match(d.textContent,/2 段已读 · 1 处摘录 · 1 条思想/);
  assert.equal(d.querySelector('.sub12 button').dataset.act,'read/d/0/jump');
  d.querySelector('summary').click();
  click('thoughts/'+note,'[data-book="d"]');assert.match(el('main').textContent,/伊桑提到漫画/);
  const saved=book();
  open('start=reunion',saved,'echoes-book-0.22');
  select('theme','音乐与电影');assert.equal(all('.shelf-article23').length,1);
  assert.equal(el('.shelf-article23').dataset.book,'f');
  select('theme','');select('order','older');assert.equal(el('.shelf-article23').dataset.book,'f');
  select('order','recent');assert.equal(el('.shelf-article23').dataset.book,'d');
  click('read/d/2/jump','[data-book="d"]');click('mark/2');
  click('study','nav');click('revisit');
  assert.equal(all('.shelf-article23').length,2);assert.doesNotMatch(el('[data-book="d"]').textContent,/处摘录/);
  assert.equal(el('[data-book="d"] .sub12 button').dataset.act,'read/d/2/jump');
  open('start=home');search('科恩兄弟');
  assert.doesNotMatch(el('main').textContent,/从你的初访读起/);
  assert.match(el('.result button').dataset.act,/^read\/f\//);
  open('scene=S06');
  assert.equal(all('.shelf-article23').length,2);assert.equal(book(),null);
  assert.deepEqual(errors,[]);
  console.log('Passed completed survey, first issue and specific intent, contextual note, article grouping, filtering, sorting, previous release, unmark and isolated sample.');
} finally {w?.close();}
