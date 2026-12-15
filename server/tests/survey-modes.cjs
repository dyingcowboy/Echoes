const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {setImmediate: nextTurn} = require('node:timers/promises');
const {JSDOM} = require('jsdom');

const template = execFileSync('.venv/bin/python', ['-c',
  'from echoes.onboarding import survey_template; print(survey_template()[0])'
], {env:{...process.env, PYTHONPATH:'server'}, encoding:'utf8', maxBuffer:8*1024*1024});
const marks = [{title:'一部想看的电影', medium:'movie', status:'想看'}];

function returnFromPortrait(portrait) {
  const html = template.replace('__READER_CARDS__', JSON.stringify({portrait, portraitHistory18:[]}));
  const messages = [];
  const dom = new JSDOM(html, {url:'https://echoes.test/initial-visit.html?start=portrait',
    runScripts:'dangerously', pretendToBeVisual:true, beforeParse(win) {
      win.scrollTo = win.HTMLElement.prototype.scrollIntoView = () => {};
      win.parent = {postMessage:message=>messages.push(message)};
    }});
  try {
    const main = dom.window.document.querySelector('main');
    assert.doesNotMatch(main.textContent,/文化地图|文化画像/);
    const back = [...main.querySelectorAll('button')].find(button=>button.textContent.includes('书房'));
    assert.ok(back);
    back.click();
    assert.equal(messages[0]?.path,'study');
  } finally {dom.window.close();}
}

function startPairs(doc) {
  assert.equal(doc.querySelector('.mode-intro'),null);
  assert.equal(doc.querySelectorAll('.pair-screen .pick').length,2);
  assert.equal(doc.activeElement,doc.querySelector('.pair-screen h1'));
}

function revisitPairs(doc) {
  const intro = doc.querySelector('.mode-intro');
  assert.match(intro.textContent,/你好，.*我是尤利西斯。.*黑猫.*阅读伙伴/s);
  assert.deepEqual([...intro.querySelectorAll('button')].map(b=>b.textContent.trim()),['去挑卡片']);
  intro.querySelector('[data-setup=start]').click();
  assert.equal(doc.querySelectorAll('.pair-screen .pick').length,2);
  assert.equal(doc.activeElement,doc.querySelector('.pair-screen h1'));
  for (let i=0;i<2;i++) doc.querySelector('[data-pick="0"]').click();
  assert.doesNotMatch(doc.querySelector('main').textContent,/换一批|起点所属领域|三选一|什么时候会想起|就从这里聊|再辨一对|配图出处/);
  assert(!doc.querySelector('.starter-form, [name=occasion], [data-setup=save]'));
  doc.querySelector('[data-setup=revise]').click();
  doc.querySelector('[data-pick="1"]').click();
  assert(doc.querySelector('.setup-saved'));
}

async function returningReader() {
  const calls=[];
  const previous={trait:'form',title:'形式玩家',source:'conversation',conversationKey:'old'};
  const html=template.replace('__READER_CARDS__',JSON.stringify({portrait:previous,needsSetup:false}));
  const dom=new JSDOM(html,{url:'https://echoes.test/initial-visit.html?start=onboarding',
    runScripts:'dangerously',pretendToBeVisual:true,beforeParse(win) {
      win.scrollTo=win.HTMLElement.prototype.scrollIntoView=()=>{};
      win.fetch=async(path,request)=>{
        calls.push([path,JSON.parse(request.body)]);
        return {ok:true,json:async()=>sampleCard(calls[0][1])};
      };
    }});
  try {
    const doc=dom.window.document;
    revisitPairs(doc);
    assert.equal(calls.length,0);
    const picked=doc.querySelector('.setup-print>span').textContent;
    doc.querySelector('[data-setup=card]').click();
    await nextTurn();
    assert.deepEqual(calls.map(([path])=>path),['/api/onboarding/finish']);
    assert.equal(calls[0][1].replies.length,2);
    for (const reply of calls[0][1].replies) assert(picked.includes(reply.choice));
    assert(doc.querySelector('.culture-flip'));
    assert.equal(dom.window.eval('data.portraitHistory18.at(-1).conversationKey'),'old');
  } finally {dom.window.close();}
}

