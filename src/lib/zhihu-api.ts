import { HoardedItem, ZhihuQuestion } from "@/types/knowshan";

const ZHIHU_DEV_BASE = "https://developer.zhihu.com";
const ZHIHU_KEY_STORAGE = "knowshan_zhihu_access_secret_v1";
const IS_STATIC = process.env.NEXT_PUBLIC_STATIC_MODE === "true";

let serverKeyDetected = false;

export function markServerZhihuKeyAvailable(available: boolean): void {
  serverKeyDetected = available;
}

export async function checkServerZhihuStatus(): Promise<boolean> {
  if (IS_STATIC) return false;
  try {
    const res = await fetch("/api/zhihu?action=status", {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return false;
    const data = await res.json();
    const configured = Boolean(data?.configured);
    serverKeyDetected = configured;
    return configured;
  } catch {
    return false;
  }
}

export interface ZhihuRawItem {
  title: string;
  url: string;
  summary: string;
  author?: string;
  upvotes?: number;
}

export function getStoredZhihuKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return (window.localStorage.getItem(ZHIHU_KEY_STORAGE) || "").trim();
  } catch {
    return "";
  }
}

export function setStoredZhihuKey(secret: string): void {
  if (typeof window === "undefined") return;
  try {
    const clean = secret.trim().replace(/^Bearer\s+/i, "");
    if (clean) {
      window.localStorage.setItem(ZHIHU_KEY_STORAGE, clean);
    } else {
      window.localStorage.removeItem(ZHIHU_KEY_STORAGE);
    }
  } catch {
    // ignore
  }
}

export function clearStoredZhihuKey(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ZHIHU_KEY_STORAGE);
  } catch {
    // ignore
  }
}

export function hasZhihuKeyConfigured(): boolean {
  return Boolean(getStoredZhihuKey()) || serverKeyDetected;
}

/**
 * 从知乎链接提取标准问题页链接（去掉 `/answer/xxx` 后缀，方便用户直达该问题点击「写回答」）
 */
export function extractCanonicalQuestionUrl(rawUrl?: string): {
  questionId: string | null;
  questionUrl: string | null;
} {
  if (!rawUrl) return { questionId: null, questionUrl: null };
  const match = rawUrl.match(/zhihu\.com\/question\/(\d+)/i);
  if (match && match[1]) {
    return {
      questionId: match[1],
      questionUrl: `https://www.zhihu.com/question/${match[1]}`,
    };
  }
  return { questionId: null, questionUrl: null };
}

/**
 * 获取用于去知乎发帖/查看原题的最佳跳转地址：
 * - 若有真实 `zhihu.com/question/{id}`，直达该知乎问题页（手机浏览器可自动唤起知乎 App 对应问题写回答）
 * - 否则回退到知乎站内精确问题检索页
 */
export function getZhihuQuestionTargetUrl(question: ZhihuQuestion): string {
  if (question.zhihuQuestionUrl) return question.zhihuQuestionUrl;
  const parsed = extractCanonicalQuestionUrl(question.zhihuSearchUrl);
  if (parsed.questionUrl) return parsed.questionUrl;
  if (question.zhihuSearchUrl) return question.zhihuSearchUrl;
  return `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(
    question.title
  )}`;
}

/**
 * 兼容解析 developer.zhihu.com 不同大小写风格的 JSON 返回体
 */
