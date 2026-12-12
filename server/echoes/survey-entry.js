// The released catalogue supplies the artwork, labels and the rounds following this page.
function tagsScreen20(q, cancel) {
  const featured = ['auteur', 'women', 'score', 'city', 'doc', 'rock'];
  const other = Object.keys(tasteTags20).filter(id => !featured.includes(id));
  const selected = new Set(q.tags20 || []);
  function interest(id) {
    const tag = tasteTags20[id], work = starterWorks[tag.ids[0]];
    return `<label class="interest-tile"><input type="checkbox" name="taste20" value="${id}" ${selected.has(id) ? 'checked' : ''}>
      <span class="interest-body"><img src="${esc(work.image)}" alt="" loading="lazy">
      <span class="interest-word"><strong>${esc(tag.label)}</strong><small>${esc(work.title)}</small></span><b aria-hidden="true"></b></span></label>`;
  }
  const domains = Object.entries(areas18).map(([id, [label]]) =>
    `<label><input type="checkbox" name="area" value="${id}" ${q.areas.includes(id) ? 'checked' : ''}> ${esc(label)}</label>`).join('');
  return `<div class="visit-edition"><section class="visit-intro">
    <figure class="visit-print"><img src="/douban-collage.webp" alt="张爱玲、男子与橘猫组成的豆瓣书影音拼贴海报" width="900" height="1190">
      <figcaption>谢谢做这张图的豆瓣用户 <a href="https://www.douban.com/people/14188082/status/2532037238/" target="_blank" rel="noopener noreferrer">@mui</a> ·
      <a href="https://rmd2.aeriszhu.com/" target="_blank" rel="noopener noreferrer">参考站</a><br>如有侵权，请联系删除。</figcaption></figure>
    <div class="visit-letter"><p class="visit-kicker">初次见面</p><h2>从你的书影音，<br><em>认识你。</em></h2>
      <p>留个豆瓣 ID 吧。从你标记的书影音里挑一部，和尤利西斯聊两句。</p>
      <form class="shelf-import"><label for="shelf-account">豆瓣 ID</label>
        <div class="visit-field"><input id="shelf-account" name="account" required maxlength="64" pattern="[A-Za-z0-9_\\-]+" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="豆瓣个人主页里的 ID">
          <button class="visit-primary" type="submit">从我的作品聊起 →</button></div>
        <p class="shelf-status" role="status" aria-live="polite"></p>
      </form>
      <a class="visit-alternative" href="#interest-start" onclick="event.preventDefault();document.getElementById('interest-start').focus();document.getElementById('interest-start').scrollIntoView({block:'start'})">也可以从兴趣卡开始 ↓</a>
    </div></section>
    <section class="visit-interests"><form class="starter-form taste-form20"><fieldset>
      <legend id="interest-start" tabindex="-1">什么会让你多看一眼？</legend>
      <p>挑几张合眼缘的，下一组就从这里开始。</p>
      <div class="interest-grid">${featured.map(interest).join('')}</div>
      <details class="visit-more" ${other.some(id => selected.has(id)) ? 'open' : ''}><summary>更多兴趣</summary><div class="interest-grid">${other.map(interest).join('')}</div></details>
      <details class="visit-more"><summary>按领域挑选</summary><div class="visit-domains">${domains}</div></details>
    </fieldset><p class="match-count20" aria-live="polite" data-matched20></p>
    <div class="visit-actions"><button type="submit" class="visit-primary">看看第一组 →</button>${cancel}</div>
    </form>${surveyCredits19([...new Set(Object.values(tasteTags20).map(t => t.ids[0]))])}</section></div>`;
}

function beginShelf(entries) {
  // Deal across media so the first three choices can include a book, a film and a record.
  const groups = ['book','movie','music'].map(type => entries.filter(entry => entry.medium === type));
  const pool = [];
  for (let i = 0; groups.some(group => i < group.length); i++) {
    for (const group of groups) if (group[i]) pool.push(group[i]);
  }
  view.chat = {route:'douban', entries:pool, page:0, work:'', picks:[], tags:[], replies:[]};
  view.stage = 'chooseWork';
  meet();
}

