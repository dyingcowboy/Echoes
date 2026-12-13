// Exercise the production reader with a private, in-memory library and a
// simulated viewport. No network, device history or paid services involved.
const {JSDOM}=require('jsdom');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||'web/dist');
const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const bundle=fs.readFileSync(path.join(root,index.match(/src="(\/assets\/[^"]+\.js)"/)[1]),'utf8');
const w=new JSDOM(index,{url:'https://echoes.test/#/read/preview',runScripts:'outside-only',pretendToBeVisual:true}).window;
const d=w.document, find=sel=>d.querySelector(sel);
const comparison='《海上花》和《悲情城市》里的饭桌，为什么越热闹越让人觉得孤单？';
const archived='《一一》里，洋洋为什么只给大人拍后脑勺？';
const library={profile:{onboarding_complete:true},issues:[
  {id:'missing',question:comparison,state:'failed'},
  {id:'old',question:comparison,state:'ready'}],visits:[{revision:'same',url:'https://example.org/related',original:archived},
  {id:'passage',revision:'essay',url:'https://journal.example/essay',title:'杨德昌的镜头',original:archived}],
  turns:[],notes:[],placements:[]};
const details='In Paterson, the bus driver writes poems between shifts.';
const copy={related:'《一一》中的孩子总带着相机。',preview:details,full:details,supplied:'《海上花》中的客人围坐在饭桌旁。',weak:'A bus drove past the window.',link:''};
let requests=[],sent;
w.scrollBy=w.scrollTo=()=>{};
w.fetch=async(route,options)=>{
  requests.push(route);
  let data;
  if(route==='/api/library') data=library;
  else if(route.startsWith('/api/visits/')) data={saved:true};
  else if(route.startsWith('/api/articles/')){
    const id=route.split('/').pop(), restricted=id==='link';
    data={id,url:'https://example.org/'+id,title:'Paterson',coverage:['weak','related'].includes(id)?'full':id,
      notice:restricted?'仅可阅读原刊导语。':'正文已对照公开原刊。',notes:[],
      paragraphs:restricted?[]:[copy[id], 'The last line.'].map((original,ordinal)=>({
        original,id:id+ordinal,translation:'译文内容'+ordinal,ordinal,marked:false}))};
  }else if(route==='/api/issues'){sent=JSON.parse(options.body);data={id:'new'};}
  else if(route==='/api/issues/new')data={id:'new',state:'ready',title:'专题',question:sent.question,sources:[]};
  else throw Error('Unexpected call '+route);
  return {ok:true,json:async()=>data};
};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(test){
  for(let i=0;i<150;i++){if(test())return;await pause(10);}
  throw Error(d.body.textContent.slice(0,240));
}
async function open(id,params=''){
  const oldLine=find('#line-'+id+'1');
  w.location.hash='#/read/'+id+params;
  await wait(()=>find('#line-'+id+'1') && find('#line-'+id+'1')!==oldLine);
  w.scrollY=0;
  find('.reader-toolbar').getBoundingClientRect=()=>({bottom:55});
  find('.reader-actions').getBoundingClientRect=()=>({top:705});
  find('#line-'+id+'1 .reader-columns').getBoundingClientRect=()=>({bottom:1200-w.scrollY});
  assert.ok(!find('.reader-trail,.reader-more,.reader-columns small'));
  assert.doesNotMatch(d.body.textContent,/AI 译文|接着往哪儿读|正文已对照公开原刊|搜索原刊/);
  assert.equal(find('.translated').textContent,'译文内容0');
  assert.ok(find('.original')&&find('[aria-label="沿这段追问"]'));
}
async function move(y,dir){
  if(dir) w.dispatchEvent(new w.WheelEvent('wheel',{deltaY:dir}));
  w.scrollY=y;
  w.dispatchEvent(new w.Event('scroll'));
  await pause(420);
}
(async()=>{
  w.eval(bundle.replaceAll('import.meta.url','"https://echoes.test/assets/module.js"'));
  await open('preview');
  await move(550,1);
  assert.ok(!find('.reader-trail'));
  await open('weak');
  await move(550,1);
  assert.ok(!find('.reader-trail'));
  await open('supplied','?issue=old');
  await move(550,1);
  assert.ok(!find('.reader-trail'));
  await open('supplied');
  await move(550,1);
  assert.equal(find('.reader-trail').hash,'#/issue/old');
  assert.equal(find('.reader-trail span').firstChild.textContent,comparison);
  await open('related');
  await move(550,1);
  assert.equal(find('.reader-trail').hash,'#/read/essay/passage');
  assert.equal(find('.reader-trail span').firstChild.textContent,archived);
  assert.equal(find('.reader-trail small').textContent,'杨德昌的镜头');
  w.location.hash='#/read/link';
  await wait(()=>find('.reader-empty'));
  assert.match(find('.reader-empty').textContent,/仅可阅读原刊导语/);
  await open('full');
  await move(550,0); // browser restored a position
  assert.ok(!find('.reader-trail'));
  await move(500,-1);
  assert.ok(!find('.reader-trail'));
  await move(0,-1);
  await move(470,1); // final line hidden behind the action bar
  assert.ok(!find('.reader-trail'));
  w.dispatchEvent(new w.KeyboardEvent('keydown',{key:'End'}));
  await move(550,0);
  assert.equal(d.querySelectorAll('.reader-trail').length,1);
  const q=find('.reader-trail').textContent;
  assert.match(q,/帕特森.*诗.*公交车/);
  assert.ok(requests.every(r=>/^\/api\/(library|articles\/|visits\/)/.test(r)));
  find('.reader-trail').click();
  await wait(()=>find('#follow-up'));
  assert.equal(find('#follow-up').value,q);
  assert.equal(sent,undefined);
  find('.reader-writing').requestSubmit();
  await wait(()=>sent);
  assert.equal(sent.origin,'full0');
  assert.equal(sent.question,q);
  console.log('OK: reading modes, source notices, end of article, previews, weak matches, related issues and opt-in anchored search.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>w.close());
