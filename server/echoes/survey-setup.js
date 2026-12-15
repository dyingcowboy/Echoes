// The server resolves all labels from the IDs. No unselected shelf entries leave this screen.
function setupScreen() {
  const draft = view.setup ??= {deck:pairDeck(), group:0, first:null, detail:null, mark:null};
  shell(pairScreen(draft), 'narrow');
  focusVisit('.pair-screen h1');
}

function setupSummary(first, detail, saved) {
  return `<div class="setup-print">
    <div>${pairArt(first.id)}${pairArt(detail.id)}</div>
    <span>${esc(pairTitle(first))}　×　${esc(detail.name)}</span>
    <h1 tabindex="-1">${data.needsSetup?'我们怎么聊？':esc(saved?.portrait?.title || detail.title)}</h1>
    ${data.needsSetup?'':`<p>${saved?.portrait ? '你选了「'+esc(saved.interest)+'」。' : esc(detail.line)}</p>`}
  </div>`;
}

// Only explicit taps ask the model. Cancel a pending pick before changing the
// draft, even if the remote response can no longer be interrupted.
let cancelPairPick;

function chooseSetupQuestion(button) {
  const draft = view.setup;
  const choice = draft.detail ? {subject:draft.first.id,detail:draft.detail.id} : null;
  const body = {choice,mark:draft.mark};
  const key = JSON.stringify(body);
  const picks = draft.suggestions ??= new Map();

  function show(subject) {
    if (choice) {
      const scenes = encoreScenes(draft);
      draft.aiBonus = scenes.find(item=>item.id===subject);
      draft.bonus = draft.aiBonus || scenes[0];
    } else {
      draft.aiOpening = draft.deck.find(group=>group[0].id===subject);
      if (draft.aiOpening) draft.deck = [draft.aiOpening,...draft.deck.filter(g=>g!==draft.aiOpening)];
      draft.group = 0;
    }
    setupScreen();
  }

  if (picks.has(key)) return show(picks.get(key));
  picks.set(key,null);
  const wait = document.createElement('div');
  wait.className = 'pair-wait';
  wait.innerHTML = '<span role="status">尤利西斯在挑题…</span><button type="button">直接看题 →</button>';
  button.replaceWith(wait);
  const controller = new AbortController();
  const timer = setTimeout(()=>finish(null),3000);
  function cancel() {
    clearTimeout(timer);
    controller.abort();
    wait.replaceWith(button);
    cancelPairPick = null;
  }
  function finish(subject) {
    if (cancelPairPick!==cancel) return;
    const current = wait.isConnected && view.setup===draft;
    cancel();
    if (!current) return;
    picks.set(key,subject);
    show(subject);
  }
  cancelPairPick = cancel;
  const instant = wait.querySelector('button');
  instant.onclick = ()=>finish(null);
  instant.focus({preventScroll:true});
  postVisit('select',body,controller.signal).then(result=>finish(result?.subject),()=>finish(null));
}

function changeSetupMark(mark) {
  cancelPairPick?.();
  const draft = view.setup;
  const group = draft.deck[draft.group];
  draft.mark = mark;
  draft.aiOpening = draft.aiBonus = null;
  draft.deck = pairDeck(mark);
  draft.group = draft.first ? draft.deck.indexOf(group) : 0;
  setupFields();
}

function encorePanel({encore}) {
  if (!encore) return `<button type="button" class="encore-entry" data-setup="bonus">
    AI 加映一题
  </button>`;
  return `<div class="encore-pick">
    ${pairArt(encore.detail.id)}
    <span>加映 · ${esc(pairTitle(encore.first))}<br><b>${esc(encore.detail.interest)}</b></span>
    <button type="button" data-setup="bonus">改选</button>
    <button type="button" data-setup="dropBonus">移除</button>
  </div>`;
}

