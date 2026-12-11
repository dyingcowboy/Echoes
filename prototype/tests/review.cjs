const {JSDOM}=require('jsdom'),assert=require('node:assert/strict'),fs=require('fs');
const errors=[];
const dom=new JSDOM(fs.readFileSync('prototype/index.html','utf8'),{
 url:'https://echoes.invalid/',runScripts:'dangerously',
 beforeParse(w){
  w.scrollTo=w.scrollBy=w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false};
  w.addEventListener('error',e=>errors.push(e.message))
 }
});
const w=dom.window,$=s=>w.document.querySelector(s),all=s=>[...w.document.querySelectorAll(s)];
let checks=0;
function ok(v,label){assert.ok(v,label);checks++}
function click(s){const el=$(s);ok(el,s);el.click()}
const act=k=>click('[data-act="'+k+'"]'), open=()=>click('#dock10');
const scene=k=>{open();click('#reviewBody10 [data-scene="'+k+'"]')};
const local=()=>w.localStorage.getItem('echoes-review-01');
const several='H01 H02 H03 Q01 Q02 Q03 Q04 L01 L02 T01 T02 T03 T04 T05 T06 R01 R02 R03 R04 R05 R06 S01 S02 S03 S04 S05 E01 E02 B01 B02 G01 I01'.split(' ');
ok(all('#brief10 tr[data-id]').length===several.length);
act('skip');const before=local();
for(const id of several){
 scene(id);ok(!$('#review10').open);ok($('#code10').textContent===id,id);
 ok(local()===before,'isolated '+id)
}
open();click('[data-tab="brief"]');click('#brief10 [data-scene="R03"]');
ok($('#r2 .missing10')&&$('#r2 .english'));act('retry10/2');
ok(!$('.missing10')&&$('#r2').textContent.includes('没读过'));
act('mark/2');act('along/2');ok($('#along10').open);click('#suggest10');click('#follow10 button');
ok($('.from10').textContent.includes('没读过'));ok($('#code10').textContent==='Q04');act('study');
$('#lookup09').value='伊桑 没读过';click('.shelf09 .go');
ok(all('.hit09').length===1);ok(all('.past09 button').length===2);
act('forget/d/2');ok($('#forget10').open);$('#forget10').close();ok($('.hit09'));
act('forget/d/2');click('#remove10');ok($('.empty09'));act('marks');ok(!$('.item'));
scene('T05');act('paper/resume');act('paper/advance');ok(all('.stack07 .result').length===2);
act('paper/advance');ok($('.close07'));act('study');ok($('.door07').textContent.includes('专题已完成'));
scene('Q02');open();click('[data-tab="notes"]');
$('#note10').value='原话靠前 <img src="x">';$('#note10').dispatchEvent(new w.Event('input',{bubbles:true}));
ok(!$('#all10 img'));ok($('#all10').textContent.includes('Q02'));click('#close10');
scene('E01');open();click('[data-tab="notes"]');ok(!$('#note10').value);ok($('#all10').textContent.includes('原话靠前'));
click('#return10');ok($('#code10').textContent==='H03');ok(!$('.cover'));ok(local()===before);
ok(errors.length===0,errors.join('/'));console.log({checks,errors});w.close()
