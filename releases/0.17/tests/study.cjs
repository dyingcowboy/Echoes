const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'Echoes-Web-0.17.html'), 'utf8');
const prd = fs.readFileSync(path.join(root, 'Echoes-PRD-0.17.md'), 'utf8');
const key = 'echoes-book-0.17';
const errors = [];
function open(start, saved) {
  return new JSDOM(html, {url:'https://echoes.test/'+start,runScripts:'dangerously',pretendToBeVisual:true,
    beforeParse(w) {
      w.addEventListener('error', e => errors.push(e.message));
      w.scrollTo = w.HTMLElement.prototype.scrollIntoView = () => {};
      w.HTMLDialogElement.prototype.showModal = function(){this.open=true;};
      w.HTMLDialogElement.prototype.close = function(){this.open=false;};
      if(saved)w.localStorage.setItem('echoes-book-1.5', saved);
    }
  }).window;
}
async function run() {
  let w = open('?start=study');
  const el = selector => w.document.querySelector(selector);
  const all = selector => [...w.document.querySelectorAll(selector)];
  const click = action => {
    const b = el('main [data-act="'+action+'"]') || el('nav [data-act="'+action+'"]');
    assert.ok(b, 'Missing '+action);
    b.click();
  };
  const heading = () => el('main h1').textContent;
  const wait = () => new Promise(resolve => setTimeout(resolve,40));
  const labels = selector => all(selector).map(b=>b.textContent);
  const book = () => JSON.parse(w.localStorage.getItem(key) || '{}');
  const expectedScenes = [...prd.matchAll(/^\| ([A-Z]\d\d) \|/gm)].map(m=>m[1]);
  assert.match(el('.cap10 em').textContent,/0\.17/);
  assert.match(el('#brief10').textContent,/Web 0\.17/);
  assert.deepEqual(all('#brief10 tr[data-id]').map(r=>r.dataset.id),expectedScenes);
  assert.ok(!expectedScenes.includes('G01'));
  assert.deepEqual(labels('.study-tabs button'),['文化地图','重逢','尤里卡票根','公开设置']);
  assert.ok(!el('main [data-act="meet"]'));
  click('wiki'); assert.equal(heading(),'文化地图');
  const submitWork = (id,note='')=>{
    const form=el('.starter-form'); form.querySelector('[value="'+id+'"]').checked=true;
    form.elements.impression.value=note;form.requestSubmit();
  };
  const note='<i>封面上的线条像另一种语言。</i>';
  assert.equal(all('.starter-form input[type=radio]').length,3);
  assert.ok(all('.starter-frame img').every(img=>img.src.startsWith('data:image/jpeg;base64,')));
  el('.starter-form').requestSubmit(); assert.ok(!book().portrait);
  click('later'); assert.ok(!el('.starter-form'));click('meet');
  submitWork('flatland',note);assert.match(el('.plate').textContent,/可能世界的探访者/);
  assert.equal(book().visits.length,0);assert.equal(book().marks.length,0);
  assert.equal(book().portrait.starterNote,note);assert.ok(!el('.private-impression i'));
  click('intro/share');assert.ok(!el('main').textContent.includes(note));
  click('intro/result');click('intro/works');click('later');await wait();
  assert.match(el('.starter-result').textContent,/可能世界的探访者/);
  const saved = JSON.stringify(book()); w.close();
  w = open('?start=atlas',saved);
  assert.match(el('.starter-result').textContent,/可能世界的探访者/);
  click('revisit');assert.deepEqual(labels('.reunion-views button'),['阅读记录','摘录']);
  click('marks');
  assert.equal(el('.none h2').textContent,'还没有摘录');
  click('read/f/0');
  const markButton = () => el('main [data-act="mark/0"]');
  assert.equal(markButton().title,'摘录这段');
  click('mark/0');
  assert.equal(markButton().title,'取消摘录');
  assert.match(markButton().getAttribute('aria-label'),/^取消摘录/);
  assert.match(el('#toast').textContent,/已加入「摘录」/);
  w.history.back();await wait();
  assert.equal(el('.reunion-views [aria-pressed=true]').textContent,'摘录');
  // Reopen with the same stored paragraph keys used by the previous UI.
  const withExcerpt = w.localStorage.getItem(key); w.close();
  w = open('?start=reunion', withExcerpt);
  click('marks'); assert.equal(all('main .item').length,1);
  el('main .item').click(); assert.equal(w.history.state.arg,'f');
  assert.equal(markButton().getAttribute('aria-pressed'),'true');
  click('mark/0'); assert.match(el('#toast').textContent,/已取消摘录/);
  w.history.back();await wait();
  assert.equal(all('main .item').length,0);click('revisit');
  assert.equal(all('main .evidence12').length,1);
  click('wiki');assert.ok(!el('.atlas-branches'));
  const prior = w.localStorage.getItem(key);
  for(const scene of expectedScenes) {
    w.showScene(scene); assert.equal(el('#code10').textContent,scene);
    assert.ok(heading().length);
  }
  w.showScene('W02');assert.match(el('.starter-result').textContent,/日常的观察者/);
  w.showScene('W03');assert.match(el('.read12').textContent,/原文依据/);
  w.leaveScene();assert.equal(w.localStorage.getItem(key),prior);
  for(const [work,title] of [['llewyn','故事的听众'],['walden','日常的观察者']]){
    click('meet');click('intro/works');submitWork(work);
    assert.match(el('.plate h2').textContent,new RegExp(title));click('wiki');
  }
  w.close();w=open('?start=atlas',JSON.stringify({portrait:{work:0,pick:0,name:'旧友',tone:1}}));
  assert.match(el('.starter-result').textContent,/细节的侦探/);click('meet');click('intro/works');
  submitWork('flatland');assert.equal(book().portrait.name,'旧友');
  click('wiki');const portraitBefore=JSON.stringify(book().portrait);
  click('revisit');click('marks');click('read/f/0');
  click('reflect/f/0');
  assert.ok(el('.from10 blockquote').textContent.trim());
  assert.ok(el('.from10 [data-act="read/f/0/jump"]'));
  click('reflectsample/detail');click('supplement');
  assert.equal(all('.read12 .evidence12').length,2);
  assert.equal(all('.newPage14').length,0);
  assert.equal(Object.keys(book().wiki12||{}).length,0);
  assert.equal(JSON.stringify(book().portrait),portraitBefore);
  click('moment/save');assert.equal(book().tickets14.length,1);
  assert.equal(Object.keys(book().wiki12||{}).length,0);
  assert.deepEqual(errors,[]);w.close();
  console.log('Study, map, portrait, reading history, marks, legacy data and '+expectedScenes.length+' review scenes passed.');
}
run().catch(err=>{console.error(err);process.exitCode=1;});
