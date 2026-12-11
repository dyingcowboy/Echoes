// The PRD matrix supplies every scene's label, action and acceptance outcome.
const matrix = [...document.querySelectorAll('#brief10 tr[data-id]')].map(tr=>Array.from(tr.cells,c=>c.textContent.trim()));
const notesKey='echoes-1-review-notes', previewKey='echoes-1-preview';
const review=$('#review10'), dock=$('#dock10'), reviewBody=$('#reviewBody10');
const member=data;
let preview=null, savedView=null, notes={}, tab='scenes', reviewCode;
try{notes=JSON.parse(localStorage.getItem(notesKey)||'{}')}catch{}
function emptyBook(){return {visits:[],marks:[],mode:'bi',last:null,skipped:false}}
function keepPreview(){
 try{sessionStorage.setItem(previewKey,JSON.stringify({preview,savedView}))}catch{}
}
function restoreBook(st){
 if(st.demo10 && !preview){
  try{
   const s=JSON.parse(sessionStorage.getItem(previewKey)||'{}');
   preview=s.preview;savedView=s.savedView
  }catch{}
  if(!preview)preview=emptyBook()
 }
 data=st.demo10?preview:member
}
function code10(){
 const j=data.dossier, v=view;
 switch(v.page){
  case 'home': return data.skipped?'H03':data.last?'H02':'H01';
  case 'ask': return v.anchor?'Q04':!v.q?'Q01':$('.result')?'Q02':'Q03';
  case 'find':return $('.results .item')?'L01':'L02';
  case 'paper':return j?.hold==='pause'?'T04':j?.hold==='error'?'T05':['T01','T02','T03','T06'][j?.step||0];
  case 'read':return !books[v.arg].rows.length?'R04':v.failed?'R03':data.mode==='en'?'R05':data.mode==='zh'?'R06':data.marks.some(m=>m.startsWith(v.arg+':'))?'R02':'R01';
  case 'study':return v.lookup?($('.hit09')?'S03':'S04'):v.sparkFocus&&!data.spark?'E01':data.visits.length||data.dossier||data.portrait?'S02':'S01';
  case 'marks':return 'S05';
  case 'eureka':return 'E02';
  case 'walk':return 'G01';
  case 'meet':return ['detail','works'].includes(v.stage)?'B01':'B02';
  case 'edition':return 'I01';
  case 'compare':return 'R02';
  default:return 'H01'
 }
}
function sync10(){
 const code=code10();
 $('#code10').textContent=code;
 $('#flag10').textContent=view.demo10?'样例':'评审';
 dock.classList.toggle('testing',!!view.demo10);
 dock.title='切换场景、查看需求或记修改意见 · '+code
}
function showScene(id){
 if(!matrix.some(m=>m[0]===id))return;
 if(!view.demo10)savedView={...view,y:scrollY};
 const d=emptyBook(),state={page:'home',depth:0,demo10:true};
 const seen=(arg='d',i=2,q=dossierQ)=>{
  d.visits.push({id:arg,i,q,at:Date.now()-86400000});d.last={id:arg,i}
 };
 if(id==='H02')seen();
 if(id==='H03')d.skipped=true;
 if(id.startsWith('Q')){
  state.page='ask';
  if(id==='Q02')state.q=prompts[0];
  if(id==='Q03')state.q='有没有关于雨夜火车的访谈？';
  if(id==='Q04'){
   seen();Object.assign(state,{anchor:{id:'d',i:2},q:'他们到底读过荷马原著吗？',parent:dossierQ});
   d.visits[0].queries=[dossierQ,state.q]
  }
 }
 if(id.startsWith('L'))Object.assign(state,{page:'find',arg:id==='L01'?'科恩兄弟':'https://example.org/interview'});
 if(id.startsWith('T')){
  state.page='paper';
  const step=[0,0,1,2,1,1,3][+id.slice(1)];
  d.dossier={step,until:Date.now()+delays07[step%3],hold:id==='T04'?'pause':id==='T05'?'error':''}
 }
 if(id.startsWith('R')){
  Object.assign(state,{page:'read',arg:id==='R04'?'v':'d',i:id==='R04'?0:2,jump:true,question:dossierQ});
  if(id==='R02')d.marks=['d:2'];
  if(id==='R03')state.failed=true;
  if(id==='R05')d.mode='en';
  if(id==='R06')d.mode='zh'
 }
 if(id.startsWith('S')){
  state.page=id==='S05'?'marks':'study';
  if(id!=='S01')seen();
  if(id==='S02'){seen('f',3);d.dossier={step:3,hold:'',until:0}}
  if(id==='S03')state.lookup='伊桑 没读过';
  if(id==='S04')state.lookup='红色手推车';
  if(id==='S05')d.marks=['d:2']
 }
 if(id.startsWith('E')){
  seen('f',0,prompts[1]);seen('p',1,prompts[3]);d.later=true;
  state.page=id==='E01'?'study':'eureka';state.sparkFocus=true;
  if(id==='E02')d.spark='saved'
 }
 if(id.startsWith('B')){
  state.page='meet';
  if(id==='B02'){state.stage='result';state.draft={work:1,pick:0,name:'Ulysses',tone:0}}
 }
 if(id==='I01')state.page='edition';
 if(id==='G01'){seen('f',3);seen();state.page='walk'}
 preview=d;keepPreview();
 review.close();
 history[view.demo10?'replaceState':'pushState'](state,'');
 paint(state,true);
 if(state.sparkFocus)$('.spark')?.scrollIntoView({block:'center'});
 sync10()
}
function leaveScene(){
 const st=savedView||{page:'home',depth:0};
 review.close();history.replaceState(st,'');paint(st,true)
}
function showReview(t){
 tab=t;
 if(!review.open){reviewCode=code10();review.showModal()}
 const [code,name,how,outcome]=matrix.find(m=>m[0]===reviewCode)||matrix[0];
 const active=Object.entries(notes).filter(([,v])=>v.trim());
 $('#noteCount10').textContent=active.length?' '+active.length:'';
 for(const b of review.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',b.dataset.tab===tab);
 $('#brief10').hidden=t!=='brief';
 reviewBody.hidden=t==='brief';
 $('#return10').hidden=!view.demo10;
 $('#current10').textContent=(view.demo10?'独立样例':'自由体验')+'　/　'+code+'　'+name;
 if(tab==='scenes'){
  let groups='';
  for(const [letter,label] of Object.entries({H:'发现',Q:'问回响',L:'来源',T:'深度研究',R:'阅读',S:'我的书房',E:'尤里卡时刻',B:'书房初见',G:'私人漫游',I:'私人特刊'})){
   groups+='<section><h3>'+label+'</h3><div class="sceneGrid">'+matrix.filter(m=>m[0][0]===letter).map(([k,n,a,b])=>'<button data-scene="'+k+'" aria-pressed="'+(code===k)+'" title="'+esc(a+' · '+b)+'"><i>'+k+'</i> '+esc(n.split(' · ')[1])+'</button>').join('')+'</div></section>'
  }
  reviewBody.innerHTML='<div class="tip10"><b>'+esc(how)+'</b><p>'+esc(outcome)+'</p></div><small>选择编号从样例起点体验。重新选择会重置样例，个人进度不受影响。</small>'+groups
 }else if(tab==='notes'){
  reviewBody.innerHTML='<label for="note10">给 '+code+' '+name+' 留下修改意见</label><textarea id="note10" maxlength="3000" placeholder="比如：先让我看到导演的原话，把导读再往下放一点。">'+esc(notes[code]||'')+'</textarea><div class="row between"><small role="status" id="local10">自动保存在本机，不会发送。</small><button id="copy10">复制全部意见</button></div><div id="all10"></div>';
  noteList()
 }
 $('#scroll10').scrollTop=0
}
function feedback(){
 return matrix.filter(([k])=>notes[k]?.trim()).map(([k,n])=>k+' '+n+'\n'+notes[k].trim()).join('\n\n')
}
function noteList(){
 const count=matrix.filter(([k])=>notes[k]?.trim()).length;
 $('#noteCount10').textContent=count?' '+count:'';
 $('#copy10').disabled=!count;
 $('#all10').innerHTML=count?'<h3>全部意见 · '+count+'</h3><pre>'+esc(feedback())+'</pre>':''
}
dock.onclick=()=>showReview('scenes');
review.addEventListener('input',e=>{
 if(e.target.id!=='note10')return;
 notes[reviewCode]=e.target.value;
 try{localStorage.setItem(notesKey,JSON.stringify(notes));$('#local10').textContent='已存本机 · 复制后可发给我'}
 catch{$('#local10').textContent='无法存储，请及时复制'}
 noteList()
});
review.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.scene)showScene(b.dataset.scene);
 if(b.dataset.tab)showReview(b.dataset.tab);
 if(b.id==='close10')review.close();
 if(b.id==='return10')leaveScene();
 if(b.id==='copy10'){
  try{await navigator.clipboard.writeText('回响 1.1 · 评审意见\n\n'+feedback());$('#local10').textContent='已复制，可以粘贴到对话'}
  catch{
   const range=document.createRange();range.selectNodeContents($('#all10 pre'));
   const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);
   $('#local10').textContent='已选中下方意见，请手动复制'
  }
 }
});
document.addEventListener('keydown',e=>{
 if(e.key.toLowerCase()==='r'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!document.querySelector('dialog[open]')&&!e.target.closest('input,textarea,[contenteditable]'))showReview('scenes')
});
function askFrom(i){
 const anchor={id:reader,i},row=books[reader].rows[i];
 $('#from10').textContent=sources[reader][0]+'  /  '+row[0];
 $('#quote10').textContent=row[2];
 $('#follow10 input').value='';
 $('#suggest10').textContent=({d:'他们到底读过荷马原著吗？',p:prompts[3],n:'导演贾木许怎样谈这些日常细节？',f:i>=2?prompts[0]:prompts[1],c:prompts[1],b:prompts[2]})[reader];
 $('#suggest10').onclick=()=>{$('#follow10 input').value=$('#suggest10').textContent;$('#follow10 input').focus()};
 $('#follow10').onsubmit=e=>{
  e.preventDefault();const q=$('#follow10 input').value.trim();if(!q)return;
  const parent=view.question||books[reader].title;
  visit(reader,i);
  const v=data.visits.find(v=>v.id===reader&&v.i===i);
  v.queries=[...new Set([...questions09(v).reverse(),q])];save();
  $('#along10').close();
  history.replaceState({...view,y:scrollY},'');
  const st={page:'ask',q,parent,anchor,depth:view.depth+1,demo10:view.demo10};
  history.pushState(st,'');paint(st)
 };
 $('#along10').showModal()
}
function forget10(id,i){
 $('#forgetName10').textContent=books[id].rows[i][0];
 $('#remove10').onclick=()=>{
  const same=v=>v?.id===id&&v.i===i;
  data.visits=data.visits.filter(v=>!same(v));
  data.marks=data.marks.filter(m=>m!==id+':'+i);
  if(same(data.last))data.last=[...data.visits].sort((a,b)=>b.at-a.at)[0]||null;
  if(same(data.trail))delete data.trail;
  save();$('#forget10').close();study();sync10();toast('已移除这段足迹')
 };
 $('#forget10').showModal()
}
function retry10(i){
 const before=$('#r'+i).getBoundingClientRect().top;
 view.failed=false;history.replaceState(view,'');
 $('.reading').innerHTML=paragraphs(reader);
 window.scrollBy(0,$('#r'+i).getBoundingClientRect().top-before);
 toast('本段译文已恢复');sync10()
}
