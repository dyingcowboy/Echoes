const $ = selector => document.querySelector(selector);
const rack = $('#rack'), spread = $('#spread'), dialog = $('dialog');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const compact = matchMedia('(max-width: 760px)');
const sets = {magazine: magazines, thought: thoughts};
// 两次漫游的刊号固定，架上位置会随着收藏变化。进度和摘录始终按刊号查。
const newIssues = [
  {no:5, note:'从《帕特森》里的公交车出发，听一段后座的谈话，再看看早餐桌上的一盒火柴。'},
  {no:7, note:'跟一只猫走过窗台、桌角和门缝。试着用阳光的路线，重新画一张家的地图。'},
];
const numbers = {magazine: 3, thought: 0, roam: newIssues[0].no-1};
const format = n => String(n).padStart(2,'0');
const storageKey = 'echoes-shelf-demo-v1';
let prefs = {marks:[], last:{}, saved:[]};
let section = 'magazine', view = 'shelf', page = 0, noticeTimer;
const index = () => numbers[section];
const isNote = () => section === 'thought';
const roaming = () => section === 'roam';
const selected = () => (isNote() ? thoughts : magazines)[index()];
const key = () => (isNote() ? 'thought/' : 'magazine/') + (index()+1);
const onShelf = i => !newIssues.some(item => item.no === i+1) || prefs.saved.includes(i+1);
const currentBook = () => $(roaming() ? '#new-cover .current' : '#rack .current');
const marked = n => prefs.marks.includes(key() + '/' + n);

function notice(message) {
  clearTimeout(noticeTimer);
  $('#notice').textContent = message;
  noticeTimer = setTimeout(() => $('#notice').textContent = '', 2800);
}
function loadPrefs() {
  const data = JSON.parse(localStorage.getItem(storageKey));
  if (Array.isArray(data?.marks) && data.last && typeof data.last === 'object') {
    return {marks:data.marks, last:data.last, saved:Array.isArray(data.saved) ? data.saved : []};
  }
}
let unreadStorage = false;
try { prefs = loadPrefs() ?? prefs; }
catch {
  unreadStorage = true;
  notice('本地存储不可用，进度仅在本次打开时保留。');
}
function save(next = prefs) {
  const savingIssue = next !== prefs;
  try {
    // 初次读取被拒绝时，在恢复写入前保留此前已存的样刊、进度与摘录。
    if (unreadStorage) {
      const previous = loadPrefs();
      if (previous) next = {
        marks:[...new Set([...previous.marks,...next.marks])],
        last:{...previous.last,...next.last},
        saved:[...new Set([...previous.saved,...next.saved])],
      };
    }
    localStorage.setItem(storageKey, JSON.stringify(next));
    unreadStorage = false;
    prefs = next;
    return true;
  } catch {
    notice(savingIssue ? '未保存到书架，请检查本地存储后重试。' : '未能写入本机，进度仅在本次打开时保留。');
    return false;
  }
}

function print(element, edition, i) {
  const n = edition.print ?? i;
  element.style.cssText = `--cloth:${edition.color};--foil:${edition.ink};--px:${[.25,50,99.75][n%3]}%;--py:${[.25,50,99.75][Math.floor(n/3)]}%`;
}

function makeBook(edition, i) {
  const ornaments = ['◈','✳','❧','✧','✺','✦','✴','❦','☾'];
  const book = document.createElement('button');
  book.className = 'volume' + (isNote() ? ' notebook' : '');
  book.dataset.book = i;
  print(book, edition, i);
  book.style.setProperty('--height', [92,96,93,95,96,94,96,91,95][i]+'%');
  const no = format(i+1);
  book.innerHTML = `<span class="solid" aria-hidden="true">
      <span class="reverse"></span><span class="paper"></span>
      <span class="spine"><b>${no}</b><strong>${edition.title}</strong><i>${edition.en}</i>
        <em>${ornaments[i]}</em><small>Echoes</small></span>
      <span class="face">
        <span class="imprint"><span>回响 <i>Echoes</i></span><small>${isNote() ? '手记' : edition.topic}　/　Nº ${no}</small></span>
        <strong>${edition.title}</strong><i>${edition.en}</i><span class="print"></span>
      </span></span>`;
  return book;
}

