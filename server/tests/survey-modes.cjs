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
  await trial(async(path,body)=>path.endsWith('douban')?{entries:[
    {medium:'book',title:'同名',status:'想读'},{medium:'movie',title:'同名',status:'看过'},
    {medium:'music',title:'其他作品',status:'听过'}]}:sampleCard(body),
    async({get,click,calls,submit})=>{
      get('.shelf-import input').value='reader';
      get('.shelf-import').requestSubmit(); await nextTurn();
      get('[data-work="0"]').click();
      assert.match(get('h1').textContent,/想读/);
      get('input[name=choice]').click();
      click('back');
      get('[data-work="1"]').click();
      assert.match(get('h1').textContent,/哪一幕/);
      assert.equal(get('input[name=choice]').checked,false);
      get('input[name=choice]').click();
      submit();
      assert.match(get('h1').textContent,/放慢/);
      click('finishEarly'); await nextTurn();
      assert.equal(calls.length,2);
      assert.deepEqual(calls[1].body.marks,[{title:'同名',status:'看过'}]);
      assert.equal(calls[1].body.replies.length,1);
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
  console.log('Passed adaptive prompts, revised answers, early finish, private card, fallback, late response, selected mark and retry.');
}

async function personalizedSetup() {
  const calls = [], selections = [];
  const entries = [
    {title:'盗梦空间',status:'看过'}, {title:'变形记',status:'想读'},
    {title:'看不出风格的专辑',status:'想听'}, {title:'重庆森林',status:'想看'},
    {title:'梵高传',status:'读过'}, {title:'片单外的作品',status:'看过'},
    {title:'书架上的另一本',status:'读过'}, {title:'一张唱片',status:'听过'}
  ];
  const dom=new JSDOM(template.replace('__READER_CARDS__',JSON.stringify({needsSetup:true})),{
    url:'https://echoes.test/initial-visit.html',runScripts:'dangerously', beforeParse(win) {
      win.scrollTo=win.HTMLElement.prototype.scrollIntoView=()=>{};
      win.fetch=async(path,options)=>{
        if(path.endsWith('douban')) return {ok:true,json:async()=>({entries})};
        if(path.endsWith('select')) {
          selections.push(JSON.parse(options.body));
          return {ok:false,json:async()=>({detail:'额度不足'})};
        }
        calls.push(JSON.parse(options.body));
        return {ok:false,json:async()=>({detail:'连接中断'})};
      };
    }});
  try {
    const find=selector=>dom.window.document.querySelector(selector);
    const click=key=>find('[data-setup="'+key+'"]').click();
    const pick=i=>find('[data-pick="'+i+'"]').click();
    startPairs(dom.window.document);
    async function chooseMark(i) {
      find('#setup-id').value='sample';
      find('.setup-import').requestSubmit(); await nextTurn();
      find('[data-mark="'+i+'"]').click();
    }
    const choices = [
      [0,/星际穿越/],[1,/卡夫卡/],[2,/草地音乐节|黑胶市集/],
      [5,/重庆森林|王家卫|午夜巴黎|千禧曼波|花样年华/],
      [6,/卡夫卡|张爱玲|汪曾祺/],[7,/草地音乐节|黑胶市集/],[3,/重庆森林/]
    ];
    for (const [i,expect] of choices) {
      click('extras'); await chooseMark(i); click('save');
      assert.match(find('.pair-screen').textContent,expect);
      assert(find('.pair-source').textContent.includes(entries[i].title));
    }
    pick(0); pick(0);
    find('#setup-id').value='pending';
    click('bonus'); assert.match(find('.setup-error').textContent,/还没有读取/);
    await chooseMark(4);
    assert.equal(selections.length,0);
    click('bonus'); await nextTurn();
    assert.doesNotMatch(find('.pair-progress').textContent,/AI/);
    assert.match(find('.pair-crumb').textContent,/星月夜/);
    click('swapBonus');
    assert.doesNotMatch(find('.pair-crumb').textContent,/星月夜|重庆森林/);
    click('cancelBonus'); click('bonus'); pick(1);
    assert.match(find('.encore-pick').textContent,/看冷暖色/);
    click('bonus'); pick(0);
    assert.match(find('.encore-pick').textContent,/星光里的孤独/);
    click('dropBonus'); assert(!find('.encore-pick'));
    click('bonus'); pick(1);
    click('save'); await nextTurn();
    assert.deepEqual(selections,[{choice:{subject:'chungking',detail:'tape'},mark:entries[4]}]);
    assert.deepEqual(calls[0],{subject:'chungking',detail:'tape',mark:entries[4],
      encore:{subject:'starry',detail:'hong-kong'}});
    click('revise'); pick(1);
    assert(!find('.encore-pick'));
    click('clear'); click('save'); await nextTurn();
    assert.deepEqual(calls[1],{subject:'chungking',detail:'pineapple',mark:null});
  } finally {dom.window.close();}
}

async function aiQuestionSelection() {
  const requests=[], mark={title:'独立唱片',status:'想听'};
  let timeout;
  const dom=new JSDOM(template.replace('__READER_CARDS__',JSON.stringify({needsSetup:true})),{
    url:'https://echoes.test/initial-visit.html',runScripts:'dangerously',beforeParse(win) {
      win.scrollTo=win.HTMLElement.prototype.scrollIntoView=()=>{};
      const timer=win.setTimeout;
      win.setTimeout=(fn,ms,...args)=>ms===3000 ? (timeout=fn,0) : timer(fn,ms,...args);
      win.fetch=async(path,options)=>{
        if(path.endsWith('douban')) return {ok:true,json:async()=>({entries:[mark,{title:'未选书',status:'想读'}]})};
        assert.equal(path,'/api/onboarding/select');
        return new Promise(resolve=>requests.push({body:JSON.parse(options.body),signal:options.signal,
          deliver:subject=>resolve({ok:true,json:async()=>({subject})})}));
      };
    }});
  try {
    const find=selector=>dom.window.document.querySelector(selector);
    const click=key=>find('[data-setup="'+key+'"]').click();
    const pick=i=>find('[data-pick="'+i+'"]').click();
    startPairs(dom.window.document);
    click('extras');
    find('#setup-id').value='private-reader';
    find('.setup-import').requestSubmit(); await nextTurn();
    find('[data-mark="0"]').click();
    assert.equal(requests.length,0);
    click('aiStart');
    assert.deepEqual(requests[0].body,{choice:null,mark});
    requests[0].deliver('chungking'); await nextTurn();
    assert.match(find('.pair-source').textContent,/AI 选题.*独立唱片/);
    assert.match(find('.pair-choices').textContent,/重庆森林/);
    pick(0); pick(0);
    click('bonus');
    assert.deepEqual(requests[1].body,{choice:{subject:'chungking',detail:'tape'},mark});
    click('revise');
    assert(requests[1].signal.aborted);
    pick(1);
    click('bonus');
    requests[1].deliver('starry'); await nextTurn();
    assert(find('.pair-wait'));
    requests[2].deliver('kafka'); await nextTurn();
    assert.match(find('.pair-progress').textContent,/卡夫卡.*AI 加映/);
    click('cancelBonus'); click('bonus');
    assert.equal(requests.length,3);
    assert.match(find('.pair-progress').textContent,/卡夫卡/);
    click('cancelBonus'); click('clear'); click('bonus');
    assert.equal(requests[3].body.mark,null);
    find('.pair-wait button').click();
    const fallback = find('.pair-progress').textContent;
    assert.doesNotMatch(fallback,/AI/);
    requests[3].deliver('kafka'); await nextTurn();
    assert.equal(find('.pair-progress').textContent,fallback);
    click('cancelBonus'); click('revise'); pick(0); click('bonus');
    timeout();
    assert(requests[4].signal.aborted);
    assert.doesNotMatch(find('.pair-progress').textContent,/AI/);
    console.log('AI opening, scoped selection, cancellation, memoization, manual and timeout fallbacks passed.');
  } finally {dom.window.close();}
}

async function requiredSetup(direct) {
  const calls = [];
  const dom = new JSDOM(template.replace('__READER_CARDS__',JSON.stringify({needsSetup:true,portrait:null})),{
    url:'https://echoes.test/initial-visit.html?start=portrait',runScripts:'dangerously',
    beforeParse(win) {
      win.scrollTo=win.HTMLElement.prototype.scrollIntoView=()=>{};
      win.fetch=async (path,options)=>{
        const body=JSON.parse(options.body);
        calls.push({path,body});
        const count=calls.filter(call=>call.path===path).length;
        let value;
        if (path.endsWith('douban')) value=count===1 ? {detail:'这个主页没有公开标记'} : {entries:[
          {medium:'book',title:'不应外发',status:'读过'},{medium:'movie',title:'重慶森林',status:'想看'}]};
        else if (path.endsWith('follow-up')) value={question:count===1?'那场雨呢？':'脚步声是谁的？',choices:['我','朋友','过路人']};
        else if (path.endsWith('setup')) value=count===1 ? {detail:'保存失败'} :
          {initial:{...body,name:'重庆森林',focus:'凤梨罐头',interest:'追问过期那天的结局',
            portrait:{title:'故事追踪者',lead:'找那些把倒计时藏在日常小物里的故事。'}}};
        else if (path.endsWith('finish')) value=count===1 ? {detail:'暂时不能写卡'} : sampleCard(body);
        return {ok:!value.detail,json:async()=>value};
      };
    }});
  try {
    const doc=dom.window.document;
    const find=selector=>doc.querySelector(selector);
    const click=key=>find('[data-setup="'+key+'"]').click();
    const pick=i=>find('[data-pick="'+i+'"]').click();
    startPairs(dom.window.document);
    assert.equal(doc.querySelectorAll('.pair-screen .pick').length,2);
    assert(!find('.taste-form20,[data-visit=leave]'));
    assert.match(find('.pair-intro').textContent,/文艺人格卡.*01 \/ 02.*聊/s);
    const first = find('.pair-choices').textContent;
    const seen = new Set();
    for(let i=0;i<12;i++) {
      seen.add(find('.pair-choices').textContent);
      click('swap');
    }
    assert.equal(seen.size,12);
    assert.equal(find('.pair-choices').textContent,first);
    pick(0); click('back');
    assert.equal(find('.pair-choices').textContent,first);
    click('extras');
    const account=find('#setup-id');
    account.value='https://untrusted.invalid';
    find('.setup-import').requestSubmit();
    assert.equal(calls.length,0);
    account.value='reader-88';
    find('.setup-import').requestSubmit(); await nextTurn();
    assert.match(find('.setup-import [role=status]').textContent,/没有公开/);
    find('.setup-import').requestSubmit(); await nextTurn();
    assert.deepEqual(calls[1].body,{account:'reader-88'});
    find('[data-mark="1"]').click();
    assert(!find('[name=tags]'));
    click('save'); pick(0);
    assert.match(find('[data-pick="0"]').textContent,/听一首歌里的心事/);
    assert.match(find('[data-pick="1"]').textContent,/追问过期那天的结局/);
    pick(0);
    assert.match(find('.setup-review').textContent,/那盘磁带/);
    assert.equal(find('.setup-review h1').textContent,'我们怎么聊？');
    click('revise'); pick(1);
    assert(!find('[name=tags]'));
    assert.match(find('.setup-mark').textContent,/重慶森林/);
    assert(!find('[data-setup=open]'));
    if (direct) {
      click('topics');
      find('[data-visit=pickedMark]').click();
      assert.match(find('.intro-chat h1').textContent,/重慶森林.*想看/);
      find('[data-visit=words]').click();
      find('.chat-reply textarea').value='另一个起点的草稿';
      find('[data-visit=back]').click();
      find('[data-visit=summary]').click();
      click('words');
      assert.equal(find('.chat-reply textarea').value,'');
      const submit=()=>find('.chat-reply').requestSubmit();
      const words=()=>find('.chat-reply textarea');
      assert(!find('[data-visit=finishEarly]'));
      assert.match(find('.intro-chat').textContent,/凤梨罐头/);
      words().value='我只记得那场雨。';
      submit(); await nextTurn();
      assert.match(find('.intro-chat h1').textContent,/那场雨/);
      words().value='车窗上有一只手。';
      find('[data-visit=back]').click();
      words().value='其实是雨停后的脚步声。';
      submit(); await nextTurn();
      assert.equal(words().value,'');
      assert.match(find('.intro-chat h1').textContent,/脚步声/);
      assert(!calls.some(c=>c.path.endsWith('/finish') || c.path.endsWith('/setup')));
      words().value='有人跑来接我。';
      submit(); submit(); await nextTurn();
      assert.match(find('.chat-reply [role=status]').textContent,/保存失败/);
      assert(!find('[data-visit=leave]'));
      submit(); await nextTurn();
      assert.match(find('.chat-reply [role=status]').textContent,/暂时不能写卡/);
      assert.equal(find('[data-visit=leave]')?.textContent,'先去漫游');
      assert.equal(words().value,'有人跑来接我。');
      submit(); await nextTurn();
      assert.deepEqual(calls.slice(2).map(c=>c.path.split('/').pop()),['follow-up','follow-up','setup','setup','finish','finish']);
      assert.deepEqual(calls[6],calls[7]);
      assert.deepEqual(calls[7].body.replies.map(r=>r.text),['其实是雨停后的脚步声。','有人跑来接我。']);
      assert.doesNotMatch(JSON.stringify(calls[7]),/车窗|不应外发|reader-88/);
      assert.equal(find('.culture-flip').dataset.face,'sealed');
      console.log('First interview, revision, retry and sealed card passed.');
      return;
    }
    const proceed='save';
    click(proceed); click(proceed); await nextTurn();
    assert.equal(calls.length,3);
    assert.match(find('.setup-error').textContent,/保存失败/);
    click(proceed); await nextTurn();
    assert.deepEqual(calls[3],{path:'/api/onboarding/setup',body:{
      subject:'chungking',detail:'pineapple',mark:{title:'重慶森林',status:'想看'}}});
    assert.equal(find('.setup-saved h1').textContent,'故事追踪者');
    assert.match(find('.setup-saved').textContent,/初始画像.*追问过期那天的结局.*倒计时/s);
    assert.equal(calls.length,4); click('card'); await nextTurn();
    assert(find('[data-setup=enter]:not(:disabled)'));
    click('card'); await nextTurn();
    assert.equal(calls.length,6);
    assert.equal(calls[5].path,'/api/onboarding/finish');
    assert.deepEqual(calls[4],calls[5]);
    assert.deepEqual(calls[5].body.replies.map(r=>r.choice),['重庆森林','凤梨罐头']);
    assert.doesNotMatch(JSON.stringify(calls.slice(2)),/reader-88|不应外发|单曲循环|过期日收藏家/);
    assert(find('.culture-flip'));
    console.log('Required pairs, personality, edits, selective Douban import, retry and deferred card passed.');
  } finally {dom.window.close();}
}

(async () => {
  await aiQuestionSelection();
  await personalizedSetup();
  await requiredSetup(false);
  await requiredSetup(true);
  await returningReader();
  returnFromPortrait(null);
  returnFromPortrait({source:'conversation', trait:'form', title:'形式玩家'});
  await personalVisits();
  for (const fromShelf of [true,false]) await journey({fromShelf, startWithWords:false});
  for (const switchAt of [0,1,2]) await journey({fromShelf:true, startWithWords:true, switchAt});
  console.log('Passed choice-only and written submissions, both work sources, in-place switches, back and reveal.');
  if (process.env.ECHOES_CHECK_BROWSER === '1') await require('./survey-card.cjs')(template);
})().catch(error => {console.error(error); process.exitCode=1;});
