// Local prototype only. No browser profile, server, or external services required.
const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const url = pathToFileURL(join(__dirname, '../roam-reading/index.html')).href;

async function check(browser, width) {
  const page = await browser.newPage({viewport:{width,height:844}});
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const find = selector => page.locator(selector);
  const click = selector => find(selector).click();
  const close = () => click('#sheet [data-do=close]');
  async function screen(selector) {
    await find(selector).waitFor();
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 1, `${selector} overflows at ${width}px by ${overflow}px`);
    for (const badge of await find('.picture:not(.generated):visible .badge').all()) {
      assert.match(await badge.innerText(), /^(资料照|馆藏|摄影)$/);
    }
    for (const img of await find('img[src$="cover.png"]:visible, img[src$="concept.png"]:visible').all()) {
      const label = img.locator('..').locator('.badge');
      assert.ok(await label.isVisible() && await label.innerText() === 'AI 生成');
      await img.evaluate(el => el.decode());
      assert.ok(await img.evaluate(el => el.naturalWidth > 0));
    }
  }

  await page.goto(url);
  for (const version of ['A','B','C']) {
    await screen('.home.' + version);
    await click('#switcher [data-do=next]');
  }
  await screen('.home.A .picture.art');
  for (const id of ['art','concept']) {
    await click('#mast [data-do=about]');
    await screen('#sheet .picture.' + id);
    await click('#sheet .picture.' + id);
    await screen('.lightbox .full');
    await close();
  }

  const input = find('#compose textarea');
  await input.fill('未收录的话题');
  await click('#compose .primary');
  await screen('#sheet [data-do=pick][data-id=film]');
  await close();
  assert.equal(await input.inputValue(), '未收录的话题');
  await input.fill('一切如你所知这部纪录片的制作背景');
  await click('#compose .primary');
  await screen('.issue [href="#read/origin/0"]');
  await click('[data-do=refine]');
  await find('#clarify input').fill('七百小时是怎么剪的？');
  await click('#clarify .primary');
  await screen('.issue .entry:first-of-type[href="#read/cut/0"]');
  await click('.issue [href="#home"]');
  for (const id of ['history','person','news','film']) {
    await click('[data-do=sample][data-id=' + id + ']');
    if (id === 'film') {
      await click('[data-do=ask]');
      await screen('#clarify');
      await click('[data-do=choose][data-i="1"]');
      assert.equal(await find('.issue .entry').first().getAttribute('href'), '#read/lens/0');
      await click('[data-do=refine]');
      await click('[data-do=skip]');
    } else await click('#compose .primary');
    const first = id === 'film' ? 'origin' : id + '1';
    await screen(`.issue [href="#read/${first}/0"]`);
    await find('.issue .entry').first().click();
    await screen(`#p1 [data-id="${first}-1"][data-do=mark]`);
    if (id === 'film') break;
    await click('.reading a');
    await click('.issue [href="#home"]');
  }

  await click('figure .picture');
  await screen('.lightbox .full');
  assert.match(await find('#sheet small').innerText(), /Sgerbic.*BY-SA/);
  await close();
  for (const lang of ['zh','en','both']) {
    await click('[data-do=lang][data-id=' + lang + ']');
    for (const text of ['zh','en']) assert.equal(await find('#p1 .' + text).isVisible(), lang === 'both' || lang === text);
  }
  await click('[data-do=type]');
  await click('[data-do=size][data-i="22"]');
  await click('[data-do=space][data-i="1"]');
  await close();
  assert.equal(await find('#p1 .zh').evaluate(el => getComputedStyle(el).fontSize), '22px');
  await click('#p1 [data-do=mark]');
  await click('#p1 [data-do=note]');
  await find('#note textarea').fill('为什么邀请摄影机进门？');
  await close();
  await page.reload();
  await click('#p1 [data-do=note]');
  assert.equal(await find('#note textarea').inputValue(), '为什么邀请摄影机进门？');
  await click('#note .primary');
  await click('.reading a');
  await click('#mast [data-do=library]');
  await screen('.saved .personal');
  assert.equal(await find('.personal').innerText(), '为什么邀请摄影机进门？');
  await click('.saved [data-do=return]');
  await screen('#p1.found');
  assert.equal(await find('#p1 [data-do=mark]').getAttribute('aria-pressed'), 'true');
  await click('#p1 [data-do=question]');
  await screen('#sheet .ask p');
  assert.match(await find('#sheet').innerText(), /预置问答/);
  await click('#sheet [data-do=return]');
  await click('#p1 [data-do=mark]');
  assert.equal(await find('#p1 [data-do=mark]').getAttribute('aria-pressed'), 'false');
  await click('.reading a');
  await click('.issue [data-do=audio]');
  await screen('#sheet audio');
  await click('[data-do=sub]');
  await click('[data-do=seek][data-i="5"]');
  await screen('.cues .on[data-i="5"] i');
  assert.ok(await find('audio').evaluate(el => !el.paused && el.currentTime >= window.guideCues[5].start));
  await close();
  await page.waitForFunction(() => document.querySelector('audio').paused);
  assert.deepEqual(errors, []);
  await page.close();
  console.log('roam-reading passed:', width);
}

(async () => {
  const browser = await chromium.launch(existsSync(chromium.executablePath()) ? {} : {channel:'chrome'});
  try { for (const width of [1360,390]) await check(browser, width); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