function updateSaveButtons() {
  const saved = onShelf(numbers.roam);
  for (const b of document.querySelectorAll('[data-action=save-issue]')) {
    b.hidden = !roaming();
    b.classList.toggle('saved',saved);
    const label = saved ? '已在书架' : '保存到书架';
    b.setAttribute('aria-label',saved ? '已在书架，查看本期' : label);
    b.querySelector('span').textContent = label;
  }
}

function showIssue(i) {
  section = 'roam';
  numbers.roam = i;
  const edition = selected();
  const book = makeBook(edition,i);
  book.classList.add('current');
  book.setAttribute('aria-label','翻开《'+edition.title+'》');
  $('#new-cover').replaceChildren(book);
  $('#edition-label').textContent = '漫游　/　'+edition.topic+'　·　第 '+format(i+1)+' 期';
  $('#curiosity').textContent = edition.question.replace('，','，\n');
  $('#editors-note').textContent = newIssues.find(item => item.no === i+1).note;
  $('#roam [data-action=open]').textContent = prefs.last[key()] == null ? '翻开阅读　→' : '接着读　→';
  $('#issue-pages').innerHTML = edition.pages.map(([title],n) =>
    `<button data-page="${n}"><small>${format(n+1)}</small>${title}<span>${prefs.last[key()] === n ? '读到这里　' : ''}↗</span></button>`).join('');
  updateSaveButtons();
  show('roam');
  route();
}

function rackIds() {
  return sets[section].map((_,i) => i).filter(i => isNote() || onShelf(i));
}
function buildRack() {
  rack.replaceChildren(...rackIds().map(i => makeBook(sets[section][i],i)));
}

function alignRack() {
  $('.flying')?.remove();
  const ids = rackIds(), count = ids.length, mid = Math.floor(count/2), position = ids.indexOf(index());
  for (const [slot,book] of [...rack.children].entries()) {
    const i = ids[slot], d = (slot - position + mid + count) % count - mid;
    // 从最远一端绕到另一端的书脊不能穿过正在看的封面。
    const old = Number(book.style.getPropertyValue('--d'));
    if (Math.abs(d - old) > mid) book.classList.add('jump');
    book.classList.toggle('current', d === 0);
    book.style.setProperty('--d', d);
    book.style.setProperty('--side', Math.sign(d));
    book.style.zIndex = count - Math.abs(d);
    book.tabIndex = d ? -1 : 0;
    book.setAttribute('aria-label', (d ? '选中' : '翻开') + '《' + sets[section][i].title + '》');
    book.setAttribute('aria-current', d === 0);
    book.style.removeProperty('--tiltX');
    book.style.removeProperty('--tiltY');
  }
  if (rack.querySelector('.jump')) {
    void rack.offsetWidth;
    rack.querySelectorAll('.jump').forEach(b => b.classList.remove('jump'));
  }
  document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-pressed', b.dataset.section === section));
  $('#counter').textContent = `${isNote() ? '手记' : selected().topic}　/　${format(position+1)} — ${format(count)}`;
  $('#question').textContent = selected().question;
  $('#shelf [data-action=contents]').textContent = isNote() ? '思想轨迹' : '本期目录';
  $('#shelf [data-action=open]').textContent = prefs.last[key()] != null ? '接着读　→' : '翻开阅读　→';
}

function drawPage() {
  const edition = selected(), [title,first,last,date] = edition.pages[page];
  const note = isNote(), saved = marked(page);
  $('#running-title').textContent = edition.title;
  $('#reader [data-action=back]').textContent = roaming() ? '← 回到漫游' : (note ? '← 放回书桌' : '← 放回书架');
  updateSaveButtons();
  $('#folio').textContent = format(page+1) + ' / ' + format(edition.pages.length);
  $('#reader [data-action=previous]').disabled = !page;
  $('#reader [data-action=next]').disabled = page === edition.pages.length-1;
  const button = $('#reading-action');
  button.dataset.action = note ? 'source' : 'mark';
  button.textContent = note ? '回看原段' : (saved ? '撤销摘录' : '摘录末段');
  print(spread, edition, index());
  spread.innerHTML = `<div class="sheet">
    <div class="kicker">${note ? date : 'Nº '+format(index()+1)+'　/　'+edition.topic}</div>
    <h1>${title}</h1><span class="print" role="img" aria-label="AI 版画插图"></span>
    </div><div class="sheet"><p class="byline">${note ? '我的手记　·　虚构样例' : '回响样刊　·　原创短文'}　/　AI 插图</p>
    <p>${first}</p><p>${!note && saved ? '<mark>'+last+'</mark>' : last}</p></div>`;
}

