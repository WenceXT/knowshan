import { DEMO_CONFIG, getBeijingDateString } from "@/lib/demo-config";
import {
  createSeedDiaries,
  migrateWhispersToHandwrittenNotes,
} from "@/lib/diary-engine";
import {
  AccessoryItem,
  HoardedItem,
  KnowShanStore,
  MemoryIdeaItem,
  ZhihuQuestion,
} from "@/types/knowshan";

export const ACCESSORIES: AccessoryItem[] = [
  {
    id: "thick_glasses",
    name: "经典黑框眼镜",
    icon: "glasses",
    costExp: 0,
    description: "呆萌黑框眼镜，戴上立刻有知乎老友那味儿",
    slot: "eyes",
  },
  {
    id: "zhihu_scarf",
    name: "冰川蓝小围巾",
    icon: "scarf",
    costExp: 0,
    description: "北极冰屋标配软糯针织围巾，护住怕冷的小脖子",
    slot: "neck",
  },
  {
    id: "camp_beanie",
    name: "暖冬小毛线帽",
    icon: "beanie",
    costExp: 0,
    description: "滚金边针织毛球帽，熬夜不怕头顶凉飕飕",
    slot: "head",
  },
  {
    id: "codfish_plush",
    name: "小银鳕鱼零嘴",
    icon: "fish",
    costExp: 120,
    description: "雪地里最爱的银鳕鱼小零食挂件",
    slot: "hand",
  },
  {
    id: "ear_muffs",
    name: "粉绒小耳罩",
    icon: "muffs",
    costExp: 200,
    description: "把外面的嘈杂都挡在冰屋外面，安静待一会儿",
    slot: "head",
  },
];

