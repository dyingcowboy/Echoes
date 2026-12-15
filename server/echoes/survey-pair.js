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

function shuffled(values) {
  const deck = values.slice();
  for (let i=deck.length-1; i>0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [deck[i],deck[j]] = [deck[j],deck[i]];
  }
  return deck;
}

function trailInks() {
  const cool = shuffled(['teal','blue','plum','jade'])[0];
  const warm = shuffled(['gold','peach','lime','red'])[0];
  return shuffled([cool,warm]);
}

const focusPrints = {people:pairLeaves,echo:pairMoon,story:pairPen,form:pairRibbon,era:pairSun,
  world:pairStar,roots:pairLeaves,live:pairSun,ethics:pairPen};

function openingDeck() {
  const media = {movie:'影视',book:'文学',music:'音乐',art:'绘画',place:'城市',event:'现场'};
  const cards = new Map();
  for (const scene of pairGroups.flat()) {
    cards.set(scene.name,{...scene,medium:media[scene.medium],image:pairImages[scene.id],interest:scene.scene});
  }
  // One chance per title. Prefer the full set of angles for shared titles.
  for (const [work,{title:name,medium,image,caption}] of Object.entries(starterWorks)) {
    const inks = trailInks();
    const options = shuffled(Object.entries(choices18[work])).slice(0,2).map(([trait,interest])=>
      ({id:trait,trait,interest,name:trailFocus[trait],ink:inks.pop(),image}));
    cards.set(name,{id:'work:'+work,work,name,medium,image,interest:caption,options,
      question:'哪一点让你更想靠近？'});
  }
  const deck = shuffled([...cards.values()]);
  // Pair the odd last card only after every title has had a turn.
  if (deck.length%2) deck.push(deck[0]);
  const pairs = [];
  for (let i=0; i<deck.length; i+=2) {
    const inks = trailInks();
    pairs.push(deck.slice(i,i+2).map(card=>({...card,ink:inks.pop()})));
  }
  return pairs;
}

function dealOpening(draft) {
  // A reshuffle (or the odd last card) must not bring back a pair on this path.
  const used = new Set([...draft.openings.flatMap(o=>o.group),...(draft.group || [])].map(c=>c.name));
  do {
    if (!draft.deck.length) draft.deck = data.needsSetup ? openingDeck() : shuffled(pairGroups);
    draft.group = draft.deck.shift();
  } while (draft.group.some(c=>used.has(c.name)));
}

const trailPrompts = {
  people:'再走近一个人，你想听谁说话？', echo:'余音还在，你想跟去哪儿？',
  story:'顺着这条线，还想往哪儿走？', form:'再拆开一幕，你想看哪处巧思？',
  era:'再翻过一页，想去哪个年代？', world:'再推开一扇门，你想去哪边？',
  roots:'往前追一追，你对哪件事好奇？', live:'换一个现场，想坐在哪边？',
  ethics:'换个位置，你想听听哪一边？'
};

function leadingAngles(votes) {
  return [...new Set([...votes].reverse())].sort((a,b)=>
    votes.filter(v=>v===b).length-votes.filter(v=>v===a).length);
}

function leadingOpening(openings) {
  const lead = leadingAngles(openings.map(o=>o.detail.trait))[0];
  return [...openings].reverse().find(o=>o.detail.trait===lead);
}

function nextPair(draft, replacing=[]) {
  const n = draft.trail.length;
  const openings = [...draft.openings,draft];
  const votes = [...openings.map(o=>o.detail),...draft.trail].map(c=>c.trait);
  const leaders = leadingAngles(votes);
  const previous = draft.trail.at(-1) || leadingOpening(openings).first;
  const last = votes.at(-1);
  const routes = routes18[previous.work || previous.id] || [];
  const past = draft.rounds.slice(0,n).flat();
  const used = new Set([...openings.flatMap(o=>o.group),...past,...replacing].map(c=>c.name));
  const seen = new Set([...votes,...past.map(c=>c.trait)]);
  const fresh = shuffled(characterOrder.filter(key=>!seen.has(key)));
  // Revisit a choice in another medium, then offer two untried angles.
  // In the closing rounds compare the two strongest interests in new works.
  let angles;
  if (replacing.length) angles = replacing.map(c=>c.trait);
  else if (n>=4) angles = leaders.slice(0,2);
  else {
    const linked = fresh.find(key=>routes.some(([,angle])=>angle===key));
    if (linked) fresh.unshift(...fresh.splice(fresh.indexOf(linked),1));
    angles = n%2 ? fresh.slice(0,2) : [n===0 ? leaders[0] : last,fresh[0]];
  }
  const recent = new Set([...openings.map(o=>o.first),...draft.trail].map(c=>c.medium));
  const previousMedium = previous.medium;
  const pair = [];
  const inks = trailInks();
  for (const trait of shuffled(angles)) {
    const candidates = shuffled(Object.keys(choices18).filter(id=>
      choices18[id][trait] && !used.has(starterWorks[id].title)));
    const score = id=>{
      const medium = starterWorks[id].medium;
      return 16*Number(medium!==pair[0]?.medium) + 8*Number(medium!==previousMedium) +
        4*Number(routes.some(([target,angle])=>target===id && angle===trait)) +
        2*Number(!recent.has(medium)) + Number(routes.some(([target])=>target===id));
    };
    const work = candidates.sort((a,b)=>score(b)-score(a))[0];
    const {title:name,medium,image} = starterWorks[work];
    used.add(name);
    pair.push({work,trait,name,medium,image,interest:choices18[work][trait],ink:inks.pop()});
  }
  return pair;
}

