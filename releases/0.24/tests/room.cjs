const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'../Echoes-Web-0.24.html'),'utf8');
const key='echoes-book-0.24';
const errors=[];
let w;
function open(query, prior, priorKey=key){
  w?.close();
  w=new JSDOM(html,{url:'https://echoes.test/?'+query,runScripts:'dangerously',pretendToBeVisual:true,beforeParse(win){
    win.scrollTo=win.HTMLElement.prototype.scrollIntoView=()=>{};
    win.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
    win.HTMLDialogElement.prototype.close=function(){this.open=false;};
    win.addEventListener('error',e=>errors.push(e.message));
    if(prior)win.localStorage.setItem(priorKey,JSON.stringify(prior));
  }}).window;
}
const query=(s)=>w.document.querySelector(s);
const all=(s)=>[...w.document.querySelectorAll(s)];
function click(act,root='main'){
  const button=query(root+' [data-act="'+act+'"]');
  assert.ok(button,act);button.click();
}
const book=()=>JSON.parse(w.localStorage.getItem(key));
const header=()=>query('main h1').textContent;
async function back(){w.history.back();await new Promise(r=>setTimeout(r,80));}
async function run(){
  open('start=study');
  assert.equal(header(),'书房');assert.ok(query('.study-spread24 .room-preview24'));
  click('room');assert.equal(header(),'我的房间');assert.equal(query('.room-piece24'),null);
  assert.match(query('nav [aria-current]').textContent,/书房/);
  click('reflect','.room-stage24');assert.equal(w.history.state.page,'reflect');
  await back();assert.equal(header(),'我的房间');click('back');await new Promise(r=>setTimeout(r,80));assert.equal(header(),'书房');
  const prior={visits:[{id:'d',i:2,at:40},{id:'p',i:1,at:60}],marks:['d:2'],public13:['paterson'],last:{id:'p',i:1},later:true};
  open('start=study',prior,'echoes-book-0.23');click('room');
  assert.equal(query('[name="roomSource24"]').value,'d:2');
  click('place24/desk/d:2');
  assert.deepEqual(book().room24.placements,{desk:'d:2'});assert.deepEqual(book().public13,prior.public13);
  assert.equal(query('.room-piece24').dataset.act,'read/d/2/jump');
  click('study','nav');assert.ok(query('.room-preview24'));assert.equal(query('.room-piece24').dataset.act,'read/d/2/jump');
  open('start=room',book());click('place24/shelf/d:2');
  assert.deepEqual(book().room24.placements,{shelf:'d:2'});
  click('place24/desk/p:1');assert.equal(all('.room-piece24').length,2);
  click('read/d/2/jump','.room-stage24');assert.equal(w.history.state.arg,'d');assert.equal(w.history.state.i,2);
  await back();click('unplace24/shelf');assert.equal(query('.room-piece24.shelf'),null);
  assert.ok(book().visits.some(v=>v.id==='d'&&v.i===2)&&book().marks.includes('d:2'));
  const before=book();open('scene=S08',before);assert.equal(query('#code10').textContent,'S08');
  click('place24/desk/d:2');assert.deepEqual(book(),before);
  open('scene=S07');assert.equal(query('#code10').textContent,'S07');assert.equal(query('.room-piece24'),null);
  assert.deepEqual(errors,[]);
  console.log('Passed study landing, clickable illustration and cat, return, previous release, suggestion, placement, move, full room, reopening sources, removing, privacy and isolated review.');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>w?.close());