export const ALL_HOARD_TREASURES: HoardedItem[] = [
  {
    id: "h-1",
    itemName: "展平的小手卡",
    emoji: "card",
    postTitle: "为什么你以为的当众出糗，台下的人五分钟就忘了？",
    author: "简里里 · 2.4 万赞同",
    upvotes: "2.4 万赞同",
    excerpt:
      "人们总是把聚光灯打在自己身上。你在台上卡壳的两秒钟，台下同学大概率在想中午吃什么，真没人盯着你的失误记仇。",
    reason: "昨晚听你说汇报忘词，看山特意从雪原叼回来的",
    zhihuUrl:
      "https://www.zhihu.com/search?type=content&q=%E8%81%9A%E5%85%89%E7%81%AF%E6%95%88%E5%BA%94+%E5%BD%93%E4%BC%97%E5%87%BA%E7%B3%97",
  },
  {
    id: "h-2",
    itemName: "发光小银鳕鱼",
    emoji: "fish",
    postTitle: "内向的人怎么用「说人话」的方式稳稳拿捏小组汇报？",
    author: "苏菲 · 8,920 赞同",
    upvotes: "8,920 赞同",
    excerpt:
      "不用硬装脱口秀演员。每页 PPT 底下留一句像跟朋友聊天一样的过渡句，紧张时照着念也超自然。",
    reason: "看你收藏夹里攒了好几篇演讲帖，顺爪捡回来的",
    zhihuUrl:
      "https://www.zhihu.com/search?type=content&q=%E5%86%85%E5%90%91%E8%80%85%E5%A6%82%E4%BD%95%E5%81%9A%E5%A5%BDPresentation",
  },
  {
    id: "h-3",
    itemName: "极光许愿星瓶",
    emoji: "star_jar",
    postTitle: "半夜躺在床上反复回想白天的失误，怎么按暂停键？",
    author: "栖迟 · 1.5 万赞同",
    upvotes: "1.5 万赞同",
    excerpt:
      "凌晨十二点半的大脑只是累了，不是你不好。把心事说出来收进树洞，睡醒太阳出来就轻一半了。",
    reason: "留给半夜还在亮着屏幕发呆的你",
    zhihuUrl:
      "https://www.zhihu.com/search?type=content&q=%E6%B7%B1%E5%A4%9C%E6%83%85%E7%BB%AA%E5%8F%8D%E5%88%8D+%E7%89%A9%E7%90%86%E5%89%93%E6%96%AD",
  },
  {
    id: "h-4",
    itemName: "冒热气的可可杯",
    emoji: "cocoa",
    postTitle: "独居或一个人待着的时候，有哪些低成本瞬间幸福的小事？",
    author: "温酒 · 3.1 万赞同",
    upvotes: "3.1 万赞同",
    excerpt:
      "洗完热水澡钻进刚晒过的被窝，或者给桌角的小摆件换顶新帽子——把注意力收回到手边五平米，焦虑就追不上你。",
    reason: "看山刚去热榜雪地转了一圈，给你带回来暖手的",
    zhihuUrl:
      "https://www.zhihu.com/search?type=content&q=%E7%8B%AC%E5%A4%84%E4%BD%8E%E6%88%90%E6%9C%AC%E5%B9%B8%E7%A6%8F%E7%9A%84%E5%B0%8F%E4%BA%8B",
  },
  {
    id: "h-5",
    itemName: "折成纸飞机的备忘录",
    emoji: "plane",
    postTitle: "为什么我们总觉得自己的经历很普通，不配写出来分享？",
    author: "林夏 · 1.2 万赞同",
    upvotes: "1.2 万赞同",
    excerpt:
      "真正帮到别人的往往不是大神俯视的完美攻略，而是一个刚踩完坑的普通人回头喊的一句『别怕，这儿有块石头』。",
    reason: "在雪原路过一片树洞时捡到的纸飞机",
    zhihuUrl:
      "https://www.zhihu.com/search?type=content&q=%E6%99%AE%E9%80%9A%E4%BA%BA%E7%9A%84%E7%BB%8F%E5%8E%86%E5%80%BC%E5%BE%97%E5%88%86%E4%BA%AB%E5%90%97",
  },
  {
    id: "h-6",
    itemName: "听海小贝壳",
    emoji: "shell",
    postTitle: "有哪些瞬间让你突然和「不够完美的自己」和解了？",
    author: "阿鲸 · 1.9 万赞同",
    upvotes: "1.9 万赞同",
    excerpt:
      "看到很敬重的前辈上台前也在偷偷深呼吸搓手心，那一刻突然明白，勇敢不是不发抖，是带着发抖把话说完。",
    reason: "看山在冰海岸边趴了半天挑出来的亮晶晶贝壳",
    zhihuUrl:
      "https://www.zhihu.com/search?type=content&q=%E5%92%8C%E4%B8%8D%E5%AE%8C%E7%BE%8E%E7%9A%84%E8%87%AA%E5%B7%B1%E5%92%8C%E8%A7%A3",
  },
];

