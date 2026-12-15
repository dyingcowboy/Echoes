// Offline browser checks for the same compiled questionnaire as survey-modes.cjs.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {execFileSync} = require('node:child_process');

async function checkSetup(browser,template) {
  const phone = await browser.newPage({viewport:{width:390,height:760},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  phone.setDefaultTimeout(5000);
  const images = JSON.parse(execFileSync('.venv/bin/python',['-c',
    'from echoes.onboarding import survey_template; import json,base64; print(json.dumps({k:[t,base64.b64encode(b).decode()] for k,(t,b) in survey_template()[1].items()}))'
  ],{env:{...process.env,PYTHONPATH:'server'},encoding:'utf8',maxBuffer:48*1024*1024}));
  const requests = [], errors = [];
  let releasePrint, printRequests=0;
  const delayedPrint=new Promise(resolve=>{releasePrint=resolve;});
  phone.on('pageerror',error=>errors.push(error.message));
  const serve = route=>{
    const path = new URL(route.request().url()).pathname;
    if (path==='/culture-characters.webp') {
      printRequests++;
      return delayedPrint.then(()=>route.fulfill({path:'web/public'+path}));
    }
    if (path==='/initial-visit.html') return route.fulfill({contentType:'text/html;charset=utf-8',
      body:template.replace('__READER_CARDS__',JSON.stringify({portrait:null,needsSetup:true}))});
    if (['/first-visit.css','/first-pair.css','/ulysses.png','/study.jpg'].includes(path))
      return route.fulfill({path:'web/public'+path});
    if (path.startsWith('/initial-art/')) {
      const [contentType,bytes] = images[path.split('/').pop()];
      return route.fulfill({contentType,body:Buffer.from(bytes,'base64')});
    }
    if (path==='/api/onboarding/setup') {
      const value = route.request().postDataJSON();
      requests.push(value);
      return route.fulfill({json:{initial:{},card:{source:'conversation',trait:'form',title:'形式玩家',greeting:'私信'}}});
    }
    return route.abort();
  };
  await phone.route('**/*',serve);
  const checkLayout = async ()=>{
    await phone.evaluate(async()=>{
      await Promise.all([...document.querySelectorAll('.pick img')].map(img=>img.decode()));
      const cards = document.querySelectorAll('.pick');
      if (cards.length!==2) throw Error('Expected exactly two cards');
      if (cards[0].dataset.ink===cards[1].dataset.ink) throw Error('Identical card colors');
      for (const card of cards) {
        const cue = card.querySelector('.pair-cue').getBoundingClientRect();
        const art = card.querySelector('.pair-art')?.getBoundingClientRect();
        const rect = card.getBoundingClientRect();
        const scene = card.querySelector('.pair-scene')?.getBoundingClientRect();
        if (!cue.height || cue.right>(art?.left ?? rect.right) || (scene && cue.bottom>scene.top) ||
            cue.bottom>rect.bottom || (art && art.bottom>innerHeight) || cue.bottom>innerHeight)
          throw Error('Overlapping or clipped card: '+card.textContent.trim());
      }
    });
  };
  const snap = async name=>{
    await phone.evaluate(async()=>{
      await Promise.all([...document.querySelectorAll('main img')].map(img=>img.decode()));
      if (document.documentElement.scrollWidth>innerWidth) throw Error('Horizontal overflow');
    });
    if (process.env.ECHOES_INTRO_SHOTS==='1') await phone.screenshot({path:'output/playwright/live-'+name+'.png',fullPage:true});
  };
  for(const [width,height] of [[320,510],[390,760],[1280,760]]){
    await phone.setViewportSize({width,height});
    await phone.goto('https://echoes.test/initial-visit.html?start=onboarding');
    await phone.locator('.pair-screen').waitFor();
    assert.equal(await phone.locator('.mode-intro').count(),0);
    assert.equal(await phone.locator('.pair-screen .pick').count(),2);

    if (width===320 || width===390) {
      const seen=new Set();
      for (let n=0;n<54;n++) {
        await checkLayout();
        const ids=await phone.locator('.pick').evaluateAll(nodes=>nodes.map(b=>b.dataset.workId));
        assert.notEqual(ids[0],ids[1]);
        for(const id of ids) seen.add(id);
        // Every old illustrated detail and a sample of the longer catalogue prompts.
        for (const [index,id] of ids.entries()) {
          if (id.startsWith('work:') && n>4) continue;
          await phone.locator('.pick').nth(index).click();
          await phone.locator('.pair-screen[data-step="2"]').waitFor();
          await checkLayout();
          await phone.locator('[data-setup=back]').click();
        }
        await phone.locator('[data-setup=swap]').click();
      }
      assert.equal(seen.size,107);
    }
    const opening=phone.locator('.pick[data-work-id^="work:"]').first();
    for(let i=0;i<54 && !await opening.count();i++) await phone.locator('[data-setup=swap]').tap();
    const subject=await opening.getAttribute('data-work-id');
    await snap('open-'+width);
    await opening.tap();
    await phone.locator('.pair-crumb').waitFor();
    const detail=await phone.locator('.pick').first().getAttribute('data-detail');
    await checkLayout();
    await snap('choice-'+width);
    if (width===320) assert.equal(printRequests,0);
    await phone.locator('.pick').first().tap();
    for (let step=3;step<=12;step++) {
      await phone.locator('.pair-screen[data-step="'+step+'"]').waitFor();
      await checkLayout();
      if (width===320 && step===3) assert.equal(printRequests,1);
      await snap('draw-'+width+'-'+step);
      await phone.locator('.pick').nth(step%2).tap();
    }
    await phone.locator('.culture-flip[data-face=sealed]').waitFor();
    if (width===320) {
      await phone.locator('.culture-flip').tap();
      const layers=await phone.locator('.character-print').evaluate(el=>getComputedStyle(el).backgroundImage);
      assert.match(layers,/culture-characters\.webp.*ulysses\.png/);
      await snap('slow-print');
      const printed=phone.waitForResponse('**/culture-characters.webp');
      releasePrint();
      await (await printed).finished();
      assert.equal(printRequests,1);
      await snap('ready-print');
    }
    assert.equal(requests.at(-1).trail.length,6);
    assert.equal(requests.at(-1).additional.length,2);
    assert.equal(requests.at(-1).subject,subject);
    assert.equal(requests.at(-1).detail,detail);
  }
  await phone.close();

  // A real mouse context must reach the same saved pair without touch emulation.
  const desktop=await browser.newPage({viewport:{width:1280,height:760}});
  desktop.setDefaultTimeout(5000);
  desktop.on('pageerror',error=>errors.push(error.message));
  await desktop.route('**/*',serve);
  await desktop.goto('https://echoes.test/initial-visit.html?start=onboarding');
  await desktop.locator('.pair-screen').waitFor();
  const opening=desktop.locator('.pair-screen[data-step="1"] .pick').first();
  const subject=await opening.getAttribute('data-work-id');
  await opening.click();
  await desktop.locator('[data-setup=back]').click();
  assert.equal(await opening.getAttribute('data-work-id'),subject);
  await opening.click();
  await desktop.locator('.pair-screen[data-step="2"] .pick').first().click();
  for (let i=3;i<=12;i++) await desktop.locator('.pair-screen[data-step="'+i+'"] .pick').first().click();
  await desktop.locator('.culture-flip[data-face=sealed]').waitFor();
  assert.equal(requests.length,4);
  assert(requests.every(r=>r.additional.length===2 && r.trail.length===6 && !r.mark && !r.encore));
  assert.deepEqual(errors,[]);
  await desktop.close();
}

module.exports = async function checkCards(template) {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    await checkSetup(browser,template);
    const page = await browser.newPage({viewport:{width:319,height:655},reducedMotion:'reduce'});
    page.setDefaultTimeout(5000);
    const portrait = {trait:'live',greeting:'私信',conversation:{work:'私人作品',replies:[{text:'私人回答'}]}};
    await page.route('**/*', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/initial-visit.html') return route.fulfill({contentType:'text/html;charset=utf-8',
        body:template.replace('__READER_CARDS__',JSON.stringify({portrait,portraitHistory18:[]}))});
      if (['/first-visit.css','/culture-characters.webp','/ulysses.png'].includes(path))
        return route.fulfill({path:'web/public'+path});
      return route.abort();
    });
    await page.goto('https://echoes.test/initial-visit.html?start=portrait');
    assert.equal(await page.locator('.card-actions button').count(),2);
    for (const width of [319,390,768]) {
      await page.setViewportSize({width,height:655});
      const results = await page.evaluate(() => characterOrder.flatMap(trait => [false,true].map(short => {
        showCultureCard({...data.portrait,trait});
        // A narrow fallback font may leave a single line and more room for the print.
        if(short)document.querySelector('.card-verse').textContent='一句话。';
        const bounds = selector => document.querySelector(selector).getBoundingClientRect();
        const front = bounds('.paper-front'), art = bounds('.character-print'), verse = bounds('.card-verse');
        return {trait,short,art:[art.width,art.height],square:Math.abs(art.width-art.height)<1 && art.height>100,
          fits:verse.bottom<=front.bottom-12 && verse.left>=front.left+12 && verse.right<=front.right-12};
      })));
      assert.equal(results.length,18);
      for (const result of results) assert(result.fits && result.square,JSON.stringify({width,...result}));
    }
    await page.setViewportSize({width:319,height:655});
    await page.evaluate(() => {
      showCultureCard(data.portrait);
      const draw = CanvasRenderingContext2D.prototype.fillText;
      window.ink = [];
      CanvasRenderingContext2D.prototype.fillText = function(text,...args) {
        window.ink.push(text);
        return draw.call(this,text,...args);
      };
      Object.defineProperty(navigator,'canShare',{value:()=>false,configurable:true});
    });
    await page.screenshot();
    await page.locator('[data-visit=share]').click();
    await page.locator('.static-print').waitFor();
    assert.equal(await page.getByText('分享图片').count(),0);
    const download = page.waitForEvent('download');
    await page.getByText('保存图片').click();
    const png = readFileSync(await (await download).path());
    assert.equal(png.toString('ascii',1,4),'PNG');
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[900,1250]);
    const ink = await page.evaluate(()=>window.ink.join(''));
    assert.match(ink,/你记得那句台词，也记得身旁的人听到它时，忽然安静了。/);
    assert.doesNotMatch(ink,/私信|私人/);
    await page.locator('[data-visit=returnCard]').click();
    await page.locator('[data-visit=flip]').click();
    await page.evaluate(() => {
      Object.defineProperty(navigator,'canShare',{value:({files})=>files[0].type==='image/png'});
      Object.defineProperty(navigator,'share',{value:async payload=>{
        window.sent = [Object.keys(payload),payload.files.map(file=>file.size)];
        throw new DOMException('Cancel','AbortError');
      }});
    });
    await page.locator('[data-visit=share]').click();
    await page.getByText('分享图片').click();
    assert.deepEqual(await page.evaluate(()=>window.sent),[['files'],[png.length]]);
    assert.ok(await page.getByText('保存图片').isVisible());
    console.log('Passed 9 card layouts, private PNG download and cancelled mock file share.');
  } finally {await browser.close();}
};
