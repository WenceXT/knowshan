import { DEMO_CONFIG, getBeijingDateString } from "@/lib/demo-config";
import { AccessoryItem, HoardedItem, KnowShanStore, ZhihuQuestion } from "@/types/knowshan";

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
    description: "雪球发布兑换的最爱零食挂件",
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
    reason: "看山从雪原散步叼回屋里的小卡片",
    zhihuUrl:
      "https://www.zhihu.com/search?type=content&q=%E8%81%9A%E5%85%89%E7%81%AF%E6%95%88%E5%BA%94+%E5%BD%93%E4%BC%97%E5%87%BA%E7%B3%97",
  },
  {
    id: "h-2",
    itemName: "冰晶小鱼摆件",
    emoji: "fish",
    postTitle: "内向的人怎么用「说人话」的方式稳稳拿捏小组汇报？",
    author: "苏菲 · 8,920 赞同",
    upvotes: "8,920 赞同",
    excerpt:
      "不用硬装脱口秀演员。每页 PPT 底下留一句像跟朋友聊天一样的过渡句，紧张时照着念也超自然。",
    reason: "顺爪从知乎雪地捡回来的亮晶晶小摆件",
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
      "凌晨十二点半的大脑只是累了，不是你不好。把心事说出来团成雪球，睡醒太阳出来就轻一半了。",
    reason: "留给夜里还在亮着屏幕发呆的你",
    zhihuUrl:
      "https://www.zhihu.com/search?type=content&q=%E6%B7%B1%E5%A4%9C%E6%83%85%E7%BB%AA%E5%8F%8D%E5%88%8D+%E7%89%A9%E7%90%86%E6%89%93%E6%96%AD",
  },
  {
    id: "h-4",
    itemName: "冒热气的可可杯",
    emoji: "cocoa",
    postTitle: "独居或一个人待着的时候，有哪些低成本瞬间幸福的小事？",
    author: "温酒 · 3.1 万赞同",
    upvotes: "3.1 万赞同",
    excerpt:
      "洗完热水澡钻进刚晒过的被窝，或者摸摸桌角陪伴你的小摆件——把注意力收回到手边五平米，焦虑就追不上你。",
    reason: "刚去热榜雪地转了一圈带回来暖手的",
    zhihuUrl:
      "https://www.zhihu.com/search?type=content&q=%E7%8B%AC%E5%A4%84%E4%BD%8E%E6%88%90%E6%9C%AC%E5%B9%B8%E7%A6%8F%E7%9A%84%E5%B0%8F%E4%BA%8B",
  },
  {
    id: "h-5",
    itemName: "折成纸飞机的备忘录",
    emoji: "plane",
    postTitle: "为什么我们总觉得自己的经历很普通，不配写出来提问或分享？",
    author: "林夏 · 1.2 万赞同",
    upvotes: "1.2 万赞同",
    excerpt:
      "真正引发共鸣的往往不是宏大叙事，而是一个普通人真实遇到的具体小困惑。",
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
    reason: "在冰海岸边趴了半天挑出来的亮晶晶贝壳",
    zhihuUrl:
      "https://www.zhihu.com/search?type=content&q=%E5%92%8C%E4%B8%8D%E5%AE%8C%E7%BE%8E%E7%9A%84%E8%87%AA%E5%B7%B1%E5%92%8C%E8%A7%A3",
  },
  {
    id: "h-7",
    itemName: "金色小铃铛",
    emoji: "bell",
    postTitle: "第一次在知乎收到陌生人认真的回答与建议是什么体验？",
    author: "小透明答主 · 9,400 赞同",
    upvotes: "9,400 赞同",
    excerpt:
      "原本只是随口把困扰问了出来，没想到收到好几条真诚又长篇的过来人建议。",
    reason: "雪地里叮当作响的金色小铃铛，替你攒着好运",
    zhihuUrl:
      "https://www.zhihu.com/search?type=content&q=%E7%AC%AC%E4%B8%80%E6%AC%A1%E5%9C%A8%E7%9F%A5%E4%B9%8E%E6%94%B6%E5%88%B0%E6%84%9F%E8%B0%A2",
  },
  {
    id: "h-8",
    itemName: "北极冰晶玫瑰",
    emoji: "crystal",
    postTitle: "敏感内耗的人，如何保护好自己的能量场？",
    author: "沈知微 · 2.7 万赞同",
    upvotes: "2.7 万赞同",
    excerpt:
      "敏感其实是很珍贵的天赋，你只是感受力比别人细腻。给情绪找一个安全的小出口，它就会变成你的好奇心。",
    reason: "刚从极光底下挖出来的透明冰晶",
    zhihuUrl:
      "https://www.zhihu.com/search?type=content&q=%E6%95%8F%E6%84%9F%E5%86%85%E8%80%97%E7%9A%84%E4%BA%BA%E5%A6%82%E4%BD%95%E4%BF%9D%E6%8A%A4%E8%83%BD%E9%87%8F",
  },
  {
    id: "h-9",
    itemName: "暖黄小橡果",
    emoji: "acorn",
    postTitle: "二十岁出头感到迷茫慢半拍，真的要紧吗？",
    author: "北极狐来信 · 1.6 万赞同",
    upvotes: "1.6 万赞同",
    excerpt:
      "每个人都有自己的时区。有人二十二岁开花，有人二十八岁才发芽，慢慢攒着自己的小橡果就很好。",
    reason: "藏在沙发缝里准备送给你的小礼物",
    zhihuUrl:
      "https://www.zhihu.com/search?type=content&q=%E4%BA%8C%E5%8D%81%E5%B2%81%E8%BF%B7%E8%8C%AB%E6%85%A2%E5%8D%8A%E6%8B%8D",
  },
];

