const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const url = process.argv[2] || pathToFileURL(path.join(__dirname,'../Echoes-Web-1.5.html')).href;

async function run(browser,width) {
  const page=await browser.newPage({viewport:{width,height:880}});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const click=key=>page.locator('[data-act="'+key+'"]').first().click();
  const change=key=>page.locator('.reunion-views [data-act="'+key+'"]').click();
  const visits=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('echoes-book-1.5')||'{}').visits||[]);
  const check=async label=>{
    assert.equal(await page.locator('main h1').innerText(),'重逢');
    assert.equal(await page.locator('.reunion-views [aria-pressed="true"]').innerText(),label);
    assert.equal(await page.locator('.study-tabs .here').innerText(),'重逢');
  };
  await page.goto(url+'?start=reunion');
  await check('时间线');
  const nav=await page.locator('.study-tabs button').allTextContents();
  assert.ok(nav.includes('重逢'));
  for(const label of ['我的标记','重温','漫游足迹'])assert.ok(!nav.includes(label));
  assert.deepEqual(await page.locator('.reunion-views button').allTextContents(),['时间线','我的标记','足迹地图']);
  await change('walk');
  await check('足迹地图');
  await click('sample/1');
  await click('place/film');
  assert.deepEqual(await visits(),[]);
  await change('marks');
  await check('我的标记');
  await click('read/f/0');
  await click('mark/0');
  await page.goBack();
  await check('我的标记');
  assert.equal(await page.locator('main .item').count(),1);
  await page.locator('main .item').click();
  await click('mark/0');
  await page.goBack();
  await check('我的标记');
  assert.equal(await page.locator('main .item').count(),0);
  await change('revisit');
  assert.equal(await page.locator('main .evidence12').count(),1);
  await click('read/f/0/jump');
  await page.goBack();
  await check('时间线');
  await change('walk');
  await click('place/film');
  await page.locator('#steps button').first().click();
  await page.goBack();
  await check('足迹地图');
  assert.ok(await page.locator('#steps').isVisible());
  await page.locator('nav [data-act="study"]').click();
  await page.locator('.study-tabs [data-act="revisit"]').click();
  await change('marks');
  await page.goBack();
  assert.equal(await page.locator('main h1').innerText(),'书房');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width,'one study entry, three views, unmark retains history, reader return and sample isolation passed');
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{for(const width of [1280,390])await run(browser,width);}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