function setupFields() {
  const {first,detail,mark} = view.setup;
  shell(`<section class="setup-page setup-review">
    <div class="pair-edition">${detail?'尤利西斯 · 初次见面':'豆瓣书影音'}</div>
    ${detail ? setupSummary(first,detail) : '<h1 tabindex="-1">带哪部作品来认识回响？</h1>'}
    <div class="shelf-status setup-error" role="alert"></div>
    ${detail ? `<div class="setup-buttons">
      <div class="interview-modes">
        <button type="button" data-setup="choices">挑几个答案 <span>→</span></button>
        <button type="button" data-setup="words">多聊两句 <span>→</span></button>
      </div>
      <button type="button" data-setup="topics">${mark?'聊聊《'+esc(mark.title)+'》或其他作品':'换部作品聊'}</button>
      <button type="button" data-setup="revise">改改选择</button>
      <button type="button" data-setup="save">${data.guest?'先去漫游':'只保存画像'}</button>
    </div>
    ${encorePanel(view.setup)}` : ''}
    <div class="setup-fields">
      ${detail?'<details><summary>从豆瓣带来一部作品</summary>':''}
      <form class="setup-import">
        <label for="setup-id">豆瓣 ID <small>选填</small></label>
        <div class="visit-field"><input id="setup-id" name="account" maxlength="64" autocomplete="off"
          autocapitalize="none" spellcheck="false" placeholder="个人主页里的 ID">
          <button type="submit">读取公开标记</button></div>
        <p>只保存你选中的一部作品，ID 仅用于查询。</p>
        <div class="shelf-status" role="status"></div>
        <div class="setup-shelf"></div>
      </form>
      ${detail?'</details>':''}
      <div class="setup-mark" ${mark?'':'hidden'}><span>${mark?esc(mark.status+' · '+mark.title):''}</span>
        <button type="button" data-setup="clear">移除</button></div>
    </div>
    ${detail ? '' : `<div class="setup-buttons">
      ${mark ? '<button type="button" data-setup="aiStart" class="visit-primary">让 AI 根据这部作品挑题 →</button>' : ''}
      <button type="button" data-setup="save" class="${mark?'':'visit-primary'}">${mark?'直接开始':'去选两张卡 →'}</button>
    </div>`}</section>`, 'narrow');
  focusVisit('.setup-page h1');
}

// A returning reader can try another pair without replacing the original setup.
function currentPair() {
  if (view.setup?.detail) return view.setup;
  const saved = data.initial;
  const group = pairGroups.find(items=>items.some(item=>item.id===saved.subject));
  const first = group.find(item=>item.id===saved.subject);
  return {first, detail:first.options.find(item=>item.id===saved.detail), saved};
}

function savedSetup() {
  const {first, detail, saved} = currentPair();
  const {mark,encore} = saved || {};

  shell(`<section class="setup-page setup-saved">
    <div class="pair-edition">${saved?'初始画像':'这一次的选择'}</div>
    ${setupSummary(first,detail,saved)}
    <p class="setup-ask">${saved?.portrait ? '下次，一起'+esc(saved.portrait.lead) : esc(detail.ask)}</p>
    ${encore ? `<div class="encore-note">
      ${pairArt(encore.detail)}
      <div><b>${encore.trait===saved.portrait.trait?'两次选择，彼此呼应':'另一面 · '+esc(encore.title)}</b>
        <p>在「${esc(encore.name)}」里，你选了「${esc(encore.interest)}」。</p>
      </div></div>` : ''}
    ${mark?`<p class="setup-extras">豆瓣 · ${esc(mark.status)}《${esc(mark.title)}》</p>`:''}
    ${saved?'':'<button type="button" data-setup="revise">← 改改选择</button>'}
    <div class="shelf-status setup-error" role="alert"></div>
    <div class="setup-buttons">
      <button type="button" data-setup="card" class="visit-primary">领取我的文艺人格卡 →</button>
      <button type="button" data-setup="more">想再聊几句</button>
      <button type="button" data-setup="enter">${view.welcome21?'开始漫游':'回到书房'}</button>
    </div>
    ${artCredits()}
  </section>`, 'narrow');
  focusVisit('.setup-page h1');
}

function unreadSetupId(page) {
  const account = page.querySelector('#setup-id');
  if (!account.value.trim() || account.form.dataset.checked) return false;
  page.querySelector('.setup-error').textContent = '这个 ID 还没有读取。请先读取公开标记，或清空 ID 继续。';
  const panel = account.closest('details');
  if (panel) panel.open = true;
  account.focus();
  return true;
}

// Do not mark the interview complete while the reader is still answering.
async function savePair() {
  if (!data.needsSetup) return;
  const draft = view.setup;
  const body = {subject:draft.first.id,detail:draft.detail.id,mark:draft.mark};
  if (draft.encore) body.encore = {subject:draft.encore.first.id,detail:draft.encore.detail.id};
  const result = await postVisit('setup',body);
  data.initial = result.initial;
  data.needsSetup = false;
  delete view.setup;
}

async function submitSetup(button) {
  const page = button.closest('.setup-page');
  const error = page.querySelector('.setup-error');
  const action = button.dataset.setup;
  if (action !== 'card') {
    if (unreadSetupId(page)) return;
    if (!view.setup.detail) {setupScreen(); return;}
    if (action==='topics') {
      view.stage='topics'; view.replyMode='choices'; meet(); return;
    }
    if (action==='choices' || action==='words') {
      view.replyMode=action;
      return chatAboutPair();
    }
  }
  const controls = page.querySelectorAll('button,input');
  controls.forEach(item=>item.disabled=true);
  error.textContent = '';
  const label = button.textContent;
  try {
    if (action==='save') {
      button.textContent = '正在保存…';
      await savePair();
      view.stage = 'saved';
      return data.guest ? go('home') : meet();
    }
    button.textContent = '尤利西斯正在写卡片…';
    const {first,detail} = currentPair();
    const group = pairGroups.find(items=>items.includes(first));
    const chat = view.chat = {route:'cards',work:first.name,picks:[first.name]};
    await issueCard(chat, [
      {question:pairQuestion(group,null),choice:first.name,text:''},
      {question:first.question,choice:detail.name,text:''}
    ]);
  } catch (e) {
    error.textContent = e instanceof TypeError ? '没能连上书房，请再试一次。' : e.message;
  } finally {
    button.textContent = label;
    controls.forEach(item=>item.disabled=false);
  }
}