// 在原书架和正文之间移动同一张封面。中途返回时，上一张临时封面必须立即退场。
function moveCover(shelfRect, spreadRect, closing) {
  $('.flying')?.remove();
  if (reduce.matches || !shelfRect || !spreadRect) return;
  const wrap = document.createElement('div');
  wrap.className = 'flying' + (isNote() ? ' notebook' : '') + (closing ? ' closing' : '');
  wrap.inert = true;
  print(wrap,selected(),index());
  const {x,y,width,height} = shelfRect;
  Object.assign(wrap.style,{left:x+'px',top:y+'px',width:width+'px',height:height+'px',fontSize:height+'px'});
  const face = currentBook().querySelector('.face').cloneNode(true);
  wrap.append(face);
  document.body.append(wrap);
  const w = spreadRect.width / (compact.matches ? 1 : 2);
  const dx = spreadRect.right - w - x;
  const dy = spreadRect.top + (spreadRect.height-height)/2 - y;
  const options = {duration:560, direction:closing ? 'reverse' : 'normal', easing:'cubic-bezier(.28,.08,.22,1)'};
  const place = `translate(${dx}px,${dy}px) scale(${w/width},${spreadRect.height/height})`;
  wrap.animate([{transform:'none'},{transform:place,offset:.68},{transform:place}],options);
  face.animate([{transform:'rotateY(0deg)'},{transform:'rotateY(-10deg)',offset:.28},
    {transform:'rotateY(-98deg)'}],options).onfinish = () => wrap.remove();
}

function turn(sheets, backwards) {
  if (reduce.matches || !sheets.length) return;
  const leaf = document.createElement('div');
  leaf.className = 'turning' + (backwards ? ' backwards' : '');
  leaf.inert = true;
  leaf.setAttribute('aria-hidden','true');
  leaf.append(...sheets);
  spread.append(leaf);
  const angle = (backwards ? 1 : -1) * (compact.matches ? 94 : 179);
  const motion = leaf.animate([
    {transform:'perspective(1600px) rotateY(0deg)', opacity:1},
    {opacity:1, offset:.42},
    {opacity:0, offset:compact.matches ? 1 : .54},
    {transform:`perspective(1600px) rotateY(${angle}deg)`,opacity:0}
  ], {duration:500, easing:'cubic-bezier(.32,.05,.23,1)'});
  motion.onfinish = () => leaf.remove();
}

function show(next) {
  $('.flying')?.remove();
  view = next;
  document.querySelectorAll('main').forEach(el => el.hidden = el.id !== view);
  window.scrollTo(0,0);
}
function route(addHistory = false) {
  const hash = view === 'room' ? 'room' : section + '/' + (index()+1) + (view === 'reader' ? '/' + (page+1) : '');
  const state = {fromShelf:view === 'reader' && (addHistory || history.state?.fromShelf)};
  history[addHistory ? 'pushState' : 'replaceState'](state,'','#'+hash);
  document.title = (view === 'room' ? '书房' : selected().title) + ' · 回响 Echoes';
}
function choose(i, focus = false) {
  numbers[section] = i;
  alignRack();
  route();
  if (focus) currentBook().focus({preventScroll:true});
}
function openPage(n, push = true) {
  const opening = view !== 'reader', backwards = n < page;
  const rect = opening && currentBook().getBoundingClientRect();
  const sheets = opening ? [] : [...spread.querySelectorAll(':scope > .sheet')]
    .filter((_,i) => compact.matches || i === (backwards ? 0 : 1));
  page = n;
  show('reader');
  drawPage();
  if (opening && push) moveCover(rect, spread.getBoundingClientRect(),false);
  else if (!opening && prefs.last[key()] !== n) turn(sheets, backwards);
  prefs.last[key()] = page;
  save();
  route(opening && push);
  if (opening) $('#reader [data-action=back]').focus({preventScroll:true});
}
function restore() {
  dialog.close();
  const [which,no,part] = location.hash.slice(1).split('/');
  if (which === 'room') { show('room'); return; }
  const returning = view === 'reader' && spread.getBoundingClientRect();
  if (!Object.hasOwn(sets,which) || (which === 'magazine' && !onShelf(+no-1))) {
    const issue = newIssues.find(item => item.no === +no) ?? newIssues[0];
    showIssue(issue.no-1);
  } else {
    section = which;
    if (Number.isInteger(+no) && sets[section][no-1]) numbers[section] = no-1;
    if (!isNote() && newIssues.some(item => item.no === +no)) numbers.roam = index();
    show('shelf');
    buildRack();
    alignRack();
  }
  if (Number.isInteger(+part) && selected().pages[part-1]) openPage(part-1,false);
  else {
    route();
    if (returning) {
      currentBook().focus({preventScroll:true});
      moveCover(currentBook().getBoundingClientRect(),returning,true);
    }
  }
}
function step(delta) {
  if (view === 'reader') {
    if (selected().pages[page+delta]) openPage(page+delta);
  } else if (view === 'shelf') {
    const ids = rackIds();
    choose(ids[(ids.indexOf(index())+delta+ids.length)%ids.length],rack.contains(document.activeElement));
  }
}

