// Run against a local build with no reader data or services.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||'web/dist');
const origin='http://echoes.test';
const library={profile:{onboarding_complete:true},visits:[],notes:[],placements:[],issues:[],turns:[],media:[]};

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(3500);
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname==='/api/library')return route.fulfill({json:library});
      if(url.pathname==='/api/study/topics')return route.fulfill({json:[]});
      if(url.pathname.startsWith('/api/')){errors.push(url.pathname);return route.abort();}
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      return file.startsWith(root+path.sep)?route.fulfill({path:file}):route.abort();
    });
    await page.clock.install();
    const bubble=page.locator('.cat-aside'),toggle=page.locator('.room-quiet');
    const paused=async()=>{
      await page.locator('.room-stage[data-paused=true]').waitFor();
      assert.equal(await page.locator('.room-world').evaluate(n=>n.getAnimations({subtree:true}).length),0);
      await page.clock.fastForward(5000);
      assert.equal(await bubble.count(),0);
    };
    for(const [width,height] of [[319,655],[425,836],[533,655],[844,900],[655,319],[1440,900],[1600,650]]){
      await page.setViewportSize({width,height});
      await page.goto(origin+'/#/study');
      await toggle.waitFor();
      await page.clock.fastForward(5000);
      const first=await bubble.textContent();
      for(const selector of ['.cat-aside','.room-toolbar','.room-sign','.target-cat i','.target-shelf i','.target-desk i']){
        const box=await page.locator(selector).boundingBox();
        assert(box.x>=0 && box.y>=0 && box.x+box.width<=width && box.y+box.height<=height,selector);
      }
      await page.clock.fastForward(6100);
      await bubble.waitFor({state:'detached'});
      await page.clock.fastForward(49000);
      assert.notEqual(await bubble.textContent(),first);
      const hidden=value=>page.evaluate(hidden=>{
        Object.defineProperty(document,'hidden',{value:hidden,configurable:true});
        document.dispatchEvent(new Event('visibilitychange'));
      },value);
      await hidden(true);
      await paused();
      await hidden(false);
      await page.locator('.room-stage[data-paused=false]').waitFor();
      const labels=page.locator('.room-sign button[aria-pressed]');
      await labels.click();
      assert(await page.locator('.room-sign').evaluate(n=>n.scrollWidth<=n.clientWidth));
      const art=await page.locator('.room-background').boundingBox();
      const dot=await page.locator('.target-desk i').boundingBox();
      const x=(dot.x+dot.width/2-art.x)/art.width,y=(dot.y+dot.height/2-art.y)/art.height;
      // The open notebook on the portrait print, the bare wood in front of the cat on landscape.
      assert(x>.6 && x<.74 && y>.71 && y<.82,'desk on print '+width+'×'+height);
      const caption=await page.locator('.target-desk span').boundingBox();
      const sign=await page.locator('.room-sign').boundingBox();
      assert(caption.y+caption.height<sign.y || caption.x+caption.width<(await toggle.boundingBox()).x);
      for(const item of ['.target-cat','.target-shelf','.target-desk']){
        assert(await page.locator(item+' i').evaluate(marker=>{
          const {left,top,width,height}=marker.getBoundingClientRect();
          return marker.parentNode.contains(document.elementFromPoint(left+width/2,top+height/2));
        }),item);
      }
      await labels.click();
      await toggle.click();
      await paused();
      await page.reload();
      await paused();
      await toggle.click();
      await page.emulateMedia({reducedMotion:'reduce'});
      await paused();
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.locator('.room-stage[data-paused=false]').waitFor();
      await page.locator('.target-desk i').click();
      await page.waitForURL('**/#/study/thoughts');
      await page.goto(origin+'/#/study');
      await page.locator('.room-toolbar a[href="#/study/reunion"]').click();
      await page.waitForURL('**/#/study/reunion');
      await page.locator('.room-stage').waitFor({state:'detached'});
    }
    assert.deepEqual(errors,[]);
    console.log('OK: study toolbar, cat asides, background pause, quiet preference, reduced motion and reunion.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