function pairQuestion(group, first, round=0) {
  if (first?.work) return [first.question,'这一次，什么让你停下来？','你想把哪一点带走？'][round];
  if (first) return first.question;
  if (data.needsSetup) return ['哪张卡让你多看了一眼？','再选一张，想去哪里？','还有哪张卡让你好奇？'][round];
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
  const [ink, emblem] = item.image ? [item.ink,focusPrints[item.trait]] : pairPrints[item.id];
  const sketch = pairImages[item.id+'-sketch'];
  return `<button type="button" class="pick${item.image?' focus-pick':''}" data-pick="${index}" data-ink="${ink}" data-detail="${esc(item.id)}">
    <img class="pair-pencil" src="${esc(pairImages.paper)}" alt="">
    <span class="pair-copy">
      ${sketch ? `<img class="pair-scene" src="${esc(sketch)}" alt="">` : ''}
      <svg class="pair-emblem" aria-hidden="true" viewBox="0 0 76 36">${emblem}</svg>
      <strong${item.name.length>6?' class="long-title"':''}>${esc(pairTitle(item))}</strong>
      <svg class="pair-stroke" aria-hidden="true" viewBox="0 0 120 13">
        <path d="M1 9C25 3 88 -1 119 5C94 5 48 7 39 10Q63 6 88 9L29 13L28 10L42 7L3 12Z"/>
      </svg>
      <span class="pair-cue">${esc(item.scene || item.interest)}</span>
    </span>${item.image?'':pairArt(item.id)}
  </button>`;
}

function trailCard(item,index) {
  const {work,trait,ink,name,medium,image,interest} = item;
  return `<button type="button" class="pick trail-pick" data-pick="${index}" data-work-id="${esc(item.id || work)}" data-trait="${trait || ''}" data-ink="${ink}">
    <img class="pair-pencil" src="${esc(pairImages.paper)}" alt="">
    <span class="pair-copy">
      <small>${esc(medium)}</small>
      <strong class="${name.length>9?'long-title':''}">${esc(name)}</strong>
      <svg class="pair-stroke" aria-hidden="true" viewBox="0 0 120 13">
        <path d="M1 9C25 3 88 -1 119 5C94 5 48 7 39 10Q63 6 88 9L29 13L28 10L42 7L3 12Z"/>
      </svg>
      <span class="pair-cue">${esc(interest)}</span>
    </span><span class="pair-art"><img src="${esc(image)}" alt=""></span>
  </button>`;
}

function cardNumber(n) {
  return String(n).padStart(2,'0');
}

function pairScreen(draft) {
  const {group,first,detail,openings,trail,rounds} = draft;
  const step = openings.length*2 + (detail ? 3 + trail.length : first ? 2 : 1);
  const total = data.needsSetup ? 12 : 2;
  const last = trail.at(-1) || (detail && leadingOpening([...openings,draft]).detail)
    || first || openings.at(-1)?.detail;
  const crumb = last ? `<span class="pair-crumb">${last.image ?
    `<span class="pair-art"><img src="${esc(last.image)}" alt=""></span>` : pairArt(last.id)}
    <span>${esc(pairTitle(last))}</span></span>` : '<span class="pair-edition">文艺人格卡</span>';
  const prompts = detail && [trailPrompts[last.trait],'换个方向，哪一张留住了你？',
    trailPrompts[last.trait],'要是今晚多一小时呢？','想从哪一幕接着走？','最后一张，想把什么带走？'];
  const question = detail ? prompts[trail.length] : pairQuestion(group,first,openings.length);
  const choices = detail ? (rounds[trail.length] ??= nextPair(draft)) : first ? first.options : group;
  const showWorks = detail || (!first && data.needsSetup);
  return `<section class="pair-visit pair-screen${showWorks || first?.work?' trail-screen':''}" data-step="${step}">
    <div class="pair-intro">
      <div class="pair-progress">${crumb}<span>${cardNumber(step)} / ${cardNumber(total)}</span></div>
      <div class="trail-ruler" aria-hidden="true">${Array.from({length:total},(_,i)=>
        `<i class="${i<step?'printed':''}"></i>`).join('')}</div>
      <h1 tabindex="-1">${esc(question)}</h1>
    </div>
    <div class="pair-choices${!showWorks && choices[0].film ? ' pair-films' : ''}">${choices.map(showWorks?trailCard:pairCard).join('')}</div>
    <div class="pair-actions">
      ${step>1?'<button type="button" data-setup="back">← 上一题</button>':'<span></span>'}
      ${!first || detail?'<button type="button" data-setup="swap">↻ 换一组</button>':''}
    </div>
  </section>`;
}
