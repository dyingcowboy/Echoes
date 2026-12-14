// D-127 原型。文章为回响据所列资料编写的双语短读，段落问答为预置示例。
window.topics = [
  {
    id: 'history', example: '安史之乱',
    ask: '跟着杜甫读这段历史，想先读他等家书，还是读他回家？',
    choices: ['家书是怎么捎的？', '杜甫回家那天'],
    title: '乱世里，等一封家书',
    intro: '从长安到鄜州，先跟一封信走，再跟一个人回家。读杜甫笔下的安史之乱。',
    stories: [
      {
        id: 'history1', title: '谁替杜甫捎了信？', subtitle: 'Who Carried the Letter?',
        source: '人民论坛', credit: '董希平',
        url: 'https://paper.people.com.cn/rmlt/pc/content/202512/31/content_30130659.html',
        intro: '读完《春望》，再翻到《得家书》。诗里有一位常被忽略的过路人。',
        paragraphs: [
          {
            zh: '安史之乱中，杜甫困在长安，久久听不到家人的消息。《春望》里，他掂量了一封家书的分量。换到《得家书》，终于能看见信是怎么来的了。',
            en: 'Cut off from his family in Chang’an during the An Lushan Rebellion, Du Fu weighed the worth of a letter in “Spring View.” Another poem, “Receiving a Letter from Home,” tells us how word got through.',
            question: '两首诗放在一起，能多读出什么？',
            answer: '《春望》留下了等待的滋味。《得家书》又让我们看见，家人能互通消息，还要靠一个恰好走这段路的人。'
          },
          {
            zh: '《得家书》开头写到托过路人寄信，回程又捎来家书。诗没有交代那个人的姓名。再往下，杜甫笔下有了两个亲昵的小名，熊儿和骥子。',
            en: 'The poem opens with a traveler entrusted with a letter and a reply carried back. The messenger goes unnamed. A few lines later, two affectionate names appear, Xiong’er and Jizi.',
            question: '那位过路人走的是哪条路？',
            answer: '诗里只写了托人捎信的经过。要追到具体路线，还得查当时的交通记录，不能单凭这几句诗就画出一条驿路。'
          }
        ]
      },
      {
        id: 'history2', title: '夜深了，再点一支烛', subtitle: 'A Candle Late at Night',
        source: '中国作家网', credit: '刘江滨 · 中华读书报',
        url: 'https://www.chinawriter.com.cn/n1/2020/0715/c404064-31783600.html',
        intro: '《羌村三首》里，家人见到久别的杜甫，竟先愣住了。那一晚有多长？',
        paragraphs: [
          {
            zh: '潼关失守后，杜甫和妻儿分开了很久。等他终于回到鄜州羌村，妻儿起初竟惊讶他还活着。诗里先有一惊，稍稍定神，才有了擦眼泪的动作。',
            en: 'After the fall of Tong Pass, Du Fu spent a long stretch apart from his wife and children. When he reached Qiang Village in Fuzhou, they were startled to see him alive. Only as the shock subsides do they wipe away their tears.',
            question: '怎么从诗里读出这个先后？',
            answer: '可以留意“惊定还拭泪”里的“定”。诗人给惊讶平息留下了时间，眼泪这才有了位置。'
          },
          {
            zh: '再往下，夜已深了，夫妻俩还举着烛火相对。白天已经亲眼看过，到了晚上，仿佛还得借一点光，再确认一回。',
            en: 'Night has fallen, yet the couple still face each other by candlelight. What they saw in broad daylight seems to need another look, a little light to make it real again.',
            question: '“再确认一回”是杜甫写的吗？',
            answer: '这是回响读到此处的联想。原诗写的是深夜秉烛、彼此相对，恍惚像在梦里。你也可以把那一刻读成舍不得睡。'
          }
        ]
      }
    ]
  },
  {
    id: 'person', example: '张爱玲',
    ask: '想从朋友眼里的张爱玲读起，还是从她小说里的一个小细节读起？',
    choices: ['想读她给朋友的信', '看她怎么写衣服'],
    title: '张爱玲的两种笔迹',
    intro: '一封信里，她惦记着送朋友什么。写到婚礼上，她在意的是谁在看那件衣服。',
    stories: [
      {
        id: 'person1', title: '留给两位朋友的那一项', subtitle: 'One More Thing for Two Friends',
        source: '澎湃新闻', credit: '宋以朗',
        url: 'https://www.thepaper.cn/newsDetail_forward_9238590',
        intro: '宋以朗翻出父母和张爱玲的通信。读其中一封，听她怎样跟老朋友说话。',
        paragraphs: [
          {
            zh: '有人常问宋以朗，小时候见到的张爱玲是怎样的人。他记得她来借住，自己让出房间，睡到客厅里去了。要说起她和父母的友谊，他后来找到的线索装满了好几箱。',
            en: 'Roland Soong was often asked what Eileen Chang was like when he was a boy. He remembered giving up his room for her and sleeping in the living room. The story of her friendship with his parents would turn up later, in boxes.',
            question: '箱子里有多少信？',
            answer: '宋以朗说，他找到了三个人四十一年间的七百多封往来书信。这里面也有父母写给张爱玲的信。'
          },
          {
            zh: '1992 年 2 月 25 日的信里，张爱玲交代余钱的用处。先顾到作品，找人翻译，安排出版。还有一项，留给两位朋友买点东西，做个纪念。',
            en: 'In a letter dated February 25, 1992, Chang set out what to do with any money left over. First came translations and publication. Then came a small provision for her two friends to buy themselves a keepsake.',
            question: '她给朋友挑了什么礼物？',
            answer: '宋以朗引出的这几句没有指定礼物。她把挑选的余地留给了两位朋友。读到清单的这一项，你觉得她的语气有变化吗？'
          }
        ]
      },
      {
        id: 'person2', title: '白玫瑰穿的是什么颜色？', subtitle: 'What Colour Did the White Rose Wear?',
        source: '中国作家网', credit: '郜元宝 · 小说评论',
        url: 'https://www.chinawriter.com.cn/n1/2019/0318/c404030-30981723.html',
        intro: '跟着郜元宝重读一件绸衫。衣料有自己的颜色，看衣服的人也有自己的眼光。',
        paragraphs: [
          {
            zh: '读《红玫瑰与白玫瑰》，试着先遮住人物的称呼。孟烟鹂初见佟振保，身上的绸衫以灰色打底，上面有橙红条纹。可这一身留给人的第一印象，偏偏是白。',
            en: 'Set aside the names of the roses for a moment. When Meng Yanli first meets Tong Zhenbao, her silk blouse has orange-red stripes against grey. Yet the impression she leaves is white.',
            question: '灰和橙红为什么会看成白？',
            answer: '郜元宝把这一笔和振保想象中的妻子形象连在一起。你可以试着把衣服的颜色和看衣服的人分开读。'
          },
          {
            zh: '换到《鸿鸾禧》，新娘在试嫁衣。两个小姑子嫌她瘦，新郎却喜欢她的高贵气派。几个人各自打量这身装束，也把自己的心思交了出来。',
            en: 'In another story, a bride tries on her wedding dress. Her future sisters-in-law mock her thinness. The groom admires her air of refinement. Each judgment about the outfit gives something away about the person looking.',
            question: '两次写衣服有什么不同？',
            answer: '绸衫那一笔把面料颜色和整体印象放在一起。试嫁衣这一场让几个人先后表态，同一个人怎样被看待，一下子有了几个版本。'
          }
        ]
      }
    ]
  },
  {
    id: 'news', example: '四天工作制',
    ask: '少上一天班，你先想到公司的排班，还是自己的那一天？',
    choices: ['周五谁接电话？', '多的一天怎么过？'],
    title: '多出来的那一天',
    intro: '新闻回看 · 2023 年英国试点公布结果。把公司的值班表和员工的日历摆在一起。',
    stories: [
      {
        id: 'news1', title: '星期五，谁来接电话？', subtitle: 'Who Picks Up on Friday?',
        source: '剑桥大学', credit: 'David Frayne · 2023 年访谈',
        url: 'https://www.cam.ac.uk/stories/cambridge-festival-speaker-spotlight-david-frayne',
        intro: '公司照常服务五天，员工只上四天。研究者谈到两种不同的休假安排。',
        paragraphs: [
          {
            zh: '2023 年，参与英国试点研究的戴维·弗雷恩解释，他们要求参与企业在不降薪的前提下减少两成工时。至于腾出哪一天，各家公司自己定。',
            en: 'In 2023, researcher David Frayne explained the terms of the UK pilot. Participating companies were asked to cut working time by a fifth without cutting pay. Each firm decided how to schedule the change.',
            question: '把五天的班挤进四天也算吗？',
            answer: '按这项试点的条件，要看总时数。例如原本每周 40 小时，少两成就是 32 小时。每天工作 10 小时、连上四天，总时数仍是 40 小时。'
          },
          {
            zh: '需要大家碰头的团队，有的约好同一天休息。机器要运转、电话要有人接的公司，则让员工轮流休假。这样，周五拨来的电话仍然有人接。',
            en: 'Some teams that needed everyone together chose a common day off. Firms with machinery to run or phones to answer staggered their days off, keeping the line open on Fridays.',
            question: '能看到具体公司的值班表吗？',
            answer: '访谈说明了轮休的办法，没有列出具体公司的排班。要知道周五谁值班、忙不忙，还得找班表和来电量记录。'
          }
        ]
      },
      {
        id: 'news2', title: '先去买菜，再谈远方', subtitle: 'Groceries Before Getaways',
        source: '剑桥大学', credit: 'Fred Lewsey · 2023 年 2 月 21 日',
        url: 'https://www.cam.ac.uk/stories/fourdayweek',
        intro: '研究者问起多出来的时间都用在何处。排在最前面的是购物、家务之类的琐事。',
        paragraphs: [
          {
            zh: '2022 年下半年，英国 61 家机构参加了一次缩短工时的试验。研究者问员工，多出的一天怎么用？最常提到的是处理日常事务，比如采购、做家务。',
            en: 'In the second half of 2022, 61 UK organisations took part in a shorter working week trial. Asked what they did with the extra time, employees most often mentioned errands such as shopping and housework.',
            question: '做家务怎么也算多了时间？',
            answer: '可以想想原来这些事挤在哪一天。把周六的采购挪到周五，也许会空出一个完整的周末。这是一种可能，问卷没有替每个人回答。'
          },
          {
            zh: '剑桥大学公布的结果里，六成员工表示，更容易兼顾有薪工作与照护责任。看日历上多出的一格，还得问问那一格里原本要照料谁。',
            en: 'Cambridge reported that six in ten employees found it easier to combine paid work with caring responsibilities. A free square on a calendar looks different when someone depends on you.',
            question: '这个比例可以推到所有人身上吗？',
            answer: '这项数字来自参加英国试点的员工反馈。要了解别的行业或地区，还得看当地工时、收入和照护安排。'
          }
        ]
      }
    ]
  }
];
