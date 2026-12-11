const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'Echoes-Web-0.18.html'), 'utf8');
const prd = fs.readFileSync(path.join(root, 'Echoes-PRD-0.18.md'), 'utf8');
const key = 'echoes-book-0.18';
const errors = [];
function open(start, saved) {
  return new JSDOM(html, {url:'https://echoes.test/'+start,runScripts:'dangerously',pretendToBeVisual:true,
    beforeParse(w) {
      w.addEventListener('error', e => errors.push(e.message));
      w.scrollTo = w.HTMLElement.prototype.scrollIntoView = () => {};
      w.HTMLDialogElement.prototype.showModal = function(){this.open=true;};
      w.HTMLDialogElement.prototype.close = function(){this.open=false;};
      if(saved)w.localStorage.setItem('echoes-book-0.17', saved);
    }
  }).window;
}
async function run() {
  let w = open('?start=study');
  const el = selector => w.document.querySelector(selector);
  const all = selector => [...w.document.querySelectorAll(selector)];
  const click = action => {
    const b = el('main [data-act="'+action+'"]') || el('nav [data-act="'+action+'"]');
    assert.ok(b, 'Missing '+action);
    b.click();
  };
  const heading = () => el('main h1').textContent;
  const wait = () => new Promise(resolve => setTimeout(resolve,40));
  const labels = selector => all(selector).map(b=>b.textContent);
  const book = () => JSON.parse(w.localStorage.getItem(key) || '{}');
  const expectedScenes = [...prd.matchAll(/^\| ([A-Z]\d\d) \|/gm)].map(m=>m[1]);
  assert.match(el('.cap10 em').textContent,/0\.18/);
  assert.match(el('#brief10').textContent,/Web 0\.18/);
  assert.deepEqual(all('#brief10 tr[data-id]').map(r=>r.dataset.id),expectedScenes);
  assert.ok(!expectedScenes.includes('G01'));
  assert.deepEqual(labels('.study-tabs button'),['文化地图','重逢','尤里卡票根','公开设置']);
  assert.ok(!el('main [data-act="meet"]'));
  click('wiki'); assert.equal(heading(),'文化地图');
  // Each first-round field can lead to all six identities via distinct second-round works.
  const coverage=w.eval(`Object.values(areas18).map(([, ...ids])=>{
    const types=new Set();
    for(const id of ids){
      const pair=routes18[id];
      if(pair.length!==2||pair[0][0]===pair[1][0])return 0;
      for(const [target,type,line] of pair){
        if(target===id||!starterWorks[target]?.image||!traits18[type]||!line.trim())return 0;
        types.add(type);
      }
    }
    return types.size;
  })`);
  assert.deepEqual(Array.from(coverage),[6,6,6,6,6]);
  const submit=()=>el('.starter-form').requestSubmit();
  const check=val=>{const n=el('.starter-form [value="'+val+'"]');assert.ok(n,val);n.checked=true;};
  const fields=(...ids)=>{all('.areas18 :checked').forEach(c=>c.checked=false);ids.forEach(check);submit();};
  const pick=id=>{check(id);submit();};
  const reason=(id,note='')=>{const route={era:'salon',world:'franken',echo:'bach'}[id];
    check(el('[name=route]')?route:id);el('.starter-form').elements.impression.value=note;
    el('.starter-form').elements.occasion.value='独处的时候';submit();};
  const note='<i>散场时台上空了。</i>';
  assert.equal(all('.areas18 input').length,5);assert.equal(all('.areas18 :checked').length,0);
  submit();assert.ok(el('.areas18'));click('later');assert.ok(!el('.starter-form'));click('meet');
  for(const [area,ids] of Object.entries({music:['bach','miles','blue'],film:['llewyn','paterson','blood'],lit:['walden','flatland','franken'],stage:['tea','hamlet','doll'],pod:['radio','salon','invisible']})){
    fields(area);assert.deepEqual(all('[name=work]').map(i=>i.value),ids);
    assert.ok(all('.starter-frame img').every(img=>img.src.startsWith('data:image/jpeg;base64,')));
    click('survey18/areas');
  }
  fields('pod','stage');const first=all('[name=work]').map(x=>x.value);
  click('survey18/more');const second=all('[name=work]').map(x=>x.value);
  assert.equal(new Set([...first,...second]).size,6);
  click('survey18/areas');click('survey18/any');assert.equal(all('[name=work]').length,3);
  click('survey18/areas');fields('stage');submit();assert.equal(all('[name=work]').length,3);
  pick('tea');assert.deepEqual(all('[name=route]').map(n=>n.value),['salon','paterson']);
  click('survey18/switch');assert.deepEqual(all('[name=route]').map(n=>n.value),['hamlet','doll']);
  click('survey18/switch');click('survey18/back');assert.ok(el('[name=work][value=tea]').checked);pick('tea');
  submit();assert.ok(!book().portrait);reason('era',note);assert.equal(book().portrait.nextWork,'salon');
  assert.match(el('.reverse18 article').textContent,/茶馆》 → 《忽左忽右/);
  assert.match(el('.plate').textContent,/时代读者/);assert.match(el('.notice18').textContent,/以后/);
  assert.deepEqual(book().portrait.areas,['stage']);assert.equal(book().visits.length,0);assert.equal(book().marks.length,0);
  el('.reverse18 summary').click();assert.ok(el('.reverse18').open);assert.match(el('.reverse18 article').textContent,/情感结构/);
  assert.equal(el('.private-impression i'),null);assert.equal(book().portrait.starterNote,note);
  click('intro/share');assert.ok(!el('main').textContent.includes(note));assert.ok(!el('.reverse18'));
  click('intro/result');click('survey18/renew');fields('music');pick('blue');click('later');await wait();
  assert.equal(book().portrait.trait,'era');assert.equal(book().portraitHistory18?.length||0,0);
  const saved=JSON.stringify(book());w.close();w=open('?start=atlas',saved);
  assert.match(el('.starter-result').textContent,/时代读者/);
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
  click('wiki');assert.ok(!el('.atlas-branches'));
  assert.ok(el('main [data-act="survey18/recent"]'));click('survey18/recent');reason('story');
  assert.equal(book().portrait.trait,'story');assert.equal(book().portrait.anchor.id,'f');
  assert.equal(book().portraitHistory18[0].trait,'era');assert.ok(el('.history18'));assert.ok(el('.reverse18 [data-act="read/f/0/jump"]'));
  click('wiki');
  const prior = w.localStorage.getItem(key);
  for(const scene of expectedScenes) {
    w.showScene(scene); assert.equal(el('#code10').textContent,scene);
    assert.ok(heading().length);
  }
  w.showScene('W02');assert.match(el('.starter-result').textContent,/余韵收藏家/);
  w.showScene('W03');assert.match(el('.read12').textContent,/原文依据/);
  w.leaveScene();assert.equal(w.localStorage.getItem(key),prior);
  for(const [work,type,title] of [['flatland','world','可能世界的旅人'],['walden','echo','余韵收藏家']]){
    click('survey18/renew');fields('lit');pick(work);reason(type);
    assert.equal(el('.plate h2').textContent,title);click('wiki');
  }
  w.close();w=open('?start=atlas',JSON.stringify({portrait:{work:0,pick:0,name:'旧友',tone:1}}));
  assert.match(el('.starter-result').textContent,/细节的侦探/);click('meet');click('intro/works');
  fields('lit');pick('flatland');reason('world');assert.equal(book().portrait.name,'旧友');
  click('wiki');const portraitBefore=JSON.stringify(book().portrait);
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
  console.log('Study, map, portrait, reading history, marks, legacy data and '+expectedScenes.length+' review scenes passed.');
}
run().catch(err=>{console.error(err);process.exitCode=1;});
