// Exercise the real built page at phone width. All requests stay inside this mock.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const root=path.resolve(process.argv[2]);

(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const hasTouch of [false,true]){
      const p=await browser.newPage({viewport:{width:390,height:844},hasTouch});
      p.setDefaultTimeout(4000);
      let sends=0;
      const turn={id:'a'.repeat(32),question:'雨后站台的故事',answer:'收到',notes:[],paragraphs:[],earlier:[]};
      await p.route('**/*',async route=>{
        const url=new URL(route.request().url());
        if(url.origin!=='https://echoes.test')return route.abort();
        if(url.pathname==='/api/library')return route.fulfill({json:{profile:{onboarding_complete:true},visits:[],turns:[]}});
        if(url.pathname==='/api/dialogue/stream'){
          sends++;
          const body=[{delta:'收'},{delta:'到'},{turn}].map(event=>JSON.stringify(event)+'\n').join('');
          return route.fulfill({contentType:'application/x-ndjson',body});
        }
        if(url.pathname.startsWith('/api/'))return route.abort();
        return route.fulfill({path:path.join(root,url.pathname==='/'?'index.html':url.pathname)});
      });
      await p.goto('https://echoes.test/#/talk');
      await p.locator('.message-box textarea').fill(turn.question);
      const button=p.locator('.send-button');
      if(hasTouch)await button.tap();else await button.click();
      await p.waitForURL(/turn=/);
      assert.equal(sends,1);
      assert.equal(await p.locator('.partner-line p').innerText(),turn.answer);
      await p.close();
      console.log(hasTouch?'touch':'mouse','single activation OK');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e.name,e.message.slice(0,200));process.exitCode=1;});
