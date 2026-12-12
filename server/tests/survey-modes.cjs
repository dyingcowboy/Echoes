const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {setImmediate: nextTurn} = require('node:timers/promises');
const {JSDOM} = require('jsdom');

const template = execFileSync('.venv/bin/python', ['-c',
  'from echoes.onboarding import survey_template; print(survey_template()[0])'
], {env:{...process.env, PYTHONPATH:'server'}, encoding:'utf8', maxBuffer:8*1024*1024});
const marks = [{title:'一部想看的电影', medium:'movie', status:'想看'}];

async function journey({fromShelf, startWithWords, switchAt}) {
  const old = fromShelf ? {source:'douban', title:'旧名片', entries:marks} : null;
  const submissions = [];
  const html = template.replace('__READER_CARDS__', JSON.stringify({portrait:old,portraitHistory18:[]}));
  const dom = new JSDOM(html, {url:'https://echoes.test/initial-visit.html?start=onboarding',
    runScripts:'dangerously', pretendToBeVisual:true, beforeParse(win) {
      win.scrollTo = win.HTMLElement.prototype.scrollIntoView = () => {};
      win.fetch = async (path, request) => {
        assert.equal(path, '/api/onboarding/finish');
        submissions.push(JSON.parse(request.body));
        return {ok:true, json:async () => ({source:'conversation', trait:'form', title:'形式玩家', greeting:'下次见。'})};
      };
    }});
  const doc = dom.window.document;
  const find = selector => {
    const element = doc.querySelector(selector);
    assert.ok(element, selector);
    return element;
  };
  const visit = key => find('[data-visit="'+key+'"]').click();
  const submit = () => find('.chat-reply').requestSubmit();
  try {
    find('.mode-intro');
    visit(startWithWords ? 'words' : 'choices');
    if (fromShelf) {
      find('[data-work]').click();
      assert.match(find('.intro-chat h1').textContent, /想看/);
    } else {
      find('input[name=taste20]').click();
      find('.taste-form20').requestSubmit();
      for (let round=0; round<3; round++) {
        find('.starter-form input[name=work]').click();
        find('.starter-form').requestSubmit();
      }
      find('.starter-form input[name=route]').click();
      find('.starter-form').requestSubmit();
    }
    const text = '我在想第二遍会看到什么。';
    const extra = '我想找个朋友对照一下。';
    if (startWithWords) {
      assert.equal(doc.querySelector('input[name=choice]'), null);
      find('textarea').value = text;
      if (switchAt===1) {
        visit('choices');
        assert.match(find('.kept-reply').textContent, /第二遍/);
        visit('words');
        assert.equal(find('textarea').value, text);
        visit('choices');
        find('input[name=choice]').click();
      }
    } else {
      assert.equal(doc.querySelector('textarea'), null);
      submit();
      find('.shelf-status');
      assert.equal(submissions.length, 0);
      find('input[name=choice]').click();
    }
    submit();
    if (switchAt===2) {
      find('textarea').value = extra;
      visit('choices');
      visit('back');
      visit('words');
      assert.equal(find('textarea').value, text);
      submit();
      assert.equal(find('textarea').value, extra);
      visit('choices');
    }
    if (doc.querySelector('input[name=choice]')) find('input[name=choice]').click();
    else find('textarea').value = extra;
    submit();
    await nextTurn();
    assert.equal(submissions.length, 1);
    const output = submissions[0];
    assert.equal(output.route, fromShelf ? 'douban' : 'cards');
    assert.equal(output.replies.length, 2);
    assert.equal(output.replies[0].text, startWithWords ? text : '');
    if (!startWithWords) assert.ok(output.replies.every(r => r.choice && !r.text));
    if (switchAt===2) assert.ok(output.replies[1].choice && output.replies[1].text===extra);
    assert.equal(find('.culture-flip').dataset.face, 'sealed');
    visit('flip'); visit('flip');
    assert.equal(find('.cat-letter>span').textContent, '下次见。');
  } finally {dom.window.close();}
}

(async () => {
  for (const fromShelf of [true,false]) await journey({fromShelf, startWithWords:false});
  for (const switchAt of [0,1,2]) await journey({fromShelf:true, startWithWords:true, switchAt});
  console.log('Passed choice-only and written submissions, both work sources, in-place switches, back and reveal.');
})().catch(error => {console.error(error); process.exitCode=1;});