export const QUESTION_POOL: ZhihuQuestion[] = [
  {
    id: "q-pre-nervous",
    title: "第一次上台演讲紧张到忘词搞砸了，是怎样的体验？后来怎么走出来的？",
    bubblePrompt: "最近有没有哪件堵在心里的小事，想按住我的黑鼻子跟我说说？",
    topic: "知乎推荐问题 · 1.4 万人关注",
    followers: 14820,
    views: "892 万浏览",
    matchScore: 98,
    matchReason: "推荐问题浏览入口（按住鼻子录下真实经历即可滚出专属问题雪球）",
    zhidaInsight: "按住刘看山的黑鼻子录一段话并保存，就能看它蹲下滚出你的专属问题雪球。",
    zhihuSearchUrl:
      "https://www.zhihu.com/search?type=content&q=%E4%B8%8A%E5%8F%B0%E6%BC%94%E8%AE%B2%E7%B4%A7%E5%BC%A0%E5%BF%98%E8%AF%8D%E6%98%AF%E6%80%8E%E6%A0%B7%E7%9A%84%E4%BD%93%E9%AA%8C",
    keywords: ["pre", "演讲", "汇报", "上台", "紧张", "忘词", "搞砸", "答辩", "社死", "发抖", "手卡"],
  },
  {
    id: "q-intern-choice",
    title: "大学生找第一份实习时，应该优先看重个人兴趣还是薪资待遇？",
    bubblePrompt: "找第一份实习的时候，你会更看重喜欢的方向还是现实补贴？",
    topic: "知乎推荐问题 · 3.2 万人关注",
    followers: 32100,
    views: "2,150 万浏览",
    matchScore: 95,
    matchReason: "推荐问题浏览",
    zhidaInsight: "真实列出权衡的具体条件，更容易收到过来人的走心建议。",
    zhihuSearchUrl:
      "https://www.zhihu.com/search?type=content&q=%E5%A4%A7%E5%AD%A6%E7%94%9F%E7%AC%AC%E4%B8%80%E4%BB%BD%E5%AE%9E%E4%B9%A0+%E5%85%B4%E8%B6%A3%E8%BF%98%E6%98%AF%E8%96%AA%E8%B5%84",
    keywords: ["实习", "工作", "薪资", "工资", "补贴", "兴趣", "offer", "秋招", "春招", "简历"],
  },
  {
    id: "q-english-interview",
    title: "第一次参加全英文或高压专业面试特别紧张，应该如何准备？",
    bubblePrompt: "遇到高压面试紧张到大脑空白时，怎么提前准备才不慌？",
    topic: "知乎推荐问题 · 1.8 万人关注",
    followers: 18400,
    views: "1,060 万浏览",
    matchScore: 92,
    matchReason: "推荐问题浏览",
    zhidaInsight: "准备两三个能随时展开的真实案例最管用。",
    zhihuSearchUrl:
      "https://www.zhihu.com/search?type=content&q=%E7%AC%AC%E4%B8%80%E6%AC%A1%E5%85%A8%E8%8B%B1%E6%96%87%E9%9D%A2%E8%AF%95%E5%A6%82%E4%BD%95%E5%87%86%E5%A4%87",
    keywords: ["面试", "英文", "口语", "卡壳", "准备", "提问", "考核"],
  },
  {
    id: "q-late-night-solitude",
    title: "有哪些只有长期独处或熬夜的人才会懂的「深夜瞬间」？",
    bubblePrompt: "熬到深夜还舍不得睡的时候，你在想些什么呢？",
    topic: "知乎推荐问题 · 2.6 万人关注",
    followers: 26390,
    views: "1,840 万浏览",
    matchScore: 93,
    matchReason: "推荐问题浏览",
    zhidaInsight: "把深夜的真实疑问记下来，常会遇到同频的知友。",
    zhihuSearchUrl:
      "https://www.zhihu.com/search?type=content&q=%E7%8B%AC%E5%A4%84%E6%88%96%E7%86%AC%E5%A4%9C%E7%9A%84%E6%B7%B1%E5%A4%9C%E7%9E%AC%E9%97%B4",
    keywords: ["熬夜", "凌晨", "睡不着", "失眠", "孤独", "独居", "一个人", "累", "内耗", "焦虑"],
  },
];