export const QUESTION_POOL: ZhihuQuestion[] = [
  {
    id: "q-pre-nervous",
    title: "为什么我一上台发言的时候就脑子里面一片空白，之前想的东西都忘了？",
    bubblePrompt: "上台汇报紧张到脑子空白忘词了，后来是怎么走出来的？",
    topic: "知乎真题 · 演讲表达",
    followers: 14820,
    views: "892 万浏览",
    matchScore: 98,
    matchReason: "你在玩偶语音与树洞复盘里提到过小组 Pre 忘词和关键词小手卡",
    zhidaInsight: "真实走出来的小妙招比完美演讲技巧更能安慰同频的人。",
    zhihuSearchUrl: "https://www.zhihu.com/question/2082516841570756260",
    zhihuQuestionUrl: "https://www.zhihu.com/question/2082516841570756260",
    isLiveZhihu: true,
    keywords: ["pre", "演讲", "汇报", "上台", "紧张", "忘词", "搞砸", "答辩", "社死", "发抖", "手卡"],
  },
  {
    id: "q-intern-choice",
    title: "年轻人在选择第一份工作时，是更看重薪资还是平台？",
    bubblePrompt: "找第一份实习或工作时，你会优先选成长方向还是给得更多的岗位？",
    topic: "知乎真题 · 职场选择",
    followers: 32100,
    views: "2,150 万浏览",
    matchScore: 95,
    matchReason: "你和刘看山冒泡聊过内容策划岗与高日薪打杂岗之间的权衡",
    zhidaInsight: "列出大三试错成本与最低房租底线的真实账单，非常有参考价值。",
    zhihuSearchUrl: "https://www.zhihu.com/question/2024909390528996670",
    zhihuQuestionUrl: "https://www.zhihu.com/question/2024909390528996670",
    isLiveZhihu: true,
    keywords: ["实习", "工作", "薪资", "工资", "补贴", "兴趣", "平台", "offer", "秋招", "简历"],
  },
  {
    id: "q-late-night-solitude",
    title: "现在的年轻人为什么热衷于熬夜？",
    bubblePrompt: "熬到深夜关了台灯之后，都有哪些只有自己懂的瞬间？",
    topic: "知乎真题 · 深夜心理",
    followers: 26390,
    views: "1,840 万浏览",
    matchScore: 93,
    matchReason: "你在深夜 00:30 对着玩偶鼻子录下过关灯卸下防备的那段独白",
    zhidaInsight: "凌晨关掉台灯后的那口气，写出来总会收到很多陌生人的「晚安」。",
    zhihuSearchUrl: "https://www.zhihu.com/question/2073708596714549405",
    zhihuQuestionUrl: "https://www.zhihu.com/question/2073708596714549405",
    isLiveZhihu: true,
    keywords: ["熬夜", "凌晨", "睡不着", "失眠", "孤独", "独居", "一个人", "累", "关了灯"],
  },
  {
    id: "q-silent-reader",
    title: "那些从来不发朋友圈的人到底是在害怕什么呢？",
    bubblePrompt: "为什么我们总习惯把心事写进备忘录，到了发布框前又默默删掉？",
    topic: "知乎真题 · 社交表达",
    followers: 19450,
    views: "1,120 万浏览",
    matchScore: 91,
    matchReason: "你在树洞聊到过写完长段感想怕被熟人认出来又删掉的习惯",
    zhidaInsight: "默认匿名与隐私脱敏能帮你放心把真实感受留下来。",
    zhihuSearchUrl: "https://www.zhihu.com/question/2001319128493995683",
    zhihuQuestionUrl: "https://www.zhihu.com/question/2001319128493995683",
    isLiveZhihu: true,
    keywords: ["备忘录", "不敢发", "朋友圈", "社恐", "表达", "熟人", "删"],
  },
];