async function journey({fromShelf, startWithWords, switchAt}) {
  const old = fromShelf ? {source:'douban', title:'旧名片', entries:marks} : null;
  const submissions = [], followUps = [];
  const html = template.replace('__READER_CARDS__', JSON.stringify({portrait:old,portraitHistory18:[]}));
  const dom = new JSDOM(html, {url:'https://echoes.test/initial-visit.html?start=onboarding',
    runScripts:'dangerously', pretendToBeVisual:true, beforeParse(win) {
      win.scrollTo = win.HTMLElement.prototype.scrollIntoView = () => {};
      win.fetch = async (path, request) => {
        if (path === '/api/onboarding/follow-up') {
          followUps.push(JSON.parse(request.body));
          return {ok:true,json:async()=>({question:'第二遍你会先留意什么？',choices:['声音','表情','停顿']})};
        }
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
    revisitPairs(doc);
    find('[data-setup=more]').click();
    if (fromShelf) {
      visit('continueShelf');
      find('[data-work]').click();
      assert.match(find('.intro-chat h1').textContent, /想看/);
    } else {
      visit('pickedPair');
    }
    if (startWithWords) visit('words');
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
    await nextTurn();
    if (startWithWords) {
      assert.equal(find('.intro-chat h1').textContent, '第二遍你会先留意什么？');
      assert.equal(followUps[0].reply.text, text);
    }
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
    assert.equal(followUps.length, startWithWords?1:0);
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


// Exercise the live template, without contacting a real reader's account.
async function trial(handler, run) {
  const calls=[];
  const html=template.replace('__READER_CARDS__',JSON.stringify({portrait:null,portraitHistory18:[]}));
  const dom=new JSDOM(html,{url:'https://echoes.test/initial-visit.html?start=onboarding',runScripts:'dangerously',
    pretendToBeVisual:true,beforeParse(win){
      win.scrollTo=win.HTMLElement.prototype.scrollIntoView=()=>{};
      win.fetch=async(path,request)=>{
        const body=request.body?JSON.parse(request.body):null;
        calls.push({path,body});
        const value=await handler(path,body);
        return {ok:!value.detail,json:async()=>value};
      };
    }});
  const doc=dom.window.document;
  const get=selector=>{
    const node=doc.querySelector(selector);
    assert.ok(node,selector);
    return node;
  };
  const click=key=>get('[data-visit="'+key+'"]').click();
  const submit=()=>get('.chat-reply').requestSubmit();
  const type=text=>{
    const field=get('textarea');
    field.value=text;
    field.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
  };
  const title=name=>{
    get('.own-title input').value=name;
    get('.own-title').requestSubmit();
  };
  try {
    revisitPairs(doc);
    get('[data-setup=more]').click();
    assert.equal(calls.length,0);
    await run({doc,get,click,submit,type,title,calls});
  } finally {dom.window.close();}
}

const sampleCard=conversation=>({title:'余韵收藏家',trait:'echo',greeting:'那场雨，我先替你留着。',conversation});
async function personalVisits() {
  await trial(async()=>{throw new Error('catalogue selection must be local');},async({doc,calls})=>{
    const win=doc.defaultView;
    const scenes=win.eval('pairGroups.flat().flatMap(s=>s.options.map(detail=>({work:s.name,detail})))');
    assert.equal(scenes.length,48);
    for (const chat of scenes) {
      const first=win.openingQuestion(chat);
      assert(first.question.includes(chat.detail.name));
      const next=first.choices.map(choice=>win.localQuestion({...chat,replies:[{choice,text:''}]}));
      assert.equal(new Set(next.map(q=>q.question)).size,4);
      assert(next.every(q=>new Set(q.choices).size===3));
    }
    const catalogue=win.eval('Object.entries(starterWorks).map(([starter,work])=>({starter,work:work.title}))');
    assert.equal(catalogue.length,85);
    for (const chat of catalogue) {
      const first=win.openingQuestion(chat);
      assert.ok(first.question.includes(chat.work));
      assert.ok(first.choices.length>=3);
      for(const choice of first.choices) {
        const follow=win.localQuestion({...chat,replies:[{choice,text:''}]});
        assert.ok(follow.question.endsWith('？'));
        assert.equal(new Set(follow.choices).size,3);
      }
    }
    assert.equal(calls.length,0);
  });
  let attempts=0;
  await trial(async(path,body)=>{
    if (path.endsWith('follow-up')) return {question:'雨停的时候，你觉得哪里变了？',choices:['声音','街道','心情']};
    return ++attempts===1 ? {detail:'请再试一次'} : sampleCard(body);
  },async({doc,get,click,submit,type,title,calls})=>{
    title('《醉乡民谣》');
    click('words');
    assert.match(get('h1').textContent,/《醉乡民谣》/);
    type('那场雨让我想起故乡。');
    click('back');
    assert.equal(get('.own-title input').value,'《醉乡民谣》');
    title('醉乡民谣');
    assert.equal(get('textarea').value,'那场雨让我想起故乡。');
    submit(); await nextTurn();
    assert.match(get('h1').textContent,/雨停/);
    assert.equal(calls[0].body.work,'醉乡民谣');
    assert.equal(calls[0].body.reply.text,'那场雨让我想起故乡。');
    type('不是故乡，是我曾住过的街。');
    assert.ok(get('[data-visit=finishEarly]').hidden);
    click('rephrase');
    assert.equal(get('textarea').value,'');
    type('另一句草稿');
    click('rephrase');
    assert.match(get('textarea').value,/住过的街/);
    click('choices');
    get('input[name=choice]').click();
    click('words');
    click('remove');
    assert.equal(doc.querySelector('.kept-reply'),null);
    assert.match(get('textarea').value,/住过的街/);
    submit(); submit(); await nextTurn();
    assert.match(get('.shelf-status').textContent,/再试/);
    assert.equal(attempts,1);
    assert.match(get('textarea').value,/住过的街/);
    submit(); await nextTurn();
    assert.equal(calls.length,3);
    assert.deepEqual(calls[1].body,calls[2].body);
    assert.equal(calls[2].body.replies[1].choice,'');
    assert.equal(calls[2].body.route,'manual');
    assert.ok(get('.visit-afterword').hidden);
    click('flip');
    assert.equal(get('.visit-afterword').hidden,false);
    assert.match(get('.visit-record').textContent,/住过的街/);
    assert.doesNotMatch(get('.visit-record').textContent,/另一句草稿/);
    assert.doesNotMatch(get('.card-actions').textContent,/接着聊|重新认识我|预览/);
    click('share');
    assert.doesNotMatch(get('main').textContent,/故乡|街|那场雨/);
    click('returnCard'); click('flip');
    assert.equal(get('.culture-flip').dataset.face,'back');
    assert.match(get('.cat-letter').textContent,/那场雨/);
  });
  let release;
  await trial(async(path,body)=>{
    if (path.endsWith('finish')) return sampleCard(body);
    if (body.reply.text.includes('预告')) return new Promise(resolve=>{release=resolve;});
    throw new TypeError('offline');
  },async({get,click,calls,submit,type,title})=>{
    title('<img onerror=alert(1)>');click('words');
    assert.equal(get('h1').querySelector('img'),null);
    type('我又看了一遍预告。');submit(); click('local');
    assert.match(get('h1').textContent,/再看预告/);
    type('旧答案');
    release({question:'过期追问？',choices:['甲','乙','丙']});await nextTurn();
    assert.equal(get('textarea').value,'旧答案');
    click('back');type('我笑过以后有点不好意思。');submit();await nextTurn();
    assert.match(get('h1').textContent,/不好意思/);
    assert.equal(get('textarea').value,'');
    click('back'); click('finishEarly'); await nextTurn();
    assert.equal(calls[2].body.replies.length,1);
    assert.match(calls[2].body.replies[0].text,/不好意思/);
    assert.equal(get('.culture-flip').dataset.face,'sealed');
  });
  console.log('Passed adaptive prompts, revised answers, early finish, private card, fallback, late response and retry.');
}

async function cardTrail() {
  const calls=[];
  const dom=new JSDOM(template.replace('__READER_CARDS__',JSON.stringify({needsSetup:true,portrait:null})),{
    url:'https://echoes.test/initial-visit.html?start=onboarding',runScripts:'dangerously',
    beforeParse(win) {
      win.scrollTo=win.HTMLElement.prototype.scrollIntoView=()=>{};
      let seed=17;
      win.Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
      win.fetch=async (path,options)=>{
        assert.equal(path,'/api/onboarding/setup');
        const body=JSON.parse(options.body);
        calls.push(body);
        if(calls.length===1) throw new win.TypeError('lost response');
        return {ok:true,json:async()=>({initial:{},card:{...sampleCard({}),source:'conversation'}})};
      };
    }});
  const w=dom.window,doc=w.document;
  try {
    startPairs(doc);
    const get=s=>doc.querySelector(s);
    const click=key=>get('[data-setup="'+key+'"]').click();
    const choose=i=>get('[data-pick="'+i+'"]').click();
    const shown=()=>[...doc.querySelectorAll('.pick')].map(b=>b.dataset.workId);
    const bank=JSON.parse(require('node:fs').readFileSync('server/echoes/card-trail.json','utf8'));
    const result=w.eval(`Object.fromEntries(Object.entries(starterWorks).map(([id,work])=>
      [id,{name:work.title,medium:work.medium,caption:work.caption,angles:choices18[id]}]))`);
    assert.deepEqual(JSON.parse(JSON.stringify(result)),bank);
    const titles=new Set([...Object.values(bank).map(item=>item.name),...w.eval('pairGroups.flat().map(s=>s.name)')]);
    const open=w.openingDeck();
    assert.equal(titles.size,107);
    assert.deepEqual(new Set(open.flat().slice(0,titles.size).map(c=>c.name)),titles);
    assert(open.every(([a,b])=>a.name!==b.name && a.ink!==b.ink));
    const partners=new Map(),angles=new Set();
    const seen=new Set(),roles=new Set(),starts=[new Set(),new Set(),new Set()];
    for(let i=0;i<960;i++){
      const groups=w.openingDeck().slice(0,3);
      for (const [round,group] of groups.entries()) for (const card of group) {
        starts[round].add(card.name);
        if (!partners.has(card.id)) partners.set(card.id,new Set());
        partners.get(card.id).add(group.find(c=>c!==card).id);
        assert.equal(new Set(card.options.map(o=>o.trait)).size,2);
        if (card.work) for (const option of card.options) {
          assert.equal(bank[card.work].angles[option.trait],option.interest);
          angles.add(card.work+':'+option.trait);
        }
      }
      const openings=groups.map((group,j)=>{
        const first=group[(i+j)%2];
        return {group,first,detail:first.options[(i+j)%3?0:1]};
      });
      const votes=openings.map(o=>o.detail.trait),used=new Set(groups.flat().map(c=>c.name));
      assert.equal(used.size,6);
      const draft={...openings.pop(),openings,trail:[],rounds:[]};
      for(let n=0;n<6;n++){
        const pair=w.nextPair(draft);
        assert.equal(pair.length,2);
        assert.notEqual(pair[0].trait,pair[1].trait);
        assert.notEqual(pair[0].medium,pair[1].medium);
        if(n===0)assert(pair.some(c=>c.trait===(votes[0]===votes[1]?votes[0]:votes[2])));
        if(n===2)assert(pair.some(c=>c.trait===votes.at(-1)));
        if(n===1||n===3)assert(pair.every(c=>!votes.includes(c.trait)));
        if(n>=4)assert(pair.every(c=>votes.includes(c.trait)));
        for(const c of pair){
          assert(!used.has(c.name));used.add(c.name);seen.add(c.work+':'+c.trait);
          assert.equal(bank[c.work].angles[c.trait],c.interest);
        }
        const pick=pair[w.Math.random()<.5?0:1];
        draft.rounds.push(pair);draft.trail.push(pick);votes.push(pick.trait);
      }
      const high=Math.max(...votes.map(v=>votes.filter(k=>k===v).length));
      roles.add(votes.reverse().find(v=>votes.filter(k=>k===v).length===high));
    }
    for(const round of starts) assert.deepEqual(round,titles);
    assert([...partners.values()].every(group=>group.size>1));
    assert.equal(angles.size,305);assert.equal(roles.size,9);assert.equal(seen.size,305);
    const firstPair=shown();
    choose(0);
    const focus=()=>[...doc.querySelectorAll('.pick')].map(b=>b.dataset.detail);
    const options=focus();
    click('back');
    assert.deepEqual(shown(),firstPair);
    choose(0);
    assert.deepEqual(focus(),options);
    choose(1);
    const otherPrompt=get('.pair-crumb').textContent;
    const otherPair=shown();
    click('back');
    choose(0);
    assert.notEqual(get('.pair-crumb').textContent,otherPrompt);
    assert.deepEqual(shown(),otherPair);
    click('back');click('back');click('swap');
    assert(shown().every(id=>!firstPair.includes(id)));
    const start=shown()[0], firstGroup=shown();
    choose(0);choose(0);
    const third=shown();click('swap');
    assert(shown().every(id=>!third.includes(id)));
    const swapped=shown();
    choose(0);click('back');
    assert.deepEqual(shown(),swapped);
    const additional=[];
    for(const step of [3,5]) {
      assert.equal(Number(get('.pair-screen').dataset.step),step);
      assert(shown().every(id=>!firstGroup.includes(id)));
      const subject=shown()[1];
      choose(1);
      const detail=focus()[1];
      choose(1);
      additional.push({subject,detail});
    }
    const seventh=shown();click('swap');
    assert(shown().every(id=>!seventh.includes(id)));
    const replacement=shown();choose(0);click('back');
    assert.deepEqual(shown(),replacement);
    const chosen=[];
    for(let i=7;i<=12;i++) {
      assert.equal(Number(get('.pair-screen').dataset.step),i);
      assert(!get('main input,main textarea,.setup-review,.intro-chat'));
      assert.doesNotMatch(get('main').textContent,/豆瓣|我们怎么聊|加映|先去漫游/);
      assert.equal(calls.length,0);
      const button=get('[data-pick="1"]');
      chosen.push({work:button.dataset.workId,trait:button.dataset.trait});
      choose(1);
    }
    await nextTurn();
    assert.match(get('[role=alert]').textContent,/选择还在/);
    assert.equal(calls.length,1);
    assert.equal(calls[0].subject,start);
    assert.deepEqual(calls[0].trail,chosen);
    assert.deepEqual(calls[0].additional,additional);
    for(const extra of [[],additional]) {
      const initial={...calls[0],additional:extra,portrait:{matches:[2,7],trait:'echo',title:'余韵收藏家'}};
      const record=doc.createElement('div');
      record.innerHTML=w.reviewVisit({conversation:{initial,route:'cards'}});
      assert.equal(record.querySelectorAll('dt').length,8+extra.length*2);
      assert.equal(record.querySelectorAll('dt small').length,2);
    }
    assert.deepEqual(Object.keys(calls[0]).sort(),['additional','detail','subject','trail']);
    click('save');await nextTurn();
    assert.deepEqual(calls[1],calls[0]);
    assert.equal(get('.culture-flip').dataset.face,'sealed');
    assert(get('.visit-afterword').hidden);
    get('.culture-flip').click();
    assert.equal(get('.culture-flip').dataset.face,'front');
    console.log('Passed three draws, 107 mixed starts, 305 angles, nine characters, 12 steps, swap, back and retry.');
  } finally {w.close();}
}

(async () => {
  await cardTrail();
  await returningReader();
  returnFromPortrait(null);
  returnFromPortrait({source:'conversation', trait:'form', title:'形式玩家'});
  await personalVisits();
  for (const fromShelf of [true,false]) await journey({fromShelf, startWithWords:false});
  for (const switchAt of [0,1,2]) await journey({fromShelf:true, startWithWords:true, switchAt});
  console.log('Passed choice-only and written submissions, both work sources, in-place switches, back and reveal.');
  if (process.env.ECHOES_CHECK_BROWSER === '1') await require('./survey-card.cjs')(template);
})().catch(error => {console.error(error); process.exitCode=1;});