function panel(title,html) {
  $('#panel-title').textContent = title;
  $('#panel').innerHTML = html;
  dialog.showModal();
  dialog.scrollTop = 0;
}
function catalog() {
  panel('书房总目', '<input type="search" placeholder="搜刊名、篇名或手记" aria-label="查找书房"><div id="matches"></div>');
  const input = $('#panel input');
  function render() {
    const q = input.value.trim().toLowerCase();
    const rows = [];
    for (const [which, list] of Object.entries(sets)) {
      list.forEach((item,i) => {
        if (which === 'magazine' && !onShelf(i)) return;
        const sub = item.pages.find(p => p[0].includes(q));
        if (!sub && ![item.title,item.topic,item.en,item.question].join(' ').toLowerCase().includes(q)) return;
        const label = which === 'magazine' ? '杂志' : '思想';
        rows.push(`<button data-find="${which}/${i}"><small>${label} ${format(i+1)}</small><strong>${item.title}</strong><span>${q && sub ? sub[0] : item.topic}　→</span></button>`);
      });
    }
    $('#matches').innerHTML = rows.join('') || '<p>没有找到，换个词试试。</p>';
  }
  input.oninput = render;
  render();
  input.focus();
}
function contents() {
  const book = selected();
  panel(book.title, '<p>'+book.question+'</p>' + book.pages.map(([title,,,date],i) =>
    `<button data-page="${i}"><small>${date ?? format(i+1)}</small><strong>${title}</strong><small>${marked(i) ? '已摘录' : prefs.last[key()] === i ? '读到这里' : '→'}</small></button>`).join(''));
}
function source() {
  const [no,part] = selected().pages[page][4];
  const edition = magazines[no-1], [title,first,last] = edition.pages[part-1];
  panel('《'+edition.title+'》',`<p class="kicker">样刊 ${format(no)}　/　${title}　/　第 2 段</p><p>${first}</p><p><strong>${last}</strong></p><button data-action="close">← 回到手记</button>`);
}
function changeSection(which, i = numbers[which]) {
  const returning = view === 'reader' && spread.getBoundingClientRect();
  if (section !== which || !rack.children.length) {
    section = which;
    buildRack();
  }
  show('shelf');
  choose(i,true);
  if (returning) moveCover(currentBook().getBoundingClientRect(),returning,true);
}

