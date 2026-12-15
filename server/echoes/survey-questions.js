// First turns are immediate. The card catalogue already has several distinct
// ways into each work, including people and groups that aren't book titles.
const firstThreads = {
  cover: ['是名字或封面把我留住了', '你希望点开它以后，还能遇见那种感觉吗？',
    ['想看看我的想象准不准','更想被它吓一跳','光是这个名字就够我想一阵了']],
  friend: ['有人提过它，我一直记着', '你更想知道对方为什么喜欢它，还是自己会怎么看？',
    ['想知道它打动了对方哪一点','想先有自己的感觉','想找个机会和那个人一起聊']],
  timing: ['它碰巧和我最近在想的事有关', '你希望在里面遇到一个怎样的声音？',
    ['有人替我说出那种感觉','有人从另一面想这件事','有人陪我把问题再想一遍']],
  later: ['随手记下的，还不太了解', '那我们先不碰剧透。你想从哪里试一试？',
    ['从开头试一小段','听创作者自己说几句','听听别人为什么推荐它']],
  people: ['有个人让我一直惦记', '假如还能和那个人待一会儿，你想知道什么？',
    ['那时心里在想什么','后来过得怎么样','为什么偏偏作了那个选择']],
  echo: ['一个很小的瞬间', '如果能把那一刻再放慢一点，你会留意什么？',
    ['当时听见的声音','差点忽略的细节','自己当时的心情']],
  story: ['有一处我没想通', '你想循着那个疑问，先去哪儿找找？',
    ['回到前面，再找一遍线索','听听别人怎么理解','先留着这个问号']],
  form: ['它讲故事的方式', '假如能坐在创作者身边，你最想看哪一步？',
    ['翻翻被放弃的草稿','听听为什么在这里停一下','看看另一种讲法']],
  life: ['它让我想起了自己的生活', '你是当时就想到了，还是后来有一天才想起来的？',
    ['当时一下就认出来了','隔了一阵才发现很像','到现在偶尔还会想到']],
  era: ['想知道当时的人怎样生活', '回到那个年代，你想先去哪儿听一听？',
    ['听一个普通人讲那一天','翻翻当时的报纸','找两代人的不同回忆']],
  world: ['我想弄明白那个世界的规则', '要是你也走进了那个世界，你想试试什么？',
    ['试着在那里过普通的一天','看看规则的边界','换一条规则，看会发生什么']],
  roots: ['它让我想到了另一部作品', '把它们放在一起，你最想比一比哪里？',
    ['同一个细节的两种讲法','各自从哪里来','两种截然不同的结尾']],
  live: ['想和别人一起听一遍', '旁边多了一个人，你最期待哪个瞬间？',
    ['大家突然安静下来','有人和我在同一处笑了','散场之后聊起不同的细节']],
  ethics: ['我还在想那个选择', '要听另一种说法，你想先听谁的？',
    ['做决定的那个人','被这个选择影响的人','站在一旁的人']],
  sound: ['一段声音还在耳边', '那段声音再响起来时，你会先听什么？',
    ['一个人的嗓音','旋律里的一次转折','声音停下来的那一下']],
  line: ['有句话一直留在我心里', '那句话换个人说，你觉得还会有同样的分量吗？',
    ['是那几个字打动了我','得是那个人的口气','离不开当时的情境']]
};

// A detail can be a sound, a person or an imagined scene. Use the chosen
// detail without assuming the reader knows the work or shares the inferred trait.
const detailThreads = {
  echo: ['sound','echo','life','line'],
  people: ['people','life','echo','story'],
  story: ['story','people','form','life'],
  form: ['form','echo','roots','line'],
  era: ['era','life','people','roots'],
  world: ['world','story','echo','form'],
  roots: ['roots','era','form','life'],
  live: ['live','sound','people','echo'],
  ethics: ['ethics','people','story','life']
};

