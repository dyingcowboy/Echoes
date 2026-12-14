// Run against an isolated local phase4 package with synthetic model responses.
const {chromium} = require('playwright');
const {readFileSync} = require('node:fs');
const {randomUUID} = require('node:crypto');
const assert = require('node:assert/strict');
const origin = 'http://127.0.0.1:18769';
const owner = JSON.parse(readFileSync(process.argv[2],'utf8'));
let step = 'start';
async function api(page,method,path,data,status=200) {
  const r = await page.request.fetch(origin+'/api/'+path,{method,data,headers:{Origin:origin}});
  assert.equal(r.status(),status,method+' '+path+' '+r.status());
  if (status===200) return r.headers()['content-type']?.includes('application/json') ? r.json() : r.text();
}

(async()=>{
  const browser = await chromium.launch({channel:'chrome'});
  try {
    async function open() {
      const p=await browser.newPage({viewport:{width:390,height:844}});
      p.setDefaultTimeout(8000);
      await p.route('**/*', route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
      await p.goto(origin);
      await p.locator('input[name=username]').waitFor();
      return p;
    }
    const host=await open(), first=await open(), second=await open();
    step='owner';
    await api(host,'POST','session',owner);
    await host.reload();
    await host.locator('#cloud-query').waitFor();
    assert.equal(await host.locator('.roam-page a, .roam-page details').count(),0);
    await host.getByLabel('设置',{exact:true}).click();
    await host.locator('summary',{hasText:'邀请新读者'}).click();
    await host.getByText('生成一次性邀请码').click();
    const invitation=await host.getByLabel('本次邀请码').inputValue();
    const credentials={username:'r'+randomUUID().slice(0,8),password:randomUUID()};
    const register={...credentials,invitation};
    step='invitation';
    await api(second,'POST','register',{...credentials,invitation:randomUUID()},403);
    await api(second,'POST','register',{...register,username:owner.username},409);
    await api(second,'POST','register',{...register,password:'short'},400);
    await first.getByText('有邀请码？注册书房 →').click();
    for (const [key,value] of Object.entries({...register,repeat:credentials.password})) {
      await first.locator('input[name='+key+']').fill(value);
    }
    await first.getByText('注册并开始初访 →').click();
    const frame=first.frameLocator('iframe.survey');
    step='welcome';
    await frame.locator('.mode-intro').waitFor();
    await api(second,'POST','register',{...register,username:'r'+randomUUID().slice(0,8)},403);
    await api(first,'POST','invitations',undefined,403);
    assert.equal((await api(first,'GET','library')).profile.onboarding_complete,false);
    const skip=first.waitForResponse(r=>r.url().endsWith('/api/profile/skip'));
    await frame.locator('[data-visit=leave]').first().click();
    assert.equal(await (await skip).finished(),null);
    assert.equal((await api(first,'GET','library')).profile.onboarding_complete,true);
    await first.locator('.masthead nav a[href="#/study"]').click();
    await first.getByText('文艺人格',{exact:true}).click();
    await frame.getByText('认识此刻的自己').click();
    step='onboarding';
    await frame.locator('[data-visit=choices]').click();
    await frame.locator('.own-title input').fill('测试样片');
    await frame.locator('.own-title button').click();
    await frame.locator('input[name=choice]').first().check({force:true});
    const finish=first.waitForResponse(r=>r.url().endsWith('/api/onboarding/finish'));
    await frame.locator('[data-visit=finishEarly]').click();
    assert.equal((await finish).status(),200);
    assert((await api(first,'GET','library')).profile.taste.includes('测试样片'));
    step='two accounts';
    const fresh=(await api(host,'POST','invitations')).invitation;
    const peer={username:'r'+randomUUID().slice(0,8),password:randomUUID(),invitation:fresh};
    const race=await Promise.all([peer,{...peer,username:peer.username+'b'}].map(body=>
      second.request.post(origin+'/api/register',{data:body,headers:{Origin:origin}})));
    assert.deepEqual(race.map(r=>r.status()).sort(),[200,403]);
    const note='thoughts/'+randomUUID();
    await api(first,'PUT',note,{body:'甲的测试笔记'});
    await api(second,'PUT',note,{body:'乙的测试笔记'});
    const media=await api(first,'PUT','media',{url:'https://example.org/test',medium:'video',title:'甲的收藏'});
    await api(second,'GET','media/'+media.id,undefined,404);
    step='stream scope';
    const lines=await api(first,'POST','dialogue/stream',{question:'测试笔记'});
    const id=JSON.parse(lines.trim().split('\n').at(-1)).turn.id;
    await api(second,'GET','dialogue/'+id,undefined,404);
    await api(host,'GET','dialogue/'+id,undefined,404);
    const lib=await api(second,'GET','library');
    assert(!lib.can_invite && !lib.profile.onboarding_complete && !lib.profile.taste);
    assert.equal(lib.notes.length,1);
    assert.equal(lib.notes[0].body,'乙的测试笔记');
    assert(!lib.media.length && !lib.turns.length);
    step='re-login';
    await api(first,'DELETE','session');
    await api(first,'GET','library',undefined,401);
    await api(first,'POST','session',credentials);
    const reopened=await api(first,'GET','library');
    assert.equal(reopened.notes[0].body,'甲的测试笔记');
    assert.equal(reopened.turns[0].id,id);
    assert.equal(reopened.media[0].id,media.id);
    await first.goto(origin+'/#/roam');
    await first.reload();
    await first.locator('.masthead nav a[href="#/study"]').click();
    await first.getByText('文艺人格',{exact:true}).click();
    await frame.locator('.culture-flip').click();
    assert.equal(await frame.locator('.cat-letter>span').textContent(),'测试问候');
    assert.equal(await first.locator('body').evaluate(e=>e.scrollWidth<=innerWidth),true);
    await first.getByLabel('设置',{exact:true}).click();
    await first.locator('.study-settings').waitFor();
    assert.equal(await first.getByText('邀请新读者').count(),0);
    await first.getByText('退出登录',{exact:true}).click();
    await first.locator('input[name=username]').waitFor();
    await api(first,'GET','library',undefined,401);
    console.log('Invitation race, phone registration, skip, return, card, isolation, stream and re-login passed.');
  } catch(err) {
    console.error(step,err.name,err.message.split('\n')[0].slice(0,100));
    process.exitCode=1;
  } finally {await browser.close();}
})().catch(()=>{ console.error('Browser failed to start'); process.exitCode=1; });