function beginFromCards(record, survey) {
  const ids = [...new Set([...(record.broadPicks19 || []), record.starterId, record.nextWork].filter(Boolean))];
  view.chat = {route:'cards', entries:[], work:starterWorks[record.starterId]?.title || '',
    picks:ids.map(id => starterWorks[id]?.title).filter(Boolean),
    tags:(survey.tags20 || []).map(tag => tasteTags20[tag].label), direction:record.reason,
    note:[record.occasion, record.starterNote].filter(Boolean).join(' · '), replies:[], step:0};
  view.stage = 'chat';
  meet();
}

function visitButton(key, text, primary=false) {
  return `<button type="button" class="${primary ? 'visit-primary' : 'chat-link'}" data-visit="${key}">${text}</button>`;
}

function chooseWork() {
  const chat = view.chat, start = chat.page * 3;
  const options = chat.entries.slice(start, start+3).map((item, i) => {
    const type = {book:'书', movie:'电影', music:'音乐'}[item.medium];
    return `<button class="work-ticket" data-work="${start+i}"><small>${type} · ${esc(item.status)}</small><strong>${esc(item.title)}</strong><span aria-hidden="true">↗</span></button>`;
  }).join('');
  shell(`<section class="intro-chat"><div class="cat-line"><img src="/ulysses.png" alt="">尤利西斯</div>
    <h1 tabindex="-1">我们先聊哪一部？</h1><p>我翻了翻你的豆瓣。挑一部此刻想说说的就好。</p>
    <div class="work-tickets">${options}</div><div class="visit-actions">
    ${chat.entries.length > 3 ? visitButton('moreWorks','换几部') : ''}${visitButton('startOver','换个起点')}</div></section>`, 'narrow');
  document.querySelector('.intro-chat h1').focus({preventScroll:true});
  window.scrollTo(0,0);
}

function chatQuestion(chat) {
  if (chat.step === 0) return {
    question:`说起《${chat.work}》，你最想和我聊什么？`,
    choices:['一个让我惦记的人','它讲故事的方式','它让我想到自己的生活','我还有个没想明白的问题']
  };
  const first = chat.replies[0];
  const next = {
    '一个让我惦记的人':'要是能再见到这个人，你想和我一起问些什么？',
    '它讲故事的方式':'要是能坐在创作者身旁，你最想看哪一步？',
    '它让我想到自己的生活':'下次遇到相似的作品，你想让我帮你留意什么？',
    '我还有个没想明白的问题':'带着这个疑问，下一步你想和我一起做什么？'
  };
  const choices = {
    '一个让我惦记的人':['想听听当事人的原话','想知道后来怎么样了','想听一个不一样的看法'],
    '它讲故事的方式':['看看草稿里的另一个版本','听创作者聊一次取舍','找一部同题材作品对照']
  };
  return {question:next[first.choice] || '顺着你刚说的，下次见面时想让我带来什么？',
    choices:choices[first.choice] || ['一篇创作者的访谈','一个出乎意料的联系','一段可以慢慢读的原文']};
}

function chatScreen() {
  const chat = view.chat, {question, choices} = chatQuestion(chat);
  const reply = chat.replies[chat.step] || {};
  const options = choices.map(choice => `<label class="reply-option"><input type="radio" name="choice" value="${esc(choice)}" ${reply.choice===choice?'checked':''}><span>${esc(choice)}</span></label>`).join('');
  const previous = chat.step && (chat.replies[0].text || chat.replies[0].choice);
  shell(`<section class="intro-chat"><div class="cat-line"><img src="/ulysses.png" alt="">尤利西斯 <small>${chat.step+1} / 2</small></div>
    ${previous ? `<blockquote class="previous-words">“${esc(previous)}”</blockquote>` : ''}
    <h1 tabindex="-1">${esc(question)}</h1><form class="chat-reply"><fieldset aria-label="选一个回答">${options}</fieldset>
    <label class="own-words">也可以自己说<textarea name="words" rows="2" maxlength="320" placeholder="我想到的是……">${esc(reply.text||'')}</textarea></label>
    <p class="shelf-status" role="status"></p><div class="visit-actions"><button type="submit" class="visit-primary">${chat.step ? '收下我的文艺卡 →' : '接着聊 →'}</button>
    ${visitButton('back','上一步')}${visitButton('leave','稍后再聊')}</div></form></section>`, 'narrow');
  document.querySelector('.intro-chat h1').focus({preventScroll:true});
  window.scrollTo(0,0);
}

