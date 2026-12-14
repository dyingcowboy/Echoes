// The card, the previous answer and the summary share the same ink and artwork.
const pairStar = '<path d="M44 1Q45 15 59 16Q44 18 43 31Q42 19 28 18Q42 16 44 1M15 9Q15 15 22 16Q15 17 14 24Q13 17 7 16Q14 15 15 9M65 1Q66 6 71 7Q66 8 65 13Q64 8 59 7Q64 6 65 1"/><path d="M6 34Q18 24 37 23Q18 26 6 34M21 33Q26 28 36 26Q29 29 21 33"/>';
const pairSun = '<path d="M21 29C24 10 51 10 54 28ZM9 30Q31 29 66 30Q53 32 9 30M28 34Q39 32 57 34Q46 35 28 34"/><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M14 25l-7 -2M19 17l-9 -6M27 12l-3 -7M37 10l1 -9M47 12l4 -7M56 17l8 -6M60 25l8 -3"/>';
const pairMoon = '<path d="M36 1C8 4 21 47 49 27C29 30 25 11 36 1M50 1Q51 10 59 11Q51 12 50 21Q49 12 41 11Q49 10 50 1M12 18l1 5 5 1-5 1-1 5-1-5-5-1 5-1Z"/>';
const pairRibbon = '<path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" d="M4 24C19 -9 34 36 49 14C59 -2 28 -6 29 18S64 38 72 12M6 30l4 -5M65 26l5 -5"/>';
const pairLeaves = '<path d="M37 35Q39 17 12 12Q15 21 37 35M37 27Q43 9 30 1Q26 17 37 27M40 27Q41 10 57 6Q55 18 40 27M40 35Q55 19 68 21Q57 33 40 35M31 35Q19 24 8 27Q13 34 31 35"/>';
const pairPen = '<path d="M11 34Q22 26 29 25Q38 9 66 1L59 12L49 15L56 16Q47 26 26 28L14 36ZM26 26L56 9Q38 17 26 26" fill-rule="evenodd"/><path d="M36 34Q51 30 65 33L61 35Z"/>';
const pairPrints = {
  chungking:['teal',pairStar], wulin:['red',pairSun], paris:['blue',pairStar], diner:['gold',pairMoon],
  wong:['plum',pairMoon], wang:['lime',pairLeaves], murakami:['jade',pairRibbon], chang:['peach',pairPen],
  tape:['blue',pairRibbon], pineapple:['gold',pairLeaves], bowl:['peach',pairSun], abacus:['teal',pairStar],
  vinyl:['plum',pairRibbon], draft:['lime',pairPen], seats:['jade',pairMoon], ledger:['red',pairPen],
  interstellar:['blue',pairStar], mambo:['peach',pairRibbon], paterson:['jade',pairPen], mood:['gold',pairMoon],
  starry:['blue',pairStar], wave:['teal',pairRibbon], pearl:['gold',pairMoon], lilies:['jade',pairLeaves],
  kafka:['plum',pairPen], luxun:['red',pairLeaves], jazz:['gold',pairMoon], festival:['lime',pairSun],
  'hong-kong':['peach',pairStar], tokyo:['blue',pairMoon], inn:['red',pairSun],
  bench:['gold',pairSun], taxi:['blue',pairMoon], letter:['lime',pairPen]
};

