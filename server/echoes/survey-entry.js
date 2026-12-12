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
      <p>留个豆瓣 ID 吧。回响会读一读你公开标记的书、电影和音乐，为你写下第一张文艺名片。</p>
      <form class="shelf-import"><label for="shelf-account">豆瓣 ID</label>
        <div class="visit-field"><input id="shelf-account" name="account" required maxlength="64" pattern="[A-Za-z0-9_\\-]+" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="豆瓣个人主页里的 ID">
          <button class="visit-primary" type="submit">生成我的名片 →</button></div>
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

function shelfCard(card) {
  const evidence = new Set(card.evidence || []);
  const entries = (card.entries || []).map((entry, i) => {
    const link = /^https:\/\/(book|movie|music)\.douban\.com\/subject\/\d+\/?$/.test(entry.url)
      ? `<a href="${esc(entry.url)}" target="_blank" rel="noopener noreferrer">${esc(entry.title)} ↗</a>` : esc(entry.title);
    return `<li><small>${esc(entry.status)}</small> ${link}${evidence.has(i + 1) ? ' <span>· 名片依据</span>' : ''}</li>`;
  }).join('');
  const media = {book:'书', movie:'电影', music:'音乐'};
  const missing = Object.keys(media).filter(key => !card.entries.some(entry => entry.medium === key)).map(key => media[key]);
  return `<article class="shelf-portrait"><small>来自公开豆瓣标记 · 第一印象</small><h2>${esc(card.title)}</h2>
    <p>${esc(card.reason)}</p>
    <details><summary>看看这张名片的来处（${card.entries.length} 条）</summary><ul>${entries}</ul>
      ${missing.length ? '<p>公开主页未展示：' + missing.join('、') + '。</p>' : ''}</details></article>`;
}

function showShelfPortrait(card) {
  shell(`<div class="shelf-result">${shelfCard(card)}<div class="visit-actions">
    ${action(view.welcome21 ? 'home' : 'wiki', view.welcome21 ? '开始漫游 →' : '回到文化地图', 'visit-primary')}
    ${action('survey18/renew', '重新认识我', 'link')}</div>${history18()}</div>`, 'narrow');
}

document.addEventListener('submit', async event => {
  const form = event.target;
  if (!form.matches('.shelf-import')) return;
  event.preventDefault();
  const button = form.querySelector('button'), status = form.querySelector('[role="status"]');
  if (button.disabled) return;
  button.disabled = true;
  status.textContent = '正在翻阅公开标记，为你写下第一印象…';
  const current = data.portrait;
  try {
    const response = await fetch('/api/onboarding/douban', {method: 'POST',
      headers: {'Content-Type':'application/json'}, body: JSON.stringify({account: form.elements.account.value.trim()})});
    const result = await response.json();
    if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : '请检查豆瓣 ID 后再试。');
    if (!form.isConnected) return;
    data.portrait = result;
    await persistProfile();
    view.stage = 'result';
    view.draft = {...result};
    meet();
    window.scrollTo(0, 0);
  } catch (error) {
    if (form.isConnected) {
      data.portrait = current;
      status.textContent = error.message || '暂时无法读取，请稍后再试。';
    }
  } finally {
    button.disabled = false;
  }
});
