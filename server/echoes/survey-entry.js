function focusVisit(selector) {
  document.querySelector(selector)?.focus({preventScroll:true});
  window.scrollTo(0,0);
}

function visitButton(key, text, primary=false) {
  return `<button type="button" class="${primary ? 'visit-primary' : 'chat-link'}" data-visit="${key}">${text}</button>`;
}

function byUlysses(note='') {
  return `<div class="cat-line"><img src="/ulysses.png" alt="">尤利西斯<small>${note}</small></div>`;
}

function leaveVisit() {
  return visitButton('leave',view.welcome21?'先去漫游':'回到书房');
}

function chooseReplyMode() {
  shell(`<div class="visit-edition"><section class="mode-intro">
    <div class="visit-window"><img src="/study.jpg" alt="书房窗前，黑猫尤利西斯坐在书桌上等你" width="1450" height="966"></div>
    <div class="visit-letter"><p class="visit-kicker">初次见面</p>
      <h1 tabindex="-1">你好，<br>我是尤利西斯。</h1>
      <p>我住在这间书房里。一直很好奇，散场以后，大家会带走电影里的哪一幕。</p>
      <p>挑部电影、一本书，或一首歌，跟我聊一两句吧。我会写张文艺卡送给你。</p>
      <div class="reply-modes">
        <button type="button" data-visit="words"><strong>多聊两句</strong><span>我想用自己的话说</span></button>
        <button type="button" data-visit="choices"><strong>挑几个答案</strong><span>给我一些选项就好</span></button>
      </div>
      <div class="visit-foot">${leaveVisit()}<small>随时可以换种聊法</small></div>
    </div></section></div>`, 'narrow');
  focusVisit('.mode-intro h1');
}

function firstVisitPrint() {
  return `<figure class="visit-print"><img src="/douban-collage.webp" alt="张爱玲、男子与橘猫组成的豆瓣书影音拼贴海报" width="900" height="1190">
    <figcaption>谢谢做这张图的豆瓣用户 <a href="https://www.douban.com/people/14188082/status/2532037238/" target="_blank" rel="noopener noreferrer">@mui</a> ·
    <a href="https://rmd2.aeriszhu.com/" target="_blank" rel="noopener noreferrer">参考站</a><br>如有侵权，请联系删除。</figcaption></figure>`;
}
// The released catalogue supplies the artwork, labels and the rounds following this page.
function tagsScreen20(q) {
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
  return `<div class="visit-edition visit-sources">
    <div class="visit-foot">${visitButton('mode','← 换种聊法')}${leaveVisit()}</div>
    <section class="visit-topic">${byUlysses()}
      <h2 tabindex="-1">最近，哪部作品让你想找个人聊聊？</h2>
      ${data.initial?.mark ? visitButton('pickedMark','接着聊我'+esc(data.initial.mark.status)+'的《'+esc(data.initial.mark.title)+'》 →') : ''}
      <form class="own-title">
        <div class="visit-field"><input name="title" aria-label="作品名" required maxlength="100" autocomplete="off"
          placeholder="书名、电影名或歌名" value="${esc(view.manualTitle||'')}">
          <button class="visit-primary" type="submit">就聊它 →</button></div>
        <p class="shelf-status" role="status"></p>
      </form>
      <details class="douban-start"><summary>从我的豆瓣里挑</summary>
        <div class="douban-panel">${firstVisitPrint()}
          <form class="shelf-import"><label for="shelf-account">豆瓣 ID</label>
            <p>只看公开标记。挑中一部后，我只带着这一部和你聊。</p>
            <div class="visit-field"><input id="shelf-account" name="account" required maxlength="64" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="个人主页里的 ID">
              <button class="visit-primary" type="submit">看看作品 →</button></div>
            <p class="shelf-status" role="status"></p>
          </form>
        </div>
      </details>
    </section>
    ${data.initial ? '' : `<section class="visit-interests"><form class="starter-form taste-form20"><fieldset>
      <legend id="interest-start" tabindex="-1">没想好？我们一起挑。</legend>
      <p>点几个感兴趣的方向，我每次拿三张卡给你看。</p>
      <div class="interest-grid">${featured.map(interest).join('')}</div>
      <details class="visit-more" ${other.some(id => selected.has(id)) ? 'open' : ''}><summary>更多兴趣</summary><div class="interest-grid">${other.map(interest).join('')}</div></details>
      <details class="visit-more" ${q.areas.length?'open':''}><summary>按领域挑选</summary><div class="visit-domains">${domains}</div></details>
    </fieldset><p class="match-count20" aria-live="polite" data-matched20></p>
    <div class="visit-actions"><button type="submit" class="visit-primary">看看第一组 →</button>
      ${action('survey18/any','随便看看','chat-link')}</div>
    </form>${surveyCredits19([...new Set(Object.values(tasteTags20).map(t => t.ids[0]))])}</section>`}</div>`;
}