function openingQuestion(chat) {
  const mark = chat.mark, id = chat.starter;
  const title = id ? entryLabelFlow19(id) : '《'+chat.work+'》';
  const make = (question, keys, hint) => ({
    question, hint, threads:keys, choices:keys.map(key=>firstThreads[key][0])
  });
  if (chat.detail) {
    const {name,trait,ask} = chat.detail;
    return make('想到「'+name+'」，你最想和我聊起什么？',
      detailThreads[trait], ask || '我会选它，是因为……');
  }
  if (mark?.status.startsWith('想')) {
    return make('当时，是什么让你把'+title+'放进「'+mark.status+'」的？',
      ['cover','friend','timing','later'], '我第一次听说它，是在……');
  }
  if (id && choices18[id] && Object.keys(choices18[id]).length) {
    const paths = Object.entries(choices18[id]).filter(([key])=>firstThreads[key]);
    if (paths.length) {
      const choices = paths.map(([,line])=>line);
      const threads = paths.map(([key])=>key);
      const medium = starterWorks[id].area;
      const focus = {film:'哪一幕',music:'哪段声音',lit:'哪一段',pod:'哪句话',stage:'哪场戏'};
      const subject = title === chat.work ? '什么' : focus[medium] || '什么';
      return {question:'说起'+title+'，你想先跟我聊什么？', choices, threads,
        hint:'最先想到的是'+subject+'？从那里说起就好。'};
    }
  }
  if (mark?.medium==='music') return make('说起'+title+'，你脑子里先响起的是哪一段？',
    ['sound','line','life','live'], '我记得有一段……');
  if (mark?.medium==='book') return make('翻开'+title+'，你最想指给我看哪一页？',
    ['line','people','story','life'], '有一句话，或者一个人……');
  if (mark?.medium==='movie') return make('聊起'+title+'，你最先想指给我看的是哪一幕？',
    ['echo','people','story','form'], '我还记得那个镜头……');
  return make('说起'+title+'，你最先想到什么？',
    ['echo','people','life','story','later'], '一句话、一个画面，或者你为什么想了解它……');
}

// An alternate question is available without a network round trip. Never
// attribute an option or an inference to the reader as a verbatim quote.
function localQuestion(chat, alternate=false) {
  const first = chat.replies[0], opening = openingQuestion(chat);
  const index = opening.choices.indexOf(first.choice);
  const thread = firstThreads[opening.threads[index]];
  if (!alternate && !first.text && thread) return {question:thread[1], choices:thread[2]};
  const text = first.text;
  if (!alternate && text) {
    if (/预告/.test(text) && /又|再|遍|重看/.test(text))
      return {question:'再看预告时，你在找什么？', choices:['想确认一个细节','想看看最初的感觉变了没有','只是想再感受一次']};
    if (/不好意思/.test(text))
      return {question:'你说「不好意思」，那一下你在顾虑什么？', choices:['在意旁人的反应','突然换了个角度想这件事','现在也说不太清']};
    if (/没看过|没读过|没听过|还没看|还没读|还没听/.test(text) || chat.mark?.status.startsWith('想'))
      return {question:'在真正遇见它之前，你想先知道一点什么？', choices:firstThreads.later[2]};
    if (/音乐|声音|歌声|旋律|配乐/.test(text))
      return {question:'要是再听一次，你会留意哪里？', choices:firstThreads.sound[2]};
    if (/片尾|结尾|最后一幕/.test(text))
      return {question:'如果在那之前就停住，你觉得会少掉什么？',choices:['一个人的去处','前面一个细节的回声','散场时的那种心情']};
    if (/不喜欢|失望|讨厌|不太喜欢/.test(text))
      return {question:'你是从什么时候开始有这个感觉的？',choices:['一开始就有','某一处让我改了主意','过了一段时间才意识到']};
    const detail = text.match(/[「“《]([^」”》]{1,20})[」”》]/)?.[1]
      || text.split(/[，。！？、；,:!?\n]/).map(s=>s.trim()).find(s=>s.length>=3 && s.length<=16);
    if (detail && !/[「」“”《》]/.test(detail))
      return {question:'说到「'+detail+'」，你最想让我也留意到什么？',
        choices:['当时的气氛','一个容易漏掉的小细节','它让我改变想法的地方']};
  }
  return {question:alternate?'如果这次换你问我，你想一起弄清什么？':'顺着你刚才说的，你还想和我在哪儿多停一会儿？',
    choices:alternate?['创作者当时在想什么','别人会怎么看这件事','还有哪些作品也碰到了这个问题']:
      ['再聊聊这个细节','听听另一种看法','说说它让我想起的事']};
}
