const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const html = fs.readFileSync(path.join(__dirname, '../Echoes-Web-0.21.html'), 'utf8');
const dom = new JSDOM(html, {
  url: 'https://echoes.test/?start=onboarding', runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) {
    let seed=14045;
    w.Math.random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
    w.scrollTo = w.HTMLElement.prototype.scrollIntoView = () => {};
  }
});
const { window: w } = dom;
const doc = w.document;
const find = selector => doc.querySelector(selector);
const check = (name, value) => find('input[name="'+name+'"][value="'+value+'"]').click();
const ids = () => Array.from(doc.querySelectorAll('input[name="work"]'), n=>n.value);
const submit = () => find('form.starter-form button[type="submit"]').click();
const action = name => find('[data-act="'+name+'"],[data-a="'+name+'"],[data-action="'+name+'"]').click();
const labels = w.eval('Object.fromEntries(Object.entries(tasteTags20).map(([tag,row])=>[tag,row.ids]))');
const areas = w.eval('Object.fromEntries(Object.entries(areas18).map(([area,rows])=>[area,rows.slice(1)]))');
const errors = [];
w.addEventListener('error', e => errors.push(e.message));
assert.equal(doc.querySelectorAll('[name="taste20"]').length,22);
assert.equal(doc.querySelectorAll('.taste-cloud20:first-of-type [name="taste20"]').length>=12,true);
assert.equal(doc.querySelectorAll('[name="taste20"]:checked').length,0);
assert.ok(find('.taste-form20').compareDocumentPosition(find('.douban19')) & w.Node.DOCUMENT_POSITION_FOLLOWING);
check('taste20','city');
check('taste20','auteur');
const union = new Set([...labels.auteur,...labels.city]);
assert.ok(find('[data-matched20]').textContent.includes(String(union.size)));
check('taste20','auteur');check('taste20','city');
assert.equal(find('[data-matched20]').textContent,'');
check('taste20','auteur');check('taste20','city');
submit();
assert.ok(ids().every(id=>union.has(id)));
const previous = ids();
action('survey18/swap');
assert.ok(ids().every(id=>union.has(id)&&!previous.includes(id)));
action('survey18/areas');
assert.deepEqual(Array.from(doc.querySelectorAll('[name="taste20"]:checked'), n=>n.value).sort(),['auteur','city']);
check('taste20','city');check('taste20','auteur');check('taste20','opera');
submit();
assert.ok(labels.opera.every(id=>ids().includes(id)));
action('survey18/areas');check('area','music');
assert.match(find('[data-matched20]').textContent,/没有相关卡/);
submit();assert.ok(ids().every(id=>areas.music.includes(id)));
action('survey18/areas');action('survey18/any');
assert.deepEqual(Array.from(w.eval('survey18().tags20')),[]);
action('survey18/areas');check('taste20','books');
find('[data-db-action="demo"]').click();find('[data-db-action="sample"]').click();
assert.deepEqual(Array.from(w.eval('survey18().tags20')),['books']);
assert.ok(ids().every(id=>labels.books.includes(id)));
assert.ok(ids().includes('walden'));
for(let i=0;i<3;i++){check('work',ids()[0]);submit();}
const destination = find('input[name="route"]');
check('route',destination.value);submit();
const profile = JSON.parse(w.localStorage.getItem('echoes-book-0.21')).portrait;
assert.ok(profile.trait&&profile.focus19.length===1&&profile.broadPicks19.length===3);
assert.ok(!Object.hasOwn(profile,'tags20'));
action('survey18/renew');
find('[data-db-action="clear"]').click();
assert.equal(w.echoDoubanIds19().length,0);
const stats=w.eval(`(()=>{
  const metrics={open:new Set(),tags:0,featured:0};
  for(const [tag,row] of Object.entries(tasteTags20)){
    for(let i=0;i<16;i++){
      const q={};resetSurvey19(q,[],[tag]);const first=visibleWorks18(q);
      if(first.filter(id=>row.ids.includes(id)).length!==Math.min(3,row.ids.length))throw Error(tag);
    }
    metrics.tags++;
  }
  for(let i=0;i<350;i++){
    const q={};resetSurvey19(q,[],[]);const group=visibleWorks18(q);
    group.forEach(id=>metrics.open.add(id));metrics.featured+=group.filter(id=>featured20.has(id)).length;
  }
  return [metrics.tags,metrics.open.size,metrics.featured];
})()`);
assert.equal(stats[0],22);assert.equal(stats[1],85);assert.equal(stats[2],700);
assert.deepEqual(errors,[]);
console.log('Passed opening tags, union matches, swaps, scarce and empty combinations, domain limits, selective Douban start, profile evidence, and 85 reachable cards.');
dom.window.close();