document.addEventListener('submit',async event=>{
  const form = event.target;
  if (!form.matches('.setup-import')) return;
  event.preventDefault();
  cancelPairPick?.();
  const input = form.elements.account, account = input.value.trim();
  const status = form.querySelector('[role=status]');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(account)) {
    status.textContent = '请填写豆瓣个人主页 /people/ 后面的 ID。'; input.focus(); return;
  }
  const read = form.querySelector('button');
  if (read.disabled) return;
  read.disabled = true;
  delete form.dataset.checked;
  form.closest('.setup-page').querySelector('.setup-error').textContent='';
  form.querySelector('.setup-shelf').replaceChildren();
  status.textContent = '正在读取公开书影音…';
  try {
    const result = await postVisit('douban',{account});
    if (!form.isConnected || input.value.trim()!==account) return;
    status.textContent = '选一部想留下的作品，或直接继续。';
    form.querySelector('.setup-shelf').innerHTML = result.entries.map((item,i)=>
      `<button type="button" data-mark="${i}">${esc(item.status)} · ${esc(item.title)}</button>`).join('');
    form.querySelector('.setup-shelf').onclick = event=>{
      const option = event.target.closest('[data-mark]');
      if (!option) return;
      const {title,status} = result.entries[Number(option.dataset.mark)];
      changeSetupMark({title,status});
    };
  } catch (e) {
    if (input.value.trim()===account) status.textContent = e instanceof TypeError ?
      '暂时读不到公开标记。可以重试，或直接继续。' : e.message;
  } finally {
    if (input.value.trim()===account) form.dataset.checked='true';
    read.disabled = false;
  }
});

document.addEventListener('input',event=>{
  if (event.target.id==='setup-id') {
    cancelPairPick?.();
    delete event.target.form.dataset.checked;
    event.target.closest('.setup-page').querySelector('.setup-error').textContent='';
    event.target.form.querySelector('.setup-shelf').replaceChildren();
    event.target.form.querySelector('[role=status]').textContent='';
  }
});

document.addEventListener('click',event=>{
  const button = event.target.closest('.pair-screen [data-pick], [data-setup]');
  if (!button || button.disabled) return;
  cancelPairPick?.();
  const draft = view.setup;
  if (button.hasAttribute('data-pick')) {
    const screen = button.closest('.pair-screen');
    screen.querySelectorAll('button').forEach(b=>b.disabled=true);
    button.classList.add('chosen');
    const choose = ()=>{
      if (!screen.isConnected) return;
      const i = Number(button.dataset.pick);
      if (draft.bonus) {
        draft.encore = {first:draft.bonus,detail:draft.bonus.options[i]};
        draft.bonus = null;
        setupFields();
      } else if (!draft.first) {
        draft.first = draft.deck[draft.group][i];
        setupScreen();
      } else {
        draft.detail = draft.first.options[i];
        if (data.needsSetup) setupFields();
        else savedSetup();
      }
    };
    if (window.matchMedia?.('(prefers-reduced-motion:no-preference)').matches) setTimeout(choose,220);
    else choose();
    return;
  }
  switch(button.dataset.setup) {
    case 'start': setupScreen(); break;
    case 'swap': draft.group=(draft.group+1)%draft.deck.length; setupScreen(); break;
    case 'aiStart': case 'bonus':
      if (unreadSetupId(button.closest('.setup-page'))) return;
      if (!draft.encore) {chooseSetupQuestion(button); break;}
      draft.bonus = draft.encore.first;
      setupScreen(); break;
    case 'swapBonus': {
      const scenes = encoreScenes(draft);
      draft.bonus = scenes[(scenes.indexOf(draft.bonus)+1)%scenes.length];
      setupScreen(); break;
    }
    case 'cancelBonus': draft.bonus=null; setupFields(); break;
    case 'dropBonus':
      if (unreadSetupId(button.closest('.setup-page'))) return;
      draft.encore=null; setupFields(); break;
    case 'back': draft.first=null; setupScreen(); break;
    case 'extras': setupFields(); break;
    case 'revise':
      if (data.needsSetup && unreadSetupId(button.closest('.setup-page'))) return;
      draft.encore=null; draft.detail=null; setupScreen(); break;
    case 'clear': changeSetupMark(null); break;
    case 'topics': case 'choices': case 'words': case 'save': case 'card': submitSetup(button); break;
    case 'more': view.stage='topics'; view.replyMode='choices'; meet(); break;
    case 'enter': go(view.welcome21?'home':'study'); break;
  }
});