export const INITIAL_MEMORY_POOL: MemoryIdeaItem[] = [
  {
    id: "mem-pre-voice",
    sourceType: "voice",
    sourceLabel: "来自语音记录 · 昨晚 23:42 玩偶鼻头悄悄话",
    createdAt: "昨晚 23:42",
    linkedVoiceId: "vr-demo-1",
    linkedSessionId: "sess-pre",
    originalText:
      "今天下午在新闻学院张老师的传播学专业课做小组 Pre 彻底搞砸了，看到台下几十双眼睛盯着我，脑子一下全白了，声音都在抖……后来想通了，下次绝不死背逐字稿，只带一张写三个过渡关键词的小手卡，用说人话的方式讲。",
    organizedTitle: "从课堂汇报忘词断片，到用「三词小手卡」代替死背逐字稿",
    organizedSummary:
      "上台面对几十双眼睛容易因追求一字不差而大脑空白；复盘后找到更松弛的应对方式——放弃背全文，只留三个路标关键词。",
    organizedPoints: [
      "越想一字不差背完美原稿，卡住一个词时越容易全线慌乱",
      "准备写有 3 个核心过渡词的小手卡，台上像和朋友聊天一样自然串联",
      "允许自己停顿深呼吸，真实表达比完美背诵更有底气",
    ],
    matchedQuestionId: "q-pre-nervous",
    draftContent:
      "刚经历完几乎一模一样的一幕，趁着记忆还热乎留个真实复盘：\n\n前阵子在我们学院任课老师的专业课做小组 Pre，一抬头看到台下几十双眼睛盯着自己，脑子瞬间断片，准备好的词忘得一干二净，连声音都在发抖。\n\n下台缓过来之后我复盘了一下，发现自己最大的坑就是「试图一字不差背逐字稿」——一旦忘掉一个连接词，整个人就会瞬间慌乱。后来我给自己定了个新办法：上台只带一张写着三个核心过渡关键词的小手卡，卡壳时看一眼路标，直接用平时说话的大白话往下接。\n\n勇敢不是一点都不发抖，而是带着紧张把想说的话讲完。希望能给刚经历过上台出糗的你一点安慰。",
    rawDraftContent:
      "刚经历完几乎一模一样的一幕，趁着记忆还热乎留个真实复盘：\n\n前阵子在新闻学院张老师的传播学专业课做小组 Pre，一抬头看到台下几十双眼睛盯着自己，脑子瞬间断片，准备好的词忘得一干二净，连声音都在发抖。\n\n下台缓过来之后我复盘了一下，发现自己最大的坑就是「试图一字不差背逐字稿」。后来我给自己定了个新办法：上台只带一张写着三个核心过渡关键词的小手卡，直接用平时说话的大白话往下接。",
    redactedTerms: ["新闻学院 → 我们学院", "张老师 → 任课老师", "传播学专业课 → 专业课"],
  },
  {
    id: "mem-intern-chat",
    sourceType: "dialogue",
    sourceLabel: "来自冒泡对话 · 前天 22:24《第一份实习选兴趣还是薪资》",
    createdAt: "前天 22:24",
    linkedSessionId: "sess-intern",
    originalText:
      "手头有两个暑期实习机会，一个是自己超喜欢的内容策划但补贴很少，另一个是日常打杂但日薪高一倍。聊完发现大三暑假试错机会不多，只要先算清最低房租底线，还是能留下真实作品的岗位秋招更不后悔。",
    organizedTitle: "大三第一份暑期实习的账单：先守住生活底线，再选能攒作品的方向",
    organizedSummary:
      "在低补贴心仪内容岗与高日薪打杂岗之间纠结时，把「秋招简历含金量」与「最低租房生存线」拆开算清楚，答案就会浮现。",
    organizedPoints: [
      "大三暑假是秋招前最关键的试错窗口，纯打杂岗位三个月后很难写进简历",
      "先算出覆盖房租与吃饭的最低成本线，确认经济风险可控",
      "在能兜底的前提下，优先选能产出真实代表作的垂直岗位",
    ],
    matchedQuestionId: "q-intern-choice",
    draftContent:
      "正好前两天刚在心里算明白这笔账，分享一下我自己的真实权衡过程：\n\n当时手头同时有两个暑期机会：一个是自己很喜欢的内容策划岗，但补贴偏少；另一个日薪几乎高出一倍，但工作内容基本是日常琐碎打杂。\n\n纠结了一整晚后我想明白了两件事：\n1. 大三暑假其实是正式秋招前最后一次低成本试错机会，如果为了多拿一点短期日薪去纯打杂，三个月后改简历时大概率会后悔没有拿得出手的作品；\n2. 现实开销也不能硬扛，可以先冷静算出房租+吃饭的最低底线，只要补贴加手头积蓄能稳稳兜住底线，就果断去能攒下真本事的方向。",
    rawDraftContent:
      "正好前两天刚在心里算明白这笔账，分享一下我自己的真实权衡过程：\n\n当时手头同时有两个暑期机会：一个是自己很喜欢的内容策划岗，但补贴偏少；另一个日薪几乎高出一倍，但工作内容基本是日常琐碎打杂。\n\n只要先算出房租与吃饭的最低底线能兜住，大三暑假还是优先选能留下真实作品的岗位最不后悔。",
    redactedTerms: ["已检查：未包含学校与真实姓名"],
  },
  {
    id: "mem-night-voice",
    sourceType: "voice",
    sourceLabel: "来自语音记录 · 凌晨 00:30 玩偶鼻头悄悄话",
    createdAt: "凌晨 00:30",
    linkedVoiceId: "vr-demo-2",
    linkedSessionId: "sess-night",
    originalText:
      "一个人熬到十二点半还没睡，白天在外面装得像没事人一样什么都能扛，直到关了台灯躺下来，才觉得今天其实挺累的，只有半夜这一小会儿完全属于自己。",
    organizedTitle: "关掉台灯后的凌晨十二点半：白天装大人，夜里才舍得松一口气",
    organizedSummary:
      "很多时候舍不得睡并不是精力过剩，而是白天一直绷着弦应对外界，只有夜深安静下来才拥有真正属于自己的一小块时间。",
    organizedPoints: [
      "白天习惯了表现得情绪稳定、什么都能搞定",
      "关掉台灯的那一刻，紧绷了一整天的防备才真正卸下来",
      "那十几分钟的安静发呆，其实是给自己充电的缓冲带",
    ],
    matchedQuestionId: "q-late-night-solitude",
    draftContent:
      "对我来说，大概是凌晨十二点半刚关掉桌角小台灯的那几分钟吧。\n\n白天在外面不管是上课还是处理杂事，总习惯装出一副「没事人、什么都能搞定」的样子；好像只有等屋里彻底黑下来、手机不再弹消息的时候，才突然察觉到今天其实真的挺累的。\n\n以前总责怪自己报复性熬夜，后来慢慢和解了——那半小时发呆叹气的时间，其实就是留给自己的小小缓冲带。松完这口气，明天又能继续往前走了。",
    rawDraftContent:
      "对我来说，大概是凌晨十二点半刚关掉桌角小台灯的那几分钟吧。\n\n白天在外面总习惯装出一副没事人的样子，直到屋里安静下来，才察觉今天其实挺累的。那半小时安静独处的时间，其实是留给自己的小小缓冲带。",
    redactedTerms: ["已检查：未包含学校与真实姓名"],
  },
  {
    id: "mem-memo-chat",
    sourceType: "dialogue",
    sourceLabel: "来自冒泡对话 · 上周日 21:50《写进备忘录里的心事》",
    createdAt: "上周日 21:50",
    linkedSessionId: "sess-memo",
    originalText:
      "手机备忘录里攒了好多写了一半的话，每次点进发布框看到熟人列表又默默退出来删掉，总觉得自己的小烦恼太普通，怕被人对号入座。",
    organizedTitle: "手机备忘录里的半截草稿：不是不想表达，只是怕被熟人围观",
    organizedSummary:
      "欲言又止往往不是没有表达欲，而是朋友圈熟人太多怕被过度解读，又总苛求写得足够深刻才配发出来。",
    organizedPoints: [
      "在熟人社交圈里发真实情绪，总担心被认识的人对号入座或议论",
      "容易陷入「这点小事是不是太矫情」的自我审查，写完又删",
      "换一个没有熟人包袱的角落匿名留存，反而能找回坦诚表达的轻松感",
    ],
    matchedQuestionId: "q-silent-reader",
    draftContent:
      "翻了一下自己的手机备忘录，里面躺着几十条写了三四行又没发出去的草稿。\n\n每次遇到一点想吐槽或记录的瞬间，兴冲冲打完字，一想到列表里有老师、同事、半熟不熟的同学，脑子里就开始自动模拟别人看到后的反应，最后还是默默全选删除。\n\n其实我们不是失去了分享欲，只是需要一个不用端着架子、也不怕被熟人对号入座的安全角落，安安静静把真实的感受放出来透透气。",
    rawDraftContent:
      "翻了一下自己的手机备忘录，里面躺着几十条写了三四行又没发出去的草稿。其实我们不是失去了分享欲，只是需要一个不怕被熟人对号入座的安全角落透透气。",
    redactedTerms: ["已检查：未包含学校与真实姓名"],
  },
];

