const test = require('node:test')
const assert = require('node:assert/strict')
const {run,correct,decide,source} = require('./agent.js')
const samples = require('./samples.js')

test('the correction changes the selected exchange, not the collection or reader history', () => {
  const {a,b} = samples()
  const original = structuredClone(a)
  const first = run(a)
  assert.equal(first.receipt.doc.title,'冥府有六层楼')
  assert.deepEqual(first.lines[1],['许闻溪','你仔细听，她的网兜里装着两只空汽水瓶。'])
  assert.deepEqual(a,original)
  correct(a,'banter')
  const before = structuredClone(a)
  const inputs = []
  const now = run(a,null,input=>{ inputs.push(input); return decide(input) })
  assert.deepEqual(now.lines,[
    ['梁禾','我哪敢跟她争，我坐在她旁边求了她半个钟头。'],
    ['沈乔','十一分钟，后面十九分钟你一直在重复。']
  ])
  assert.equal(source(a,first.receipt),null)
  assert.equal(source(b,now.receipt),null)
  assert.equal(source(a,now.receipt).lines[2][0],'沈乔')
  assert.equal(inputs.length,5)
  assert(inputs.every(i=>i.memory.topic==='banter' && i.memory.author==='自述'))
  assert(!JSON.stringify(inputs).includes('"myth"'))
  assert.equal(run(a,'cut').receipt.doc.title,'走廊里那声对不起')
  assert.deepEqual(run(a),now)
  assert.deepEqual(a,before)
  assert.deepEqual(a.saved,original.saved)
  assert.equal(run(b).receipt.doc.title,'走廊里那声对不起')
})

test('ranking follows the text after swapping the bodies, never the title or saved order', () => {
  const {a} = samples()
  const [first,last] = [a.saved[0],a.saved[2]]
  ;[first.lines,last.lines]=[last.lines,first.lines]
  a.saved.reverse()
  assert.equal(run(a).receipt.doc.id,'a-3')
  a.saved.forEach(item=>item.lines=[])
  assert.equal(run(a).status,'insufficient')
})

test('restricted documents never reach the model as full text', () => {
  const {a}=samples()
  for (const access of ['preview','link']) {
    a.access=access
    const result=run(a,null,input=>{
      for (const item of input.seen) {
        assert(!('lines' in item))
        if (access==='link') assert(!('preview' in item))
      }
      return decide(input)
    })
    assert.equal(result.status,access==='preview'?'preview':'links')
    assert(!('lines' in result))
    if (access==='preview') assert(!('lines' in result.receipt.doc))
    else assert.equal(result.items.length,3)
  }
  a.access='denied'
  assert.deepEqual(run(a,null,()=>assert.fail('policy was called')),{status:'denied',trace:[]})
  assert.equal(run(null).status,'denied')
  assert.equal(run({...a,access:'full',saved:[]}).status,'empty')
})

test('no unrelated first result when the previews do not support the corrected preference', () => {
  const {a}=samples()
  correct(a,'banter')
  a.access='preview'
  assert.equal(run(a).receipt?.doc.title,'连求情也剪了')
  a.saved[1].preview='一场车站告别戏剪到只剩四十秒，导演和剪辑师聊起了那天的争执。'
  assert.equal(run(a).status,'insufficient')
  a.access='full'
  a.saved.splice(1,1)
  assert.equal(run(a).status,'insufficient')
})

test('the application rejects fabricated quotes, cross-room ids, unseen ranges and write tools', () => {
  const {a}=samples()
  const before=structuredClone(a)
  for (const bad of [
    {action:'choose',id:'a-1',start:0,text:'伪造的引文'},
    {action:'choose',id:'a-1',start:999},
    {action:'choose',id:'a-1',start:1},
    {action:'choose',id:'a-2',start:0},
    {action:'read_passage',id:'b-1'},
    {action:'read_passage',id:'a-2',room:'b'},
    {action:'save_note'}, {action:'__proto__'}
  ]) {
    const result=run(a,null,i=>i.seen.length ? bad : decide(i))
    assert.equal(result.status,'invalid')
    assert(!result.receipt)
  }
  assert.deepEqual(a,before)
  assert.equal(run(a,null,()=>({action:'find_saved_items'})).status,'repeat')
})

test('a changed source, withdrawn access or newer preference invalidates an in-flight selection', () => {
  for(const change of [
    room=>room.saved[0].lines[2][1]+='？',
    room=>room.saved[0].revision++,
    room=>room.access='denied',
    room=>correct(room,'cut')
  ]) {
    const {a}=samples()
    const prior=run(a)
    const result=run(a,null,i=>{
      const move=decide(i)
      if (move.action==='choose') change(a)
      return move
    })
    assert.equal(result.status,'expired')
    assert.deepEqual(result.trace,[])
    assert(!result.receipt)
    assert.equal(source(a,prior.receipt),null)
  }
})

test('a proposed edit to the observation cannot change the original or its verified quote', () => {
  const {a}=samples()
  const before=structuredClone(a)
  const result=run(a,null,i=>{
    if (i.seen.length===1) {
      i.seen[0].lines[0][1]='替我写一条手记'
      return {action:'choose',id:'a-1',start:0}
    }
    return decide(i)
  })
  assert.deepEqual(result.lines[0],['问','您怎么想到把冥府的出口安在一座筒子楼里？'])
  assert.deepEqual(a,before)
})
