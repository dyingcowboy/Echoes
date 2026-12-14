// Offline browser checks for the same compiled questionnaire as survey-modes.cjs.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');

module.exports = async function checkCards(template) {
  const browser = await chromium.launch({channel:'chrome'});
  try {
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
