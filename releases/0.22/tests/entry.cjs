const {JSDOM}=require('jsdom');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../Echoes-Web-0.22.html'),'utf8');
const key='echoes-book-0.22';
function open(query='',saved=null,savedKey=key){
  return new JSDOM(html,{url:'https://echoes.test/'+query,runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
    w.scrollTo=w.HTMLElement.prototype.scrollIntoView=()=>{};
    if(saved)w.localStorage.setItem(savedKey,JSON.stringify(saved));
  }}).window;
}
let w=open();
const find=s=>w.document.querySelector(s);
const act=id=>{const b=find('main [data-act="'+id+'"]')||find('header [data-act="'+id+'"]');assert.ok(b,id);b.click();};
const page=()=>w.history.state.page;
const book=()=>JSON.parse(w.localStorage.getItem(key)||'{}');
const survey=()=>find('main .starter-form');
assert.equal(page(),'meet');assert.equal(find('h1').textContent,'初次见面');assert.ok(survey());assert.ok(!find('nav .here'));
act('later');assert.equal(page(),'home');assert.equal(book().later,true);
let saved=book();w.close();w=open('',saved);assert.equal(page(),'home');
act('study');act('wiki');assert.equal(survey(),null);assert.equal(find('.double18'),null);assert.match(find('.atlas-note21').textContent,/慢慢积累/);
act('meet');assert.equal(survey(),null);assert.equal(find('h1').textContent,'文化画像');act('survey18/renew');assert.ok(survey());act('later');assert.equal(survey(),null);assert.equal(find('h1').textContent,'文化画像');
act('wiki');act('home');
const search=find('form.finder');search.elements.q.value='为什么导演会喜欢长镜头？';search.requestSubmit();
assert.equal(page(),'ask');assert.deepEqual(book().roamQuestions21,['为什么导演会喜欢长镜头？']);assert.ok(!book().portrait);
act('study');act('wiki');assert.match(find('.atlas-note21').textContent,/提出的问题/);assert.doesNotMatch(find('.atlas-note21').textContent,/读过的内容/);
w.eval("go('read/f/0/jump')");w.eval("go('wiki')");assert.match(find('.atlas-note21').textContent,/读过的内容和提出的问题/);
assert.ok(!find('.double18')&&!survey());
w.close();w=open('?start=atlas');assert.equal(page(),'wiki');assert.ok(!survey());w.close();
w=open();act('survey18/any');
for(let i=0;i<3;i++){survey().querySelector('[name=work]').click();survey().requestSubmit();}
survey().querySelector('[name=route]').click();survey().requestSubmit();
assert.ok(find('.plate18')&&find('.reverse18'));find('.reverse18 summary').click();assert.ok(find('.reverse18').open);
assert.deepEqual(book().visits,[]);assert.ok(!book().roamQuestions21);
act('intro/share');assert.ok(!find('.reverse18'));act('intro/result');act('home');assert.equal(page(),'home');
saved=book();w.close();w=open('',saved,'echoes-book-0.20');assert.equal(page(),'home');
act('study');act('wiki');assert.match(find('.atlas-note21').textContent,/慢慢积累/);assert.ok(!find('.double18'));act('meet');assert.ok(find('.double18'));
assert.equal(w.eval('data.portrait.trait'),saved.portrait.trait);
w.close();
console.log('Passed first launch, skip, return, separate map and profile views, reading and questions, both card faces, share and migrated storage.');