export function createInitialStore(): KnowShanStore {
  const todayBj = getBeijingDateString();
  return {
    schemaVersion: 12,
    persona: {
      nickname: "知乎用户",
      mbti: "INFP",
      roleTag: "sirius",
      zhihuInterests: ["大学日常", "上台表达", "实习选择", "心理学"],
      oauthConnected: true,
      zhihuStats: {
        browsedCount: 1428,
        savedCount: 186,
        publishedCount: 0,
        silentDays: 12,
      },
      mirrorTrait: "INFP 调停者 · 慢热护短的共情小狐狸",
      speakingStyle: "从不催你讲大道理，只会安静在冰屋玩雪陪着你",
    },
    pet: {
      name: DEMO_CONFIG.DEFAULT_PET_NAME,
      mood: "calm",
      energy: 88,
      hasDarkCircles: false,
      exp: 260,
      level: 3,
      touchXpDate: todayBj,
      dailyTouchXp: 0,
      codfishCount: 2,
      snowballProgress: 20,
      unlockedItems: ["thick_glasses", "zhihu_scarf", "camp_beanie"],
      equippedItems: [],
      lastSyncAt: "刚刚 · 小窝陪伴中",
      statusMessage: "刘看山正在冰屋里悠闲待机玩雪呢",
    },
    whispers: [
      {
        id: "w-demo-1",
        createdAt: "昨晚 23:42",
        source: "hardware_nose",
        rawText:
          "今天下午在新闻学院张老师的传播学专业课做小组 Pre 彻底搞砸了，看到台下几十双眼睛盯着我，脑子一下全白了……下次带张写三个过渡关键词的小手卡。",
        emotionTag: "复盘小记",
        emotionColor: "#38bdf8",
        structuredSummary: "从背逐字稿卡壳到改用三词小手卡的真实心得",
        corePainPoint: "越怕出错越容易断片",
        hiddenValue: "能帮到同样害怕上台的同学",
        bubbleQuestion: "上台汇报紧张到忘词搞砸了，后来是怎么走出来的？",
        matchedQuestionIds: ["q-pre-nervous"],
      },
    ],
    questions: QUESTION_POOL,
    activeQuestionId: "q-pre-nervous",
    dialogues: {},
    chatSessions: [
      {
        id: "sess-pre",
        title: "小组汇报忘词的复盘",
        createdAt: "昨晚 23:42",
        updatedAt: "昨晚 23:46",
        source: "mixed",
        allowForCreation: true,
        linkedVoiceId: "vr-demo-1",
        messages: [
          {
            id: "sm-1",
            sessionId: "sess-pre",
            role: "user",
            content:
              "今天下午在新闻学院张老师的传播学专业课做小组 Pre 彻底搞砸了，看到台下几十双眼睛盯着我，脑子一下全白了，声音都在抖……",
            inputType: "voice",
            source: "doll",
            durationSec: 13,
            createdAt: "23:42",
          },
          {
            id: "sm-2",
            sessionId: "sess-pre",
            role: "kanshan",
            content:
              "摸摸头，第一次在几十个人面前脱稿讲本来就很容易断片呀，真的一点都不丢人。现在缓过劲来了吗？",
            inputType: "text",
            source: "web",
            createdAt: "23:43",
          },
          {
            id: "sm-3",
            sessionId: "sess-pre",
            role: "user",
            content:
              "好一点了。刚刚想通了，当时越想一字不差背原稿就越慌，下次我就带张只写三个过渡关键词的小手卡，用说人话的方式讲。",
            inputType: "text",
            source: "web",
            createdAt: "23:45",
          },
          {
            id: "sm-4",
            sessionId: "sess-pre",
            role: "kanshan",
            content:
              "对嘛！关键词小手卡可比死背稿子管用多了，我悄悄帮你记在树洞里啦。",
            inputType: "text",
            source: "web",
            createdAt: "23:46",
          },
        ],
      },
      {
        id: "sess-intern",
        title: "第一份实习选兴趣还是薪资",
        createdAt: "前天 22:15",
        updatedAt: "前天 22:24",
        source: "web",
        allowForCreation: true,
        messages: [
          {
            id: "sm-201",
            sessionId: "sess-intern",
            role: "user",
            content:
              "手头有两个暑期实习机会，一个是自己超喜欢的内容策划但补贴很少，另一个是日常打杂但日薪高一倍，纠结一晚上了。",
            inputType: "text",
            source: "web",
            createdAt: "22:15",
          },
          {
            id: "sm-202",
            sessionId: "sess-intern",
            role: "kanshan",
            content:
              "换谁都会纠结呀！如果抛开钱不看，去打杂那个岗位待三个月，秋招写简历的时候你会觉得亏吗？",
            inputType: "text",
            source: "web",
            createdAt: "22:16",
          },
          {
            id: "sm-203",
            sessionId: "sess-intern",
            role: "user",
            content:
              "真会觉得亏……大三暑假试错机会不多，只要先算清最低房租底线能兜住，还是选能留下真实作品的岗位更不后悔。",
            inputType: "text",
            source: "web",
            createdAt: "22:24",
          },
        ],
      },
      {
        id: "sess-night",
        title: "凌晨关灯后的独处时间",
        createdAt: "今天 00:30",
        updatedAt: "今天 00:31",
        source: "doll",
        allowForCreation: true,
        linkedVoiceId: "vr-demo-2",
        messages: [
          {
            id: "sm-301",
            sessionId: "sess-night",
            role: "user",
            content:
              "一个人熬到十二点半还没睡，白天在外面装得像没事人一样，关了台灯才觉得今天其实挺累的，只有这一小会儿完全属于自己。",
            inputType: "voice",
            source: "doll",
            durationSec: 9,
            createdAt: "00:30",
          },
          {
            id: "sm-302",
            sessionId: "sess-night",
            role: "kanshan",
            content:
              "白天绷了一整天辛苦啦，我在冰屋地毯上安静陪你待一会儿，不催你睡觉。",
            inputType: "text",
            source: "web",
            createdAt: "00:31",
          },
        ],
      },
      {
        id: "sess-memo",
        title: "写进备忘录里的心事",
        createdAt: "上周日 21:50",
        updatedAt: "上周日 21:52",
        source: "web",
        allowForCreation: true,
        messages: [
          {
            id: "sm-401",
            sessionId: "sess-memo",
            role: "user",
            content:
              "手机备忘录里攒了好多写了一半的话，每次点进发布框看到熟人列表又默默退出来删掉，怕被人对号入座。",
            inputType: "text",
            source: "web",
            createdAt: "21:50",
          },
          {
            id: "sm-402",
            sessionId: "sess-memo",
            role: "kanshan",
            content:
              "不想被熟人围观太正常啦，留在这里当秘密也没关系，哪天想匿名分享出去我再帮你打理。",
            inputType: "text",
            source: "web",
            createdAt: "21:52",
          },
        ],
      },
    ],
    activeSessionId: "sess-pre",
    dollVoiceRecords: [
      {
        id: "vr-demo-1",
        transcript:
          "今天下午在新闻学院张老师的传播学专业课做小组 Pre 彻底搞砸了，看到台下几十双眼睛盯着我，脑子一下全白了，声音都在抖……",
        durationSec: 13,
        sourceLabel: "昨晚 23:42 玩偶鼻头悄悄话",
        createdAt: "昨晚 23:42",
        linkedSessionId: "sess-pre",
        allowForCreation: true,
      },
      {
        id: "vr-demo-2",
        transcript:
          "一个人熬到十二点半还没睡，白天在外面装得像没事人一样，关了台灯才觉得今天其实挺累的，只有这一小会儿完全属于自己。",
        durationSec: 9,
        sourceLabel: "今天 00:30 玩偶鼻头悄悄话",
        createdAt: "今天 00:30",
        linkedSessionId: "sess-night",
        allowForCreation: true,
      },
    ],
    memoryPool: INITIAL_MEMORY_POOL,
    cornerSnowballs: [],
    publishedMemoryIds: [],
    hoardedItems: ALL_HOARD_TREASURES.slice(0, 3),
    publishedAnswers: [],
    diaries: createSeedDiaries(),
    deletedDiaryDates: [],
    diaryDislikedHints: [],
    handwrittenNotes: [
      {
        id: "note-w-demo-1",
        createdAt: "昨晚 23:42",
        content:
          "今天下午在新闻学院张老师的传播学专业课做小组 Pre 彻底搞砸了，看到台下几十双眼睛盯着我，脑子一下全白了……下次带张写三个过渡关键词的小手卡。",
      },
    ],
    diaryReminderEnabled: true,
  };
}