const characterOrder = ['people','echo','story','form','era','world','roots','live','ethics'];
function characterKey(card) {
  return characterOrder.find(key => key===card.trait || traits18[key][0]===card.title);
}

function cardFront(card) {
  const key = characterKey(card), index = characterOrder.indexOf(key);
  const title = key ? traits18[key][0] : card.title || '我的文艺名片';
  const art = key ? `<span class="character-print" style="background-position:${index%3*50}% ${Math.floor(index/3)*50}%"></span>`
    : '<img class="legacy-print" src="/ulysses.png" alt="">';
  return `<span class="culture-face"><span class="ex-libris" lang="en">EX LIBRIS · ECHOES</span>${art}<strong>${esc(title)}</strong>
    ${key ? '<span class="card-verse">'+esc(traits18[key][1])+'</span>' : ''}</span>`;
}

function showCultureCard(card) {
  const sealed = view.cardFace === 'sealed';
  const title = card.title || traits18[characterKey(card)]?.[0] || '我的文艺名片';
  const greeting = card.greeting || '初次见面，我是尤利西斯。等你挑一部想聊的作品，我们就从那里开始。';
  shell(`<section class="card-table"><h1 class="card-heading">${sealed?'你的文艺卡到了':'我的文艺卡'}</h1>
    <button type="button" class="culture-flip" data-visit="flip" data-face="${sealed?'sealed':'front'}"
      aria-label="${sealed?'揭开我的文艺卡':esc(title)+'，翻到背面'}"><span class="card-leaf">
      <span class="paper-front" aria-hidden="true">${cardFront(card)}</span><span class="paper-back" aria-hidden="true">
      <span class="wax-seal"><img src="/ulysses.png" alt=""><strong>亲启</strong><small>轻触揭开</small></span>
      <span class="cat-letter"><img src="/ulysses.png" alt=""><strong>给刚认识的你</strong><span>${esc(greeting)}</span><i>尤利西斯</i></span></span>
    </span></button><p class="flip-hint" aria-live="polite">${sealed?'轻触卡片揭晓':'轻触卡片，读尤利西斯的问候'}</p>
    <div class="visit-actions card-actions" ${sealed?'hidden':''}>
      ${action(view.welcome21?'home':'wiki',view.welcome21?'开始漫游 →':'回到文化地图','visit-primary')}
      ${visitButton('share','预览分享卡面')}
      ${card.source==='douban' && card.entries?.length ? visitButton('continueShelf','从这些作品接着聊') : ''}
      ${visitButton('startOver','重新认识我')}</div>${sealed?'':history18()}</section>`,'narrow');
  window.scrollTo(0,0);
}

function flipCard(button) {
  const was = button.dataset.face, face = was==='front' ? 'back' : 'front';
  button.dataset.face = face;
  view.cardFace = face;
  const card=data.portrait, title=card.title || traits18[characterKey(card)]?.[0] || '我的文艺名片';
  const greeting=button.querySelector('.cat-letter>span').textContent;
  button.setAttribute('aria-label', face==='front' ? title+'，翻到背面' : '尤利西斯的问候。'+greeting+' 翻回正面');
  document.querySelector('.flip-hint').textContent=face==='front' ? '轻触卡片，读尤利西斯的问候' : '轻触卡片，回到正面';
  document.querySelector('.card-actions').hidden=false;
}