/**
 * 新会话默认初始状态（严格遵循交付文档 v1.0 第九节第 1 条：
 * 从零银鳕鱼库存、无已保存录音、无内容雪球、默认宠物名「刘看山」、当日触摸经验 0 点开始）
 */
export function createInitialStore(): KnowShanStore {
  const todayBj = getBeijingDateString();
  return {
    schemaVersion: 11,
    persona: {
      nickname: "蟹味",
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
      speakingStyle: "从不催你讲大道理，只会蹲在地毯上陪你把心事团成小雪球",
    },
    pet: {
      name: DEMO_CONFIG.DEFAULT_PET_NAME,
      mood: "calm",
      energy: 86,
      hasDarkCircles: false,
      exp: 120,
      level: 2,
      touchXpDate: todayBj,
      dailyTouchXp: 0,
      codfishCount: DEMO_CONFIG.INITIAL_CODFISH_COUNT, // 严格初始为 0
      snowballProgress: 0, // 无已保存有效录音时无内容雪球
      unlockedItems: ["thick_glasses", "zhihu_scarf", "camp_beanie"],
      equippedItems: [],
      lastSyncAt: "刚刚 · 小窝待机中",
      statusMessage: "摸摸头、捏捏脸，或者按住黑鼻子跟我说说话吧",
    },
    whispers: [],
    questions: QUESTION_POOL,
    activeQuestionId: "q-pre-nervous",
    dialogues: {},
    chatSessions: [
      {
        id: "sess-welcome",
        title: "树洞日常陪伴",
        createdAt: "今天",
        updatedAt: "刚刚",
        source: "web",
        allowForCreation: true,
        messages: [
          {
            id: "sm-welcome-1",
            sessionId: "sess-welcome",
            role: "kanshan",
            content:
              "欢迎回到冰屋树洞！平时打字聊天我会一直陪着你；如果想把亲口说的一件事团成「问题雪球」发出去换银鳕鱼，记得按住我的黑鼻子（或下方按住说话）录一段语音并保存哦。",
            inputType: "text",
            source: "web",
            createdAt: "刚刚",
          },
        ],
      },
    ],
    activeSessionId: "sess-welcome",
    dollVoiceRecords: [],
    snowballs: [],
    activeSnowballId: undefined,
    codfishLedger: [],
    rewardedSnowballIds: [],
    consumedFeedOpIds: [],
    qaFlags: {
      failNextTranscribe: false,
      failNextOrganize: false,
      failNextPublish: false,
    },
    savedDrafts: [],
    hoardedItems: ALL_HOARD_TREASURES.slice(0, 3),
    publishedAnswers: [],
  };
}
