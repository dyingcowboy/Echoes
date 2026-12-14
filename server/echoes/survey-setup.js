// Submit just the two IDs and the one public mark the reader confirmed.
function setupScreen() {
  const draft = view.setup ??= {group:0, first:null, detail:null, mark:null};
  shell(pairScreen(pairGroups[draft.group], draft.first), 'narrow');
  focusVisit('.pair-screen h1');
}

function setupSummary(first, detail, saved) {
  return `<div class="setup-print">
    <div>${pairArt(first.id)}${pairArt(detail.id)}</div>
    <span>${esc(pairTitle(first))}　×　${esc(detail.name)}</span>
    <h1 tabindex="-1">${esc(saved?.portrait?.title || detail.title)}</h1>
    <p>${saved?.portrait ? '你选了「'+esc(saved.interest)+'」。' : esc(detail.line)}</p>
  </div>`;
}

function setupFields() {
  const {first,detail,mark} = view.setup;
  shell(`<section class="setup-page setup-review">
    <div class="pair-edition">文艺 MBTI　·　${detail?'给你的题词':'豆瓣书影音'}</div>
    ${detail ? setupSummary(first,detail) : '<h1 tabindex="-1">带哪部作品来认识回响？</h1>'}
    <div class="setup-fields">
      <form class="setup-import">
        <label for="setup-id">豆瓣 ID <small>选填</small></label>
        <div class="visit-field"><input id="setup-id" name="account" maxlength="64" autocomplete="off"
          autocapitalize="none" spellcheck="false" placeholder="个人主页里的 ID">
          <button type="submit">读取公开标记</button></div>
        <p>点读取后才会访问豆瓣。ID 只用于查询，你选中的一部作品会留在初始画像里。</p>
        <div class="shelf-status" role="status"></div>
        <div class="setup-shelf"></div>
      </form>
      <div class="setup-mark" ${mark?'':'hidden'}><span>${mark?esc(mark.status+' · '+mark.title):''}</span>
        <button type="button" data-setup="clear">移除</button></div>
      <div class="shelf-status setup-error" role="alert"></div>
    </div>
    <div class="setup-buttons">
      <button type="button" data-setup="save" class="visit-primary">${detail?'保存并查看文艺人格 →':'去选两张卡 →'}</button>
      ${detail?'<button type="button" data-setup="revise">← 改改选择</button>':''}
    </div></section>`, 'narrow');
  focusVisit('.setup-page h1');
}

function savedSetup() {
  const saved = data.initial;
  const first = pairGroups.flat().find(item=>item.id===saved.subject);
  const detail = first.options.find(item=>item.id===saved.detail);
  const mark = saved.mark;

  shell(`<section class="setup-page setup-saved">
    <div class="pair-edition">文艺 MBTI　·　初始画像</div>
    ${setupSummary(first,detail,saved)}
    <p class="setup-ask">${saved.portrait ? '下次，一起'+esc(saved.portrait.lead) : esc(detail.ask)}</p>
    ${mark?`<p class="setup-extras">豆瓣 · ${esc(mark.status)}《${esc(mark.title)}》</p>`:''}
    <p>这份初印象已存入书房。再聊几句，尤利西斯可以根据你的回答调整画像。</p>
    <div class="shelf-status setup-error" role="alert"></div>
    <div class="setup-buttons">
      <button type="button" data-setup="card" class="visit-primary">领取我的文艺人格卡 →</button>
      <button type="button" data-setup="more">想再聊几句</button>
      <button type="button" data-setup="enter">${view.welcome21?'开始漫游':'回到书房'}</button>
    </div></section>`, 'narrow');
  focusVisit('.setup-page h1');
}

async function submitSetup(button) {
  const page = button.closest('.setup-page');
  const error = page.querySelector('.setup-error');
  const draft = view.setup;
  const issue = button.dataset.setup === 'card';
  let body;
  if (!issue) {
    const account = page.querySelector('#setup-id');
    if (account.value.trim() && !account.form.dataset.checked) {
      error.textContent = '这个 ID 还没有读取。请先读取公开标记，或清空 ID 继续。';
      account.focus(); return;
    }
    if (!draft.detail) {setupScreen(); return;}
    body = {subject:draft.first.id,detail:draft.detail.id,mark:draft.mark};
  }
  const controls = page.querySelectorAll('button,input');
  controls.forEach(item=>item.disabled=true);
  error.textContent = issue ? '尤利西斯正在写卡片…' : '正在保存…';
  try {
    if (issue) {
      const saved = data.initial;
      const group = pairGroups.find(items=>items.some(item=>item.id===saved.subject));
      const first = group.find(item=>item.id===saved.subject);
      const chat = view.chat = {route:'cards',work:first.name,picks:[first.name]};
      await issueCard(chat, [
        {question:pairQuestion(group,null),choice:first.name,text:''},
        {question:first.question,choice:saved.focus,text:''}
      ]);
    } else {
      const result = await postVisit('setup',body);
      data.initial = result.initial;
      data.needsSetup = false;
      delete view.setup;
      view.stage = 'saved';
      meet();
    }
  } catch (e) {
    error.textContent = e instanceof TypeError ? '没能连上书房，刚才的选择还在。请再试一次。' : e.message;
  } finally {
    controls.forEach(item=>item.disabled=false);
  }
}

document.addEventListener('submit',async event=>{
  const form = event.target;
  if (!form.matches('.setup-import')) return;
  event.preventDefault();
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
      view.setup.mark = {title,status};
      setupFields();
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
    delete event.target.form.dataset.checked;
    event.target.closest('.setup-page').querySelector('.setup-error').textContent='';
    event.target.form.querySelector('.setup-shelf').replaceChildren();
    event.target.form.querySelector('[role=status]').textContent='';
  }
});

document.addEventListener('click',event=>{
  const button = event.target.closest('.pair-screen [data-pick], [data-setup]');
  if (!button || button.disabled) return;
  const draft = view.setup;
  if (button.hasAttribute('data-pick')) {
    const screen = button.closest('.pair-screen');
    screen.querySelectorAll('button').forEach(b=>b.disabled=true);
    button.classList.add('chosen');
    const choose = ()=>{
      if (!screen.isConnected) return;
      const i = Number(button.dataset.pick);
      if (!draft.first) {draft.first=pairGroups[draft.group][i]; setupScreen();}
      else {draft.detail=draft.first.options[i]; setupFields();}
    };
    if (window.matchMedia?.('(prefers-reduced-motion:no-preference)').matches) setTimeout(choose,220);
    else choose();
    return;
  }
  switch(button.dataset.setup) {
    case 'swap': draft.group=(draft.group+1)%pairGroups.length; setupScreen(); break;
    case 'back': draft.first=null; setupScreen(); break;
    case 'extras': setupFields(); break;
    case 'revise': draft.detail=null; setupScreen(); break;
    case 'clear': draft.mark=null; setupFields(); break;
    case 'save': case 'card': submitSetup(button); break;
    case 'more': view.stage='works'; delete view.replyMode; meet(); break;
    case 'enter': go(view.welcome21?'home':'study'); break;
  }
});
