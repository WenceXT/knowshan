import { DEMO_CONFIG, withPetName } from "@/lib/demo-config";
import { QUESTION_POOL } from "@/lib/seed";
import {
  ChatMessage,
  KnowShanStore,
  PersonaProfile,
  SnowballDraftBundle,
  WhisperEntry,
  ZhihuQuestion,
} from "@/types/knowshan";

async function callOptionalLLM(systemPrompt: string, userPrompt: string): Promise<string | null> {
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
        temperature: 0.35,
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

  return { cleaned, redactedTerms };
}

export function autoTitleFromText(text: string, petName?: string): string {
  const clean = text.replace(/[，。！？、…\s]+/g, " ").trim();
  if (clean.length >= 2) {
    return clean.slice(0, 12);
  }
  return withPetName("和刘看山的新对话", petName);
}

/**
 * 严格遵循交付文档第四节 & 第八节：
 * 读取本次已确认保存的语音转写文本，提炼出 1 个可发布的问句标题 + 可选补充说明。
 * 原则：只提炼原话中已有的经历、疑问与观点，绝不补造人名、事实、动机或结果；内容不足时返回 insufficient_material。
 */
export interface ExtractedQuestionResult {
  ok: boolean;
  insufficient?: boolean;
  questionTitle: string;
  questionDetail: string;
  rawQuestionDetail: string;
  redactedTerms: string[];
  aiMode: "https_llm" | "local_faithful";
  errorMessage?: string;
}

function normalizeQuestionMark(q: string): string {
  const trimmed = q.replace(/[。！!.,，；;、\s]+$/g, "").trim();
  if (!trimmed) return "";
  return /[？?]$/.test(trimmed) ? trimmed.replace(/\?$/, "？") : `${trimmed}？`;
}

