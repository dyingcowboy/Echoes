// NODE_PATH="$PWD/web/node_modules" node server/tests/intro-transfer.cjs /path/to/phase4/public
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

const root = path.resolve(process.argv[2]);
const html = readFileSync(path.join(root,'index.html'),'utf8');
const w = new JSDOM(html,{url:'https://echoes.test/#/welcome',runScripts:'outside-only',pretendToBeVisual:true}).window;
const find = selector => w.document.querySelector(selector);
const entry = find('script[type=module]');
const bundle = entry.textContent;
assert(!entry.hasAttribute('src'));
assert(bundle === readFileSync(path.join(root,entry.dataset.src),'utf8'));
const params = () => new URLSearchParams(w.location.hash.split('?')[1]);
const requests = [];
w.TextDecoder = TextDecoder;
w.scrollTo = w.HTMLElement.prototype.scrollIntoView = ()=>{};
w.fetch = async (route,options) => {
  if (route==='/api/library') return Response.json({profile:{onboarding_complete:true},visits:[],turns:[],notes:[]});
  assert.equal(route,'/api/dialogue?stream=true');
  assert.equal(options.method,'POST');
  const body = JSON.parse(options.body);
  const id = String(requests.push(body));
  const turn = {id,question:body.question,answer:'回复'+id,notes:[],paragraphs:[],earlier:[]};
  return new Response(JSON.stringify({delta:turn.answer})+'\n'+JSON.stringify({turn})+'\n');
};

async function wait(test) {
  for (let i=0;i<150;i++) {
    if (test()) return;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  throw Error('Timeout '+test+' '+w.location.hash+' '+w.document.body.textContent);
}

async function send(value) {
  const field = find('.message-box textarea');
  if (value) {
    Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype,'value').set.call(field,value);
    field.dispatchEvent(new w.Event('input',{bubbles:true}));
  }
  await wait(()=>!find('.send-button').disabled);
  const id = String(requests.length+1);
  find('.send-button').click();
  await wait(()=>params().get('turn')===id && w.document.body.textContent.includes('回复'+id));
  return requests.at(-1);
}

(async()=>{
  w.eval(bundle.replaceAll('import.meta.url',JSON.stringify(w.location.href)));
  // The frame mounts just before React attaches its message listener.
  await wait(()=>find('iframe.survey') && w.document.title.startsWith('初次见面'));
  w.dispatchEvent(new w.MessageEvent('message',{
    source:find('iframe.survey').contentWindow, origin:w.location.origin,
    data:{type:'echoes-survey-done',path:'talk'}
  }));
  await wait(()=>find('.message-box textarea')?.value);
  assert.equal(params().get('intro'),'1');
  const draft = find('.message-box textarea').value;
  assert.equal(requests.length,0);
  const first = await send();
  assert.equal(first.question,draft);
  assert.equal(first.previous,null);
  assert.equal(first.from_first_visit,true);
  assert.equal(params().has('intro'),false);

  const followUp = await send('再说说那个细节。');
  assert.equal(followUp.previous,'1');
  assert.ok(!Object.hasOwn(followUp,'from_first_visit'));

  // Identical wording from the ordinary composer must not opt into the handoff.
  w.location.hash = '#/talk';
  await wait(()=>find('.partner-welcome'));
  const ordinary = await send(draft);
  assert.equal(ordinary.question,draft);
  assert.equal(ordinary.previous,null);
  assert.ok(!Object.hasOwn(ordinary,'from_first_visit'));
  assert.equal(requests.length,3);
  console.log('Phase 4 first-visit handoff, follow-up and ordinary chat passed.');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>w.close());