function parseDeveloperItems(json: unknown): {
  ok: boolean;
  code: number;
  message: string;
  items: ZhihuRawItem[];
} {
  if (!json || typeof json !== "object") {
    return { ok: false, code: -1, message: "响应格式异常", items: [] };
  }
  const obj = json as Record<string, unknown>;
  const rawCode = obj.Code ?? obj.code ?? 0;
  const code = typeof rawCode === "number" ? rawCode : Number(rawCode);
  const message = String(obj.Message ?? obj.message ?? "");

  // developer.zhihu.com 成功时 Code === 0（兼容部分封装 code === 200）
  const isOk = code === 0 || code === 200;
  if (!isOk) {
    return {
      ok: false,
      code,
      message:
        code === 20001
          ? "Access Secret 校验未通过，请确认已在 developer.zhihu.com 复制完整密钥"
          : message || `接口返回错误码 ${code}`,
      items: [],
    };
  }

  const dataObj = (obj.Data ?? obj.data ?? {}) as Record<string, unknown>;
  const rawList = (dataObj.Items ??
    dataObj.items ??
    dataObj.list ??
    (Array.isArray(obj.data) ? obj.data : [])) as Record<string, unknown>[];

  if (!Array.isArray(rawList)) {
    return { ok: true, code: 0, message: "success", items: [] };
  }

  const items: ZhihuRawItem[] = rawList
    .map((it) => {
      const title = String(it.Title ?? it.title ?? "").trim();
      const url = String(it.Url ?? it.url ?? "").trim();
      const summary = String(
        it.ContentText ?? it.Summary ?? it.summary ?? it.excerpt ?? it.content ?? ""
      )
        .replace(/<\/?em>/gi, "")
        .trim();
      const author = String(
        it.AuthorName ?? it.Author ?? it.author ?? "知乎答主"
      ).trim();
      const upvotesRaw =
        it.VoteUpCount ?? it.VoteupCount ?? it.voteup_count ?? it.upvotes ?? 0;
      const upvotes = typeof upvotesRaw === "number" ? upvotesRaw : Number(upvotesRaw) || 0;
      return { title, url, summary, author, upvotes };
    })
    .filter((it) => it.title.length > 0);

  return { ok: true, code: 0, message: "success", items };
}

/**
 * 调用知乎开放平台热榜接口 `GET /api/v1/content/hot_list`
 * - 同时用于验证用户粘贴的 Access Secret 是否有效
 */
export async function fetchZhihuHotList(
  overrideSecret?: string,
  limit = 12
): Promise<{
  ok: boolean;
  message: string;
  questions: ZhihuQuestion[];
  rawItems: ZhihuRawItem[];
}> {
  const secret = (overrideSecret ?? getStoredZhihuKey()).trim().replace(/^Bearer\s+/i, "");

  // 若本地/Vercel 服务端模式且前端没填 Key，尝试走服务端代理（可使用服务端环境变量或公开热榜兜底）
  if (!secret && !IS_STATIC) {
    try {
      const res = await fetch(`/api/zhihu?action=hot_list&limit=${limit}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && Array.isArray(data.items)) {
          const norm = parseDeveloperItems({
            Code: 0,
            Data: { Items: data.items },
          }).items;
          const questions = mapRawItemsToQuestions(norm, "知乎实时热榜");
          return {
            ok: true,
            message: data.message || "已同步知乎实时热榜",
            questions,
            rawItems: norm,
          };
        }
      }
    } catch {
      // ignore
    }
  }

  if (!secret) {
    return {
      ok: false,
      message: "请先粘贴知乎开放平台的 Access Secret",
      questions: [],
      rawItems: [],
    };
  }

  try {
    const ts = String(Math.floor(Date.now() / 1000));
    const res = await fetch(
      `${ZHIHU_DEV_BASE}/api/v1/content/hot_list?Limit=${limit}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${secret}`,
          "X-Request-Timestamp": ts,
        },
        signal: AbortSignal.timeout(9000),
      }
    );

    const json = await res.json();
    const parsed = parseDeveloperItems(json);
    if (!parsed.ok) {
      return {
        ok: false,
        message: parsed.message,
        questions: [],
        rawItems: [],
      };
    }

    const questions = mapRawItemsToQuestions(parsed.items, "知乎开放平台 · 实时热榜");
    return {
      ok: true,
      message: `已连接知乎开放平台，同步 ${questions.length} 条真实问题`,
      questions,
      rawItems: parsed.items,
    };
  } catch {
    return {
      ok: false,
      message: "连接知乎开放平台超时或网络受限，请稍后重试",
      questions: [],
      rawItems: [],
    };
  }
}

/**
 * 调用知乎开放平台站内搜索接口 `GET /api/v1/content/zhihu_search?query=...`
 * 用于把用户的语音/树洞想法匹配到真实的知乎问题链接！
 */
export async function searchRealZhihuQuestions(
  query: string,
  overrideSecret?: string
): Promise<ZhihuQuestion[]> {
  const cleanQuery = query.trim().slice(0, 38);
  if (!cleanQuery) return [];

  const secret = (overrideSecret ?? getStoredZhihuKey()).trim().replace(/^Bearer\s+/i, "");

  if (!secret && !IS_STATIC) {
    try {
      const res = await fetch(
        `/api/zhihu?action=search&query=${encodeURIComponent(cleanQuery)}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && Array.isArray(data.items)) {
          const norm = parseDeveloperItems({
            Code: 0,
            Data: { Items: data.items },
          }).items;
          return mapRawItemsToQuestions(norm, "知乎问题发现 · 真题");
        }
      }
    } catch {
      // ignore
    }
  }

  if (!secret) return [];

  try {
    const ts = String(Math.floor(Date.now() / 1000));
    // 1. 优先调官方「问题发现 API」`/api/v1/user/question_recommendations?Query=...&Count=5`（直接返回纯粹的知乎问题链接）
    const recRes = await fetch(
      `${ZHIHU_DEV_BASE}/api/v1/user/question_recommendations?Query=${encodeURIComponent(
        cleanQuery
      )}&Count=5`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${secret}`,
          "X-Request-Timestamp": ts,
        },
        signal: AbortSignal.timeout(8000),
      }
    );
    const recJson = await recRes.json();
    const recParsed = parseDeveloperItems(recJson);
    if (recParsed.ok && recParsed.items.length > 0) {
      return mapRawItemsToQuestions(recParsed.items, "知乎问题发现 · 真题");
    }

    // 2. 兜底调官方「知乎搜索 API」`/api/v1/content/zhihu_search?Query=...&Count=6`（注意 Query / Count 首字母大写）
    const res = await fetch(
      `${ZHIHU_DEV_BASE}/api/v1/content/zhihu_search?Query=${encodeURIComponent(
        cleanQuery
      )}&Count=6`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${secret}`,
          "X-Request-Timestamp": ts,
        },
        signal: AbortSignal.timeout(9000),
      }
    );
    const json = await res.json();
    const parsed = parseDeveloperItems(json);
    if (!parsed.ok || parsed.items.length === 0) return [];
    return mapRawItemsToQuestions(parsed.items, "知乎开放平台 · 真题匹配");
  } catch {
    return [];
  }
}