function surveyScreen() {
  const q = survey18();
  shell(coverSurvey(), 'narrow');
  if (q.stage === 'areas') {
    if (!data.initial) describeFilter20(document.querySelector('.taste-form20'));
    focusVisit('.visit-topic h2');
    return;
  }
  const form = document.querySelector('.starter-form');
  const heading = form.querySelector('legend,h2');
  form.classList.add('visit-round');
  form.insertAdjacentHTML('beforebegin',byUlysses(q.stage==='works'?'一起挑作品':'再选一条线索'));
  if (heading) heading.tabIndex=-1;
  focusVisit('.visit-round legend,.visit-round h2');
}

function beginShelf(entries) {
  const groups = ['book','movie','music'].map(type => entries.filter(entry => entry.medium === type));
  const pool = [];
  for (let i = 0; groups.some(group => i < group.length); i++) {
    for (const group of groups) if (group[i]) pool.push(group[i]);
  }
  view.chat = {route:'douban', entries:pool, page:0, replies:[]};
  view.stage = 'chooseWork';
  meet();
}

function beginFromCards(record, survey) {
  const ids = [...new Set([...(record.broadPicks19 || []), record.starterId, record.nextWork].filter(Boolean))];
  survey.focusPick = record.nextWork;
  beginChat({route:'cards', starter:record.starterId, work:starterWorks[record.starterId].title,
    picks:ids.map(id => starterWorks[id]?.title).filter(Boolean),
    tags:(survey.tags20 || []).map(tag => tasteTags20[tag].label), direction:record.reason,
    note:[record.occasion, record.starterNote].filter(Boolean).join(' · ')});
}

function beginChat(topic) {
  const old = view.chat;
  const same = old && old.route===topic.route && old.work===topic.work &&
    old.mark===topic.mark && old.starter===topic.starter && old.direction===topic.direction;
  view.chat = {...(same?old:{replies:[]}), ...topic, step:0};
  view.stage = 'chat';
  meet();
}

function chooseWork() {
  const chat = view.chat, start = chat.page * 3;
  const options = chat.entries.slice(start, start+3).map((item, i) => {
    const type = {book:'书', movie:'电影', music:'音乐'}[item.medium];
    return `<button class="work-ticket" data-work="${start+i}"><small>${type} · ${esc(item.status)}</small><strong>${esc(item.title)}</strong><span aria-hidden="true">↗</span></button>`;
  }).join('');
  shell(`<section class="intro-chat">${byUlysses('你的豆瓣')}
    <h1 tabindex="-1">我们先聊哪一部？</h1><p>想看的也行。我想听听你为什么记下它。</p>
    <div class="work-tickets">${options}</div><div class="visit-actions">
    ${chat.entries.length > 3 ? visitButton('moreWorks','换几部') : ''}${visitButton('startOver','换个起点')}${leaveVisit()}</div></section>`, 'narrow');
  focusVisit('.intro-chat h1');
}

function currentQuestion(chat) {
  if (!chat.step) return openingQuestion(chat);
  return chat.alternate ? localQuestion(chat,true) : chat.follow;
}

function previousWords(reply) {
  return `<div class="my-words"><small>我</small><blockquote class="previous-words">${[reply.choice,reply.text].filter(Boolean).map(esc).join('<br>')}</blockquote></div>`;
}

