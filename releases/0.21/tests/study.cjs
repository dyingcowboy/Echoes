const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

const root = process.argv[2] || path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'Echoes-Web-0.21.html'), 'utf8');
const prd = fs.readFileSync(path.join(root, 'Echoes-PRD-0.21.md'), 'utf8');
const key = 'echoes-book-0.21';
const errors = [];
function randomFrom(seed) {
  if(seed===undefined)return ()=>0.999999;
  let state=seed>>>0;
  return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
}
function open(start, saved, savedKey = key, seed) {
  return new JSDOM(html, {
    url: 'https://echoes.test/' + start,
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(w) {
      w.Math.random=randomFrom(seed);
      w.addEventListener('error', e => errors.push(e.message));
      w.scrollTo = w.HTMLElement.prototype.scrollIntoView = () => {};
      w.HTMLDialogElement.prototype.showModal = function(){this.open = true;};
      w.HTMLDialogElement.prototype.close = function(){this.open = false;};
      if (saved) w.localStorage.setItem(savedKey, saved);
    }
  }).window;
}

async function run() {
  let w = open('?start=study');
  const el = s => w.document.querySelector(s);
  const all = s => Array.from(w.document.querySelectorAll(s));
  const labels = s => all(s).map(e => e.textContent);
  const workIds = () => all('main input[name="work"]').map(e => e.value);
  const routeIds = () => all('main input[name="route"]').map(e => e.value);
  const button = a => el('main [data-act="'+a+'"]') || el('nav [data-act="'+a+'"]');
  function click(a) {
    const b = button(a);
    assert.ok(b, 'missing action ' + a);
    b.click();
  }
  const wait = () => new Promise(r => setTimeout(r, 50));
  const book = () => JSON.parse(w.localStorage.getItem(key) || '{}');
  const survey = () => el('main .starter-form');
  function submit(submitter) {
    assert.ok(survey(), 'survey form required');
    survey().requestSubmit(submitter);
  }
  function choose(name, value) {
    const n=survey().querySelector('input[name="'+name+'"][value="'+value+'"]');
    assert.ok(n, 'missing ' + name + ': ' + value);
    n.checked = true;
    n.dispatchEvent(new w.Event('change', {bubbles:true}));
  }
  function fields(...ids) {
    survey().querySelectorAll('input[type="checkbox"]').forEach(n => n.checked = false);
    ids.forEach(id => choose('area',id));
    submit();
    assert.equal(workIds().length,3);
  }
  function pickWork(id) {
    choose('work',id);
    submit();
  }
  function fillPrivateNote(note) {
    if (survey().elements.occasion) survey().elements.occasion.value='独处的时候';
    survey().elements.impression.value=note;
  }
  const meta = w.eval(`Object.fromEntries(Object.entries(starterWorks).map(([id,t])=>[id,{title:t.title,area:t.area,kind:t.kind,areas:t.areas19||[t.area]}]))`);
  const traits = w.eval(`Object.fromEntries(Object.entries(traits18).map(([t,v])=>[t,v[0]]))`);
  function trios(select = ids => ids[0]) {
    const seen=new Set(), selected=[];
    for(let i=0;i<3;i++){
      const group=workIds();
      assert.equal(group.length,3,'three choices in exploration round '+(i+1));
      assert.equal(new Set(group).size,3);
      for(const id of group){assert.ok(!seen.has(id),'repeated broad card '+id);seen.add(id);}
      const id=select(group,i);
      pickWork(id);
      selected.push(id);
      if(i<2) assert.equal(routeIds().length,0,'do not narrow before the third round');
    }
    assert.equal(routeIds().length,2,'first focused comparison');
    return selected;
  }
  function showBroadCard(match) {
    const seen=new Set();
    while(!workIds().some(match)) {
      const signature=workIds().slice().sort().join('/');
      assert.ok(!seen.has(signature),'requested entry never appeared in this field');
      seen.add(signature);click('survey18/swap');
    }
    return workIds().find(match);
  }
  function assertEvidence(profile, picks, focused) {
    assert.deepEqual(profile.broadPicks19,picks);
    assert.equal(profile.focus19.length,focused);
    assert.ok(profile.focus19.every(f=>meta[f.from]&&meta[f.to]&&traits[f.trait]&&f.reason.trim()));
    const back=el('main .reverse18 .trail19');
    assert.ok(back,'card B displays its evidence');
    for(const step of profile.focus19){
      assert.ok(picks.includes(step.from),'focus starts from an explicitly chosen card');
      assert.ok(back.textContent.includes(step.reason),'card B displays the selected reason');
    }
    assert.equal(profile.trait,profile.focus19.at(-1).trait);
    assert.equal(back.querySelectorAll('li').length,focused);
    for(const id of [...picks,...profile.focus19.map(step=>step.to)]) {
      assert.ok(back.textContent.includes(meta[id].title),'Missing on card B: '+meta[id].title);
    }
    assert.ok(el('.plate').textContent.includes(traits[profile.trait]));
  }
  const expectedScenes=Array.from(prd.matchAll(/^\| ([A-Z]\d\d) \|/gm),m=>m[1]);
  assert.match(el('.cap10 em').textContent,/0\.21/);
  assert.match(el('#brief10').textContent,/Web 0\.21/);
  assert.deepEqual(all('#brief10 tr[data-id]').map(r=>r.dataset.id),expectedScenes);
  assert.ok(!expectedScenes.includes('G01'));
  assert.deepEqual(labels('.study-tabs button'),['文化地图','重逢','尤里卡票根','公开设置']);
  assert.ok(!button('meet'));
  click('wiki');assert.equal(el('main h1').textContent,'文化地图');assert.equal(survey(),null);click('meet');assert.equal(survey(),null);click('survey18/renew');

  // All five fields have enough distinct, illustrated cards for three broad rounds.
  const content=w.eval(`Object.entries(areas18).map(([area,[label,...ids]])=>{
    const types=new Set();
    return {area,ids,count:ids.length,distinct:new Set(ids).size,valid:ids.every(id=>{
      const work=starterWorks[id],pair=routes18[id];
      if(!work||!work.image?.startsWith('data:image/')||!/^https?:/.test(work.source)||!work.title||!pair||new Set(pair.map(r=>r[0])).size<2)return false;
      return pair.every(([target,type,line])=>{
        types.add(type);return target!==id&&Boolean(starterWorks[target]?.title&&traits18[type]&&line.trim());});
    }),traits:types.size};
  })`);
  assert.equal(content.length,5);
  assert.equal(Object.keys(traits).length,9);
  for(const [id,title] of Object.entries({roots:'文化寻根者',live:'现场共鸣者',ethics:'立场追问者'}))assert.equal(traits[id],title);
  for(const domain of content){
    assert.ok(domain.count>=9,domain.area+' supplies three rounds');
    assert.equal(domain.count,domain.distinct);assert.ok(domain.valid,domain.area+' valid artwork, sources, routes');
    assert.ok(domain.traits>=3,domain.area+' supplies more than two directions');
  }
  for(const id of ['faye','jay','beyonce'])assert.equal(meta[id].kind,'artist');
  for(const id of ['miyazaki','woolf','shakespeare','liang'])assert.equal(meta[id].kind,'person');
  assert.equal(meta.beatles.kind,'group');assert.ok(meta.shakespeare.areas.includes('lit')&&meta.shakespeare.areas.includes('stage'));
  assert.ok(meta.liang.areas.includes('pod')&&meta.liang.areas.includes('lit'));
  assert.equal(all('.areas18 input').length,5);assert.equal(all('.areas18 :checked').length,0);
  submit();assert.ok(el('.areas18'));click('later');assert.equal(survey(),null);click('survey18/renew');

  // One known, highly rated mark changes the first trio for the same draw.
  // The profile ID and low-rated items supply no automatic votes.
  w.close();w=open('?start=onboarding');fields('stage');
  const defaultTrio=workIds();
  const familiar=['doll','hamlet','tea','shakespeare'].find(id=>!defaultTrio.includes(id));
  assert.ok(familiar);
  const familiarName=meta[familiar].title,low=familiar==='tea'?'hamlet':'tea';
  w.close();w=open('?start=onboarding');
  const db=s=>el('main .douban19 '+s);
  const dbClick=op=>{const control=db('[data-db-action="'+op+'"]');assert.ok(control,op);control.click();};
  const dbIds=()=>Array.from(w.echoDoubanIds19());
  const dbValue=(name,value)=>{
    const node=db('[name="'+name+'"]');assert.ok(node,name);node.value=value;
    node.dispatchEvent(new w.Event('input',{bubbles:true}));
  };
  db('summary').click();dbValue('doubanId19','echoes-fixture');dbClick('match');
  assert.deepEqual(dbIds(),[]);assert.ok(!db('[data-db-pick]:checked'));
  dbClick('demo');assert.deepEqual(dbIds(),[]);
  dbClick('clear');assert.deepEqual(dbIds(),[]);
  if(!el('main details.douban19').open)db('summary').click();
  choose('area','stage');
  const privateComment='只写在资料里的私人短评';
  dbValue('doubanId19','echoes-fixture');
  dbValue('doubanMarks19','《'+familiarName+'》 ★★★★★\n《'+meta[low].title+'》 ★★\n《'+meta.walden.title+'》 ★★★★★ '+privateComment);
  dbClick('match');
  assert.ok(db('[data-db-pick][value="'+familiar+'"]').checked);
  const lowPick=db('[data-db-pick][value="'+low+'"]');
  assert.ok(lowPick&&!lowPick.checked&&!lowPick.disabled);
  assert.ok(!db('[data-db-pick][value="walden"]').checked,'a comment invites review');
  assert.deepEqual(dbIds(),[],'pending matches need consent');
  dbClick('use');assert.deepEqual(dbIds(),[familiar]);assert.equal(w.echoDoubanBadge19(),'我的收藏');
  assert.equal(workIds().length,3);assert.ok(workIds().includes(familiar));
  assert.ok(workIds().every(id=>meta[id].areas.includes('stage')));
  pickWork(familiar);click('survey18/more');click('survey18/more');
  choose('route',routeIds()[0]);submit();assertEvidence(book().portrait,[familiar],1);
  const serialized=JSON.stringify(book());
  assert.ok(!serialized.includes('echoes-fixture')&&!serialized.includes(privateComment));
  w.close();w=open('?start=atlas',serialized);assert.deepEqual(dbIds(),[]);
  // Changing the session seed changes the first draw, while all cards still belong
  // to the selected domain. Restart the real questionnaire to demonstrate each draw.
  const draws=[];
  for(const seed of [42,730,6013]){
    w.close();w=open('?start=onboarding',null,key,seed);fields('film');
    const group=workIds();assert.ok(group.every(id=>meta[id].areas.includes('film')));
    draws.push(group.join(','));
  }
  assert.ok(new Set(draws).size>1,'new sessions draw different first trios');
  w.close();w=open('?start=onboarding');
  fields('stage');
  const original=workIds();click('survey18/swap');
  const changed=workIds();assert.equal(changed.length,3);
  assert.ok(changed.some(x=>!original.includes(x)),'replace the displayed trio');
  const firstChoice=changed[0];pickWork(firstChoice);
  click('survey18/back');assert.deepEqual(workIds(),changed);
  assert.ok(survey().querySelector('input[value="'+firstChoice+'"]').checked);
  pickWork(firstChoice);assert.equal(workIds().length,3);
  const nextChoice=workIds()[0];pickWork(nextChoice);
  const beforeSwap=workIds();click('survey18/swap');const afterSwap=workIds();
  assert.ok(afterSwap.some(id=>!beforeSwap.includes(id)));
  assert.ok(afterSwap.every(id=>id!==firstChoice&&id!==nextChoice));
  const thirdChoice=afterSwap[0];pickWork(thirdChoice);const initialCompare=routeIds();
  click('survey18/angles');
  assert.ok(routeIds().some(id=>!initialCompare.includes(id)),'replace focused pair');
  const finalRoute=routeIds()[0];choose('route',finalRoute);submit();
  assertEvidence(book().portrait,[firstChoice,nextChoice,thirdChoice],1);
  assert.equal(book().portrait.focus19[0].to,finalRoute);
  const retained=book().portrait.broadPicks19, broadEvidence=el('.trail19 > p').textContent;
  for(const unchosen of [...original,...beforeSwap].filter(id=>!retained.includes(id))){
    assert.ok(!broadEvidence.includes(meta[unchosen].title),'an unchosen entry was listed as a preference');
  }
  w.close();w=open('?start=onboarding');
  // A reader may enter with no declared preference and may decline all three trios.
  db('summary').click();dbClick('demo');assert.deepEqual(dbIds(),[]);
  dbClick('sample');assert.ok(dbIds().length>0);assert.equal(w.echoDoubanBadge19(),'示例收藏');
  assert.equal(workIds().length,3);
  assert.ok(workIds().some(id=>dbIds().includes(id)),'sample mode uses its own recognised titles');
  assert.ok(!book().portrait);
  const candidate=workIds().find(id=>!dbIds().includes(id));
  assert.ok(candidate,'the demo still offers new territory');pickWork(candidate);
  click('survey18/more');click('survey18/more');choose('route',routeIds()[0]);submit();
  assertEvidence(book().portrait,[candidate],1);
  w.close();w=open('?start=onboarding');assert.deepEqual(dbIds(),[]);
  click('survey18/any');
  for(let i=0;i<3;i++){
    assert.equal(workIds().length,3);
    click('survey18/more');
    assert.equal(book().portrait,undefined,'declined cards supply no preferences');
  }
  assert.equal(routeIds().length,0);assert.ok(button('survey18/restart'));
  click('survey18/back');assert.equal(workIds().length,3);click('survey18/more');
  click('survey18/restart');assert.equal(workIds().length,3);
  click('survey18/areas');fields('pod');click('survey18/more');
  // A skipped round never counts toward the evidence stored on the card.
  const one=workIds()[0];pickWork(one);click('survey18/more');
  assert.equal(routeIds().length,2);choose('route',routeIds()[0]);submit();
  assertEvidence(book().portrait,[one],1);
  w.close();w=open('?start=onboarding');
  fields('lit','stage','pod');
  const sharedBatch=trios();assert.equal(new Set(sharedBatch).size,3);
  // People and a band also work as the only familiar starting point.
  w.close();w=open('?start=onboarding');
  for(const [field,id] of Object.entries({film:'miyazaki',lit:'woolf',stage:'shakespeare',pod:'liang',music:'beatles'})){
    if(book().portrait)click('survey18/renew');
    fields(field);
    assert.equal(showBroadCard(x=>x===id),id);
    const displayed=survey().querySelector('input[value="'+id+'"]').closest('label');
    assert.ok(displayed.textContent.includes(meta[id].title)&&displayed.querySelector('img').alt);
    assert.ok(!displayed.textContent.includes('《'+meta[id].title+'》'));
    pickWork(id);click('survey18/more');click('survey18/more');
    choose('route',routeIds()[0]);submit();assertEvidence(book().portrait,[id],1);
    assert.ok(!el('.trail19').textContent.includes('《'+meta[id].title+'》'));
  }
  w.close();w=open('?start=onboarding');
  fields('music');
  const singer=showBroadCard(id=>meta[id].kind==='artist');
  assert.ok(!el('main').textContent.includes('《'+meta[singer].title+'》'));
  assert.ok(el('main').textContent.includes('歌手'));
  const musicStart=workIds();
  submit();assert.deepEqual(workIds(),musicStart,'empty answer is not progress');
  const chosen=trios((ids,i)=>i===0?singer:ids[0]);
  assert.ok(!book().portrait,'three broad choices alone do not issue a card');
  assert.equal(routeIds().length,2);
  submit();assert.ok(!book().portrait);
  const cross=routeIds();
  click('survey18/switch');
  assert.equal(routeIds().length,2);assert.ok(routeIds().every(id=>meta[id].area==='music'));
  click('survey18/switch');assert.deepEqual(routeIds(),cross);
  const route=cross[0],note='<i>声音像在我身边。</i>';
  choose('route',route);fillPrivateNote(note);submit();
  let current=book().portrait;
  assertEvidence(current,chosen,1);
  assert.equal(current.focus19[0].to,route);
  assert.ok(!el('.reverse18 .trail19').textContent.includes('《'+meta[chosen[0]].title+'》'));
  assert.deepEqual(current.areas,['music']);assert.equal(current.starterNote,note);
  assert.deepEqual(book().visits,[]);assert.deepEqual(book().marks,[]);
  el('.reverse18 summary').click();assert.ok(el('.reverse18').open);
  assert.equal(el('.private-impression i'),null);assert.match(el('.notice18').textContent,/以后/);
  click('intro/share');assert.ok(!el('main').textContent.includes(note));assert.equal(el('.reverse18'),null);
  click('intro/result');
  const before=JSON.stringify(book().portrait);
  click('survey18/renew');fields('film');pickWork(workIds()[0]);click('later');await wait();
  assert.equal(JSON.stringify(book().portrait),before);
  assert.equal(book().portraitHistory18?.length||0,0);
  const stored=JSON.stringify(book());w.close();w=open('?start=atlas',stored);
  assert.equal(el('.double18'),null);click('meet');assert.ok(el('.double18').textContent.includes(traits[current.trait]));

  // Check a second, optional focused comparison and that going back never stores a card.
  click('survey18/renew');fields('stage','pod');
  const broad=trios();
  const routes=routeIds();
  choose('route',routes[0]);
  const refine=survey().querySelector('[value="refine"]');assert.ok(refine,'optional second comparison');
  submit(refine);assert.equal(routeIds().length,2);
  const confirmation=routeIds();click('survey18/angles');
  assert.ok(routeIds().some(id=>!confirmation.includes(id)),'replace the second focused pair');
  assert.equal(JSON.stringify(book().portrait),before,'unfinished comparison cannot change current portrait');
  click('survey18/back');assert.deepEqual(routeIds(),routes);
  choose('route',routes[0]);submit(survey().querySelector('[value="refine"]'));
  choose('route',routeIds()[1]);submit();
  current=book().portrait;assertEvidence(current,broad,2);
  assert.equal(book().portraitHistory18.length,1);
  click('wiki');
  click('revisit');assert.deepEqual(labels('.reunion-views button'),['阅读记录','摘录']);
  click('marks');
  assert.equal(el('.none h2').textContent,'还没有摘录');
  click('read/f/0');
  const markButton = () => el('main [data-act="mark/0"]');
  assert.equal(markButton().title,'摘录这段');
  click('mark/0');
  assert.equal(markButton().title,'取消摘录');
  assert.match(markButton().getAttribute('aria-label'),/^取消摘录/);
  assert.match(el('#toast').textContent,/已加入「摘录」/);
  w.history.back();await wait();
  assert.equal(el('.reunion-views [aria-pressed=true]').textContent,'摘录');
  // Reopen with the same stored paragraph keys used by the previous UI.
  const withExcerpt = w.localStorage.getItem(key); w.close();
  w = open('?start=reunion', withExcerpt);
  click('marks'); assert.equal(all('main .item').length,1);
  el('main .item').click(); assert.equal(w.history.state.arg,'f');
  assert.equal(markButton().getAttribute('aria-pressed'),'true');
  click('mark/0'); assert.match(el('#toast').textContent,/已取消摘录/);
  w.history.back();await wait();
  assert.equal(all('main .item').length,0);click('revisit');
  assert.equal(all('main .evidence12').length,1);
  click('wiki');assert.ok(!el('.atlas-branches'));assert.equal(el('.double18'),null);click('meet');
  assert.ok(el('main [data-act="survey18/recent"]'));click('survey18/recent');choose('reason','story');submit();
  assert.equal(book().portrait.trait,'story');assert.equal(book().portrait.anchor.id,'f');
  assert.equal(book().portraitHistory18.at(-1).trait,current.trait);assert.ok(el('.history18'));assert.ok(el('.reverse18 [data-act="read/f/0/jump"]'));
  click('wiki');
  const prior = w.localStorage.getItem(key);
  for(const scene of expectedScenes) {
    w.showScene(scene); assert.equal(el('#code10').textContent,scene);
    assert.ok(el('main h1').textContent.trim());
  }
  w.showScene('W02');assert.equal(el('.double18'),null);click('meet');assert.match(el('.double18').textContent,/余韵收藏家/);
  w.showScene('W03');assert.match(el('.read12').textContent,/原文依据/);
  w.leaveScene();assert.equal(w.localStorage.getItem(key),prior);

  // Import a previous release's two-step card with no new evidence fields.
  w.close();w=open('?start=atlas',JSON.stringify({portrait:{starterId:'tea',nextWork:'salon',trait:'era',
    reason:'把茶馆里的话放回历史看看。',areas:['stage'],issuedAt:Date.UTC(2026,11,11),name:'旧友',tone:1}}),'echoes-book-0.18');
  click('meet');assert.match(el('.double18').textContent,/时代读者/);
  el('.reverse18 summary').click();assert.match(el('.reverse18 article').textContent,/茶馆》 → 《忽左忽右/);
  click('survey18/renew');fields('lit');const migrationPicks=trios();
  choose('route',routeIds()[0]);submit();
  assertEvidence(book().portrait,migrationPicks,1);assert.equal(book().portrait.name,'旧友');
  assert.equal(book().portraitHistory18.length,1);
  // Very early portraits use the work/pick schema and still open before a voluntary retake.
  const migrated=JSON.stringify(book());
  w.close();w=open('?start=atlas',JSON.stringify({portrait:{work:0,pick:0,name:'旧友',tone:1}}),'echoes-book-1.5');
  click('meet');assert.match(el('.plate').textContent,/细节的侦探/);click('intro/works');
  assert.ok(el('.areas18'));w.close();w=open('?start=atlas',migrated);
  click('meet');
  // Follow nine real one-anchor routes, including the three new cards.
  // This deliberately skips unfamiliar trios and, when needed, rotates the proposed pair.
  const routesByType=w.eval(`Object.entries(areas18).flatMap(([area,[, ...ids]])=>ids.slice(0,9).flatMap(from=>routes18[from].map(([to,trait,reason])=>({from,to,trait,reason,area}))))`);
  const special={roots:['hamlet','bach'],live:['tea','llewyn'],ethics:['radio','doll']};
  for(const trait of Object.keys(traits)){
    const specs=routesByType.filter(r=>r.trait===trait);
    const plan=special[trait]?specs.find(r=>r.from===special[trait][0]&&r.to===special[trait][1]):specs[0];
    assert.ok(plan,'a reachable route for '+trait);
    click('survey18/renew');fields(plan.area);
    const anchor=showBroadCard(id=>id===plan.from);
    pickWork(anchor);click('survey18/more');click('survey18/more');
    const visited=new Set();
    const offered=()=>all('main input[name="route"]').map(n=>({id:n.value,reason:n.closest('label').querySelector('.starter-caption').textContent}));
    while(!offered().some(r=>r.id===plan.to&&r.reason===plan.reason)){
      const pair=JSON.stringify(offered());
      assert.ok(!visited.has(pair),'route never offered: '+JSON.stringify(plan));visited.add(pair);
      click('survey18/angles');
    }
    choose('route',plan.to);submit();
    assert.equal(book().portrait.trait,trait);
    assertEvidence(book().portrait,[plan.from],1);
  }
  w.close();w=open('?start=atlas',migrated);
  const portraitBefore=JSON.stringify(book().portrait);
  click('revisit');click('marks');click('read/f/0');
  click('reflect/f/0');
  assert.ok(el('.from10 blockquote').textContent.trim());
  assert.ok(el('.from10 [data-act="read/f/0/jump"]'));
  click('reflectsample/detail');click('supplement');
  assert.equal(all('.read12 .evidence12').length,2);
  assert.equal(all('.newPage14').length,0);
  assert.equal(Object.keys(book().wiki12||{}).length,0);
  assert.equal(JSON.stringify(book().portrait),portraitBefore);
  click('moment/save');assert.equal(book().tickets14.length,1);
  assert.equal(Object.keys(book().wiki12||{}).length,0);
  assert.deepEqual(errors,[]);w.close();
  console.log('Passed: random draws, same-round swaps, confirmed local Douban data, fictional sample mode, three broad picks, one or two focused choices, nine reachable identities, singers, groups and cultural figures, private evidence, history, migration, reading, dialogue and '+expectedScenes.length+' review scenes.');
}
run().catch(err=>{console.error(err);process.exitCode=1;});
