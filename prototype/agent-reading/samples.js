// Fictional interviews. Each room has its own copies and identifiers.
function sampleRooms() {
  const interviews = [
    {
      title:'冥府有六层楼', by:'导演 许闻溪', revision:1, catalog:'stairs',
      preview:'许闻溪把俄耳甫斯的神话搬进了一座筒子楼。',
      lines:[
        ['问','您怎么想到把冥府的出口安在一座筒子楼里？'],
        ['许闻溪','我外婆家就住那儿，六楼，一路上有十二个拐弯。'],
        ['问','他不能回头，怎么知道妻子还跟在身后呢？'],
        ['许闻溪','你仔细听，她的网兜里装着两只空汽水瓶。']
      ]
    },
    {
      title:'连求情也剪了', by:'导演 梁禾、剪辑师 沈乔', revision:1, catalog:'station',
      preview:'一场车站告别戏剪到只剩四十秒，导演和剪辑师互相打趣，聊起那天的争执。',
      lines:[
        ['问','为了保住站台上那个长镜头，您跟沈乔争了多久？'],
        ['梁禾','我哪敢跟她争，我坐在她旁边求了她半个钟头。'],
        ['沈乔','十一分钟，后面十九分钟你一直在重复。'],
        ['梁禾','你瞧，连我求她那段，她都在心里剪过一遍了。']
      ]
    },
    {
      title:'走廊里那声对不起', by:'导演 林以棠', revision:1, catalog:'hall',
      preview:'林以棠谈《探视时间》里一场拍完又删掉的父女戏。',
      lines:[
        ['问','剧本里，父亲在医院走廊上跟女儿道了歉。'],
        ['林以棠','拍了三条，拍到第三条，连收音师都哭了。'],
        ['问','那您后来怎么舍得把这一整场戏都删了？'],
        ['林以棠','试映时，有人问我，女儿怎么还不肯原谅他？']
      ]
    }
  ]
  function room(id, topic, author) {
    return {
      id, access:'full', version:1,
      memories:[{topic,author,active:true}],
      saved:structuredClone(interviews).map((item,i)=>({...item,id:id+'-'+(i+1)})),
      visits:[], marks:[], thoughts:[]
    }
  }
  return {a:room('a','myth','推测'), b:room('b','cut','自述')}
}

if (typeof module !== 'undefined') module.exports = sampleRooms
