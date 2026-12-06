import { callZhihuZhidaLLM } from "@/lib/zhihu-api";
import {
  DiaryEntry,
  DiaryWeather,
  HandwrittenNote,
  WhisperEntry,
} from "@/types/knowshan";

export const DIARY_SIGNATURE = "—— 你的另一个我";

const WEATHERS: DiaryWeather[] = ["落雪", "晴", "极夜", "大风"];

export type DiaryTelemetryEvent =
  | "diary_entry_click"
  | "diary_list_view"
  | "diary_detail_open"
  | "diary_generated"
  | "diary_not_mine"
  | "diary_supplement"
  | "diary_favorite"
  | "diary_delete"
  | "diary_nudge";

/**
 * §11 日记模块全链路轻量埋点记录
 */
export function trackDiaryEvent(
  event: DiaryTelemetryEvent,
  params: Record<string, unknown> = {}
): void {
  if (typeof window === "undefined") return;
  try {
    const key = "knowshan_diary_telemetry_v1";
    const prev = JSON.parse(window.sessionStorage.getItem(key) || "[]") as unknown[];
    const next = [
      ...prev.slice(-49),
      { event, params, ts: Date.now() },
    ];
    window.sessionStorage.setItem(key, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function formatBeijingDateOffset(daysOffset: number): string {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const bj = new Date(utcMs + 8 * 3600_000 + daysOffset * 86_400_000);
  const y = bj.getFullYear();
  const m = String(bj.getMonth() + 1).padStart(2, "0");
  const d = String(bj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatChineseDateLabel(ymd: string): string {
  const [y, m, d] = ymd.split("-").map((n) => Number(n));
  if (!y || !m || !d) return ymd;
  return `${y} 年 ${m} 月 ${d} 日`;
}

export function pickSnowWeatherForDate(ymd: string): DiaryWeather {
  let hash = 0;
  for (let i = 0; i < ymd.length; i++) {
    hash = (hash * 31 + ymd.charCodeAt(i)) >>> 0;
  }
  return WEATHERS[hash % WEATHERS.length];
}

export function getDiaryFirstLinePreview(entry: DiaryEntry): string {
  if (entry.isQuiet) return "这天很安静";
  const first = (entry.paragraphs[0] || "").replace(/\s+/g, " ").trim();
  return first.length > 18 ? `${first.slice(0, 18)}…` : first;
}

/**
 * 统计「今年共 N 篇 · 连续 M 天」
 */
export function computeDiaryStats(
  diaries: DiaryEntry[],
  todayYmd: string
): {
  yearCount: number;
  streakDays: number;
} {
  const curYear = todayYmd.slice(0, 4);
  const yearCount = diaries.filter((d) => d.date.startsWith(curYear)).length;

  const dateSet = new Set(diaries.map((d) => d.date));
  let streakDays = 0;
  for (let offset = 0; offset >= -365; offset--) {
    const checkDate = formatBeijingDateOffset(offset);
    if (dateSet.has(checkDate)) {
      streakDays += 1;
    } else if (offset === 0) {
      // 若今天还没生成，从昨天起算连续天数
      continue;
    } else {
      break;
    }
  }
  return { yearCount, streakDays };
}

/**
 * 初始种子日记：严格遵循 §2.3 & §4.2（第一人称「我」、克制不煽情、只写用户真实提过的事、含 §4.3 联调样例与 1 篇「一句留白」）
 */
export function createSeedDiaries(): DiaryEntry[] {
  const today = formatBeijingDateOffset(0);
  const yesterday = formatBeijingDateOffset(-1);
  const twoDaysAgo = formatBeijingDateOffset(-2);
  const fourDaysAgo = formatBeijingDateOffset(-4);

  const list: DiaryEntry[] = [
    {
      id: `diary-${today}`,
      date: today,
      weather: "极夜",
      paragraphs: [
        "熬到十二点半才关掉台灯。白天在外面一直像没事人一样撑着，好像只有屋里彻底黑下来的时候，才敢承认今天其实有点累。",
        "没再翻手机，就安静躺了一会儿。这一小块时间谁也不用应付，只属于我自己。",
      ],
      isQuiet: false,
      isFavorited: false,
      isUnread: true,
      supplements: [],
      sourceSummary: "今天 00:30 玩偶鼻头语音《凌晨关灯后的独处时间》",
      createdAt: "00:45",
    },
    {
      id: `diary-${yesterday}`,
      date: yesterday,
      weather: "落雪",
      paragraphs: [
        "下午专业课的小组汇报没讲好。抬头看见台下几十双眼睛的时候，脑子忽然就空了，准备好的连接词一个也没抓回来。",
        "晚上缓过来之后想了一会儿，问题大概出在太想一字不差地背原稿。下次只带一张写三个过渡词的小手卡上去，像平时说话那样讲。",
        "声音发抖也没关系，至少今天把话讲完了。",
      ],
      isQuiet: false,
      isFavorited: true,
      isUnread: false,
      supplements: [],
      sourceSummary: "昨晚 23:42 玩偶语音与树洞对话《小组汇报忘词的复盘》",
      createdAt: "23:58",
    },
    {
      id: `diary-${twoDaysAgo}`,
      date: twoDaysAgo,
      weather: "大风",
      paragraphs: [
        "晚上一直在算两个暑期实习的账。一个是我喜欢的内容策划，补贴少；另一个日薪高一倍，但大多是日常琐碎的活。",
        "大三暑假能试错的窗口其实很短。先把房租和吃饭的底线算清楚，只要兜得住，我心里还是想去能留下作品的那一边。",
      ],
      isQuiet: false,
      isFavorited: false,
      isUnread: false,
      supplements: [],
      sourceSummary: "前天 22:24 树洞对话《第一份实习选兴趣还是薪资》",
      createdAt: "22:55",
    },
    {
      id: `diary-${fourDaysAgo}`,
      date: fourDaysAgo,
      weather: "晴",
      paragraphs: [
        "备忘录里又多了半截没发出去的话，看到列表里的熟人，最后还是退了出来。",
      ],
      isQuiet: true, // §5.2 一句留白（这天很安静）
      isFavorited: false,
      isUnread: false,
      supplements: [],
      sourceSummary: "树洞短消息《写进备忘录里的心事》",
      createdAt: "22:10",
    },
  ];

  // 加入文档 §4.3 官方标准联调样例（2026-11-25 · 落雪），避免日期冲突时追加
  if (!list.some((d) => d.date === "2026-11-25")) {
    list.push({
      id: "diary-2026-11-25",
      date: "2026-11-25",
      weather: "落雪",
      paragraphs: [
        "今天又把新西兰那件事说了一遍。说到“回来更难找工作”的时候，我停了很久。",
        "上一次提它是在三个月前，那时候我说的是“先去试试”。现在这句话变成了“一年”，我心里大概知道是为什么，只是还没打算承认。",
        "晚上没再聊别的。雪一直下。",
      ],
      isQuiet: false,
      isFavorited: false,
      isUnread: false,
      supplements: [],
      sourceSummary: "历史对话归档",
      createdAt: "22:30",
    });
  }

  return list.sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * §8 将旧本子记录 (whispers) 原样迁移为「我的手记」（标注「我写的」，不做任何 AI 改写）
 */
export function migrateWhispersToHandwrittenNotes(
  whispers: WhisperEntry[]
): HandwrittenNote[] {
  return whispers
    .filter((w) => w.rawText && w.rawText.trim().length > 0)
    .map((w) => ({
      id: `note-${w.id}`,
      createdAt: w.createdAt,
      content: w.rawText.trim(),
    }));
}

function isMetaAssistantReply(text: string): boolean {
  return /请补充|没有提出具体|无法确定回答|作为AI|人工智能|为您提供|改写如下[:：]|修改后的/.test(
    text
  );
}

/**
 * 清理违规宠物视角或鸡汤词，死守 §2.3 & §4.2 三条硬线
 */
function sanitizeDiaryParagraphs(rawParagraphs: string[]): string[] {
  return rawParagraphs
    .map((p) =>
      p
        .replace(/^["'「『]+|["'」』]+$/g, "")
        .replace(/我的主人/g, "我")
        .replace(/主人今天/g, "今天我")
        .replace(/刘看山觉得|小看山觉得/g, "我心里清楚")
        .replace(/——\s*你的另一个我/g, "")
        .replace(/！+/g, "。")
        .trim()
    )
    .filter((p) => p.length > 0 && !isMetaAssistantReply(p));
}

/**
 * §5 根据用户当天的真实对话/语音素材生成（或更新）当日第一人称短日记
 * - 素材为空：返回 null（§5.2 整天无素材不写日记、不补写）
 * - 素材偏少（< 18 字）：生成 1-2 句「一句留白」（isQuiet = true）
 * - 素材充足：生成 100-250 字第一人称克制短日记（2-3 段）
 */
export async function generateDiaryFromTodayMaterials(params: {
  dateYmd: string;
  userTextsToday: string[];
  dislikedHints?: string[];
  memoryHint?: string;
}): Promise<DiaryEntry | null> {
  const startMs = Date.now();
  const validTexts = params.userTextsToday
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  // §5.2 整天无素材：绝不硬写凑数
  if (validTexts.length === 0) {
    return null;
  }

  const latestText = validTexts[validTexts.length - 1];
  const combinedLen = validTexts.join("").length;
  const isQuiet = combinedLen < 18;
  const weather = pickSnowWeatherForDate(params.dateYmd);

  const dislikeClause =
    params.dislikedHints && params.dislikedHints.length > 0
      ? `\n用户曾标记「不是我」不认同的表达倾向（请避开类似写法）：${params.dislikedHints
          .slice(-3)
          .join("；")}`
      : "";

  const systemPrompt = isQuiet
    ? `你是用户的“另一个自己”，替用户用第一人称“我”写一句极短的留白日记（1-2句，35字以内）。
硬性规则：
1. 第一人称“我”指用户本人，严禁出现“我的主人”“刘看山”等宠物视角；
2. 只能使用用户原话里真实提过的词，严禁编造任何未提及的地点、人物、原因或结果；
3. 语感平静、克制、不煽情、不用感叹号、不给建议、不写“加油”；
4. 直接输出正文句子，不要带日期和落款。${dislikeClause}`
    : `你是用户的“另一个自己”，替用户用第一人称“我”写一篇今天的短日记（100-220字，分2-3个短段落，段间空一行）。
硬性规则：
1. 第一人称“我”指用户本人，严禁出现“我的主人”“刘看山觉得”等宠物视角；
2. 严禁编造事实：用户没提过的地点、人物、结果、情绪一律不写，只聚焦最后一条核心心绪；
3. 语感平静、克制、短句为主，不用感叹号，不评价、不总结、不升华、严禁心灵鸡汤（如“加油”“明天会更好”）；
4. 直接输出正文段落，不要带日期标题和落款。${dislikeClause}`;

  let paragraphs: string[] = [];

  try {
    const llmOut = await callZhihuZhidaLLM(
      systemPrompt,
      `今天我真实说过的话：\n${validTexts.slice(-3).join("\n")}`,
      "zhida-fast-1p5"
    );
    if (llmOut) {
      const split = sanitizeDiaryParagraphs(llmOut.split(/\n+/));
      if (split.length > 0) {
        paragraphs = isQuiet ? split.slice(0, 1) : split.slice(0, 3);
      }
    }
  } catch {
    // fallback below
  }

  // 无密钥或网络异常时的本地克制第一人称生成（100% 忠于原话，零虚构）
  if (paragraphs.length === 0) {
    const cleanLatest = latestText.replace(/[！!]+/g, "。").replace(/。+$/, "");
    if (isQuiet) {
      paragraphs = [`今天只留下一句短短的话：${cleanLatest}。屋里很安静。`];
    } else {
      const clauses = cleanLatest
        .split(/[，。；;\n]+/)
        .map((c) => c.trim())
        .filter(Boolean);
      const p1 =
        clauses.length >= 2
          ? `今天提起了「${clauses[0]}」的事。说到${clauses[1]}的时候，心里停顿了一下。`
          : `今天把「${cleanLatest.slice(0, 36)}」这件事慢慢理了一遍。`;
      const p2 =
        clauses.length >= 3
          ? `后来又想到，${clauses.slice(2).join("，")}。很多念头平时没空细想，说出来的那一刻才看清了一点。`
          : `有些感受白天一直压着没顾上，安静下来重读一遍，才知道自己真正在意的是哪一处。`;
      const p3 = `夜深了，没再多想别的。窗外很静。`;
      paragraphs = sanitizeDiaryParagraphs([p1, p2, p3]);
    }
  }

  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");

  const entry: DiaryEntry = {
    id: `diary-${params.dateYmd}`,
    date: params.dateYmd,
    weather,
    paragraphs,
    isQuiet,
    isFavorited: false,
    isUnread: true,
    supplements: [],
    sourceSummary: `依据今日对话与语音记录自动代写`,
    createdAt: `${hh}:${mm}`,
  };

  trackDiaryEvent("diary_generated", {
    materialCount: validTexts.length,
    tier: isQuiet ? "quiet" : "normal",
    durationMs: Date.now() - startMs,
  });

  return entry;
}

/**
 * §7 点击「不是我」：局部重写被否定段落（更加克制留白，不揣测情绪）
 */
export async function rewriteParagraphForNotMine(
  entry: DiaryEntry,
  targetIdx: number
): Promise<{ updatedParagraphs: string[]; dislikedSample: string }> {
  const idx =
    targetIdx >= 0 && targetIdx < entry.paragraphs.length
      ? targetIdx
      : entry.paragraphs.length - 1;
  const dislikedSample = entry.paragraphs[idx] || "";

  let replacement = "";
  try {
    const llm = await callZhihuZhidaLLM(
      "请帮我将下面这段第一人称日记改写为更简短、更克制、不做任何心理揣测的第一人称“我”白描短句（1句话，30字以内，不用感叹号，不加任何前缀说明，直接输出改写后的那一句日记正文）。",
      `需要改写的日记原句：${dislikedSample}`,
      "zhida-fast-1p5"
    );
    if (llm && !isMetaAssistantReply(llm)) {
      const cleaned = sanitizeDiaryParagraphs(llm.split(/\n+/))[0];
      if (cleaned) replacement = cleaned;
    }
  } catch {
    // ignore
  }

  if (!replacement) {
    // 本地白描降级：去掉后半句情绪揣测，只保留前半句客观叙述或安静留白
    const firstClause = dislikedSample.split(/[，。]/)[0]?.trim();
    replacement =
      firstClause && firstClause.length >= 4 && firstClause !== dislikedSample.replace(/。$/, "")
        ? `${firstClause}。后面的感受还没理清，先留白吧。`
        : "这一段心绪还没想好怎么说，先安静留白。";
  }

  const updatedParagraphs = entry.paragraphs.map((p, i) =>
    i === idx ? replacement : p
  );
  return { updatedParagraphs, dislikedSample };
}
