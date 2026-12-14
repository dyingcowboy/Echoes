// Offline prototype. The decision function receives detached observations, never a room.
const Reading = (() => {
  const interests = {
    myth: {label:'神话改编', words:['神话','回头','妻子','冥府']},
    banter: {label:'两个人互相接话的幽默', words:['接话','打趣','玩笑','重复','半个钟头']},
    cut: {label:'一场戏为什么被删掉', words:['删','原谅','道歉','试映']}
  }

  function correct(room, topic) {
    if (!Object.hasOwn(interests,topic)) throw new Error('未知偏好')
    for (const entry of room.memories) entry.active = false
    room.memories.push({topic,author:'自述',active:true})
    room.version++
  }

  // Stand-in for the model. The policy can request tools or nominate a range, never supply a quote.
  function decide({memory,request,items,seen}) {
    if (!items) return {action:'find_saved_items'}
    const next = items.find(item => !seen.some(doc => doc.id === item.id))
    if (next) return {action:'read_passage',id:next.id}

    const words = interests[request || memory?.topic]?.words || []
    const relevance = text => words.filter(word => text.includes(word)).length
    const choices = []
    for (const doc of seen) {
      if (doc.access !== 'full') continue
      for (let start=0;start+1<doc.lines.length;start++) {
        const [a,b] = doc.lines.slice(start,start+2)
        if (a[0] === b[0] || b[0]==='问') continue
        choices.push({id:doc.id, start, score:relevance(a[1]+b[1])})
      }
    }
    const best = choices.sort((a,b)=>b.score-a.score)[0]
    if (best && (!words.length || best.score>0)) return {action:'choose',id:best.id,start:best.start}
    const preview = seen.filter(d=>d.access==='preview' && d.preview)
      .sort((a,b)=>relevance(b.preview)-relevance(a.preview))[0]
    if (preview && (!words.length || relevance(preview.preview)>0)) return {action:'preview',id:preview.id}
    return {action:'stop'}
  }

  // The application binds the room and projects only permitted data before each read.
  function read(room, id) {
    const item = room.saved.find(d=>d.id===id)
    if (!item || !['full','preview','link'].includes(room.access)) return null
    const doc = {id,revision:item.revision,title:item.title,by:item.by,access:room.access}
    if (room.access==='full') doc.lines = structuredClone(item.lines)
    if (room.access==='preview') doc.preview = item.preview
    return doc
  }

  function source(room, receipt) {
    if (!room?.id || !receipt?.doc || receipt.room!==room.id || receipt.version!==room.version) return null
    const doc = read(room,receipt.doc.id)
    if (!doc || JSON.stringify(doc)!==JSON.stringify(receipt.doc)) return null
    return doc
  }

  function run(room, request=null, policy=decide) {
    const trace = []
    const finish = (status,fields={}) => ({status,trace:status==='expired'?[]:trace,...fields})
    if (!room?.id || !['full','preview','link'].includes(room.access)) return finish('denied')
    const {id,version,access} = room
    const valid = () => room.id===id && room.version===version && room.access===access
    const memory = room.memories.findLast(m=>m.active)
    const input = {memory:memory && {topic:memory.topic,author:memory.author},request,seen:[]}
    const focus = interests[request || memory?.topic]?.label
    trace.push({name:'本轮依据',detail:focus ? (request?'仅限本次':memory.author)+' · '+focus : '无偏好，按收藏顺序'})
    const actions = new Set()
    // One list, at most three reads and one final decision.
    for (let step=0;step<5;step++) {
      if (!valid()) return finish('expired')
      const move = policy(structuredClone(input))
      if (!valid()) return finish('expired')
      if (!move || typeof move!=='object') return finish('invalid')
      const {action,id:ref,start} = move
      const keys = {
        find_saved_items:[], read_passage:['id'], choose:['id','start'], preview:['id'], stop:[]
      }
      if (typeof action!=='string' || !Object.hasOwn(keys,action) ||
          Object.keys(move).some(k=>k!=='action' && !keys[action].includes(k))) return finish('invalid')
      const key=JSON.stringify([action,ref])
      if (actions.has(key)) return finish('repeat')
      actions.add(key)

      if (action==='find_saved_items') {
        input.items=room.saved.slice(0,3).map(({id,title,catalog})=>({id,title,catalog}))
        trace.push({name:action,detail:'找到 '+input.items.length+' 篇收藏'})
        if (!input.items.length) return finish('empty')
        continue
      }
      if (action==='stop') {
        if (input.items?.length && input.seen.length===input.items.length &&
            input.seen.every(d=>d.access==='link')) return finish('links',{items:input.items})
        return finish('insufficient')
      }
      if (!input.items?.some(d=>d.id===ref)) return finish('invalid')
      if (action==='read_passage') {
        const doc=read(room,ref)
        if (!doc) return finish('expired')
        input.seen.push(doc)
        const range = {full:'原文',preview:'预览',link:'仅题名'}
        trace.push({name:action,detail:'《'+doc.title+'》 · '+range[doc.access]})
        continue
      }

      const observed=input.seen.find(d=>d.id===ref)
      if (!observed) return finish('invalid')
      const receipt={room:id,version,doc:observed}
      const doc=source(room,receipt)
      if (!doc) return finish('expired')
      if (action==='preview' && doc.access==='preview' && doc.preview) {
        trace.push({name:'核对范围',detail:'只有预览，不提供引文'})
        return finish('preview',{receipt})
      }
      if (action!=='choose' || doc.access!=='full' || !Number.isInteger(start) ||
          start<0 || start+1>=doc.lines.length || doc.lines[start][0]===doc.lines[start+1][0] ||
          doc.lines[start+1][0]==='问') {
        return finish('invalid')
      }
      trace.push({name:'核对原文',detail:'版本 '+doc.revision+' · 第 '+(start+1)+'–'+(start+2)+' 段'})
      return finish('ready',{receipt,start,lines:doc.lines.slice(start,start+2)})
    }
    return finish('limit')
  }
  return {interests,correct,run,source,decide}
})()

if (typeof module !== 'undefined') module.exports = Reading
