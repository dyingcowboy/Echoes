// Run from the repository root with Playwright available on NODE_PATH.
const assert = require('node:assert/strict')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const {chromium} = require('playwright')
const start = pathToFileURL(path.join(__dirname,'index.html')).href

function luminance(rgb) {
  assert.match(rgb,/^rgb\(\d+, \d+, \d+\)$/, 'Expected an opaque color, got '+rgb)
  const [r,g,b] = rgb.match(/\d+/g).map(channel => {
    const c = Number(channel)/255
    return c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4
  })
  return .2126*r + .7152*g + .0722*b
}

async function check(browser) {
  const page = await browser.newPage({reducedMotion:'reduce'})
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route(/^https?:/, route => {
    errors.push('Unexpected network request')
    return route.abort()
  })
  const picks = page.locator('.pick')
  const press = text => page.getByRole('button',{name:text}).click()
  const artwork = new Map()
  let minimumContrast = Infinity
  const covers = new Map([
    ['《重庆森林》','chungking'], ['《武林外传》','wulin'],
    ['《午夜巴黎》','paris'], ['《深夜食堂》','diner']
  ])
  async function checkPair(){
    const items = await picks.evaluateAll(cards => Promise.all(cards.map(async card => {
      const img = card.querySelector('.art img')
      await Promise.all([...card.querySelectorAll('img')].map(image => image.decode()))
      const title = card.querySelector('strong')
      const paper = card.querySelector('.pencil')
      const scene = card.querySelector('.scene')
      const bounds = card.getBoundingClientRect()
      const frame = paper.getBoundingClientRect()
      const variant = document.documentElement.dataset.variant
      const sceneVisible = variant === 'A' || (variant === 'B' && innerWidth <= 730)
      const sketch = scene?.getBoundingClientRect()
      return {text:card.innerText.trim(), name:title.innerText, color:getComputedStyle(title).color,
        framed:frame.width >= bounds.width && frame.height >= bounds.height,
        decorative:[paper,scene].filter(Boolean).every(layer => layer.alt === '' && getComputedStyle(layer).pointerEvents === 'none'),
        scene:scene?.getAttribute('src'), sceneVisible, drawn:sketch?.height > 0,
        clear:!sketch?.height || sketch.top > title.getBoundingClientRect().bottom,
        background:getComputedStyle(card).backgroundColor, singleLine:title.offsetHeight <= parseFloat(getComputedStyle(title).lineHeight)+1,
        source:img.getAttribute('src'), width:img.naturalWidth, height:img.naturalHeight, fit:getComputedStyle(img).objectFit}
    })))
    assert.equal(items.length,2)
    assert.notEqual(items[0].source,items[1].source)
    assert.notEqual(items[0].background,items[1].background)
    for(const item of items){
      const {text,name,source,width,height,fit,background,color,singleLine} = item
      assert(item.framed && item.decorative, 'Check paper and click target for '+name)
      assert(item.clear, 'Sketch overlaps '+name)
      assert(singleLine, 'Wrapped title '+name)
      const [dark,light] = [color,background].map(luminance).sort((a,b)=>a-b)
      const contrast = (light+.05)/(dark+.05)
      assert(contrast >= 4.5, name+' contrast '+contrast)
      minimumContrast = Math.min(contrast,minimumContrast)
      if(artwork.has(source)) assert.equal(background,artwork.get(source))
      assert.equal(text,name)
      if(covers.has(name)){
        assert.equal(source,'posters/'+covers.get(name)+'.jpg')
        assert.equal(item.scene,'sketch/'+covers.get(name)+'.svg')
        assert.equal(item.drawn,item.sceneVisible)
        assert(height > width)
        assert.equal(fit,'contain')
      }else{
        assert.match(source,/^photos\/[a-z-]+\.jpg$/)
        assert.equal(item.scene,undefined)
      }
      assert(width > 0)
      artwork.set(source,background)
    }
    return items
  }
  const snap = name => process.env.ECHOES_INTRO_SHOTS === '1' &&
    page.screenshot({path:'output/playwright/literary-'+name+'.png',fullPage:true,animations:'disabled'})
  const viewports = [[390,844],[1280,840],[320,667],[320,568]]
  for (const [width,height] of viewports) {
    await page.setViewportSize({width,height})
    for(const variant of ['A','B','C']){
      await page.goto(start+'?variant='+variant)
      assert.equal(await picks.count(),2)
      assert.equal(await page.locator('html').getAttribute('data-variant'),variant)
      assert(await page.evaluate(async () => {
        await Promise.all([...document.images].map(img => img.decode()))
        return [...document.images].every(img => img.naturalWidth > 0) && !document.getAnimations().length
      }))
      await checkPair()
      if(variant === 'C' && width <= 730){
        const tiles = await picks.evaluateAll(cards => cards.map(card => ({
          cover:card.querySelector('.art img').getBoundingClientRect().toJSON(),
          title:card.querySelector('strong').getBoundingClientRect().toJSON()
        })))
        assert(tiles[0].cover.right < tiles[1].cover.left)
        for(const {cover,title} of tiles) assert(cover.bottom <= title.top)
      }
      await snap(variant+'-'+width+(height===568 ? '-short' : ''))
      for(const stage of ['open','choice','letter']){
        const layout = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth > innerWidth,
          actionsEnd: document.querySelector('.actions').getBoundingClientRect().bottom,
          navigation: document.querySelector('nav').getBoundingClientRect().top
        }))
        assert(!layout.overflow, [width,variant,stage].join(' '))
        if(stage === 'open') assert(layout.actionsEnd < layout.navigation,JSON.stringify({width,variant,layout}))
        if(stage === 'letter') break
        if(stage === 'choice') await checkPair()
        if(variant === 'C' && width > 730) await page.locator('.stage .art').first().click()
        else await page.locator('.pick .art').first().click()
        await page.locator(stage === 'open' ? '.crumb' : '.letter').waitFor()
      }
      assert.match(await page.locator('.letter').innerText(), /单曲循环/)
    }
  }
  await page.setViewportSize({width:390,height:844})
  const results = new Set()
  for(let i=0;i<8;i++){
    await page.goto(start)
    for(let change=0;change<Math.floor(i/2);change++) await press('换一组')
    const selected = (await checkPair())[i%2]
    if(i%2===0) await snap('pair-'+i/2)
    await picks.nth(i%2).click()
    await page.locator('.crumb').waitFor()
    assert.equal(await page.locator('.crumb img').getAttribute('src'),selected.source)
    assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.crumb .art')).borderColor),selected.background)
    assert.equal(await picks.count(),2)
    for(let j=0;j<2;j++){
      const detail = (await checkPair())[j]
      await picks.nth(j).click()
      await page.locator('.letter').waitFor()
      assert.equal(await page.locator('.source').innerText(),selected.name+'　×　'+detail.name)
      assert.deepEqual(await page.locator('.pair .art').evaluateAll(tiles => tiles.map(tile =>
        [tile.querySelector('img').getAttribute('src'),getComputedStyle(tile).borderColor])),
        [[selected.source,selected.background],[detail.source,detail.background]])
      results.add(await page.locator('h1').innerText())
      if(i===0 && j===1) await snap('letter')
      await press('上一题')
    }
    await press('上一题')
    assert.equal(await picks.count(),2)
  }
  assert.equal(results.size,16)
  assert.equal(artwork.size,19)
  assert.equal([...artwork.keys()].filter(src => src.startsWith('posters/')).length,covers.size)
  await page.goto(start+'?variant=C')
  await page.locator('.pick strong').nth(1).click()
  assert.match(await page.locator('.crumb').innerText(),/武林外传/)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.goto(start)
  await page.keyboard.press('ArrowLeft')
  assert.match(page.url(),/variant=C/)
  await press('下一版')
  await page.reload()
  assert.equal(await page.locator('html').getAttribute('data-variant'),'A')
  await picks.first().focus()
  await page.keyboard.press('Enter')
  await page.locator('.crumb').waitFor()
  await snap('detail')
  await page.keyboard.press('ArrowRight')
  assert.match(await page.locator('.crumb').innerText(),/重庆森林/)
  await press('上一题')
  await picks.nth(1).click()
  await page.locator('.crumb').waitFor()
  assert.match(await page.locator('.crumb').innerText(),/武林外传/)
  await press('先跳过')
  assert.equal(await page.locator('.letter,.crumb,.pick').count(),0)
  await press('再试一次')
  assert.equal(await picks.count(),2)
  const phone = await browser.newPage({
    viewport:{width:390,height:844}, isMobile:true, hasTouch:true
  })
  phone.on('pageerror',error => errors.push(error.message))
  await phone.goto(start)
  await phone.locator('.pick .art').first().tap()
  await phone.locator('.crumb').waitFor()
  await phone.locator('.pick').last().tap()
  assert.match(await phone.locator('.letter').innerText(),/过期日收藏家/)
  await phone.reload()
  assert.equal(await phone.locator('.pick').count(),2)
  await phone.locator('.pick').last().tap({position:{x:12,y:14}})
  assert.match(await phone.locator('.crumb').innerText(),/武林外传/)
  assert.deepEqual(errors,[])
  console.log('Minimum text contrast',minimumContrast.toFixed(2))
  console.log('OK · 3 layouts × '+viewports.length+' viewports, 16 branches, 4 posters + sketches, 15 photos, back, skip, keyboard, motion, offline, touch')
}
chromium.launch({channel:'chrome'}).then(async browser => {
  try { await check(browser) } finally { await browser.close() }
}).catch(error => {console.error(error); process.exitCode = 1})
