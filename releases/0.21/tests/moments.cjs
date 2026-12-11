const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const url = process.argv[2] || pathToFileURL(path.resolve(__dirname, '../Echoes-Web-0.21.html')).href;
async function check(browser, width) {
  const context = await browser.newContext({viewport:{width,height:880}});
  let page = await context.newPage();
  const errors = [];
  context.on('page', p => p.on('pageerror', err => errors.push(err.message)));
  page.on('pageerror', err => errors.push(err.message));
  const act = key => page.locator('[data-act="'+key+'"]').first().click();
  const choose = key => page.locator('nav [data-act="'+key+'"]').click();
  const book = () => page.evaluate(()=>JSON.parse(localStorage.getItem('echoes-book-0.21')||'{}'));
  const fresh = () => page.locator('.newPage14').count();
  const nTickets = () => page.locator('.ticket14').count();
  const openShelf = async () => {await choose('study');await act('eureka');};
  await page.goto(url+'?start=dialogue');
  await openShelf();
  assert.equal(await nTickets(),0);
  await choose('reflect');
  const question='猫与红色手推车，有什么共同的地方？';
  await page.locator('.reflect12-form textarea').fill(question);
  await page.locator('.reflect12-form button').click();
  assert.equal(await fresh(),0);
  assert.equal(await page.locator('.moment14').count(),0);
  await act('read/f/0/jump');
  await page.goBack();
  await act('supplement');
  assert.equal(await fresh(),0);
  assert.equal(Object.keys((await book()).wiki12||{}).length,0);
  assert.equal(((await book()).tickets14||[]).length,0);
  await act('moment/skip');
  assert.equal(await page.locator('.moment14').count(),0);
  await act('moment/restore');
  await act('moment/save');
  const [ticket] = (await book()).tickets14;
  assert.equal(ticket.question,question);
  assert.ok(Number.isFinite(Date.parse(ticket.savedAt)));
  assert.deepEqual(ticket.refs,[['f',0],['p',1]]);
  await choose('reflect');
  await act('reflectsample/detail');
  assert.equal(await fresh(),0);
  assert.equal(await page.locator('[data-act="moment/save"]').count(),0);
  await page.close();
  page=await context.newPage();
  await page.goto(url+"?start=home");
  await openShelf();
  assert.equal(await nTickets(),1);
  assert.ok((await page.locator('.ticket14').innerText()).includes(question));
  await page.locator('.ticket14 summary').click();
  assert.equal(await page.locator('.ticket14 .evidence12').count(),2);
  await act('read/p/1/jump');
  assert.ok(await page.locator('#r1').isVisible());
  await page.goBack();
  await page.locator('.ticket14 [data-act^="turn/"]').click();
  assert.match(await page.locator('main').innerText(),/原文依据/);
  await openShelf();
  await act('moment/remove/ordinary-detail');
  assert.equal(await nTickets(),0);
  assert.equal(Object.keys((await book()).wiki12||{}).length,0);
  assert.deepEqual(errors,[]);
  await context.close();
  console.log(width,'dialogue, skip, save, reopen, revisit sources and remove passed');
}
async function checkLegacy(browser){
  const page=await browser.newPage();
  await page.goto(url+"?start=home");
  await page.evaluate(()=>localStorage.setItem('echoes-book-1.3',JSON.stringify({spark:'saved'})));
  await page.reload();
  await page.locator('nav [data-act="study"]').click();
  await page.locator('[data-act="eureka"]').click();
  assert.match(await page.locator('.ticket14').innerText(),/日期未记录/);
  await page.locator('[data-act="moment/remove/ordinary-detail"]').click();
  await page.reload();
  assert.equal(await page.locator('.ticket14').count(),0);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('echoes-book-1.3')).spark),'saved');
  await page.close();
  console.log('1.3 saved moment migrated without inventing a date or changing the original');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{for(const width of [1280,390])await check(browser,width);await checkLegacy(browser);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
