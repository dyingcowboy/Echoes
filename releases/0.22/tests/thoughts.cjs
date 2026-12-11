const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'Echoes-Web-0.22.html'), 'utf8');
const bookKey = 'echoes-book-0.22';
const previousKey = 'echoes-book-0.21';
const errors = [];
let w;

function open(start, saved = {}) {
  if (w) w.close();
  w = new JSDOM(html, {
    url: 'https://echoes.test/?start=' + start,
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.scrollTo = window.HTMLElement.prototype.scrollIntoView = () => {};
      window.addEventListener('error', event => errors.push(event.message));
      for (const [key, value] of Object.entries(saved)) window.localStorage.setItem(key, value);
    }
  }).window;
}

function el(selector) {
  const found = w.document.querySelector(selector);
  assert.ok(found, 'Expected element: ' + selector);
  return found;
}

function click(action, inside = 'main') {
  el(inside + ' [data-act="' + action + '"]').click();
}

function submitThought(body, title = '') {
  const form = el('form.thought-editor22');
  for (const [name, value] of Object.entries({title, body})) {
    const input = form.elements.namedItem(name);
    if (name === 'title' && !input && !value) continue;
    assert.ok(input, 'Missing editor field: ' + name);
    input.value = value;
    input.dispatchEvent(new w.Event('input', {bubbles:true}));
  }
  form.requestSubmit();
}

function ask(question) {
  const form = el('.reflect12-form');
  form.elements.question.value = question;
  form.requestSubmit();
}

function memoryId() {
  const ref = el('main .read12 .memory22 [data-act^="thoughts/"]');
  return ref.dataset.act.slice('thoughts/'.length);
}

function assertQuoteIn(original) {
  const excerpt = el('.memory22 blockquote').textContent.trim();
  assert.ok(excerpt.length > 5 && original.includes(excerpt), 'Memory must quote an actual passage');
}

function assertNoMemory() {
  assert.equal(w.document.querySelector('main .read12 .memory22'), null);
}

function reopen(start) {
  const progress = w.localStorage.getItem(bookKey);
  assert.ok(progress, 'Missing saved book before re-opening');
  open(start, {[bookKey]:progress});
}

function listFromNav() {
  click('study', 'nav');
  click('revisit');
  click('thoughts');
}

const quote = '我喜欢傍晚去港口听雾笛，低沉的回声让我想到慢慢靠岸的船。';
const revised = '我最喜欢的其实是港口雾笛停止后的那阵安静。';
const inquiry = '港口雾笛给人的感觉会随季节变化吗？';

try {
  open('study');
  assert.equal(w.document.querySelector('.study-tabs [data-act="eureka"]'), null);
  click('revisit');
  assert.deepEqual([...el('.reunion-views').querySelectorAll('button')].map(b=>b.textContent), ['阅读记录','摘录','思想']);
  click('thoughts');
  click('thoughts/new');
  submitThought(quote);
  const noteId = w.history.state.arg;
  assert.match(noteId, /^note-/);
  assert.ok(el('main').textContent.includes(quote));

  reopen('dialogue');
  ask('怎样给阳台的薄荷浇水？');
  assertNoMemory();
  ask(inquiry);
  assert.equal(memoryId(), noteId);
  assertQuoteIn(quote);
  click('thoughts/' + noteId, '.memory22');
  click('thought-edit');
  assert.equal(el('.thought-editor22 [name="body"]').value, quote);
  submitThought(revised);

  reopen('dialogue');
  ask(inquiry);
  assert.equal(memoryId(), noteId);
  assertQuoteIn(revised);
  click('turn/0', '.pastTurns13');
  assertNoMemory();

  listFromNav();
  click('marks');
  click('read/f/0');
  click('thoughts/new/0');
  const readerThought = '访谈里两个人接话的节奏，像在合写一句话。';
  submitThought(readerThought);
  const linkedId = w.history.state.arg;
  assert.notEqual(linkedId, noteId);
  const source = el('main [data-act^="read/f/0"]');
  source.click();
  assert.equal(w.history.state.page, 'read');
  assert.equal(w.history.state.arg, 'f');
  click('reflect/f/0');
  ask('这篇访谈里，两个人接话的节奏是怎样的？');
  assert.equal(memoryId(), linkedId);
  assertQuoteIn(readerThought);

  reopen('thoughts');
  click('thoughts/' + linkedId);
  click('thought-edit');
  assert.equal(el('.thought-editor22 [name="body"]').value, readerThought);
  click('study', 'nav');
  click('revisit');
  click('thoughts');
  click('thoughts/' + linkedId);
  click('thought-delete');
  click('thought-confirm-delete');
  assert.equal(w.document.querySelector('main [data-act="thoughts/' + linkedId + '"]'), null);
  assert.ok(el('main [data-act="thoughts/' + noteId + '"]'));

  const oldQuestion = '猫与红色手推车，有什么共同的地方？';
  const oldText = '如果一个细节最初只是碰巧被看见，它后来为何会留下来？';
  const ticketId = 'ticket-ordinary-detail';
  const previous = JSON.stringify({
    visits:[], marks:[], mode:'bi', later:true,
    tickets14:[{id:'ordinary-detail', title:'一只猫，和一辆红色手推车', thought:oldText,
      question:oldQuestion, refs:[['f',0],['p',1]], savedAt:'2026-12-01T12:00:00Z', turnIndex:0}],
    dialogue13:[{q:oldQuestion, answer12:'ordinary-detail', turnIndex:0}]
  });
  open('thoughts', {[previousKey]:previous});
  click('thoughts/' + ticketId);
  assert.ok(el('main').textContent.includes(oldQuestion));
  assert.ok(el('main [data-act="read/p/1/jump"]'));
  click('turn/0');
  assert.ok(el('main').textContent.includes(oldQuestion));
  assertNoMemory();
  ask('猫与红色手推车，在电影里的作用有什么共同的地方？');
  assert.equal(memoryId(), ticketId);
  assertQuoteIn(oldText);
  click('thoughts/' + ticketId, '.memory22');
  click('thought-edit');
  const afterthought = '我想再比较一下诗歌里红色手推车的颜色。';
  submitThought(afterthought);
  assert.ok(el('main').textContent.includes(afterthought));
  assert.ok(el('main').textContent.includes(oldText));
  assert.equal(w.localStorage.getItem(previousKey), previous);
  click('reflect', 'nav');
  ask('在诗歌里，红色手推车的颜色有何作用？');
  assert.equal(memoryId(), ticketId);
  assertQuoteIn(afterthought);
  assert.ok(el('.memory22').textContent.includes('写过'));

  open('reunion');
  click('marks');
  click('read/f/0');
  click('reflect/f/0');
  ask(oldQuestion);
  click('supplement');
  assertNoMemory();
  click('moment/save');
  listFromNav();
  assert.equal(w.document.querySelectorAll('.thought-card22').length, 1);
  click('thoughts/' + ticketId);
  assert.ok(el('main').textContent.includes(oldQuestion));
  assert.ok(el('main [data-act="read/p/1/jump"]'));
  reopen('dialogue');
  ask('红色手推车与科恩兄弟片中的猫有什么共同之处？');
  assert.equal(memoryId(), ticketId);
  assert.ok(el('.memory22').textContent.includes('尤里卡时刻'));
  assert.ok(!el('.memory22').textContent.includes('你在书房写过'));
  assert.deepEqual(errors, []);
  console.log('Passed independent and paragraph-linked writing, relaunch, relevant and unrelated free dialogue, original links, revision, deletion and legacy ticket continuity.');
} finally {
  if (w) w.close();
}