// Only the mark explicitly selected by this reader influences the order.
function pairAffinity(subject, mark) {
  if (!mark) return 0;
  const normalize = name => name.toLowerCase().replace(/[\s《》「」·，。：、！!?.,:'’—-]/g,'');
  const title = normalize(mark.title);
  if (title && normalize(subject.name) === title) return 3;
  if (title && subject.near.some(name=>normalize(name)===title)) return 2;
  const medium = mark.status.includes('读') ? 'book' : mark.status.includes('看') ? 'movie' : 'music';
  return subject.medium===medium ? 1 : 0;
}

function pairDeck(mark) {
  const deck = pairGroups.slice();
  for (let i=deck.length-1; i>0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [deck[i],deck[j]] = [deck[j],deck[i]];
  }
  const rank = group => Math.max(...group.map(subject=>pairAffinity(subject,mark)));
  return mark ? deck.sort((a,b)=>rank(b)-rank(a)) : deck;
}

function encoreScenes(draft) {
  // Offer the same angle against a different one, in another scene.
  const score = subject => {
    const fresh = [subject,...subject.options].every(item=>item.id!==draft.detail.id && item.id!==draft.first.id);
    return 4*pairAffinity(subject,draft.mark) + 2*Number(subject.medium!==draft.first.medium) + Number(fresh);
  };
  return draft.deck.flat().filter(subject=>subject!==draft.first &&
    subject.options.some(option=>option.trait===draft.detail.trait)).sort((a,b)=>score(b)-score(a));
}

function pairQuestion(group, first) {
  if (first) return first.question;
  return group[0].opening || '今晚，想看哪一部？';
}

function pairTitle(item) {
  return item.film ? '《'+item.name+'》' : item.name;
}

function pairArt(id) {
  const poster = pairImages[id+'-sketch'] ? ' poster' : '';
  return `<span class="art pair-art${poster}" data-photo="${esc(id)}" data-ink="${pairPrints[id][0]}">
    <img src="${esc(pairImages[id])}" alt=""></span>`;
}

function pairCard(item, index) {
  const [ink, emblem] = pairPrints[item.id];
  const sketch = pairImages[item.id+'-sketch'];
  return `<button type="button" class="pick" data-pick="${index}" data-ink="${ink}">
    <img class="pair-pencil" src="${esc(pairImages.paper)}" alt="">
    <span class="pair-copy">
      ${sketch ? `<img class="pair-scene" src="${esc(sketch)}" alt="">` : ''}
      <svg class="pair-emblem" aria-hidden="true" viewBox="0 0 76 36">${emblem}</svg>
      <strong${item.name.length>6?' class="long-title"':''}>${esc(pairTitle(item))}</strong>
      <svg class="pair-stroke" aria-hidden="true" viewBox="0 0 120 13">
        <path d="M1 9C25 3 88 -1 119 5C94 5 48 7 39 10Q63 6 88 9L29 13L28 10L42 7L3 12Z"/>
      </svg>
      <span class="pair-cue">${esc(item.scene || item.interest)}</span>
    </span>${pairArt(item.id)}
  </button>`;
}

function pairScreen(draft) {
  const group = draft.deck[draft.group];
  const first = draft.bonus || draft.first;
  const choices = first ? first.options : group;
  const aiOpening = draft.aiOpening===group;
  const bonusLabel = draft.aiBonus===draft.bonus ? 'AI 加映' : '加映';
  const previous = first ? `<span class="pair-crumb">${pairArt(first.id)}${esc(pairTitle(first))}</span>` : '';
  const actions = draft.bonus
    ? '<button type="button" data-setup="cancelBonus">← 返回题词</button><button type="button" data-setup="swapBonus">↻ 换一幕</button>'
    : first
    ? '<button type="button" data-setup="back">← 上一题</button>'
    : `<button type="button" data-setup="swap">↻ 换一组</button>
       ${data.needsSetup ? '<button type="button" data-setup="extras">从豆瓣带来一部作品（选填）</button>' : ''}`;
  return `<section class="pair-visit pair-screen">
    <div class="pair-intro">
      <div class="pair-progress">${previous || '<span class="pair-edition">回响　文艺 MBTI</span>'}<span>${draft.bonus?bonusLabel:first?'02 / 02':'01 / 02'}</span></div>
      <h1 tabindex="-1">${esc(pairQuestion(group,first))}</h1>
      ${!first ? '<p class="pair-goal">凭直觉选两次，看看你的文艺人格。</p>' : ''}
      ${!first && draft.mark && (aiOpening || group.some(s=>pairAffinity(s,draft.mark))) ?
        '<p class="pair-source">'+(aiOpening?'AI 选题 · ':'')+'从你选的《'+esc(draft.mark.title)+'》出发</p>' : ''}
      ${draft.bonus ? '<p class="pair-goal">刚才你选了「'+esc(draft.detail.interest)+'」。换到这里呢？</p>' : ''}
    </div>
    <div class="pair-choices${choices[0].film ? ' pair-films' : ''}">${choices.map(pairCard).join('')}</div>
    <div class="pair-actions">${actions}</div>
  </section>`;
}
