// 独立原型：同一条漫游路径，分别从问题、封面或今日三则开始。
(() => {
  'use strict'
  const $ = sel => document.querySelector(sel)
  const mast = $('#mast'), view = $('#view'), sheet = $('#sheet'), switcher = $('#switcher')
  const esc = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  const pad = n => String(n).padStart(2, '0')
  const external = (url, name) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${name} ↗</a>`
  const paths = {
    arrow: 'M3 12h17m-7-7 7 7-7 7', back: 'M21 12H4m7 7-7-7 7-7',
    next: 'M9 5l7 7-7 7', prev: 'M15 5l-7 7 7 7', close: 'M5 5l14 14M5 19 19 5',
    play: 'M6 3l14 9-14 9Z', audio: 'M3 16v-4a9 9 0 0118 0v4M3 13h4v7H5a2 2 0 01-2-2zM21 13h-4v7h2a2 2 0 002-2z',
    chat: 'M6 19a8.5 8.5 0 1 1 5 1.5 9 9 0 0 1-2.3-.3L3 22zM8 10h7m-7 4h4',
    mark: 'M5.5 3h13v18L12 16l-6.5 5Z', edit: 'M4 15 16 3l5 5L9 20l-6 1zM13 6l5 5',
    more: 'M4 6h16M4 12h16M4 18h16', list: 'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
    expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5'
  }
  const icon = key => `<svg class="icon ${key}" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>`
  const cat = '<img class="cat" src="assets/ulysses.png" alt="">'
  const topics = [{
    id: 'film', title: '一切如你所见', example: '《一切如你所见》',
    ask: '想看看这部纪录片是怎么开拍的，还是想先走到摄影机后面？',
    choices: ['电影制作的背景', '第三台摄影机', '七百小时怎么剪？'],
    intro: '两位导演跟 A24 约好，拍不出电影，随时可以停下来。后来，他们带回了七百小时的素材。',
    stories: window.stories
  }, ...window.topics]
  const kinds = {film:'作品', history:'历史', person:'人物', news:'新闻'}
  const lookup = id => topics.find(t => t.id === id)
  const articles = topics.flatMap(t => t.stories)
  const byId = id => articles.find(a => a.id === id)
  const parent = id => topics.find(t => t.stories.some(a => a.id === id))
  const variants = {A:'从好奇开始', B:'先翻封面', C:'今日三则'}
  const requested = new URLSearchParams(location.search).get('variant')
  let variant = Object.hasOwn(variants, requested) ? requested : 'A'
  let query = '', issue, story, active = 0, timer, hiddenBar = false
  const key = 'echoes.roam.prototype.v1'
  let state = {lang:'both', size:19, airy:false, marks:{}, notes:{}, drafts:{}, order:{}, resume:null}
  let temporary = false
  try { Object.assign(state, JSON.parse(localStorage.getItem(key))) } catch { temporary = true }
  function save() {
    try { localStorage.setItem(key, JSON.stringify(state)) } catch { temporary = true }
  }
  function toast(text) {
    clearTimeout(timer)
    $('#toast').textContent = text + (temporary ? ' · 仅本次打开有效' : '')
    timer = setTimeout(() => { $('#toast').textContent = '' }, 2500)
  }
  function modal(title, body, mode = '') {
    sheet.className = mode
    sheet.innerHTML = `<div class="sheet-head"><h2 id="sheet-title">${title}</h2><button data-do="close" aria-label="关闭">${icon('close')}</button></div>
      <div class="inside">${body}</div><div role="status" id="notice"></div>`
    if (!sheet.open) sheet.showModal()
    sheet.scrollTop = 0
    sheet.querySelector('.sheet-head button').focus({preventScroll:true})
  }
  sheet.addEventListener('click', e => {
    if (e.target !== sheet) return
    const r = sheet.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) sheet.close()
  })
  const cc = 'https://creativecommons.org/licenses/'
  const commons = 'https://commons.wikimedia.org/wiki/File:'
  const media = {
    art: {file:'cover.png', ai:true, title:'放映前，尤利西斯坐在海边的导演椅上', author:'回响 · 封面想象画'},
    concept: {file:'concept.png', ai:true, title:'漫游手机版的排版与色彩习作', author:'回响 · 设计概念稿'},
    origin: {file:'Magic_Castle_at_Night.jpg', title:'洛杉矶，夜色中的魔术城堡，2022', author:'Sgerbic', license:'BY-SA 4.0'},
    lens: {file:'Nathan_Fielder.jpg', title:'内森·菲尔德，温哥华，2017', author:'Northwest', license:'BY-SA 4.0'},
    cut: {file:'lance.jpg', source:'Lance_Oppenheim_2026_portrait_%283x4_cropped%29.jpg', title:'兰斯·奥本海姆，威尼斯《Primetime》首映，2026', author:'Colleen Sturtevant', license:'BY-SA 4.0'},
    history: {file:'history.jpg', source:'Li_Zhao_Dao_Tang_Ming_Huang_to_Shu.jpg', title:'《明皇幸蜀图》，台北故宫博物院藏', author:'佚名', license:'公版'},
    person: {file:'person.jpg', source:'1944年的张爱玲.jpg', title:'张爱玲，1944', author:'摄影者佚名', license:'公版'},
    news: {file:'news.jpg', source:'Work_at_Home_(44183005714).jpg', title:'Work at Home，2018 · 配图，非试点现场', author:'Dejan Krsmanovic', license:'BY 2.0'}
  }
  function credit(id) {
    const m = media[id]
    if (m.ai) return 'AI 生成 · ' + m.author + ' · ' + external('PROMPTS.md', '创作说明')
    const license = m.license === '公版' ? '公版' : external(cc + (m.license === 'BY 2.0' ? 'by/2.0/' : 'by-sa/4.0/'), 'CC ' + m.license)
    return `${external(commons + (m.source || m.file), m.author)} · ${license}`
  }
  // 所有图片（含缩略图和大图）都经由这里输出，来源标记随图片一起出现。
  function picture(id, large = false) {
    const m = media[id]
    const label = m.ai ? 'AI 生成' : (id === 'history' ? '馆藏' : id === 'news' ? '摄影' : '资料照')
    const content = `<img src="assets/${m.file}" alt="${m.title}"><span class="badge">${label}</span>`
    return large ? `<div class="picture full ${m.ai ? 'generated' : ''}">${content}</div>` :
      `<button class="picture ${id} ${m.ai ? 'generated' : ''}" data-do="zoom" data-id="${id}" aria-label="放大查看 · ${label} · ${m.title}">${content}${icon('expand')}</button>`
  }
  function zoom(id) {
    modal(media[id].ai ? 'AI 生成 · 插画' : '图片出处',
      picture(id, true) + `<p>${media[id].title}</p><small>${credit(id)}${media[id].ai ? '' : ' · 版面局部取景，放大显示全图'}</small>`, 'lightbox')
  }
  const brand = `<a class="brand" href="#home">${cat}<b>回响</b><i>Echoes</i></a>`
  function header() {
    mast.innerHTML = `<div class="rail">${brand}<nav><a class="here" href="#home">漫游</a><button data-do="chat">对谈</button><button data-do="library">书房</button></nav>
      <button data-do="about" aria-label="关于漫游原型">${icon('more')}</button></div>`
  }
  const listen = `<button class="listen" data-do="audio">${icon('audio')} 听导读 <small>0:50</small></button>`
  function composer() {
    return `<section class="composer">
      <h1>让每一次好奇都有<span>回响</span></h1>
      <form id="compose">
        <textarea aria-label="想读的话题" placeholder="好奇什么？让 AI 为你编一期文化杂志" rows="2" maxlength="300">${esc(query)}</textarea>
        <div class="actions"><button type="button" data-do="ask">${icon('chat')} 先聊一句</button>
          <button class="primary" type="submit">直接编一期 ${icon('arrow')}</button></div>
      </form>
      <div class="suggest"><div>${topics.map(t=>`<button data-do="sample" data-id="${t.id}">${t.example}</button>`).join('')}</div>
        <button data-do="media">${icon('audio')} 影音</button></div>
    </section>`
  }
  function feature() {
    return `<section class="feature">
      ${picture(variant === 'B' ? 'origin' : 'art')}
      <div class="feature-text">
        <div class="rubric">漫游特刊　/　电影手记 <em>№ 01</em></div>
        <h2><a href="#issue/film">一切如你所见</a></h2><i lang="en">You Can See Everything</i>
        <p>${topics[0].intro}</p>
        <div class="feature-actions"><a href="#issue/film" class="read-link">翻开本期 ${icon('arrow')}</a>${listen}</div>
      </div></section>`
  }
  function daily() {
    return `<section class="daily"><h2 class="section-title">今日三则 <i>Daily selections</i></h2><div class="picks">${topics.slice(1).map(t=>
      `<article>${picture(t.id)}<div><small class="rubric">${kinds[t.id]}　/　${t.example}</small><h3><a href="#issue/${t.id}">${t.title}</a></h3>
      <p>${t.intro}</p><a class="more-link" href="#issue/${t.id}">翻开这期 ${icon('arrow')}</a></div></article>`).join('')}</div></section>`
  }
  function resumeLink() {
    const r = state.resume, a = r && byId(r.id)
    return a ? `<a class="resume" href="#read/${a.id}/${r.n}">继续读　<b>${a.title}</b>　第 ${r.n+1} 段 ${icon('arrow')}</a>` : ''
  }
  function home() {
    header()
    const designs = {A: () => composer()+resumeLink()+feature()+daily(),
      B: () => feature()+resumeLink()+composer()+daily(),
      C: () => `<aside>${composer()}${resumeLink()}</aside><div>${daily()}${feature()}</div>`}
    view.innerHTML = `<div class="home ${variant}">${designs[variant]()}</div>
      <footer>回响　·　漫游试读　 /　AI 编写的样刊　<button data-do="about">关于配图与来源 ↗</button></footer>`
    if (!hiddenBar) switcher.innerHTML = `<div class="variants"><button data-do="prev" aria-label="上一版">${icon('prev')}</button>
      <span>${variant}　${variants[variant]}</span><button data-do="next" aria-label="下一版">${icon('next')}</button>
      <button data-do="hide" aria-label="隐藏版本切换">${icon('close')}</button></div>`
  }
  function changeVariant(step) {
    const keys = Object.keys(variants)
    variant = keys[(keys.indexOf(variant)+step+keys.length)%keys.length]
    const url = new URL(location.href)
    url.searchParams.set('variant', variant)
    try { history.replaceState(null,'',url) } catch { location.href = url; return }
    hiddenBar = false
    home()
    window.scrollTo(0,0)
  }
  function detect(text) {
    return topics[[/一切如你所[见知]|霍姆斯|纪录片|菲尔德|you can see everything/i, /安史|杜甫|家书/, /张爱玲|张爱玲的信/, /四天|4天|工作制/].findIndex(r=>r.test(text))]
  }
  function begin(chat) {
    const t = detect(query)
    if (!t) {
      modal(query.trim() ? '这次还没有对应的样刊' : '想从哪里开始？',
        `<p>${query.trim() ? '已保留你的问题。' : ''}试读版备好了四个话题，可以先挑一个。</p>${topics.map(item=>`<button class="row" data-do="pick" data-chat="${chat}" data-id="${item.id}">${kinds[item.id]}　${item.example}${icon('arrow')}</button>`).join('')}`)
    } else if (chat) clarify(t)
    else compile(t, query)
  }
  function clarify(t) {
    modal('先聊一句', `<div class="bubble">${esc(query)}</div><div class="ask">${cat}<p>${t.ask}</p></div>
      ${t.choices.map((c,i)=>`<button class="row" data-do="choose" data-id="${t.id}" data-i="${i}">${c}${icon('arrow')}</button>`).join('')}
      <form id="clarify" data-id="${t.id}"><input aria-label="我的阅读方向" placeholder="也可以用自己的话说…" maxlength="140">
      <small>试读版按关键词调整篇序，未匹配时沿用推荐顺序。</small>
      <div class="actions"><button type="button" data-do="skip" data-id="${t.id}">跳过追问</button><button class="primary">编一期 ${icon('arrow')}</button></div></form>`)
  }
  function compile(t, answer, selected) {
    const directions = {film:[/剪|七百|700/,/镜头|摄影|机位/],history:[/回家|团聚/],person:[/衣|裙|穿|颜色|小说/],news:[/多的|那一天|休息|生活|怎么过|假期/]}
    const rank = directions[t.id].findIndex(r=>r.test(answer))
    const i = selected ?? (rank < 0 ? 0 : t.stories.length-1-rank)
    state.order[t.id] = i
    save()
    go('issue/'+t.id)
  }
  function arranged(t) {
    const lead = t.stories[state.order[t.id] || 0]
    return [lead,...t.stories.filter(a=>a!==lead)]
  }
  function contents(t) {
    header()
    const items = arranged(t)
    const film = t.id === 'film'
    view.innerHTML = `<section class="issue"><a class="back" href="#home">${icon('back')} 漫游</a>
      <div class="spread"><div class="issue-cover">${picture(film?'art':t.id)}
        <div class="rubric">${kinds[t.id]}　 /　 漫游特刊 <em>№ ${pad(topics.indexOf(t)+1)}</em></div>
        <h1>${t.title}</h1><p>${t.intro}</p>${film?listen:''}</div>
      <div><h2 class="section-title">本期目录 <i>Contents</i></h2>
        <p class="kicker">先读「${t.choices[t.stories.indexOf(items[0])]}」 · AI 编写双语导读</p>
        ${items.map((a,i)=>`<a class="entry" href="#read/${a.id}/0"><em>${pad(i+1)}</em><div>
          <h3>${a.title}</h3><p>${a.intro}</p><small>取材于 ${a.source} · ${a.credit}</small></div>${icon('next')}</a>`).join('')}
        <button class="back" data-do="refine">换个角度编排　${icon('chat')}</button>
      </div></div></section>`
  }

  const ref = (a,p) => external(p.url || a.url, p.source || a.source)
  function line(a,p,n) {
    const id = a.id+'-'+n
    return `<section class="passage ${p.quote ? 'quote':''}" id="p${n}" data-n="${n}" tabindex="0">
      ${p.heading ? `<h3>${p.heading}</h3>` : ''}
      ${p.quote?'<small class="rubric">原话短摘 · AI 试译</small>':''}
      <p class="en" lang="en">${p.en}</p><p class="zh">${p.zh}</p>
      <div class="line-end"><small>${pad(n+1)}　${ref(a,p)}</small>
        <button data-do="mark" data-id="${id}" aria-pressed="${!!state.marks[id]}">${icon('mark')} <span>${state.marks[id]?'已摘录':'摘录'}</span></button>
        <button data-do="note" data-id="${id}">${icon('edit')} <span>${state.notes[id]?'看想法':state.drafts[id]?'草稿':'写想法'}</span></button>
        <button data-do="question" data-id="${id}">${icon('chat')} 追问</button></div>
    </section>`
  }
  function reader() {
    const a = story, items = arranged(issue), index = items.indexOf(a)
    const photo = issue.id === 'film' ? a.id : issue.id
    mast.innerHTML = `<div class="rail reading"><a href="#issue/${issue.id}">${icon('list')} 目录</a>
      <div class="modes">${[['both','双语'],['zh','中文'],['en','英文']].map(([id,label])=>`<button data-do="lang" data-id="${id}" aria-pressed="${state.lang===id}">${label}</button>`).join('')}</div>
      <div><button class="aa" data-do="type" aria-label="字号与行距">Aa</button><button data-do="library" aria-label="打开书房">${icon('mark')}</button></div></div><div id="progress"></div>`
    const next = items[index+1]
    view.innerHTML = `<article class="paper" data-lang="${state.lang}">
      <div class="byline"><small class="rubric">${issue.title}　 /　 ${pad(index+1)} of ${pad(items.length)}</small>
        <h1>${a.title}</h1><i lang="en">${a.subtitle}</i>
        <p>回响 AI 编写 · 双语导读　/　材料来自 ${external(a.url,a.source)}<br>${a.credit}</p>
      </div>
      <figure>${picture(photo)}<figcaption>${media[photo].title}　 ·　${credit(photo)}</figcaption></figure>
      <div class="body">${a.paragraphs.map((p,n)=>line(a,p,n)).join('')}</div>
      <div class="end"><span>❦</span><p>${external(a.url,'前往 '+a.source+' 阅读原材料')}</p>
        ${next?`<a class="entry" href="#read/${next.id}/0"><em>${pad(index+2)}</em><div><small>本期下一篇</small><h3>${next.title}</h3></div>${icon('arrow')}</a>`:''}
        <a class="back" href="#issue/${issue.id}">${icon('back')} 返回本期目录</a>
        <button class="back" data-do="library">我的书房 ${icon('mark')}</button></div></article>`
    applyType()
  }
  function applyType() {
    const paper = $('.paper')
    paper.style.setProperty('--size', state.size + 'px')
    paper.style.setProperty('--leading', state.airy?'2.25':'1.9')
  }
  function current(n) {
    active = n
    if (!story || (state.resume?.n === n && state.resume.id === story.id)) return
    state.resume = {id:story.id,n}
    save()
  }
  function observe() {
    if (!story || sheet.open) return
    const limit = document.documentElement.scrollHeight-innerHeight
    $('#progress').style.width = Math.max(0,Math.min(100,scrollY/Math.max(1,limit)*100))+'%'
    const lines = [...document.querySelectorAll('.passage')]
    const line = lines.find(el=>el.getBoundingClientRect().bottom > innerHeight*.32)
    current(line ? Number(line.dataset.n) : lines.length-1)
  }
  addEventListener('scroll',observe,{passive:true})
  function jump(n) {
    const el = $('#p'+n)
    if (!el) return
    current(n)
    el.scrollIntoView({block:'start'})
    el.focus({preventScroll:true})
    el.classList.remove('found')
    requestAnimationFrame(()=>el.classList.add('found'))
  }
  function layoutChange(change) {
    const el = $('#p'+active)
    const before = el.getBoundingClientRect().top
    change()
    if (before < innerHeight*.7) window.scrollBy(0,el.getBoundingClientRect().top - before)
    save()
  }
  function typePanel() {
    modal('阅读设置', `<p>正文字号</p><div class="modes">${[17,19,22,25].map(n=>`<button data-do="size" data-i="${n}" aria-pressed="${state.size===n}">${n}</button>`).join('')}</div>
      <p>行间距</p><div class="modes"><button data-do="space" data-i="0" aria-pressed="${!state.airy}">适中</button><button data-do="space" data-i="1" aria-pressed="${state.airy}">宽松</button></div>
      <p class="specimen" style="font-size:${state.size}px;line-height:${state.airy?2.25:1.9}">${story.paragraphs[active].zh}</p>`)
  }
  function context(id) {
    const [name, n] = id.split('-'), a = byId(name)
    return {a, n:+n, p:a.paragraphs[n]}
  }
  function annotate(id,question) {
    const {a,n,p} = context(id)
    const quote = `<blockquote>${state.lang==='en'?p.en:p.zh}</blockquote><small>${a.title} · 第 ${n+1} 段　${ref(a,p)}</small>`
    if (question) {
      modal('问尤利西斯', `${quote}<p class="bubble">${p.question}</p>
        <div class="ask">${cat}<div><small>尤利西斯 · 预置问答</small><p>${p.answer}</p></div></div>
        <div class="actions"><button data-do="note" data-id="${id}">写下想法</button><button data-do="return" data-id="${id}" class="primary">回到这一段</button></div>`,'side')
    } else {
      modal('写下想法', `${quote}<form id="note" data-id="${id}">
        <textarea required maxlength="3000" rows="6" placeholder="读到这里，我想起…" aria-label="我的想法">${esc(state.drafts[id] ?? state.notes[id] ?? '')}</textarea>
        <small>草稿${temporary?'仅在本页保留':'保留在此浏览器'}</small><div class="actions">
        ${state.notes[id]||state.drafts[id]!==undefined?'<button type="button" data-do="remove" data-id="'+id+'">清除想法</button>':''}
        <button class="primary">存到书房 ${icon('arrow')}</button></div></form>`,'side')
      $('#note textarea').focus()
    }
  }
  function updateLine(id) {
    const {a,n,p} = context(id)
    if (a === story) $('#p'+n).outerHTML = line(a,p,n)
  }
  function library() {
    const ids = [...new Set([...Object.keys(state.marks),...Object.keys(state.notes)])].reverse()
    modal('我的书房', `${resumeLink()}<h3>摘录与想法 · ${ids.length}</h3>
      ${ids.map(id=>{
        const {a,n,p} = context(id)
        return `<div class="saved"><button data-do="return" data-id="${id}"><small>${a.title} · 第 ${n+1} 段 ↗</small>
          <p>${p.zh}</p></button>
          ${state.notes[id]?`<p class="personal">${esc(state.notes[id])}</p>`:''}
          <div><button data-do="note" data-id="${id}">${state.drafts[id]!==undefined?'继续草稿':state.notes[id]?'编辑想法':'写想法'}</button>
          ${state.marks[id]?`<button data-do="mark" data-id="${id}">撤销摘录</button>`:''}</div></div>`
      }).join('') || '<p>读到喜欢的句子，点段末的「摘录」，以后就能从这里回去。</p>'}
      <small>${temporary?'仅本次有效':'记录仅保存在此浏览器'} · 试读版</small>
      <h3>样刊架</h3>${topics.map(t=>`<a class="row" href="#issue/${t.id}">${t.title} ${icon('arrow')}</a>`).join('')}`,'side')
  }
  const qanda = 'https://www.filmlinc.org/nyff2026/daily/nathan-fielder-and-lance-oppenheim-on-you-can-see-everything-and-documenting-elizabeth-holmes/'
  const trailer = 'https://a24films.com/films/you-can-see-everything/video/you-can-see-everything-trailer'
  function mediaPanel() {
    modal('影音 · 一切如你所见', `<p>想听两位导演怎么说，还是先看一眼他们拍到了什么？</p>
      <button class="row" data-do="audio">${icon('play')} 回响导读 · AI 合成语音　0:50</button>
      <div class="row">${external(qanda,'映后谈 · 纽约电影节')}</div><div class="row">${external(trailer,'预告片 · A24')}</div>
      <div class="row">${external(window.stories[0].url,'播客与文字稿 · A24')}</div><p><small>外部影音在来源网站播放，可能涉及剧透。</small></p>`)
  }
  function audioPanel() {
    modal('第三台摄影机', `<small>一切如你所见　/　回响 AI 编写 · AI 合成语音</small>
      <div class="playbar"><audio src="assets/guide.mp3" controls preload="metadata"></audio>
        <div><small>点句子从这里听</small><button data-do="sub" aria-pressed="false">双语字幕</button></div></div>
      <div class="cues">${window.guideCues.map((c,i)=>`<button data-do="seek" data-i="${i}"><em>0:${pad(Math.floor(c.start))}</em>
        <span>${c.zh}<i lang="en" hidden>${c.en}</i></span></button>`).join('')}</div>
      <div class="row">${external(qanda,'纽约电影节 · 映后谈')}</div><a class="row" href="#read/lens/0">读这一篇 ${icon('arrow')}</a>`,'side')
    const audio = $('audio')
    audio.addEventListener('timeupdate', () => {
      const pos = window.guideCues.findIndex(c=>audio.currentTime>=c.start && audio.currentTime<c.end)
      if (pos < 0 || audio.dataset.pos === String(pos)) return
      audio.dataset.pos = pos
      $('.cues .on')?.classList.remove('on')
      const cue = $('.cues').children[pos]
      cue.classList.add('on')
      if (cue.getBoundingClientRect().bottom>sheet.getBoundingClientRect().bottom ||
          cue.getBoundingClientRect().top<$('.playbar').getBoundingClientRect().bottom)
        cue.scrollIntoView({block:'center'})
    })
    play()
  }
  function play() {
    const player = $('audio')
    player.play().catch(()=>{if(sheet.open && player.isConnected) $('#notice').textContent = '请点播放器继续，或直接阅读下方文字。'})
  }
  sheet.addEventListener('close',()=>{
    if (sheet.open) return
    $('audio')?.pause()
    const note = $('#note')
    if (note) updateLine(note.dataset.id)
  })
  function about() {
    modal('关于漫游试读', `<p>回响把一个好奇编成一期杂志。这里可以试读四个话题，选材、顺序和问答均为本地示例。导读由 AI 据公开资料编写，原话短摘另标。</p>
      <h3>这期的图片从哪里来？</h3><p>先找有出处的照片和画作。没有合适的作品时，再根据文字创作插画，图上直接写明「AI 生成」。点任意图片可看全图和署名。</p>
      <div class="proofs">${picture('art')}${picture('concept')}</div><small>黑猫封面与设计概念稿 · AI 生成</small>
      <button class="row" data-do="show">比较三个首页 ${icon('arrow')}</button>`)
  }
  function go(hash) {
    if (sheet.open) sheet.close()
    if (location.hash === '#'+hash) render()
    else location.hash = hash
  }
  function render() {
    if (sheet.open) sheet.close()
    switcher.replaceChildren()
    const [route,id,pos] = location.hash.slice(1).split('/')
    story = route==='read' && byId(id)
    issue = story ? parent(id) : route==='issue' && lookup(id)
    mast.classList.toggle('pinned',!!story)
    document.title = (story?.title || issue?.title || '漫游')+' · 回响 Echoes'
    if (story) reader()
    else if (issue) contents(issue)
    else home()
    window.scrollTo(0,0)
    view.focus({preventScroll:true})
    if (story) {
      const n = Number(pos)
      if ((n > 0 || location.hash.endsWith('/jump')) && story.paragraphs[n]) jump(n)
      else current(0)
      observe()
    }
  }
  document.addEventListener('input',e=>{
    if (e.target.closest('#compose')) query = e.target.value
    const note = e.target.closest('#note')
    if (note) {
      state.drafts[note.dataset.id] = e.target.value
      save()
      if (temporary) $('#note small').textContent = '本次打开期间保留草稿'
    }
  })
  document.addEventListener('submit',e=>{
    e.preventDefault()
    const {id} = e.target.dataset
    if (e.target.id==='compose') begin(false)
    if (e.target.id==='clarify') compile(lookup(id), $('#clarify input').value.trim() || query)
    if (e.target.id==='note') {
      const text = $('#note textarea').value.trim()
      if (!text) { $('#notice').textContent = '先写下一句想法。'; return }
      state.notes[id] = text
      delete state.drafts[id]
      save()
      sheet.close()
      updateLine(id)
      toast('想法已存入书房')
    }
  })
  function returnTo(id) {
    const {a,n} = context(id)
    sheet.close()
    if (a === story) jump(n)
    else go('read/'+a.id+'/'+n+'/jump')
  }
  document.addEventListener('click',e=>{
    const link = e.target.closest('a[href^="#"]')
    if (link) {
      e.preventDefault()
      go(link.hash.slice(1))
      return
    }
    const button = e.target.closest('button[data-do]')
    if (!button) return
    const {id,i,do:action} = button.dataset
    const sample = lookup(id)
    switch(action) {
      case 'prev': changeVariant(-1); break
      case 'next': changeVariant(1); break
      case 'hide': hiddenBar = true; switcher.replaceChildren(); break
      case 'show': hiddenBar = false; go('home'); break
      case 'close': sheet.close(); break
      case 'about': about(); break
      case 'zoom': zoom(id); break
      case 'library': library(); break
      case 'chat':
        if (story) annotate(story.id+'-'+active,true)
        else if (issue) { query = issue.example; clarify(issue) }
        else begin(true)
        break
      case 'sample': query = sample.example; $('#compose textarea').value = query; $('#compose textarea').focus(); break
      case 'pick':
        query = sample.example
        if ($('#compose textarea')) $('#compose textarea').value = query
        if (button.dataset.chat==='true') clarify(sample)
        else compile(sample,query)
        break
      case 'ask': begin(true); break
      case 'choose': compile(sample,query,+i); break
      case 'skip': compile(sample,query); break
      case 'refine': query = issue.example; clarify(issue); break
      case 'lang':
        layoutChange(()=>{
          state.lang = id
          $('.paper').dataset.lang = id
          document.querySelectorAll('[data-do="lang"]').forEach(el=>el.setAttribute('aria-pressed',el===button))
        })
        break
      case 'type': typePanel(); break
      case 'size':
      case 'space':
        layoutChange(()=>{
          if (action==='size') state.size = +i
          else state.airy = !!+i
          applyType()
        })
        typePanel()
        break
      case 'mark':
        if (state.marks[id]) delete state.marks[id]
        else state.marks[id] = true
        save()
        updateLine(id)
        if (sheet.open) library()
        else toast(state.marks[id]?'摘录已存入书房':'已撤销摘录')
        break
      case 'note': annotate(id,false); break
      case 'question': annotate(id,true); break
      case 'return': returnTo(id); break
      case 'remove':
        delete state.drafts[id]
        delete state.notes[id]
        save()
        sheet.close()
        updateLine(id)
        toast('想法已清除')
        break
      case 'media': mediaPanel(); break
      case 'audio': audioPanel(); break
      case 'sub': {
        const enabled = button.getAttribute('aria-pressed') !== 'true'
        button.setAttribute('aria-pressed',enabled)
        document.querySelectorAll('.cues i').forEach(el=>el.hidden = !enabled)
        break
      }
      case 'seek':
        $('audio').currentTime = window.guideCues[i].start
        play()
        break
    }
  })
  document.addEventListener('keydown',e=>{
    if (sheet.open || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.target.closest('textarea,input')) {
      if (e.key==='Enter' && !e.shiftKey && e.target.closest('#compose')) {
        e.preventDefault()
        begin(false)
      }
      return
    }
    if (switcher.children.length && ['ArrowLeft','ArrowRight'].includes(e.key)) changeVariant(e.key==='ArrowRight'?1:-1)
  })
  history.scrollRestoration = 'manual'
  addEventListener('hashchange',render)
  render()
})()