export async function extractQuestionFromTranscript(
  rawTranscript: string
): Promise<ExtractedQuestionResult> {
  const text = rawTranscript.trim();

  // 去除标点、空白及纯语气词后检查有效信息量
  const meaningful = text.replace(
    /[，。！？、；：“”‘’"'（）()【】…~\s嗯啊呃哦噢哈呀啦呢吧喂哎嘿唔.,!?;:]+/g,
    ""
  );

  if (meaningful.length < DEMO_CONFIG.MIN_MEANINGFUL_CHARS_FOR_QUESTION) {
    return {
      ok: false,
      insufficient: true,
      questionTitle: "",
      questionDetail: "",
      rawQuestionDetail: text,
      redactedTerms: [],
      aiMode: "local_faithful",
      errorMessage: "录音内容还比较简短，暂时提炼不出完整问题，再多说几句具体经历或疑问吧。",
    };
  }

  const { cleaned, redactedTerms } = redactPrivateTerms(text);

  // 1. 若配置了外部 HTTPS 整理服务（适配 GitHub Pages 静态部署，密钥仅存外部服务端）
  if (DEMO_CONFIG.EXTERNAL_ORGANIZE_API_URL) {
    try {
      const resp = await fetch(DEMO_CONFIG.EXTERNAL_ORGANIZE_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: cleaned }),
        signal: AbortSignal.timeout(9000),
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const data = await resp.json();
      if (data?.status === "insufficient_material") {
        return {
          ok: false,
          insufficient: true,
          questionTitle: "",
          questionDetail: "",
          rawQuestionDetail: text,
          redactedTerms,
          aiMode: "https_llm",
          errorMessage: data.message || "素材不足，请再补充几句具体情况。",
        };
      }
      if (data?.questionTitle) {
        return {
          ok: true,
          questionTitle: normalizeQuestionMark(String(data.questionTitle)),
          questionDetail: String(data.questionDetail ?? cleaned).trim(),
          rawQuestionDetail: text,
          redactedTerms,
          aiMode: "https_llm",
        };
      }
    } catch {
      return {
        ok: false,
        questionTitle: "",
        questionDetail: "",
        rawQuestionDetail: text,
        redactedTerms,
        aiMode: "https_llm",
        errorMessage: "连接远程问题整理服务失败，记录已保留，请点击重试。",
      };
    }
  }

  // 2. 若在服务端环境且配置了 LLM_API_KEY，调用真实大模型严格忠实提炼
  const llmJson = await callOptionalLLM(
    `你是知乎问题整理助手。请仅根据用户提供的语音转写原话，提炼出一个可发布的知乎问句标题（questionTitle，以中文问号结尾）和可选补充说明（questionDetail）。
严格约束：
1. 只能使用原话里已经提到的经历、疑问与观点，严禁补造原话未出现的人名、学校、身份、数字、动机或结果！
2. 如果原话内容过少、语义不明，无法构成有效提问，请返回 {"status":"insufficient_material"}。
3. 正常返回严格 JSON：{"status":"ok","questionTitle":"...？","questionDetail":"..."}`,
    cleaned
  );

  if (llmJson) {
    try {
      const match = llmJson.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        if (parsed.status === "insufficient_material") {
          return {
            ok: false,
            insufficient: true,
            questionTitle: "",
            questionDetail: "",
            rawQuestionDetail: text,
            redactedTerms,
            aiMode: "https_llm",
            errorMessage: "这段话里的信息还不够具体，再多说两句背景或想问的点吧。",
          };
        }
        if (parsed.questionTitle) {
          return {
            ok: true,
            questionTitle: normalizeQuestionMark(String(parsed.questionTitle)),
            questionDetail: String(parsed.questionDetail ?? cleaned).trim(),
            rawQuestionDetail: text,
            redactedTerms,
            aiMode: "https_llm",
          };
        }
      }
    } catch {
      // Fall through cleanly to deterministic faithful local extraction
    }
  }

  // 3. 本地原话忠实提炼引擎（100% 源自用户原话分句，零编造事实，不同录音必定生成不同问题）
  const clauses = cleaned
    .split(/[，。！？?!；;\n]+/)
    .map((c) => c.trim())
    .filter((c) => c.length >= 2);

  const rawClauses = text
    .split(/[，。！？?!；;\n]+/)
    .map((c) => c.trim())
    .filter((c) => c.length >= 2);

  const interrogativePattern =
    /怎么|如何|为什么|为何|要不要|该不该|选哪个|选什么|还是|好不好|能不能|是不是|算不算|怎么办|有什么办法|有哪些|吗$|呢$/;

  const qIdx = clauses.findIndex((c) => interrogativePattern.test(c));

  let title = "";
  if (qIdx >= 0) {
    const qClause = clauses[qIdx]
      .replace(/^(不知道|想问一下|想问问大家|想请教一下|我就想问|好奇)\s*/, "")
      .trim();
    const prevContext = qIdx > 0 ? clauses[qIdx - 1] : "";
    const needsPrev =
      prevContext && (qClause.length < 16 || /^(还是|或者|要么|不然|那我|到底)/.test(qClause));
    if (needsPrev) {
      title = normalizeQuestionMark(`${prevContext.slice(0, 22)}，${qClause}`.slice(0, 44));
    } else {
      title = normalizeQuestionMark(qClause.slice(0, 42));
    }
  } else {
    const first = (clauses[0] || cleaned).replace(/^(今天|刚刚|刚才|最近|昨晚|我)\s*/, "").trim();
    const second = clauses[1] || "";
    const core =
      first.length < 11 && second ? `${first}，${second}`.slice(0, 28) : first.slice(0, 28);

    if (/纠结|犹豫|两难|选择/.test(cleaned)) {
      title = normalizeQuestionMark(`遇到「${core}」的选择时，该如何权衡`);
    } else if (/紧张|忘词|搞砸|失误|卡壳|焦虑|失眠|睡不着|压力|难受|委屈|累/.test(cleaned)) {
      title = normalizeQuestionMark(`经历「${core}」的情况时，该如何调整与应对`);
    } else {
      title = normalizeQuestionMark(`遇到「${core}」这样的情况，大家一般怎么看`);
    }
  }

  // 补充说明严格采用用户原话内容整理，绝不添加任何原文不存在的事实或建议
  const buildFaithfulDetail = (srcClauses: string[], fullText: string): string => {
    if (srcClauses.length <= 1 && fullText.length <= 26) {
      return fullText;
    }
    return srcClauses.join("，") + "。";
  };

  return {
    ok: true,
    questionTitle: title,
    questionDetail: buildFaithfulDetail(clauses, cleaned),
    rawQuestionDetail: buildFaithfulDetail(rawClauses, text),
    redactedTerms,
    aiMode: "local_faithful",
  };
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

  const extracted = await extractQuestionFromTranscript(text);
  const bubbleQuestion = extracted.ok
    ? extracted.questionTitle
    : "想再按住我的黑鼻子多说两句刚才那件事吗？";

  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");

  return {
    id: `w-${Date.now()}`,
    createdAt: `${hh}:${mm}`,
    source,
    rawText: text,
    emotionTag: "亲口记录",
    emotionColor: "#38bdf8",
    structuredSummary: withPetName("刘看山已经把这段原话收进树洞里啦。", petName),
    corePainPoint: "只保留你亲口述说的真实细节，不编造未发生事实。",
    hiddenValue: "确认保存语音后，刘看山会在空闲时帮你滚出问题雪球。",
    bubbleQuestion,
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
      "嗯嗯，咱们哪儿都不发，这儿就只有我和你！你尽管放开念叨，刘看山把耳朵竖得好好的陪着你～",
      petName
    );
  }

  const llmReply = await callOptionalLLM(
    `你是主人的北极狐伙伴「${petName}」（性格波长：${persona.mbti}，${persona.mirrorTrait}）。请用自然、温暖、简短的口吻回应（55字以内），不要说教，不要分点列举。`,
    `${history
      .slice(-6)
      .map((m) => `${m.role === "user" ? "主人" : petName}：${m.content}`)
      .join("\n")}\n主人：${text}`
  );

  if (llmReply) return llmReply;

  if (/pre|汇报|演讲|上台|忘词|发抖/i.test(text)) {
    return withPetName(
      `太懂那种被大家盯着突然紧张断片的感觉了……${petName}在这儿陪你喘口气，要是想把这件事整理成问题问问大家，随时按住说话录一段保存就好～`,
      petName
    );
  }
  if (/实习|薪资|工资|补贴|offer|工作/i.test(text)) {
    return withPetName(
      `一边是喜欢的方向，一边是现实补贴，换谁都会纠结。想不想按住说话录下来，让${petName}帮你滚个问题雪球听听过来人怎么选？`,
      petName
    );
  }
  if (/熬夜|睡不着|失眠|累|凌晨/i.test(text)) {
    return withPetName(
      `忙了一整天总算能松口气啦，不用逼自己马上睡着，${petName}蹲在地毯上安静陪你待一会儿。`,
      petName
    );
  }
  return withPetName(
    `${petName}都听进去啦！把念头说出来心里就会轻快不少，还想接着跟我唠两句吗？`,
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

export function composeSnowballBundle(
  store: KnowShanStore,
  preferredSessionId?: string,
  preferredQuestionId?: string
): SnowballDraftBundle {
  const targetSession =
    store.chatSessions.find((s) => s.id === preferredSessionId) ||
    store.chatSessions.find((s) => s.id === store.activeSessionId) ||
    store.chatSessions[0];
  const latestVoice = store.dollVoiceRecords[0];
  const raw = latestVoice?.transcript || "";
  const { cleaned, redactedTerms } = redactPrivateTerms(raw);
  const matchedQuestion =
    store.questions.find((q) => q.id === preferredQuestionId) || store.questions[0];

  return {
    sourceLabel: latestVoice ? latestVoice.sourceLabel : "树洞记录",
    sourceSessionId: targetSession?.id,
    redactedTerms,
    askTitle: matchedQuestion.title,
    askDetail: cleaned,
    askTopics: ["真实提问"],
    matchedQuestion,
    alternateQuestions: store.questions.slice(1),
    answerDraft: cleaned,
    answerDraftRaw: raw,
    postTitle: "树洞记录",
    articleBody: cleaned,
    articleBodyRaw: raw,
    pinBody: cleaned,
    pinBodyRaw: raw,
  };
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
  const raw = whispers[0]?.rawText || "";
  const { cleaned, redactedTerms } = redactPrivateTerms(raw);
  return {
    rawDraft: raw || question.title,
    desensitizedDraft: cleaned || question.title,
    redactedTerms,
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
      speakingStyle: "从不催你讲大道理，只会蹲在地毯上陪你把叹气变成小雪球",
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
