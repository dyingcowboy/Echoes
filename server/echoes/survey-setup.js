// The server resolves the chosen IDs and writes the card in one transaction.
function setupScreen() {
  const draft = view.setup ??= {deck:[], openings:[], first:null, detail:null, trail:[], rounds:[]};
  if (!draft.group) dealOpening(draft);
  shell(pairScreen(draft), 'narrow');
  // Fetch the shared print while the reader chooses, without delaying the first pair.
  if (draft.openings.length && !document.querySelector('link[href="/culture-characters.webp"]')) {
    const print = document.createElement('link');
    print.rel='preload'; print.as='image'; print.fetchPriority='low';
    print.href='/culture-characters.webp';
    document.head.append(print);
  }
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

async function sealTrail() {
  const draft = view.setup;
  if (!draft || draft.saving || draft.trail.length!==6) return;
  draft.saving = true;
  const page = document.querySelector('.pair-screen');
  page.querySelectorAll('button').forEach(b=>b.disabled=true);
  const actions = page.querySelector('.pair-actions');
  actions.innerHTML = '<span role="status">尤利西斯正在封信…</span>';
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),10000);
  try {
    const [first,...additional] = [...draft.openings,draft].map(({first,detail})=>
      ({subject:first.id,detail:detail.id}));
    const result = await postVisit(data.replay ? 'setup?replay=true' : 'setup',{
      ...first, additional,
      trail:draft.trail.map(({work,trait})=>({work,trait}))
    },controller.signal);
    if (!result.card) throw new Error('没有收到卡片，请再试一次。');
    data.initial = result.initial;
    data.portrait = result.card;
    data.needsSetup = false;
    delete view.setup;
    view.stage = 'result';
    view.cardFace = 'sealed';
    meet();
    focusVisit('.culture-flip');
  } catch (e) {
    const reason = e instanceof TypeError || controller.signal.aborted
      ? '暂时连不上书房，选择还在。' : e.message;
    actions.innerHTML = `<span role="alert">${esc(reason)}</span>
      <button type="button" data-setup="save">重新封信 →</button>`;
  } finally {
    clearTimeout(timer);
    draft.saving = false;
  }
}

// Older readers may already have a saved pair without a card.
async function claimPair(button) {
  const page = button.closest('.setup-page');
  const error = page.querySelector('.setup-error');
  const controls = page.querySelectorAll('button');
  controls.forEach(item=>item.disabled=true);
  error.textContent = '';
  const label = button.textContent;
  try {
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

function chooseCard(draft, i) {
  if (!draft.first) draft.first = draft.group[i];
  else if (!draft.detail) {
    draft.detail = draft.first.options[i];
    if (!data.needsSetup) return savedSetup();
    if (draft.openings.length<2) {
      const {group,first,detail} = draft;
      draft.openings.push({group,first,detail});
      draft.first = draft.detail = null;
      dealOpening(draft);
    }
  } else {
    const n = draft.trail.length;
    draft.trail.push(draft.rounds[n][i]);
    if (draft.trail.length===6) return sealTrail();
  }
  setupScreen();
}

document.addEventListener('click',event=>{
  const button = event.target.closest('.pair-screen [data-pick], [data-setup]');
  if (!button || button.disabled) return;
  const draft = view.setup;
  if (button.hasAttribute('data-pick')) {
    const screen = button.closest('.pair-screen');
    screen.querySelectorAll('button').forEach(b=>b.disabled=true);
    button.classList.add('chosen');
    const choose = ()=>{if (screen.isConnected) chooseCard(draft,Number(button.dataset.pick));};
    if (window.matchMedia?.('(prefers-reduced-motion:no-preference)').matches) setTimeout(choose,190);
    else choose();
    return;
  }
  switch(button.dataset.setup) {
    case 'start': setupScreen(); break;
    case 'swap': {
      const n = draft.trail.length;
      if (draft.detail) draft.rounds[n] = nextPair(draft,draft.rounds[n]);
      else dealOpening(draft);
      setupScreen(); break;
    }
    case 'back':
    case 'revise':
      if (draft.trail.length) draft.trail.pop();
      else if (draft.detail) draft.detail = null;
      else if (draft.first) draft.first = null;
      else if (draft.openings.length) {
        draft.deck.unshift(draft.group);
        const previous = draft.openings.pop();
        draft.group = previous.group;
        draft.first = previous.first;
      }
      // Keep the exact pair the reader is returning to. Discard only later branches.
      draft.rounds.length = draft.detail ? draft.trail.length+1 : 0;
      setupScreen(); break;
    case 'save': sealTrail(); break;
    case 'card': claimPair(button); break;
    case 'more': view.stage='topics'; view.replyMode='choices'; meet(); break;
    case 'enter': go(view.welcome21?'home':'study'); break;
  }
});
