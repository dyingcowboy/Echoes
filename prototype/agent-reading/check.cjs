// Run from the repository root, with the existing web dependencies on NODE_PATH.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const path=require('node:path')
const start=pathToFileURL(path.join(__dirname,'index.html')).href

async function check(browser,width,height) {
  const phone=width<600
  const page=await browser.newPage({
    viewport:{width,height},isMobile:phone,hasTouch:phone,reducedMotion:'reduce'
  })
  page.setDefaultTimeout(2800)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route(/^https?:/,route=>{
    errors.push('unexpected external request')
    return route.abort()
  })
  const button=name=>page.getByRole('button',{name,exact:true})
  const press=async name=>phone?button(name).tap():button(name).click()
  const text=selector=>page.locator(selector).innerText()
  const screen=async name=>{
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.deepEqual(errors,[])
    if (process.env.ECHOES_AGENT_SHOTS==='1' && width!==320) {
      await page.screenshot({path:'output/playwright/agent-'+name+'-'+width+'.png',fullPage:true})
    }
  }
  await page.goto(start)
  assert.deepEqual(errors,[])
  assert(await page.locator('img').evaluate(i=>i.naturalWidth>0))
  assert.equal(await text('#title'),'冥府有六层楼')
  assert.match(await text('#content'),/两只空汽水瓶/)
  await screen('first')
  await press('看原段 ↗')
  assert.equal(await page.locator('#passages .chosen').count(),2)
  assert.match(await text('#passages'),/六楼/)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('dialog[open]').count(),0)

  await press('换一种选法')
  await page.getByLabel('两个人互相接话的幽默').check()
  await screen('choose')
  await press('重新挑一段')
  assert.equal(await text('#title'),'连求情也剪了')
  assert.match(await text('#basis'),/你说过/)
  assert(!((await text('main')).includes('神话改编')))
  await press('看原段 ↗')
  assert.match(await text('#passages .chosen:nth-child(3)'),/十九分钟/)
  await screen('source')
  await press('关闭')
  await page.locator('summary').click()
  assert.equal(await text('#count'),'4 次工具调用')
  assert.match(await text('#impact'),/足迹 0 · 标记 0 · 思想 0/)
  await screen('corrected')

  await press('换一种选法')
  await page.getByLabel('一场戏为什么被删掉').check()
  await page.getByLabel('只改这一次').check()
  await press('重新挑一段')
  assert.equal(await text('#title'),'走廊里那声对不起')
  await press('按平时的选法再读')
  assert.equal(await text('#title'),'连求情也剪了')
  const room=page.getByLabel('选择书房')
  await room.selectOption('b')
  assert.equal(await text('#title'),'走廊里那声对不起')
  assert.equal(await page.locator('#passages').textContent(),'')
  assert.doesNotMatch(await text('main'),/互相接话/)
  await room.selectOption('a')
  assert.equal(await text('#title'),'连求情也剪了')

  const scope=page.getByLabel('模拟资料范围')
  await scope.selectOption('preview')
  assert.equal(await text('#title'),'连求情也剪了')
  assert.match(await text('#range'),/仅有预览/)
  assert.equal(await page.locator('#content .line').count(),0)
  assert.equal(await button('看原段 ↗').count(),0)
  await scope.selectOption('link')
  assert.equal(await page.locator('#content li').count(),3)
  const [catalog]=await Promise.all([
    page.waitForEvent('popup'),page.getByRole('link',{name:/连求情也剪了/}).click()
  ])
  assert.equal(await catalog.locator('article:target h1').innerText(),'连求情也剪了')
  assert.doesNotMatch(await catalog.locator('main').innerText(),/十九分钟/)
  await catalog.close()
  await scope.selectOption('denied')
  assert.equal(await text('#count'),'0 次工具调用')
  assert.doesNotMatch(await text('main'),/互相接话|十九分钟|冥府/)
  await screen('denied')
  await scope.selectOption('full')
  assert.equal(await text('#title'),'连求情也剪了')
  await press('重置试读')
  assert.equal(await text('#title'),'冥府有六层楼')
  await page.reload()
  if (!await page.locator('details[open]').count()) await page.locator('summary').click()
  assert.match(await text('#impact'),/足迹 0 · 标记 0 · 思想 0/)
  assert.deepEqual(errors,[])
  await page.close()
  console.log('OK',width,height,phone?'touch':'mouse')
}

chromium.launch({channel:'chrome'}).then(async browser=>{
  try {
    for(const [w,h] of [[390,844],[1280,840],[320,667]]) await check(browser,w,h)
  } finally { await browser.close() }
}).catch(e=>{console.error(e);process.exitCode=1})