function chatScreen() {
  const chat = view.chat, {question,choices,hint} = currentQuestion(chat);
  const reply = chat.replies[chat.step] || {};
  const picking = view.replyMode === 'choices';
  const options = choices.map(choice => `<label class="reply-option"><input type="radio" name="choice" value="${esc(choice)}" ${reply.choice===choice?'checked':''}><span>${esc(choice)}</span></label>`).join('');
  const kept = picking ? reply.text : reply.choice;
  const context = chat.step ? previousWords(chat.replies[0]) :
    chat.direction ? `<p class="picked-route"><small>你刚选的那条线索</small>${esc(chat.direction)}</p>` : '';
  shell(`<section class="intro-chat">
    <div class="visit-foot">${visitButton('back',chat.step?'← 改改上一句':chat.route==='cards'?'← 换条线索':'← 换一部')}${leaveVisit()}</div>
    ${context}${byUlysses(chat.step?'再聊一句':'初次见面')}
    <h1 tabindex="-1">${esc(question)}</h1>
    <form class="chat-reply">
      ${kept ? `<div class="kept-reply"><span>${picking?'刚才写下':'刚才选了'}的这句也会留下<br>${esc(kept)}</span>${visitButton('remove','移除')}</div>` : ''}
      ${picking ? `<fieldset aria-label="选一句合心意的">${options}</fieldset>` :
        `<label class="own-words">我<textarea name="words" rows="3" maxlength="320" placeholder="${esc(hint||'我想说的是……')}">${esc(reply.text||'')}</textarea></label>`}
      <div class="visit-foot">${visitButton(picking?'words':'choices',picking?'我想自己说':'给我几个选项')}
      ${chat.step ? visitButton('rephrase',chat.alternate?'换回原来的问法':'换个问法') : ''}</div>
      <p class="shelf-status" role="status"></p>
      <div class="visit-actions"><button type="submit" class="visit-primary">${chat.step?'收下我的文艺卡 →':'接着聊 →'}</button>
        <button type="submit" class="chat-link" data-visit="finishEarly">${chat.step?'只用上一句写卡':'就说这些，收下卡片'}</button></div>
      <p class="visit-private">${chat.step?'收卡后，对话会留在你的私人书房。分享预览只展示卡面。':
        '发出后，AI 会根据你的回答接着聊或写卡。收卡后对话才会存进书房。'}</p>
    </form></section>`, 'narrow');
  toggleFinish(document.querySelector('.chat-reply'));
  focusVisit('.intro-chat h1');
}

function rememberReply(form, clearOther=false) {
  const chat = view.chat;
  const saved = chat.replies[chat.step] || {};
  const choice = form.elements.choice?.value ?? (clearOther?'':saved.choice||'');
  const text = form.elements.words?.value.trim() ?? (clearOther?'':saved.text||'');
  if (!chat.step && (choice !== saved.choice || text !== saved.text)) {
    chat.replies.splice(1);
    delete chat.follow;
    delete chat.otherAnswer;
    delete chat.alternate;
  }
  return chat.replies[chat.step] = {question:currentQuestion(chat).question, choice, text};
}

function askNext(chat, follow) {
  chat.follow = follow;
  chat.step = 1;
  chatScreen();
}

