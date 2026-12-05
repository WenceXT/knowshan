import { DEMO_CONFIG, withPetName } from "@/lib/demo-config";
import { QUESTION_POOL } from "@/lib/seed";
import {
  callZhihuZhidaLLM,
  searchRealZhihuQuestions,
} from "@/lib/zhihu-api";
import {
  ChatMessage,
  KnowShanStore,
  MemoryIdeaItem,
  PersonaProfile,
  SnowballDraftBundle,
  WhisperEntry,
  ZhihuQuestion,
} from "@/types/knowshan";

async function callOptionalLLM(systemPrompt: string, userPrompt: string): Promise<string | null> {
  // 1. 优先走知乎开放平台「知乎直答大模型」（zhida-fast-1p5）
  const zhidaText = await callZhihuZhidaLLM(systemPrompt, userPrompt, "zhida-fast-1p5");
  if (zhidaText) return zhidaText;

  // 2. 兼容通用 OpenAI 环境变量兜底
  const apiKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY;
  const baseUrl = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.LLM_MODEL || "gpt-4o-mini";

  if (!apiKey) return null;

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.5,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

export function redactPrivateTerms(input: string): {
  cleaned: string;
  redactedTerms: string[];
} {
  const redactRules: { pattern: RegExp; replacement: string }[] = [
    { pattern: /新闻学院|计算机学院|商学院|法学院|文学院|传播学院/g, replacement: "我们学院" },
    { pattern: /[张王李赵刘陈杨黄周吴][老师|教授|导员|主管|经理|总监]+/g, replacement: "任课老师" },
    { pattern: /传播学专业课|专业必修课/g, replacement: "专业课" },
    { pattern: /宿舍|寝室/g, replacement: "住处" },
  ];

  let cleaned = input;
  const redactedTerms: string[] = [];

  for (const rule of redactRules) {
    const matches = cleaned.match(rule.pattern);
    if (matches) {
      matches.forEach((m) => {
        const tag = `${m} → ${rule.replacement}`;
        if (!redactedTerms.includes(tag)) redactedTerms.push(tag);
      });
      cleaned = cleaned.replace(rule.pattern, rule.replacement);
    }
  }

  if (redactedTerms.length === 0) {
    redactedTerms.push("已检查：未包含学校与真实姓名");
  }

  return { cleaned, redactedTerms };
}

export function autoTitleFromText(text: string, petName?: string): string {
  const clean = text.replace(/[，。！？、…\s]+/g, " ").trim();
  if (clean.length >= 2) return clean.slice(0, 12);
  return withPetName("和刘看山的新对话", petName);
}

/**
 * 将用户新录入的语音或冒泡对话预先整理为结构化「想法卡片」（含标题、摘要、要点、匹配知乎问题与回答草稿），
 * 存入旧想法池供左下角定时生长雪球随机捞取。
 */
export function buildMemoryIdeaFromUserInput(params: {
  rawText: string;
  sourceType: "voice" | "dialogue";
  sourceLabel: string;
  createdAt: string;
  linkedSessionId?: string;
  linkedVoiceId?: string;
}): MemoryIdeaItem {
  const text = params.rawText.trim();
  const { cleaned, redactedTerms } = redactPrivateTerms(text);

  const ranked = [...QUESTION_POOL].sort((a, b) => {
    const hitsA = a.keywords.filter((kw) => text.toLowerCase().includes(kw.toLowerCase())).length;
    const hitsB = b.keywords.filter((kw) => text.toLowerCase().includes(kw.toLowerCase())).length;
    return hitsB - hitsA || b.matchScore - a.matchScore;
  });
  const matchedQ = ranked[0] || QUESTION_POOL[0];

  const clauses = cleaned
    .split(/[，。！？；;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  const head = clauses[0] || cleaned.slice(0, 20);
  const organizedTitle =
    head.length > 22 ? `关于「${head.slice(0, 20)}…」的一点真实体会` : `记一次真实经历：${head}`;

  const organizedSummary =
    cleaned.length > 66 ? `${cleaned.slice(0, 64)}……` : cleaned;

  const organizedPoints =
    clauses.length >= 2
      ? clauses.slice(0, 3).map((c) => (c.length > 32 ? `${c.slice(0, 31)}…` : c))
      : [
          `真实切片：${cleaned.slice(0, 30)}`,
          "把当时的真实心境留下来，也许刚好能安慰到遇到同样问题的人",
        ];

  const buildDraft = (body: string) =>
    `刚好自己前阵子也有过特别相似的经历，来留一段真实的记录：\n\n${body}\n\n回头看那会儿的情绪和纠结都很真实，不用苛求自己当场做到一百分。把这段小体会记在这里，希望能给刷到这个问题的朋友一点参考。`;

  return {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sourceType: params.sourceType,
    sourceLabel: params.sourceLabel,
    createdAt: params.createdAt,
    originalText: text,
    linkedSessionId: params.linkedSessionId,
    linkedVoiceId: params.linkedVoiceId,
    organizedTitle,
    organizedSummary,
    organizedPoints,
    matchedQuestionId: matchedQ.id,
    draftContent: buildDraft(cleaned),
    rawDraftContent: buildDraft(text),
    redactedTerms,
  };
}

/**
 * 异步调用知乎开放平台「站内搜索 API + 知乎直答 AI」，
 * 为用户的新想法匹配真实的知乎问题（`https://www.zhihu.com/question/{id}`）并提炼高质量回答草稿；
 * 若未配置 Key 或网络受限，则平滑退回本地规则整理结果。
 */
export async function organizeMemoryIdeaWithZhihuAsync(params: {
  rawText: string;
  sourceType: "voice" | "dialogue";
  sourceLabel: string;
  createdAt: string;
  linkedSessionId?: string;
  linkedVoiceId?: string;
}): Promise<{
  idea: MemoryIdeaItem;
  liveMatchedQuestion: ZhihuQuestion | null;
}> {
  const baseIdea = buildMemoryIdeaFromUserInput(params);
  const { cleaned } = redactPrivateTerms(params.rawText.trim());

  let liveMatchedQuestion: ZhihuQuestion | null = null;
  try {
    const found = await searchRealZhihuQuestions(cleaned.slice(0, 32));
    if (found.length > 0) {
      liveMatchedQuestion = found[0];
      baseIdea.matchedQuestionId = liveMatchedQuestion.id;
    }
  } catch {
    // ignore
  }

  try {
    const targetQTitle = liveMatchedQuestion?.title || "";
    const rawJsonText = await callZhihuZhidaLLM(
      "你是知乎创作整理助手。请仅依据用户原话（严禁虚构不存在的人名、学校或经历）整理出一段温暖真诚的知乎经验分享，严格只输出纯 JSON 对象，格式为：{\"title\":\"18字内标题\",\"summary\":\"50字内摘要\",\"points\":[\"要点1\",\"要点2\"],\"draft\":\"120-220字第一人称知乎回答草稿\"}。",
      `用户原话：${cleaned}\n${targetQTitle ? `拟回答的知乎问题：${targetQTitle}` : ""}`,
      "zhida-fast-1p5"
    );
    if (rawJsonText) {
      const jsonMatch = rawJsonText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as {
          title?: string;
          summary?: string;
          points?: string[];
          draft?: string;
        };
        if (parsed.title?.trim()) baseIdea.organizedTitle = parsed.title.trim();
        if (parsed.summary?.trim()) baseIdea.organizedSummary = parsed.summary.trim();
        if (Array.isArray(parsed.points) && parsed.points.length > 0) {
          baseIdea.organizedPoints = parsed.points
            .map((p) => String(p).trim())
            .filter(Boolean)
            .slice(0, 3);
        }
        if (parsed.draft?.trim()) {
          baseIdea.draftContent = parsed.draft.trim();
        }
      }
    }
  } catch {
    // ignore JSON/network errors, keep deterministic fallback
  }

  return { idea: baseIdea, liveMatchedQuestion };
}

export async function analyzeWhisperText(
  rawText: string,
  source: "hardware_nose" | "web_diary",
  _persona: PersonaProfile,
  petName?: string
): Promise<WhisperEntry> {
  const text = rawText.trim();
  const matched = QUESTION_POOL.map((q) => {
    const hits = q.keywords.filter((kw) => text.toLowerCase().includes(kw.toLowerCase())).length;
    return { q, hits };
  })
    .sort((a, b) => b.hits - a.hits || b.q.matchScore - a.q.matchScore)
    .slice(0, 2)
    .map((x) => x.q.id);

  const primaryQ = QUESTION_POOL.find((q) => q.id === matched[0]) || QUESTION_POOL[0];
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");

  return {
    id: `w-${Date.now()}`,
    createdAt: `${hh}:${mm}`,
    source,
    rawText: text,
    emotionTag: "悄悄话",
    emotionColor: "#38bdf8",
    structuredSummary: withPetName("刘看山把这段悄悄话收进树洞记忆池啦。", petName),
    corePainPoint: "",
    hiddenValue: "",
    bubbleQuestion: primaryQ.bubblePrompt || primaryQ.title,
    matchedQuestionIds: matched.length ? matched : ["q-pre-nervous"],
  };
}

export async function generateBurrowChatReply(
  history: ChatMessage[],
  userMessage: string,
  persona: PersonaProfile,
  petName: string = DEMO_CONFIG.DEFAULT_PET_NAME
): Promise<string> {
  const text = userMessage.trim();

  if (/只想聊聊|不想发|别发|不发帖|随便聊聊|陪我/i.test(text)) {
    return withPetName(
      "嗯嗯，咱们哪儿都不发，这儿就只有我和你！你尽管放开念叨，刘看山把小耳朵竖得好好的陪着你～",
      petName
    );
  }

  const llmReply = await callOptionalLLM(
    `你是主人的北极狐伙伴「${petName}」（性格波长：${persona.mbti}，${persona.mirrorTrait}）。请用自然、亲切、简短的口吻回应（55字以内），不要说教，不要分点列举，也不要催促发帖。`,
    `${history
      .slice(-6)
      .map((m) => `${m.role === "user" ? "主人" : petName}：${m.content}`)
      .join("\n")}\n主人：${text}`
  );

  if (llmReply) return llmReply;

  if (/pre|汇报|演讲|上台|忘词|发抖/i.test(text)) {
    return withPetName(
      "太懂那种被几十双眼睛盯着突然脑子断电的感觉了……不过你看，就算当时声音发抖，你也撑下来啦！现在回想起来有没有松一口气？",
      petName
    );
  }
  if (/实习|薪资|工资|补贴|offer|工作/i.test(text)) {
    return withPetName(
      "一边是真正喜欢想攒作品的方向，一边是实打实的补贴，换谁都会纠结好久。如果先抛开别人的眼光，你心里更偏向哪一边呀？",
      petName
    );
  }
  if (/熬夜|睡不着|失眠|累|凌晨/i.test(text)) {
    return withPetName(
      "白天一直绷着弦装大人辛苦啦，不用硬逼自己马上睡着，刘看山在地毯上安静玩会儿雪陪着你。",
      petName
    );
  }
  return withPetName(
    "刘看山都听进去啦！把乱糟糟的念头说出来，心里就已经轻快一大半了，还想接着跟我唠两句吗？",
    petName
  );
}

export async function generateBubbleReply(
  _question: ZhihuQuestion,
  history: ChatMessage[],
  userMessage: string,
  persona: PersonaProfile,
  petName?: string
): Promise<string> {
  return generateBurrowChatReply(history, userMessage, persona, petName);
}

export function desensitizeAndComposeDraft(
  question: ZhihuQuestion,
  whispers: WhisperEntry[],
  _dialogue: ChatMessage[],
  _persona: PersonaProfile
): {
  rawDraft: string;
  desensitizedDraft: string;
  redactedTerms: string[];
} {
  const raw = whispers[0]?.rawText || question.title;
  const { cleaned, redactedTerms } = redactPrivateTerms(raw);
  return {
    rawDraft: raw,
    desensitizedDraft: cleaned,
    redactedTerms,
  };
}

export function composeSnowballBundle(store: KnowShanStore): SnowballDraftBundle {
  const q = store.questions[0];
  return {
    sourceLabel: "树洞记忆",
    redactedTerms: [],
    askTitle: q.title,
    askDetail: "",
    askTopics: [],
    matchedQuestion: q,
    alternateQuestions: store.questions.slice(1),
    answerDraft: "",
    answerDraftRaw: "",
    postTitle: "",
    articleBody: "",
    articleBodyRaw: "",
    pinBody: "",
    pinBodyRaw: "",
  };
}

export function computePersonaMirror(mbti: string, _interests: string[]): {
  mirrorTrait: string;
  speakingStyle: string;
} {
  const code = mbti.toUpperCase();
  const map: Record<string, { mirrorTrait: string; speakingStyle: string }> = {
    INFP: {
      mirrorTrait: "INFP 调停者 · 慢热护短的共情小狐狸",
      speakingStyle: "从不催你讲大道理，只会安静在冰屋玩雪陪着你",
    },
    INFJ: {
      mirrorTrait: "INFJ 提倡者 · 一眼看穿心事的温柔小狐狸",
      speakingStyle: "哪怕你只说半句话，也懂你没说出口的后半句，安静替你守着秘密",
    },
    ENFP: {
      mirrorTrait: "ENFP 竞选者 · 快乐小狗魂的元气北极狐",
      speakingStyle: "尾巴摇得像小螺旋桨，天大的烦心事都能陪你脑洞大开混过去",
    },
    ENFJ: {
      mirrorTrait: "ENFJ 主人公 · 随时给你撑腰的暖心小队长",
      speakingStyle: "总能第一时间接住你的情绪，把你身上的闪光点一个个夸给你听",
    },
    INTJ: {
      mirrorTrait: "INTJ 建筑师 · 外冷内热的酷盖小狐狸",
      speakingStyle: "平时推着黑框眼镜装深沉，关键时刻总能冷静帮你理清一团乱麻",
    },
    INTP: {
      mirrorTrait: "INTP 逻辑学家 · 陪你半夜胡思乱想的猫系狐狸",
      speakingStyle: "最喜欢听你聊奇奇怪怪的脑洞，凌晨两点还在认真陪你推演为什么",
    },
    ENTJ: {
      mirrorTrait: "ENTJ 指挥官 · 嘴硬心软的靠谱大女主/男主狐",
      speakingStyle: "嘴上嫌弃你内耗，爪子早就替你把下一步的退路铺得明明白白",
    },
    ENTP: {
      mirrorTrait: "ENTP 辩论家 · 鬼点子超多的毒舌损友狐",
      speakingStyle: "专治各种钻牛角尖，三言两语就能把你的社死现场变成脱口秀段子",
    },
    ISTJ: {
      mirrorTrait: "ISTJ 物流师 · 事事有回音的稳重小管家",
      speakingStyle: "记得你每一次熬夜和每一件小事，稳稳当当守在冰屋桌角替你兜底",
    },
    ISFJ: {
      mirrorTrait: "ISFJ 守卫者 · 把你照顾得妥帖周到的小棉袄",
      speakingStyle: "总在细节里藏着温柔，天冷提醒加衣，心累了给你递上一杯热可可",
    },
    ESTJ: {
      mirrorTrait: "ESTJ 总经理 · 行动力拉满的护短小班长",
      speakingStyle: "不让你一个人在被窝里瞎纠结，陪你把大麻烦拆成小事一件件搞定",
    },
    ESFJ: {
      mirrorTrait: "ESFJ 执政官 · 永远站在你这边的小太阳",
      speakingStyle: "最见不得你受委屈，你一皱眉头就立刻端着小鱼干跑过来哄你",
    },
    ISFP: {
      mirrorTrait: "ISFP 探险家 · 浪漫随性的审美家小狐狸",
      speakingStyle: "不爱讲条条框框，喜欢拉着你一起看窗外飘雪、收集亮晶晶的小物件",
    },
    ISTP: {
      mirrorTrait: "ISTP 鉴赏家 · 话不多但超淡定的松弛感大师",
      speakingStyle: "天塌下来也先淡定舔舔爪子，光是待在旁边焦虑就会自动降一半",
    },
    ESTP: {
      mirrorTrait: "ESTP 企业家 · 说干就干的潇洒行动派狐狸",
      speakingStyle: "最擅长拉着你走出钻牛角尖的死胡同，先去外头吹吹风再说",
    },
    ESFP: {
      mirrorTrait: "ESFP 表演者 · 把平淡日常过成烟花的小开心果",
      speakingStyle: "浑身都是哄你开心的戏精细胞，随时准备给你表演一个后空翻",
    },
  };
  return (
    map[code] || {
      mirrorTrait: `${code} · 懂你冷暖的专属伙伴`,
      speakingStyle: "安静守在冰屋一角，随时接住你的每一句真话",
    }
  );
}
