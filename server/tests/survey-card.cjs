// Offline browser checks for the same compiled questionnaire as survey-modes.cjs.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');

async function checkSetup(browser,template) {
  const phone = await browser.newPage({viewport:{width:390,height:760},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  phone.setDefaultTimeout(5000);
  const images = JSON.parse(template.match(/const pairGroups=.*?, pairImages=(\{[^\n]+\});/)[1]);
  const requests = [], errors = [];
  phone.on('pageerror',error=>errors.push(error.message));
  const serve = route=>{
    const path = new URL(route.request().url()).pathname;
    if (path==='/initial-visit.html') return route.fulfill({contentType:'text/html;charset=utf-8',
      body:template.replace('__READER_CARDS__',JSON.stringify({portrait:null,needsSetup:true}))});
    if (['/first-visit.css','/first-pair.css','/ulysses.png','/study.jpg'].includes(path))
      return route.fulfill({path:'web/public'+path});
    const id = Object.keys(images).find(key=>images[key]===path);
    if (id) return route.fulfill({path:'prototype/literary-intro/'+(images[id+'-sketch']?'posters':'photos')+'/'+id+'.jpg'});
    if (path==='/api/onboarding/douban') {
      return route.fulfill({json:{entries:[{title:'盗梦空间',status:'看过'}]}});
    }
    if (path==='/api/onboarding/select') {
      const body = route.request().postDataJSON();
      return route.fulfill({json:{subject:body.choice?'starry':'interstellar'}});
    }
    if (path==='/api/onboarding/setup') {
      const value = route.request().postDataJSON();
      requests.push(value);
      const initial = {...value,name:'重庆森林',focus:'那盘磁带',interest:'听一首歌里的心事',
        portrait:{trait:'echo',title:'余韵收藏家',lead:'找那些让一首歌替人说出心事的电影。'}};
      if (value.encore) initial.encore = {...value.encore,name:'星月夜',trait:'form',title:'形式玩家',interest:'看冷暖色怎样交锋'};
      return route.fulfill({json:{initial}});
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
        const art = card.querySelector('.pair-art').getBoundingClientRect();
        const scene = card.querySelector('.pair-scene')?.getBoundingClientRect();
        if (!cue.height || cue.right>art.left || (scene && cue.bottom>scene.top) || art.bottom>innerHeight)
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
    const ticket=phone.getByRole('button',{name:'去挑卡片'});
    await ticket.waitFor();
    await snap('welcome-'+width);
    const bounds=await ticket.boundingBox();
    assert(bounds.y + bounds.height <= height && bounds.height>=44,'Greeting button at '+width);
    if (width===1280) await ticket.click();
    else await ticket.tap();
    await phone.locator('.pair-screen').waitFor();
    assert.equal(await phone.locator('.pair-screen .pick').count(),2);

    if (width===320 || width===390) {
      const seen = new Set();
      for (let group=0; group<12; group++) {
        await checkLayout();
        const id = await phone.locator('.pick .pair-art').first().getAttribute('data-photo');
        seen.add(id);
        if (width===390 && process.env.ECHOES_INTRO_SHOTS==='1') await snap('group-'+id);
        for (const choice of [0,1]) {
          await phone.locator('.pick').nth(choice).tap();
          await phone.locator('.pair-crumb').waitFor();
          await checkLayout();
          await phone.locator('[data-setup=back]').tap();
        }
        await phone.locator('[data-setup=swap]').tap();
      }
      assert.equal(seen.size,12);
    }
    for(let i=0;i<12 && !await phone.locator('.pick [data-photo=chungking]').count();i++) {
      await phone.locator('[data-setup=swap]').tap();
    }
    await snap('open-'+width);
    await phone.locator('.pick').first().tap();
    await phone.locator('.pair-crumb').waitFor();
    await snap('choice-'+width);
    await phone.locator('.pick').first().tap();
    await phone.locator('.setup-review').waitFor();
    await snap('review-'+width);
    await phone.locator('[data-setup=bonus]').tap();
    await phone.locator('.pair-crumb').waitFor();
    assert.match(await phone.locator('.pair-progress').textContent(),/AI 加映/);
    assert.equal(await phone.locator('.pair-crumb [data-photo=starry]').count(),1);
    await checkLayout();
    await snap('bonus-'+width);
    await phone.locator('.pick').last().tap();
    await phone.locator('.encore-pick').waitFor();
    await snap('extra-'+width);
    if (width!==1280) {
      await phone.locator('[data-setup=save]').tap();
      await phone.locator('.encore-note').waitFor();
      assert.match(await phone.locator('.encore-note').textContent(),/形式玩家/);
      await snap('encore-saved-'+width);
      await phone.goto('https://echoes.test/initial-visit.html?start=onboarding');
      await ticket.press('Enter');
      await phone.locator('[data-setup=extras]').tap();
      await phone.locator('#setup-id').fill('sample');
      await phone.locator('.setup-import button').tap();
      await phone.locator('[data-mark="0"]').tap();
      await snap('ai-start-'+width);
      await phone.locator('[data-setup=aiStart]').tap();
      await phone.locator('.pair-source').waitFor();
      assert.match(await phone.locator('.pair-source').textContent(),/AI 选题/);
      await checkLayout();
      assert.match(await phone.locator('.pair-source').textContent(),/盗梦空间/);
      assert.match(await phone.locator('.pair-choices').textContent(),/星际穿越/);
      await snap('personalized-'+width);
    } else await phone.locator('[data-setup=dropBonus]').tap();
  }
  await phone.setViewportSize({width:390,height:760});
  await phone.locator('[data-setup=save]').tap();
  await phone.locator('.setup-saved').waitFor();
  await snap('saved');
  const base = {subject:'chungking',detail:'tape',mark:null};
  const extra = {...base,encore:{subject:'starry',detail:'hong-kong'}};
  assert.deepEqual(requests,[extra,extra,base]);
  await phone.close();

  // A real mouse context must reach the same saved pair without touch emulation.
  const desktop=await browser.newPage({viewport:{width:1280,height:760}});
  desktop.setDefaultTimeout(5000);
  desktop.on('pageerror',error=>errors.push(error.message));
  await desktop.route('**/*',serve);
  await desktop.goto('https://echoes.test/initial-visit.html?start=onboarding');
  await desktop.getByRole('button',{name:'去挑卡片'}).click();
  const film=desktop.locator('.pick [data-photo=chungking]');
  for (let i=0;i<12 && !await film.count();i++) await desktop.locator('[data-setup=swap]').click();
  await film.click();
  await desktop.locator('[data-setup=back]').click();
  await film.click();
  await desktop.locator('.pick [data-photo=tape]').click();
  await desktop.locator('[data-setup=save]').click();
  await desktop.locator('.setup-saved').waitFor();
  assert.deepEqual(requests,[extra,extra,base,base]);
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
