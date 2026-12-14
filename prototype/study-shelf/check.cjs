// 独立浏览器验收，依赖 Playwright 与本机 Chrome。只使用临时浏览器上下文。
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const out = process.argv[2];
const read = file => fs.readFileSync(path.resolve(__dirname,file), 'utf8');
let file = path.resolve(__dirname,'index.html');
if (out) {
  fs.mkdirSync(out,{recursive:true});
  const portable = read('index.html')
    .replace('<link rel="stylesheet" href="shelf.css">', () => '<style>'+read('shelf.css')+'</style>')
    .replace(/<script defer[^>]+><\/script>/g,'')
    .replace('</body>', () => '<script>'+read('editions.js')+'\n'+read('shelf.js')+'</script></body>')
    .replace(/prints\.jpg|\.\.\/\.\.\/web\/public\/(?:study\.jpg|study-portrait\.webp|ulysses\.png)/g, name => {
      const type = name.split('.').pop().replace('jpg','jpeg');
      return 'data:image/'+type+';base64,'+fs.readFileSync(path.resolve(__dirname,name)).toString('base64');
    });
  file = path.resolve(out,'Echoes-Shelf.html');
  fs.writeFileSync(file,portable);
}
const url = pathToFileURL(file).href;

async function verify(browser, width, height) {
  const mobile = width < 760;
  const context = await browser.newContext({
    viewport:{width,height}, hasTouch:mobile, isMobile:mobile,
    reducedMotion:width === 320 ? 'reduce' : 'no-preference',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('requestfailed', r => errors.push(r.url()));
  page.on('request', r => {if (/^https?:/.test(r.url())) errors.push(r.url());});
  page.setDefaultTimeout(4000);
  const loc = s => page.locator(s);
  const act = async s => mobile ? loc(s).tap() : loc(s).click();
  const key = k => page.keyboard.press(k);
  async function shot(name) {
    await page.mouse.move(1,1);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.allSettled(document.getAnimations().map(a => a.finished));
    });
    if (out) await page.screenshot({path:path.join(out,`echoes-${width}-${name}.png`),fullPage:true});
    if (name === 'shelf' || name === 'roam') {
      const actions = await loc('#'+name+' .actions').boundingBox();
      assert(actions.y + actions.height <= height,name+' controls must be visible');
    }
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth), 'horizontal overflow '+name);
  }
  async function drag(selector) {
    const r = await loc(selector).boundingBox();
    const x = r.x+r.width*.75, y = r.y+Math.min(180,r.height*.5);
    if (mobile) {
      const session = await context.newCDPSession(page);
      const touch = (type,dx) => session.send('Input.dispatchTouchEvent',{type,touchPoints:type === 'touchEnd' ? [] : [{x:x-dx,y}]});
      await touch('touchStart',0);
      for (let dx=10; dx<=100; dx+=10) await touch('touchMove',dx);
      await touch('touchEnd',100);
      await session.detach();
    } else {
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x-110,y,{steps:12});
      await page.mouse.up();
    }
  }
  async function frame(name) {
    if (!out || width !== 1440) return;
    await page.evaluate(progress => {
      for (const a of document.getAnimations()) {
        a.pause();
        a.currentTime = a.effect.getTiming().duration * progress;
      }
    },name === 'return' ? .7 : .33);
    await page.screenshot({path:path.join(out,'echoes-frame-'+name+'.png')});
    await page.evaluate(() => document.getAnimations().forEach(a => a.play()));
  }
  try {
    await page.goto(url);
    const title = page.getByRole('heading',{level:1});
    const prefs = () => page.evaluate(() => JSON.parse(localStorage.getItem('echoes-shelf-demo-v1')));
    await shot('roam');
    assert(await loc('#roam').isVisible());
    assert.equal(await page.evaluate(() => localStorage.length),0,'browsing should not write progress');
    await act('#roam .current');
    assert.equal(await title.textContent(),'沿着同一条路');
    await act('#reader [data-action="next"]');
    await act('#reader [data-action="back"]');
    await act('#roam [data-action="shelf"]');
    assert.equal(await loc('#rack [data-book]').count(),7);
    assert.equal(await loc('#rack [data-book="4"]').count(),0,'reading should not shelve an issue');
    await act('#shelf [data-action="catalog"]');
    assert.doesNotMatch(await loc('#matches').textContent(),/日常的诗意/);
    await key('Escape');
    await act('#shelf [data-action="roam"]');
    await act('#roam [data-action="open"]');
    assert.equal(await title.textContent(),'一盒火柴的时间');
    await act('#reader [data-action="save-issue"]');
    assert.match(await loc('#reader [data-action="save-issue"]').textContent(),/已/);
    assert.equal(await title.textContent(),'一盒火柴的时间','saving should keep the current article open');
    await shot('reader-saved');
    await act('#reader [data-action="back"]');
    await act('#roam [data-action="save-issue"]');
    assert.equal(await loc('#rack .current').getAttribute('data-book'),'4');
    await page.reload();
    assert.equal(await loc('#rack [data-book="4"]').count(),1);
    await act('#rack .current');
    assert.equal(await title.textContent(),'一盒火柴的时间','shelf should resume at the saved article');
    await act('#reader [data-action="previous"]');
    await act('#reader [data-action="back"]');
    await act('#shelf [data-action="roam"]');
    await act('#roam [data-action="another"]');
    await act('#roam [data-action="save-issue"]');
    await page.reload();
    const state = await prefs();
    assert.deepEqual(state.saved.slice().sort(),[5,7]);
    assert.equal(state.last['magazine/7'],undefined,'shelving an unopened issue should not create reading progress');
    await act('#issue-pages [data-page="1"]');
    assert.equal(await title.textContent(),'门留一条缝');
    await act('#reader [data-action="back"]');
    await act('#roam [data-action="another"]');
    await act('#roam [data-action="shelf"]');
    assert.equal(await loc('#rack [data-book]').count(),9);
    await shot('shelf');
    assert.equal(await loc('#rack .current strong').last().textContent(),'日常的诗意');
    await drag('#rack .current');
    await frame('switch');
    await loc('#rack [data-book="5"].current').waitFor();
    assert(await loc('#reader').isHidden(),'swipe should not open reader');
    await act('#rack [data-book="4"]');
    await act('#rack .current');
    await frame('open');
    await shot('reader');
    assert.match(await title.textContent(),/沿着同一条路/);
    await act('#reading-action');
    assert.match(await loc('mark').textContent(),/后座的谈话/);
    await page.reload();
    await loc('mark').waitFor();
    await act('#reading-action');
    assert.equal(await loc('mark').count(),0);
    if (mobile) await drag('#spread');
    else await key('ArrowRight');
    await title.filter({hasText:'一盒火柴的时间'}).waitFor();
    assert(await loc('#reader [data-action="next"]').isDisabled());
    await act('[data-action="size"]');
    await act('#reader [data-action="light"]');
    if (width !== 320) await shot('night');
    if (mobile) await act('[data-action="back"]');
    else await key('Escape');
    await loc('#shelf').waitFor();
    assert.equal(await loc('#rack .current').getAttribute('data-book'),'4');
    await act('#shelf [data-action="open"]');
    assert.equal(await title.textContent(),'一盒火柴的时间');
    await act('.page-nav [data-action="contents"]');
    await act('[data-page="0"]');
    assert.equal(await title.textContent(),'沿着同一条路');
    await act('[data-action="back"]');
    await act('#shelf [data-action="light"]');
    await act('#shelf nav [data-section="thought"]');
    await shot('thought');
    await act('#shelf [data-action="contents"]');
    await act('[data-page="1"]');
    await act('#reading-action');
    assert.match(await loc('#panel').textContent(),/桥下棋局/);
    await key('Escape');
    assert.equal(await title.textContent(),'一周后');
    await key('Escape');
    await act('#shelf [data-action="catalog"]');
    await loc('input').fill('无此样刊');
    assert.match(await loc('#matches').textContent(),/没有找到/);
    await loc('input').fill('火柴');
    await act('[data-find="magazine/4"]');
    assert.equal(await loc('#rack .current').getAttribute('data-book'),'4');
    await act('#shelf .brand');
    await act('#room [data-section="magazine"]');
    await key('ArrowLeft');
    await key('Enter');
    assert.equal(await title.textContent(),'空椅子');
    await key('ArrowRight');
    await key('Escape');
    await loc('#shelf').waitFor();
    await frame('return');
    for (let i=0;i<9;i++) await key('ArrowRight');
    assert.equal(await loc('#rack .current').getAttribute('data-book'),'3');
    if (width === 320) assert.equal(await page.evaluate(() => document.getAnimations().length),0);
    if (width === 1440) {
      await page.addInitScript(() => {
        const storage = window.localStorage;
        let blocked = true;
        Object.defineProperty(window,'localStorage',{get(){
          if (blocked) throw new Error('Storage unavailable');
          return storage;
        }});
        window.retryStorage = () => { blocked = false; };
      });
      await page.goto(url+'#thought/1/1');
      await page.reload();
      await loc('#notice').filter({hasText:'本次打开'}).waitFor();
      await act('#reading-action');
      assert.match(await loc('#panel').textContent(),/后座的谈话/);
      await key('Escape');
      await page.goto(url+'#roam/5');
      await act('#roam .current');
      await act('#reader [data-action="save-issue"]');
      await loc('#notice').filter({hasText:'未保存'}).waitFor();
      assert.doesNotMatch(await loc('#reader [data-action="save-issue"]').textContent(),/已/);
      await page.evaluate(() => window.retryStorage());
      await act('#reader [data-action="save-issue"]');
      assert.match(await loc('#reader [data-action="save-issue"]').textContent(),/已/);
      assert.equal(await title.textContent(),'沿着同一条路');
      assert.deepEqual((await prefs()).saved.slice().sort(),[5,7],'retry must preserve the other issue');
    }
    assert.deepEqual(errors,[]);
    console.log('Passed',width,height,mobile ? 'touch' : 'mouse and keyboard');
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    for (const [w,h] of [[1440,900],[390,844],[320,568],[1024,768]]) await verify(browser,w,h);
  } finally { await browser.close(); }
})().catch(e => {console.error(e);process.exitCode=1;});