/**
 * 调用知乎直答大模型 `POST https://developer.zhihu.com/v1/chat/completions`
 * 支持 `zhida-fast-1p5`（快速响应）与 `zhida-thinking-1p5`（深度思考）
 */
export async function callZhihuZhidaLLM(
  systemPrompt: string,
  userPrompt: string,
  model: "zhida-fast-1p5" | "zhida-thinking-1p5" = "zhida-fast-1p5"
): Promise<string | null> {
  const secret = getStoredZhihuKey();

  if (!secret && !IS_STATIC) {
    try {
      const res = await fetch("/api/zhihu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "chat",
          model,
          systemPrompt,
          userPrompt,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && typeof data.content === "string") {
          return data.content.replace(/\*\*/g, "").trim();
        }
      }
    } catch {
      // ignore
    }
  }

  if (!secret) return null;

  try {
    const ts = String(Math.floor(Date.now() / 1000));
    const combinedPrompt = systemPrompt
      ? `${systemPrompt.trim()}\n\n${userPrompt.trim()}`
      : userPrompt.trim();
    const res = await fetch(`${ZHIHU_DEV_BASE}/v1/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "X-Request-Timestamp": ts,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: combinedPrompt }],
        stream: false,
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) return null;
    const json = (await res.json()) as Record<string, unknown>;
    if (typeof json.Code === "number" && json.Code !== 0) return null;

    const choices = json.choices as
      | { message?: { content?: string } }[]
      | undefined;
    const text = choices?.[0]?.message?.content?.replace(/\*\*/g, "").trim();
    return text || null;
  } catch {
    return null;
  }
}

/**
 * 将搜到的真实知乎内容转化为「出门」叼回屋里的发光小物件
 */
export async function fetchRealZhihuHoardTreasures(
  interestKeywords: string[]
): Promise<HoardedItem[] | null> {
  const secret = getStoredZhihuKey();
  const query =
    interestKeywords.length > 0
      ? interestKeywords[Math.floor(Math.random() * interestKeywords.length)]
      : "年轻人 真实经历 治愈";

  let rawItems: ZhihuRawItem[] = [];
  if (secret || !IS_STATIC) {
    const searched = await searchRealZhihuQuestions(query);
    if (searched.length >= 3) {
      rawItems = searched.slice(0, 6).map((q) => ({
        title: q.title,
        url: getZhihuQuestionTargetUrl(q),
        summary: q.zhidaInsight,
        author: "知乎精选讨论",
      }));
    } else {
      const hot = await fetchZhihuHotList(secret, 8);
      if (hot.ok && hot.rawItems.length >= 3) {
        rawItems = hot.rawItems;
      }
    }
  }

  if (rawItems.length < 3) return null;

  const ornamentPool = [
    { itemName: "展平的小手卡", emoji: "card", reason: "看山刚从知乎雪原叼回来的实时讨论" },
    { itemName: "发光小银鳕鱼", emoji: "fish", reason: "顺着你的兴趣波长在知乎翻到的热帖" },
    { itemName: "极光许愿星瓶", emoji: "star_jar", reason: "看山觉得这篇知乎真题你会想翻翻看" },
    { itemName: "冒热气的可可杯", emoji: "cocoa", reason: "刚去知乎热榜雪地转了一圈带回来暖手的" },
    { itemName: "折成纸飞机的备忘录", emoji: "plane", reason: "在知乎站内路过一片树洞捡到的真问题" },
    { itemName: "听海小贝壳", emoji: "shell", reason: "看山在冰海岸边挑出来的知乎同频话题" },
  ];

  const shuffled = [...rawItems].sort(() => Math.random() - 0.5).slice(0, 3);
  return shuffled.map((item, idx) => {
    const meta = ornamentPool[idx % ornamentPool.length];
    const canonical = extractCanonicalQuestionUrl(item.url);
    return {
      id: `h-live-${Date.now()}-${idx}`,
      itemName: meta.itemName,
      emoji: meta.emoji,
      postTitle: item.title,
      author: item.author || "知乎站内真题",
      upvotes: item.upvotes ? `${item.upvotes} 赞同` : "知乎实时内容",
      excerpt:
        item.summary && item.summary.length > 6
          ? item.summary.slice(0, 86) + (item.summary.length > 86 ? "…" : "")
          : "点「翻开原帖看看」即可直接跳转到知乎查看这道真实讨论与高赞回答。",
      reason: meta.reason,
      zhihuUrl:
        item.url ||
        canonical.questionUrl ||
        `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(item.title)}`,
    };
  });
}

function mapRawItemsToQuestions(
  items: ZhihuRawItem[],
  topicBadge: string
): ZhihuQuestion[] {
  const seenTitles = new Set<string>();
  const out: ZhihuQuestion[] = [];

  for (const item of items) {
    const cleanTitle = item.title.replace(/<[^>]+>/g, "").trim();
    if (!cleanTitle || seenTitles.has(cleanTitle)) continue;
    seenTitles.add(cleanTitle);

    const { questionId, questionUrl } = extractCanonicalQuestionUrl(item.url);
    const fallbackUrl =
      item.url ||
      `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(cleanTitle)}`;

    out.push({
      id: questionId ? `zhq-${questionId}` : `zhq-${Date.now()}-${out.length}`,
      title: cleanTitle,
      bubblePrompt:
        cleanTitle.length > 28 ? `${cleanTitle.slice(0, 27)}…` : cleanTitle,
      topic: topicBadge,
      followers: 1200 + out.length * 340,
      views: "知乎实时",
      matchScore: Math.max(88, 98 - out.length * 2),
      matchReason: "通过知乎开放平台实时检索匹配到的站内真题",
      zhidaInsight:
        item.summary && item.summary.length > 4
          ? item.summary.slice(0, 68)
          : "来自知乎站内的真实问题，点确认发布可直接跳去原题写回答。",
      zhihuSearchUrl: questionUrl || fallbackUrl,
      zhihuQuestionUrl: questionUrl || undefined,
      isLiveZhihu: true,
      keywords: cleanTitle
        .split(/[，。！？、\s：:「」《》？?]+/)
        .filter((w) => w.length >= 2)
        .slice(0, 6),
    });
  }

  return out;
}