async function listen(chat) {
  const reply = chat.replies[0];
  if (chat.follow || !reply.text) return askNext(chat, chat.follow || localQuestion(chat));
  shell(`<section class="intro-chat listening">${previousWords(reply)}${byUlysses()}
    <p role="status" tabindex="-1">让我想一想……</p><div class="visit-actions">
    ${visitButton('local','不用等，接着聊')}${visitButton('back','改改上一句')}${leaveVisit()}</div></section>`,'narrow');
  focusVisit('.listening [role=status]');
  const waiting = document.querySelector('.listening');
  const controller = new AbortController();
  const cancel = () => controller.abort();
  waiting.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if (button && button.dataset.visit!=='leave') cancel();
  });
  const timeout = setTimeout(cancel,6500);
  let next;
  try {
    next = await postVisit('follow-up',{work:chat.work,status:chat.mark?.status,reply},controller.signal);
  } catch {
    // An unavailable model need not interrupt the conversation.
    next = localQuestion(chat);
  } finally {
    clearTimeout(timeout);
  }
  if (waiting.isConnected && view.chat===chat) askNext(chat,next);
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
    </span></button><p class="flip-hint" aria-live="polite">${sealed?'轻触卡片揭晓':'翻到背面，有一句话写给你'}</p>
    <div class="visit-actions card-actions" ${sealed?'hidden':''}>
      ${action(view.welcome21?'home':'study',view.welcome21?'开始漫游 →':'回到书房','visit-primary')}
      ${characterKey(card) ? visitButton('share','分享文艺卡') : ''}
      ${card.source==='douban' && !characterKey(card) && card.entries?.length ? visitButton('continueShelf','完成初访') : ''}</div>
    <div class="visit-afterword" ${sealed?'hidden':''}>${reviewVisit(card)}${history18()}</div></section>`,'narrow');
  window.scrollTo(0,0);
}

// Export only the public catalogue entry. The private letter and answers never enter the canvas.
async function printCard(key) {
  const [title, verse] = traits18[key], index = characterOrder.indexOf(key);
  const art = new Image();
  art.src = '/culture-characters.webp';
  await art.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1250;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f8ecd9';
  ctx.fillRect(0,0,900,1250);
  ctx.strokeStyle = '#aa915f';
  ctx.lineWidth = 3;
  ctx.strokeRect(24,24,852,1202);
  ctx.strokeRect(34,34,832,1182);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#776340';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('E X   L I B R I S   ·   E C H O E S',450,112);
  const w = art.naturalWidth/3, h = art.naturalHeight/3;
  ctx.drawImage(art,index%3*w+2,Math.floor(index/3)*h+2,w-4,h-4,130,165,640,640);
  const serif = getComputedStyle(document.documentElement).getPropertyValue('--visit-serif');
  ctx.fillStyle = '#26392f';
  ctx.font = '600 80px ' + serif;
  ctx.fillText(title,450,920,770);
  ctx.font = '46px ' + serif;
  const comma = verse.indexOf('，') + 1;
  const split = comma && verse.length-comma<=16 ? comma : Math.ceil(verse.length/2);
  ctx.fillText(verse.slice(0,split),450,1030,760);
  ctx.fillText(verse.slice(split),450,1104,760);
  // This fixed-size print must finish even when the browser defers idle canvas encoding.
  const base64 = canvas.toDataURL('image/png').split(',')[1];
  if (!base64) throw new Error('图片生成失败');
  const png = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  return new File([png],'Echoes.png',{type:'image/png'});
}

async function shareCard(key) {
  shell(`<section class="card-table"><h1 class="card-heading" tabindex="-1">分享文艺卡</h1>
    <p role="status">正在印制卡面……</p><div class="visit-actions card-actions"></div>
    ${visitButton('returnCard','回到我的文艺卡')}</section>`, 'narrow');
  focusVisit('.card-heading');
  const status = document.querySelector('.card-table [role=status]');
  const actions = document.querySelector('.card-actions');
  let file;
  try {
    file = await printCard(key);
  } catch {
    status.textContent = '卡面未能印好，请返回重试。';
    return;
  }
  if (!actions.isConnected) return;
  const image = new Image();
  image.className = 'static-print';
  image.alt = traits18[key].slice(0,2).join(' · ');
  image.src = URL.createObjectURL(file);
  status.before(image);
  status.textContent = '只分享正面，信和回答留在书房。';
  const save = document.createElement('a');
  save.href = image.src;
  save.download = file.name;
  save.textContent = '保存图片';
  save.className = 'visit-primary';
  actions.append(save);
  const payload = {files:[file]};
  if (!navigator.share || !navigator.canShare?.(payload)) return;
  const share = document.createElement('button');
  share.className = 'visit-primary';
  share.textContent = '分享图片';
  share.onclick = async () => {
    share.disabled = true;
    try {
      await navigator.share(payload);
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = '暂时无法分享，可以先保存图片。';
    } finally {
      share.disabled = false;
    }
  };
  save.className = 'chat-link';
  actions.prepend(share);
}

function flipCard(button) {
  const was = button.dataset.face, face = was==='front' ? 'back' : 'front';
  button.dataset.face = face;
  view.cardFace = face;
  const card=data.portrait, title=card.title || traits18[characterKey(card)]?.[0] || '我的文艺名片';
  const greeting=button.querySelector('.cat-letter>span').textContent;
  button.setAttribute('aria-label', face==='front' ? title+'，翻到背面' : '尤利西斯的问候。'+greeting+' 翻回正面');
  document.querySelector('.flip-hint').textContent=face==='front' ? '翻到背面，有一句话写给你' : '轻触卡片，回到正面';
  document.querySelector('.card-actions').hidden=false;
  document.querySelector('.visit-afterword').hidden=false;
  document.querySelector('.card-heading').textContent='我的文艺卡';
}

function reviewVisit(card) {
  const conversation = card.conversation;
  if (!conversation?.replies?.length) return '';
  const rows = conversation.replies.map(reply=>`<dt>${esc(reply.question)}</dt>
    ${reply.choice?`<dd><small>我选的</small>${esc(reply.choice)}</dd>`:''}
    ${reply.text?`<dd><small>我写的</small>${esc(reply.text)}</dd>`:''}`).join('');
  return `<details class="visit-record"><summary>回看我们聊的「${esc(conversation.work)}」</summary><dl>${rows}</dl></details>`;
}

function changePrompt() {
  const chat=view.chat;
  rememberReply(document.querySelector('.chat-reply'));
  const current = chat.replies.pop();
  if (chat.otherAnswer) chat.replies.push(chat.otherAnswer);
  chat.otherAnswer = current;
  chat.alternate = !chat.alternate;
  chatScreen();
}

function rememberSources() {
  const form = document.querySelector('.taste-form20');
  view.manualTitle=document.querySelector('.own-title input')?.value ?? view.manualTitle;
  if (!form) return;
  const q=survey18();
  q.tags20=selectedFilters20(form,'taste20');
  q.areas=selectedFilters20(form,'area');
}

document.addEventListener('click', event => {
  const work = event.target.closest('[data-work]');
  if (work && view.stage==='chooseWork') {
    const {entries,page}=view.chat, mark=entries[Number(work.dataset.work)];
    beginChat({route:'douban',entries,page,mark,work:mark.title});
    return;
  }
  const button=event.target.closest('[data-visit]');
  if (!button || button.disabled) return;
  const chat=view.chat, form=document.querySelector('.chat-reply');
  if (form?.getAttribute('aria-busy')==='true') return;
  switch (button.dataset.visit) {
    case 'mode':
      rememberSources(); delete view.replyMode; meet(); break;
    case 'choices':
    case 'words':
      if (form) rememberReply(form);
      view.replyMode = button.dataset.visit;
      meet();
      break;
    case 'remove': rememberReply(form,true); chatScreen(); break;
    case 'rephrase': changePrompt(); break;

    case 'local': askNext(chat,localQuestion(chat)); break;
    case 'moreWorks': chat.page=(chat.page+1)%Math.ceil(chat.entries.length/3); chooseWork(); break;
    case 'pickedMark': {
      const mark=data.initial.mark;
      beginChat({route:'douban',mark,work:mark.title});
      break;
    }
    case 'continueShelf': delete view.replyMode; beginShelf(data.portrait.entries); break;
    case 'flip': flipCard(button); break;
    case 'share': shareCard(characterKey(data.portrait)); break;
    case 'returnCard': {
      const image = document.querySelector('.static-print');
      if (image) URL.revokeObjectURL(image.src);
      view.cardFace='front'; showCultureCard(data.portrait); focusVisit('.culture-flip'); break;
    }
    case 'back':
      if (!form) {chatScreen(); break;}
      rememberReply(form);
      if (chat.step) {chat.step=0; chatScreen();}
      else if (chat.route==='douban' && chat.entries) {view.stage='chooseWork'; chooseWork();}
      else {view.stage='works'; meet();}
      break;
    case 'startOver':
      delete view.chat; view.stage='works'; meet(); break;
    case 'leave': go(view.welcome21?'home':'study'); break;
  }
});

async function postVisit(path, body, signal) {
  const response=await fetch('/api/onboarding/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
  const value=await response.json();
  if (!response.ok) throw new Error(typeof value.detail==='string'?value.detail:'这一步暂时没有完成，请再试一次。');
  return value;
}

function toggleFinish(form) {
  const chat=view.chat;
  if (!chat.step) return;
  const reply=chat.replies[1];
  const text=form.elements.words?.value.trim() ?? reply?.text;
  const choice=form.elements.choice?.value ?? reply?.choice;
  form.querySelector('[data-visit=finishEarly]').hidden=Boolean(text||choice);
}
document.addEventListener('input', event => {
  if (event.target.form?.matches('.chat-reply')) toggleFinish(event.target.form);
});

async function issueCard(chat, replies) {
  const card=await postVisit('finish',{route:chat.route, work:chat.work,
    marks:chat.mark?[{title:chat.mark.title,status:chat.mark.status}]:[],
    picks:chat.picks||[],tags:chat.tags||[],direction:chat.direction||'',note:chat.note||'',replies});
  if (view.chat!==chat) return;
  if (data.portrait && data.portrait.conversationKey!==card.conversationKey) (data.portraitHistory18??=[]).push(data.portrait);
  data.portrait=card; view.draft={...card}; view.stage='result'; view.cardFace='sealed';
  delete view.chat; delete view.survey18; delete view.manualTitle;
  meet();
  focusVisit('.culture-flip');
}

document.addEventListener('submit', async event => {
  const form=event.target;
  if (!form.matches('.own-title,.shelf-import,.chat-reply')) return;
  event.preventDefault();
  if (form.getAttribute('aria-busy')==='true') return;
  const status=form.querySelector('[role=status]');
  const chat=view.chat, early=event.submitter?.dataset.visit==='finishEarly';
  if (form.matches('.own-title')) {
    const title=form.querySelector('input').value.trim().replace(/^《(.*)》$/,'$1').trim();
    if (!title) {status.textContent='写个作品名，或者从下面的卡片里挑。'; return;}
    rememberSources();
    const starter=Object.keys(starterWorks).find(id=>starterWorks[id].title===title);
    beginChat({route:'manual',work:title,starter});
    return;
  }
  if (form.matches('.chat-reply')) {
    const answer=rememberReply(form);
    if (!answer.choice && !answer.text && !(chat.step && early)) {
      status.textContent=view.replyMode==='choices'?'挑一句合心意的回答，或点「我想自己说」。':'写下一点想法，或点「给我几个选项」。';
      form.querySelector('textarea,input').focus(); return;
    }
    if (!chat.step && !early) {listen(chat); return;}
  } else {
    if (!/^[A-Za-z0-9_-]+$/.test(form.elements.account.value.trim())) {
      status.textContent='只填个人主页 /people/ 后面的 ID 就好。'; return;
    }
    rememberSources();
  }
  const controls = [...(form.closest('.intro-chat')||form).querySelectorAll('button,input,textarea')];
  form.setAttribute('aria-busy','true');
  controls.forEach(control=>{control.disabled=true;});
  try {
    if (form.matches('.shelf-import')) {
      status.textContent='正在翻阅你的公开书影音…';
      const result=await postVisit('douban',{account:form.elements.account.value.trim()});
      if (form.isConnected) beginShelf(result.entries);
    } else {
      status.textContent='尤利西斯正在给你写卡片…';
      await issueCard(chat, early?chat.replies.slice(0,1):chat.replies);
    }
  } catch (error) {
    if (form.isConnected) status.textContent=error instanceof TypeError ? '没能连上书房。内容还在，可以再试一次。' : error.message;
  } finally {
    form.removeAttribute('aria-busy');
    controls.forEach(control=>{control.disabled=false;});
  }
});