document.addEventListener('click', event => {
  const b = event.target.closest('button');
  if (!b) return;
  const {action,book,section:which,page:n,find} = b.dataset;
  if (dialog.open) {
    if (action === 'close' || find || n != null) dialog.close();
    if (find) {
      const [type,i] = find.split('/');
      changeSection(type,+i);
    }
    if (n != null) openPage(+n);
    return;
  }
  if (which) return changeSection(which);
  if (n != null) return openPage(+n);
  if (book != null && +book !== index()) return choose(+book,true);
  switch (book != null ? 'open' : action) {
    case 'roam': showIssue(numbers.roam); break;
    case 'another': showIssue(newIssues.find(item => item.no !== index()+1).no-1); break;
    case 'save-issue':
      if (!onShelf(index())) {
        if (save({...prefs, saved:[...prefs.saved,index()+1]})) {
          updateSaveButtons();
          if (view === 'roam') notice('《'+selected().title+'》已保存到书架');
          else $('#notice').textContent = '';
        }
        break;
      }
      changeSection('magazine',index());
      break;
    case 'shelf': changeSection('magazine',onShelf(index()) ? index() : numbers.magazine); break;
    case 'room': show('room'); route(); $('#room button').focus({preventScroll:true}); break;
    case 'back':
      if (history.state?.fromShelf) history.back();
      else if (roaming()) showIssue(index());
      else changeSection(section);
      break;
    case 'previous': step(-1); break;
    case 'next': step(1); break;
    case 'open': {
      const last = prefs.last[key()];
      openPage(Number.isInteger(last) && selected().pages[last] ? last : 0);
      break;
    }
    case 'catalog': catalog(); break;
    case 'contents': contents(); break;
    case 'source': source(); break;
    case 'mark': {
      const id = key()+'/'+page;
      prefs.marks = marked(page) ? prefs.marks.filter(m => m !== id) : prefs.marks.concat(id);
      drawPage(); save();
      break;
    }
    case 'size': {
      const large = $('#reader').classList.toggle('large');
      b.setAttribute('aria-pressed',large);
      b.setAttribute('aria-label',large ? '恢复字号' : '放大字号');
      break;
    }
    case 'light': {
      const night = document.documentElement.classList.toggle('night');
      document.querySelectorAll('[data-action=light]').forEach(el => {
        el.setAttribute('aria-label',night ? '切换日间' : '切换夜读');
        el.querySelector('use').setAttribute('href',night ? '#moon' : '#sun');
      });
      break;
    }
    case 'about':
      panel('回响 · 漫游样刊', '<p>点封面就能读。想留下整期，在这里或阅读时点「保存到书架」。点「换一次漫游」可切换两次预设的漫游结果。</p><p>本地设计原型，预置七期藏刊和三册手记。文字与关联为演示样例，版画为 AI 生成。收藏、页码和摘录只存在这个浏览器里。</p>');
  }
});
dialog.addEventListener('click', event => {
  const r = dialog.getBoundingClientRect();
  if (event.target === dialog && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) dialog.close();
});
document.addEventListener('keydown', event => {
  if (dialog.open || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'Escape') {
    if (view === 'reader') $('#reader [data-action=back]').click();
    else if (view === 'shelf') $('#shelf .brand').click();
  }
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  }
  if (event.key === 'Enter' && ['roam','shelf'].includes(view) && event.target === document.body) currentBook().click();
});

function swipe(surface) {
  let start, moved = false;
  surface.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    moved = false;
    start = {x:e.clientX,y:e.clientY,id:e.pointerId};
  });
  surface.addEventListener('pointermove', e => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX-start.x, dy = e.clientY-start.y;
    if (!moved && Math.abs(dy)>8 && Math.abs(dy)>Math.abs(dx)) { start = null; return; }
    if (!moved && Math.abs(dx)<8) return;
    if (surface === spread && e.pointerType === 'mouse' && !getSelection().isCollapsed) return;
    moved = true;
    surface.setPointerCapture(e.pointerId);
    if (surface === rack && !reduce.matches) {
      rack.classList.add('moving');
      rack.style.setProperty('--drag',Math.max(-95,Math.min(95,dx*.57))+'px');
    }
  });
  function finish(e) {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX-start.x;
    start = null;
    rack.classList.remove('moving');
    rack.style.removeProperty('--drag');
    if (e.type === 'pointerup' && moved && Math.abs(dx) >= 36) step(dx<0 ? 1 : -1);
  }
  surface.addEventListener('pointerup', finish);
  surface.addEventListener('pointercancel', finish);
  surface.addEventListener('pointerleave', e => { if (!moved && e.pointerType === 'mouse') start=null; });
  surface.addEventListener('click', e => { if (moved && e.detail) e.stopPropagation(); },true);
}
swipe(rack);
swipe(spread);
document.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || e.buttons || reduce.matches) return;
  const book = e.target.closest('.current');
  if (!book) return;
  const r = book.getBoundingClientRect();
  book.style.setProperty('--tiltY', ((e.clientX-r.left)/r.width-.5)*10+'deg');
  book.style.setProperty('--tiltX', (.5-(e.clientY-r.top)/r.height)*9+'deg');
});
document.addEventListener('pointerout', e => {
  const book = e.target.closest('.current');
  if (book) {
    book.style.removeProperty('--tiltX');
    book.style.removeProperty('--tiltY');
  }
});
window.addEventListener('popstate',restore);
restore();