document.addEventListener('click', event => {
  const work = event.target.closest('[data-work]');
  if (work && view.stage==='chooseWork') {
    const chat=view.chat;
    const title=chat.entries[Number(work.dataset.work)].title;
    if (chat.work!==title) chat.replies=[];
    chat.work=title; chat.step=0; view.stage='chat'; meet(); return;
  }
  const button=event.target.closest('[data-visit]');
  if (!button || button.disabled) return;
  const chat=view.chat;
  switch (button.dataset.visit) {
    case 'moreWorks': chat.page=(chat.page+1)%Math.ceil(chat.entries.length/3); chooseWork(); break;
    case 'continueShelf': beginShelf(data.portrait.entries); break;
    case 'flip': flipCard(button); break;
    case 'share':
      shell(`<section class="card-table"><h1 class="card-heading">分享卡面</h1><div class="static-print">${cardFront(data.portrait)}</div>
        ${visitButton('returnCard','回到我的文艺卡')}</section>`, 'narrow'); break;
    case 'returnCard': view.cardFace='front'; showCultureCard(data.portrait); break;
    case 'back':
      if (chat.step) {
        const form=button.form;
        chat.replies[1]={choice:form.elements.choice.value, text:form.elements.words.value.trim()};
        chat.step=0; chatScreen();
      } else if (chat.route==='douban') { view.stage='chooseWork'; chooseWork(); }
      else { view.stage='works'; meet(); }
      break;
    case 'startOver': delete view.chat; delete view.survey18; view.stage='works'; meet(); break;
    case 'leave': go(view.welcome21?'home':'wiki'); break;
  }
});

async function postVisit(path, body) {
  const response=await fetch('/api/onboarding/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const value=await response.json();
  if (!response.ok) throw new Error(typeof value.detail==='string'?value.detail:'这一步暂时没有完成，请再试一次。');
  return value;
}

document.addEventListener('submit', async event => {
  const form=event.target;
  if (!form.matches('.shelf-import,.chat-reply')) return;
  event.preventDefault();
  const status=form.querySelector('[role="status"]'), submit=form.querySelector('[type="submit"]');
  if (submit.disabled) return;
  const chat=view.chat;
  if (form.matches('.chat-reply')) {
    const {question}=chatQuestion(chat);
    const answer={question,choice:form.elements.choice.value,text:form.elements.words.value.trim()};
    if (!answer.choice && !answer.text) {status.textContent='选一句，或写下你自己的想法。';form.elements.words.focus();return;}
    if (!chat.step && chat.replies[0]?.choice!==answer.choice) chat.replies.splice(1);
    chat.replies[chat.step]=answer;
    if (!chat.step) {chat.step=1; chatScreen(); return;}
  }
  const controls=[...form.elements];
  controls.forEach(control=>{control.disabled=true;});
  try {
    if (form.matches('.shelf-import')) {
      status.textContent='正在翻阅你的公开书影音…';
      const result=await postVisit('douban',{account:form.elements.account.value.trim()});
      if (form.isConnected) beginShelf(result.entries);
    } else {
      status.textContent='尤利西斯正在给你写卡片…';
      const card=await postVisit('finish',{route:chat.route,work:chat.work,
        marks:chat.entries.map(({title,status})=>({title,status})), picks:chat.picks,tags:chat.tags,
        direction:chat.direction||'',note:chat.note||'',replies:chat.replies});
      if (!form.isConnected) return;
      if (data.portrait && data.portrait.conversationKey!==card.conversationKey) (data.portraitHistory18??=[]).push(data.portrait);
      data.portrait=card; view.draft={...card}; view.stage='result'; view.cardFace='sealed';
      delete view.chat; delete view.survey18; meet();
      document.querySelector('.culture-flip').focus({preventScroll:true});
    }
  } catch (error) {
    if (form.isConnected) status.textContent=error.message||'暂时无法连接，请再试一次。';
  } finally {controls.forEach(control=>{control.disabled=false;});}
});
