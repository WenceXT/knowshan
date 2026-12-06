"use client";

import {
  DEMO_CONFIG,
  getBeijingDateString,
  validatePetName,
  withPetName,
} from "@/lib/demo-config";
import {
  ACCESSORIES,
  ALL_HOARD_TREASURES,
  INITIAL_MEMORY_POOL,
  QUESTION_POOL,
  createInitialStore,
} from "@/lib/seed";
import {
  analyzeWhisperText,
  autoTitleFromText,
  computePersonaMirror,
  generateBurrowChatReply,
  organizeMemoryIdeaWithZhihuAsync,
} from "@/lib/ai-engine";
import {
  createSeedDiaries,
  generateDiaryFromTodayMaterials,
  migrateWhispersToHandwrittenNotes,
  rewriteParagraphForNotMine,
  trackDiaryEvent,
} from "@/lib/diary-engine";
import {
  clearStoredZhihuKey,
  fetchRealZhihuHoardTreasures,
  fetchZhihuHotList,
  getZhihuQuestionTargetUrl,
  searchRealZhihuQuestions,
  setStoredZhihuKey,
} from "@/lib/zhihu-api";
import {
  AccessoryItem,
  ChatMessage,
  ChatSession,
  CornerSnowball,
  DollVoiceRecord,
  KnowShanStore,
  TouchZone,
} from "@/types/knowshan";

const STORAGE_KEY = "knowshan_store_v12";
const SYNC_CHANNEL_NAME = "knowshan_v12_sync";
const IS_STATIC = process.env.NEXT_PUBLIC_STATIC_MODE === "true";

function broadcastStoreUpdate(store: KnowShanStore) {
  if (typeof window === "undefined") return;
  try {
    if ("BroadcastChannel" in window) {
      const bc = new BroadcastChannel(SYNC_CHANNEL_NAME);
      bc.postMessage({ type: "STORE_UPDATED", store });
      bc.close();
    }
  } catch {
    // ignore
  }
}

export function subscribeCrossTabStore(onUpdate: (next: KnowShanStore) => void): () => void {
  if (typeof window === "undefined") return () => {};

  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY && e.newValue) {
      try {
        onUpdate(normalizeStore(JSON.parse(e.newValue) as KnowShanStore));
      } catch {
        // ignore
      }
    }
  };
  window.addEventListener("storage", onStorage);

  let bc: BroadcastChannel | null = null;
  try {
    if ("BroadcastChannel" in window) {
      bc = new BroadcastChannel(SYNC_CHANNEL_NAME);
      bc.onmessage = (ev) => {
        if (ev.data?.type === "STORE_UPDATED" && ev.data?.store) {
          onUpdate(normalizeStore(ev.data.store as KnowShanStore));
        }
      };
    }
  } catch {
    // ignore
  }

  return () => {
    window.removeEventListener("storage", onStorage);
    bc?.close();
  };
}

export function normalizeStore(s: KnowShanStore): KnowShanStore {
  const fallback = createInitialStore();
  const todayBj = getBeijingDateString();

  if (!s.persona) s.persona = fallback.persona;
  if (!s.pet) s.pet = fallback.pet;
  if (typeof s.pet.name !== "string" || !s.pet.name.trim()) {
    s.pet.name = DEMO_CONFIG.DEFAULT_PET_NAME;
  }
  if (typeof s.pet.exp !== "number" || Number.isNaN(s.pet.exp)) {
    s.pet.exp = fallback.pet.exp;
  }
  s.pet.level = Math.floor(s.pet.exp / 120) + 1;

  if (typeof s.pet.codfishCount !== "number" || Number.isNaN(s.pet.codfishCount)) {
    s.pet.codfishCount = 2;
  }
  if (s.pet.touchXpDate !== todayBj) {
    s.pet.touchXpDate = todayBj;
    s.pet.dailyTouchXp = 0;
  }

  if (!Array.isArray(s.chatSessions) || s.chatSessions.length === 0) {
    s.chatSessions = fallback.chatSessions;
    s.activeSessionId = fallback.activeSessionId;
  }
  if (!s.activeSessionId && s.chatSessions[0]) {
    s.activeSessionId = s.chatSessions[0].id;
  }
  if (!Array.isArray(s.dollVoiceRecords)) s.dollVoiceRecords = fallback.dollVoiceRecords;
  if (!Array.isArray(s.memoryPool) || s.memoryPool.length === 0) {
    s.memoryPool = INITIAL_MEMORY_POOL;
  }
  if (!Array.isArray(s.cornerSnowballs)) {
    s.cornerSnowballs = [];
  } else if (s.cornerSnowballs.length > DEMO_CONFIG.MAX_CORNER_SNOWBALLS) {
    s.cornerSnowballs = s.cornerSnowballs.slice(0, DEMO_CONFIG.MAX_CORNER_SNOWBALLS);
  }
  if (!Array.isArray(s.publishedMemoryIds)) s.publishedMemoryIds = [];
  if (!Array.isArray(s.publishedAnswers)) s.publishedAnswers = [];
  if (!Array.isArray(s.hoardedItems) || s.hoardedItems.length === 0) {
    s.hoardedItems = fallback.hoardedItems;
  }
  if (!Array.isArray(s.questions) || s.questions.length === 0) {
    s.questions = fallback.questions;
  } else {
    // 自动将旧缓存中的 4 道内置问题升级为已核验的真实知乎问题 URL（保留用户已有的其他状态）
    const seedMap = new Map(QUESTION_POOL.map((q) => [q.id, q]));
    s.questions = s.questions.map((q) => seedMap.get(q.id) || q);
  }

  // 初始化或迁移「日记」模块数据（旧 whispers 原样迁入「我的手记」，绝不混入代写日记）
  if (!Array.isArray(s.deletedDiaryDates)) s.deletedDiaryDates = [];
  if (!Array.isArray(s.diaryDislikedHints)) s.diaryDislikedHints = [];
  if (typeof s.diaryReminderEnabled !== "boolean") s.diaryReminderEnabled = true;
  if (!Array.isArray(s.diaries)) {
    s.diaries = createSeedDiaries().filter(
      (d) => !s.deletedDiaryDates!.includes(d.date)
    );
  }
  if (!Array.isArray(s.handwrittenNotes)) {
    s.handwrittenNotes = migrateWhispersToHandwrittenNotes(s.whispers || []);
  }

  s.schemaVersion = 13;
  return s;
}

function loadLocalStoreSync(): KnowShanStore {
  if (typeof window === "undefined") return createInitialStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return normalizeStore(JSON.parse(raw) as KnowShanStore);
  } catch {
    // ignore
  }
  const fresh = createInitialStore();
  saveLocalStoreSync(fresh);
  return fresh;
}

function saveLocalStoreSync(store: KnowShanStore): KnowShanStore {
  const normalized = normalizeStore(store);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      broadcastStoreUpdate(normalized);
    } catch {
      // ignore
    }
  }
  if (!IS_STATIC) {
    fetch("/api/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync_store", store: normalized }),
    }).catch(() => {});
  }
  return normalized;
}

function nowHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export async function apiGetState(): Promise<{
  store: KnowShanStore;
  accessories: AccessoryItem[];
}> {
  return { store: loadLocalStoreSync(), accessories: ACCESSORIES };
}

export function apiResetSession(): KnowShanStore {
  const fresh = createInitialStore();
  return saveLocalStoreSync(fresh);
}

/**
 * 按时间节奏在左下角“长”出一颗雪球（最多堆 3 颗，超过就等用户处理）
 * - 从用户旧想法池（语音记录或冒泡对话）随机捞取一条当前未堆在左下角的内容
 * - 之前点过「不用了」的想法仍在池中，后续仍可被重新随机捞出
 */
export function apiSpawnCornerSnowball(): {
  store: KnowShanStore;
  spawned: CornerSnowball | null;
} {
  const store = loadLocalStoreSync();
  if (store.cornerSnowballs.length >= DEMO_CONFIG.MAX_CORNER_SNOWBALLS) {
    return { store, spawned: null };
  }

  const activeMemIds = new Set(store.cornerSnowballs.map((b) => b.memoryId));
  const publishedSet = new Set(store.publishedMemoryIds);

  // 优先从「未发过帖且当前不在左下角」的旧想法中随机挑一条
  let candidates = store.memoryPool.filter(
    (m) => !activeMemIds.has(m.id) && !publishedSet.has(m.id)
  );
  // 若旧想法都分享过了，允许从所有当前不在左下角的历史想法中随机回捞
  if (candidates.length === 0) {
    candidates = store.memoryPool.filter((m) => !activeMemIds.has(m.id));
  }
  if (candidates.length === 0) {
    return { store, spawned: null };
  }

  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  const newBall: CornerSnowball = {
    id: `csb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    memoryId: picked.id,
    spawnedAt: nowHHMM(),
    isUnread: true,
    anonymous: true, // 默认匿名
    desensitized: true,
  };

  store.cornerSnowballs = [...store.cornerSnowballs, newBall];
  return { store: saveLocalStoreSync(store), spawned: newBall };
}

/**
 * 点开左下角雪球时标记已读（去掉新出现红点/微光）
 */
export function apiMarkCornerSnowballRead(snowballId: string): KnowShanStore {
  const store = loadLocalStoreSync();
  const target = store.cornerSnowballs.find((b) => b.id === snowballId);
  if (target) {
    target.isUnread = false;
  }
  return saveLocalStoreSync(store);
}

/**
 * 选择「先放着」：保存可能的草稿微调，雪球继续留在左下角
 */
export function apiKeepSnowballForLater(
  snowballId: string,
  patch?: {
    editedDraft?: string;
    anonymous?: boolean;
    desensitized?: boolean;
  }
): KnowShanStore {
  const store = loadLocalStoreSync();
  const target = store.cornerSnowballs.find((b) => b.id === snowballId);
  if (target) {
    target.isUnread = false;
    if (patch?.editedDraft !== undefined) target.editedDraft = patch.editedDraft;
    if (patch?.anonymous !== undefined) target.anonymous = patch.anonymous;
    if (patch?.desensitized !== undefined) target.desensitized = patch.desensitized;
  }
  return saveLocalStoreSync(store);
}

/**
 * 选择「不用了」：左下角这颗雪球化开消失，但该条想法保留在 memoryPool 中，以后还可能被重新随机捞到！
 */
export function apiDismissCornerSnowball(snowballId: string): KnowShanStore {
  const store = loadLocalStoreSync();
  store.cornerSnowballs = store.cornerSnowballs.filter((b) => b.id !== snowballId);
  return saveLocalStoreSync(store);
}

/**
 * 选择「去发帖」并完成二次确认发布：
 * - 获得经验值（+120 XP）与小银鳕鱼
 * - 该颗雪球从左下角消失
 * - 宠物进入开心状态
 */
export function apiPublishCornerSnowball(
  snowballId: string,
  payload: {
    content: string;
    isAnonymous: boolean;
    desensitized: boolean;
  }
): {
  store: KnowShanStore;
  expGained: number;
  targetZhihuUrl: string;
} {
  const store = loadLocalStoreSync();
  const ball = store.cornerSnowballs.find((b) => b.id === snowballId);
  if (!ball) {
    return {
      store,
      expGained: 0,
      targetZhihuUrl: "https://www.zhihu.com",
    };
  }

  const memory =
    store.memoryPool.find((m) => m.id === ball.memoryId) || store.memoryPool[0];
  const matchedQ =
    store.questions.find((q) => q.id === memory?.matchedQuestionId) || store.questions[0];
  const targetZhihuUrl = getZhihuQuestionTargetUrl(matchedQ);

  const timeStr = nowHHMM();
  store.cornerSnowballs = store.cornerSnowballs.filter((b) => b.id !== snowballId);
  if (memory && !store.publishedMemoryIds.includes(memory.id)) {
    store.publishedMemoryIds = [...store.publishedMemoryIds, memory.id];
  }

  store.publishedAnswers = [
    {
      id: `ans-${Date.now()}`,
      memoryId: memory?.id,
      questionId: matchedQ.id,
      questionTitle: matchedQ.title,
      zhihuUrl: targetZhihuUrl,
      content: payload.content.trim(),
      isAnonymous: payload.isAnonymous,
      desensitized: payload.desensitized,
      redactedTerms: memory?.redactedTerms || [],
      createdAt: `今天 ${timeStr}`,
      upvotes: 12,
      warmComments: [
        {
          author: "阿泽在赶论文",
          avatar: "",
          text: "刷到这篇真的太有共鸣了！谢谢这么真诚又接地气的分享，看完心里踏实了好多！",
          time: "刚刚",
        },
        {
          author: "知乎小透明",
          avatar: "",
          text: "已赞同+收藏！真实走过来的小经验永远比大道理最打动人。",
          time: "1 分钟前",
        },
      ],
    },
    ...store.publishedAnswers,
  ];

  const expGained = DEMO_CONFIG.PUBLISH_EXP_REWARD;
  store.persona.zhihuStats.publishedCount = store.publishedAnswers.length;
  store.pet.exp += expGained;
  store.pet.level = Math.floor(store.pet.exp / 120) + 1;
  store.pet.codfishCount = (store.pet.codfishCount || 0) + DEMO_CONFIG.CODFISH_REWARD_PER_SNOWBALL;
  store.pet.mood = "happy";
  store.pet.lastSyncAt = `${timeStr} · 分享成功，经验 +${expGained}`;

  return { store: saveLocalStoreSync(store), expGained, targetZhihuUrl };
}

/**
 * 验证并连接知乎开放平台（developer.zhihu.com），同步实时知乎热榜真题
 */
export async function apiConnectZhihuOpenPlatform(rawSecret: string): Promise<{
  ok: boolean;
  message: string;
  store: KnowShanStore;
}> {
  const clean = rawSecret.trim().replace(/^Bearer\s+/i, "");
  const res = await fetchZhihuHotList(clean, 10);
  const store = loadLocalStoreSync();

  if (!res.ok) {
    return { ok: false, message: res.message, store };
  }

  if (clean) {
    setStoredZhihuKey(clean);
  }

  if (res.questions.length > 0) {
    const existingIds = new Set(res.questions.map((q) => q.id));
    store.questions = [
      ...res.questions,
      ...store.questions.filter((q) => !existingIds.has(q.id)),
    ].slice(0, 24);
    store.activeQuestionId = res.questions[0].id;
  }
  store.persona.oauthConnected = true;

  return {
    ok: true,
    message: res.message,
    store: saveLocalStoreSync(store),
  };
}

export function apiDisconnectZhihuOpenPlatform(): KnowShanStore {
  clearStoredZhihuKey();
  const store = loadLocalStoreSync();
  return saveLocalStoreSync(store);
}

/**
 * 在雪球面板中点击「搜知乎真题 ↻」：用该条旧想法实时检索知乎全站真实问题并更新匹配链接
 */
export async function apiRematchSnowballWithRealZhihu(snowballId: string): Promise<{
  ok: boolean;
  message: string;
  store: KnowShanStore;
}> {
  const store = loadLocalStoreSync();
  const ball = store.cornerSnowballs.find((b) => b.id === snowballId);
  const memory = store.memoryPool.find((m) => m.id === ball?.memoryId);
  if (!memory) {
    return { ok: false, message: "未找到该条想法记录", store };
  }

  const query = memory.organizedTitle || memory.originalText.slice(0, 28);
  const found = await searchRealZhihuQuestions(query);
  if (found.length === 0) {
    return {
      ok: false,
      message: "暂未搜到更多匹配真题（可先在设置里填入知乎开放平台 Key）",
      store,
    };
  }

  // 若有多条结果，优先挑与当前不同的一道知乎真题方便切换
  const picked =
    found.find((q) => q.id !== memory.matchedQuestionId) || found[0];

  if (!store.questions.some((q) => q.id === picked.id)) {
    store.questions = [picked, ...store.questions];
  }
  memory.matchedQuestionId = picked.id;

  return {
    ok: true,
    message: "已为你匹配到知乎站内真实问题",
    store: saveLocalStoreSync(store),
  };
}

/**
 * 角色部位触摸与喂食
 */
export async function apiTouchZone(zone: TouchZone): Promise<{
  store: KnowShanStore;
  gainedXp: number;
  dailyTouchXp: number;
  isCapped: boolean;
}> {
  const store = loadLocalStoreSync();
  const todayBj = getBeijingDateString();
  if (store.pet.touchXpDate !== todayBj) {
    store.pet.touchXpDate = todayBj;
    store.pet.dailyTouchXp = 0;
  }

  if (zone === "nose") {
    return {
      store,
      gainedXp: 0,
      dailyTouchXp: store.pet.dailyTouchXp,
      isCapped: store.pet.dailyTouchXp >= DEMO_CONFIG.DAILY_TOUCH_XP_CAP,
    };
  }

  const remaining = Math.max(0, DEMO_CONFIG.DAILY_TOUCH_XP_CAP - store.pet.dailyTouchXp);
  const gainedXp = Math.min(DEMO_CONFIG.TOUCH_XP_PER_TAP, remaining);

  store.pet.dailyTouchXp += gainedXp;
  store.pet.exp += gainedXp;
  store.pet.level = Math.floor(store.pet.exp / 120) + 1;
  store.pet.mood = zone === "cheek" ? "sly" : "happy";

  return {
    store: saveLocalStoreSync(store),
    gainedXp,
    dailyTouchXp: store.pet.dailyTouchXp,
    isCapped: store.pet.dailyTouchXp >= DEMO_CONFIG.DAILY_TOUCH_XP_CAP,
  };
}

export function apiFeedCodfish(): {
  ok: boolean;
  message: string;
  store: KnowShanStore;
} {
  const store = loadLocalStoreSync();
  if ((store.pet.codfishCount || 0) <= 0) {
    return {
      ok: false,
      message: "小银鳕鱼吃光啦，点开左下角雪球分享想法就能再拿奖励哦",
      store,
    };
  }
  store.pet.codfishCount = Math.max(0, store.pet.codfishCount - 1);
  store.pet.mood = "happy";
  store.pet.exp += 12;
  store.pet.level = Math.floor(store.pet.exp / 120) + 1;
  return {
    ok: true,
    message: withPetName(
      `喂了一小块银鳕鱼，${store.pet.name}开心地摇了摇尾巴`,
      store.pet.name
    ),
    store: saveLocalStoreSync(store),
  };
}

export function apiUpdatePetName(rawName: string): {
  ok: boolean;
  error?: string;
  store?: KnowShanStore;
} {
  const check = validatePetName(rawName);
  if (!check.valid) return { ok: false, error: check.error };
  const store = loadLocalStoreSync();
  store.pet.name = check.trimmed;
  return { ok: true, store: saveLocalStoreSync(store) };
}

export async function apiPostState(payload: Record<string, unknown>): Promise<{
  store?: KnowShanStore;
  accessories?: AccessoryItem[];
  error?: string;
}> {
  if (payload.action === "reset_storyline") {
    return { store: apiResetSession(), accessories: ACCESSORIES };
  }
  const store = loadLocalStoreSync();

  if (payload.action === "toggle_accessory") {
    const itemId = payload.itemId as string;
    const item = ACCESSORIES.find((a) => a.id === itemId);
    if (!item) return { error: "未找到该配饰" };
    if (!store.pet.unlockedItems.includes(itemId)) {
      if (store.pet.exp < item.costExp) {
        return { error: "经验还差一点，分享一颗雪球就能解锁啦" };
      }
      store.pet.unlockedItems.push(itemId);
    }
    if (store.pet.equippedItems.includes(itemId)) {
      store.pet.equippedItems = store.pet.equippedItems.filter((id) => id !== itemId);
    } else {
      store.pet.equippedItems.push(itemId);
    }
    return { store: saveLocalStoreSync(store), accessories: ACCESSORIES };
  }

  if (payload.action === "update_persona") {
    if (typeof payload.mbti === "string") store.persona.mbti = payload.mbti;
    const mirror = computePersonaMirror(store.persona.mbti, store.persona.zhihuInterests);
    store.persona.mirrorTrait = mirror.mirrorTrait;
    store.persona.speakingStyle = mirror.speakingStyle;
    return { store: saveLocalStoreSync(store), accessories: ACCESSORIES };
  }

  if (payload.action === "refresh_hoard") {
    const liveTreasures = await fetchRealZhihuHoardTreasures(
      store.persona.zhihuInterests
    );
    if (liveTreasures && liveTreasures.length >= 3) {
      store.hoardedItems = liveTreasures;
    } else {
      const firstId = store.hoardedItems[0]?.id;
      const curIdx = ALL_HOARD_TREASURES.findIndex((t) => t.id === firstId);
      const nextStart = curIdx < 0 ? 0 : (curIdx + 3) % ALL_HOARD_TREASURES.length;
      store.hoardedItems = ALL_HOARD_TREASURES.slice(nextStart, nextStart + 3);
    }
    store.pet.mood = "happy";
    store.pet.exp += 8;
    store.pet.level = Math.floor(store.pet.exp / 120) + 1;
    return { store: saveLocalStoreSync(store), accessories: ACCESSORIES };
  }

  return { store: saveLocalStoreSync(store), accessories: ACCESSORIES };
}

/**
 * 保存新语音记录或树洞聊天时，自动沉淀进旧想法记忆池（后续左下角定时生长雪球即可随机捞到）
 */
export async function apiSaveVoiceToMemoryPool(params: {
  transcript: string;
  durationSec: number;
  audioUrl?: string;
  entrySource: "nose" | "burrow";
  sessionId?: string;
}): Promise<KnowShanStore> {
  const store = loadLocalStoreSync();
  const timeStr = nowHHMM();
  const stamp = `${Date.now()}`;
  const voiceId = `vr-${stamp}`;
  const text = params.transcript.trim();

  const record: DollVoiceRecord = {
    id: voiceId,
    transcript: text,
    durationSec: Math.max(1, Math.round(params.durationSec)),
    audioUrl: params.audioUrl,
    entrySource: params.entrySource,
    sourceLabel: `今天 ${timeStr} 玩偶鼻头悄悄话`,
    createdAt: `今天 ${timeStr}`,
    allowForCreation: true,
  };

  let targetSess =
    store.chatSessions.find((s) => s.id === (params.sessionId || store.activeSessionId)) ||
    store.chatSessions[0];

  if (!targetSess) {
    targetSess = {
      id: `sess-${stamp}`,
      title: autoTitleFromText(text, store.pet.name),
      createdAt: `今天 ${timeStr}`,
      updatedAt: timeStr,
      source: "doll",
      allowForCreation: true,
      linkedVoiceId: voiceId,
      messages: [],
    };
    store.chatSessions = [targetSess];
  }

  const userMsg: ChatMessage = {
    id: `m-u-${stamp}`,
    sessionId: targetSess.id,
    role: "user",
    content: text,
    inputType: "voice",
    source: "doll",
    audioUrl: params.audioUrl,
    durationSec: record.durationSec,
    voiceRecordId: voiceId,
    createdAt: timeStr,
  };
  const replyMsg: ChatMessage = {
    id: `m-k-${stamp}`,
    sessionId: targetSess.id,
    role: "kanshan",
    content: withPetName(
      "嗯嗯，我都听见并替你悄悄记下来啦！你忙你的就好，说不定过会儿左下角就会长出一颗整理好的小雪球哦～",
      store.pet.name
    ),
    inputType: "text",
    source: "web",
    createdAt: timeStr,
  };

  targetSess.messages = [...targetSess.messages, userMsg, replyMsg];
  targetSess.updatedAt = timeStr;
  targetSess.linkedVoiceId = voiceId;
  record.linkedSessionId = targetSess.id;

  store.dollVoiceRecords = [record, ...store.dollVoiceRecords];
  store.activeSessionId = targetSess.id;

  const { idea: newIdea, liveMatchedQuestion } =
    await organizeMemoryIdeaWithZhihuAsync({
      rawText: text,
      sourceType: "voice",
      sourceLabel: `来自语音记录 · 今天 ${timeStr} 玩偶悄悄话`,
      createdAt: `今天 ${timeStr}`,
      linkedSessionId: targetSess.id,
      linkedVoiceId: voiceId,
    });
  if (
    liveMatchedQuestion &&
    !store.questions.some((q) => q.id === liveMatchedQuestion.id)
  ) {
    store.questions = [liveMatchedQuestion, ...store.questions];
  }
  store.memoryPool = [newIdea, ...store.memoryPool];

  const whisper = await analyzeWhisperText(text, "hardware_nose", store.persona, store.pet.name);
  store.whispers = [whisper, ...store.whispers.slice(0, 14)];

  // §5 自动更新今日「另一个我」第一人称代写日记（若用户已手动删除今日日记则留空不重写）
  const todayBj = getBeijingDateString();
  if (!(store.deletedDiaryDates || []).includes(todayBj)) {
    const generated = await generateDiaryFromTodayMaterials({
      dateYmd: todayBj,
      userTextsToday: [text],
      dislikedHints: store.diaryDislikedHints,
    });
    if (generated) {
      store.diaries = [
        generated,
        ...(store.diaries || []).filter((d) => d.date !== todayBj),
      ].sort((a, b) => b.date.localeCompare(a.date));
    }
  }

  return saveLocalStoreSync(store);
}

export function apiSelectChatSession(sessionId: string): KnowShanStore {
  const store = loadLocalStoreSync();
  if (store.chatSessions.some((s) => s.id === sessionId)) {
    store.activeSessionId = sessionId;
  }
  return saveLocalStoreSync(store);
}

export function apiCreateNewChatSession(initialTitle?: string): KnowShanStore {
  const store = loadLocalStoreSync();
  const timeStr = nowHHMM();
  const newSession: ChatSession = {
    id: `sess-${Date.now()}`,
    title: initialTitle || "新的冒泡对话",
    createdAt: `今天 ${timeStr}`,
    updatedAt: timeStr,
    source: "web",
    allowForCreation: true,
    messages: [
      {
        id: `m-welcome-${Date.now()}`,
        role: "kanshan",
        content: withPetName(
          "新翻开一页树洞啦～平时随便跟我冒泡吐槽就行，不用管怎么整理，以后有值得留下的想法我会悄悄帮你团成左下角的小雪球。",
          store.pet.name
        ),
        inputType: "text",
        source: "web",
        createdAt: timeStr,
      },
    ],
  };
  store.chatSessions = [newSession, ...store.chatSessions];
  store.activeSessionId = newSession.id;
  return saveLocalStoreSync(store);
}

export function apiDeleteChatSession(sessionId: string): KnowShanStore {
  const store = loadLocalStoreSync();
  store.chatSessions = store.chatSessions.filter((s) => s.id !== sessionId);
  if (store.chatSessions.length === 0) {
    return apiCreateNewChatSession("新的冒泡对话");
  }
  if (store.activeSessionId === sessionId) {
    store.activeSessionId = store.chatSessions[0].id;
  }
  return saveLocalStoreSync(store);
}

export async function apiSendBurrowMessage(params: {
  sessionId?: string;
  content: string;
}): Promise<{ store: KnowShanStore }> {
  const store = loadLocalStoreSync();
  const timeStr = nowHHMM();
  let session =
    store.chatSessions.find((s) => s.id === (params.sessionId || store.activeSessionId)) ||
    store.chatSessions[0];

  if (!session) {
    session = {
      id: `sess-${Date.now()}`,
      title: autoTitleFromText(params.content, store.pet.name),
      createdAt: `今天 ${timeStr}`,
      updatedAt: timeStr,
      source: "web",
      allowForCreation: true,
      messages: [],
    };
    store.chatSessions = [session];
  }

  const text = params.content.trim();
  const userMsg: ChatMessage = {
    id: `u-${Date.now()}`,
    sessionId: session.id,
    role: "user",
    content: text,
    inputType: "text",
    source: "web",
    createdAt: timeStr,
  };

  session.messages = [...session.messages, userMsg];
  session.updatedAt = timeStr;
  if (session.title === "新的冒泡对话") {
    session.title = autoTitleFromText(text, store.pet.name);
  }

  const replyText = await generateBurrowChatReply(
    session.messages,
    text,
    store.persona,
    store.pet.name
  );

  const botMsg: ChatMessage = {
    id: `k-${Date.now() + 1}`,
    sessionId: session.id,
    role: "kanshan",
    content: replyText,
    inputType: "text",
    source: "web",
    createdAt: timeStr,
  };

  session.messages = [...session.messages, botMsg];
  store.activeSessionId = session.id;
  store.chatSessions = [
    session,
    ...store.chatSessions.filter((s) => s.id !== session!.id),
  ];

  // 若对话有实质内容（>= 8 字），静默沉淀进记忆池（已连知乎 API 时自动匹配真题 + 直答整理）
  if (text.length >= 8) {
    const { idea, liveMatchedQuestion } = await organizeMemoryIdeaWithZhihuAsync({
      rawText: text,
      sourceType: "dialogue",
      sourceLabel: `来自冒泡对话 · 今天 ${timeStr}《${session.title}》`,
      createdAt: `今天 ${timeStr}`,
      linkedSessionId: session.id,
    });
    if (
      liveMatchedQuestion &&
      !store.questions.some((q) => q.id === liveMatchedQuestion.id)
    ) {
      store.questions = [liveMatchedQuestion, ...store.questions];
    }
    store.memoryPool = [idea, ...store.memoryPool];
  }

  // §5 根据今日对话更新「另一个我」第一人称代写日记（当日被删过则留空不自动重写）
  const todayBj = getBeijingDateString();
  if (!(store.deletedDiaryDates || []).includes(todayBj) && text.length >= 2) {
    const todayUserTexts = session.messages
      .filter((m) => m.role === "user")
      .slice(-4)
      .map((m) => m.content);
    const generated = await generateDiaryFromTodayMaterials({
      dateYmd: todayBj,
      userTextsToday: todayUserTexts,
      dislikedHints: store.diaryDislikedHints,
    });
    if (generated) {
      store.diaries = [
        generated,
        ...(store.diaries || []).filter((d) => d.date !== todayBj),
      ].sort((a, b) => b.date.localeCompare(a.date));
    }
  }

  return { store: saveLocalStoreSync(store) };
}

// =========================================================================
// 「日记」模块交互 API（严格私密，不接入雪球池、无对外发布按钮）
// =========================================================================

export function apiMarkDiaryRead(dateYmd: string): KnowShanStore {
  const store = loadLocalStoreSync();
  const target = (store.diaries || []).find((d) => d.date === dateYmd);
  if (target) {
    const firstOpen = Boolean(target.isUnread);
    target.isUnread = false;
    trackDiaryEvent("diary_detail_open", {
      date: dateYmd,
      firstOpen,
      charCount: target.paragraphs.join("").length,
    });
  }
  return saveLocalStoreSync(store);
}

export function apiToggleDiaryFavorite(dateYmd: string): {
  store: KnowShanStore;
  isFavorited: boolean;
} {
  const store = loadLocalStoreSync();
  let nextFav = false;
  store.diaries = (store.diaries || []).map((d) => {
    if (d.date !== dateYmd) return d;
    nextFav = !d.isFavorited;
    return { ...d, isFavorited: nextFav };
  });
  trackDiaryEvent("diary_favorite", { date: dateYmd, favorited: nextFav });
  return { store: saveLocalStoreSync(store), isFavorited: nextFav };
}

export async function apiNotMineRewriteDiary(
  dateYmd: string,
  paragraphIdx: number
): Promise<{
  ok: boolean;
  store: KnowShanStore;
}> {
  const store = loadLocalStoreSync();
  const target = (store.diaries || []).find((d) => d.date === dateYmd);
  if (!target) return { ok: false, store };

  const { updatedParagraphs, dislikedSample } = await rewriteParagraphForNotMine(
    target,
    paragraphIdx
  );

  store.diaries = (store.diaries || []).map((d) =>
    d.date === dateYmd
      ? {
          ...d,
          paragraphs: updatedParagraphs,
          notMineCount: (d.notMineCount || 0) + 1,
        }
      : d
  );

  if (dislikedSample) {
    store.diaryDislikedHints = [
      ...(store.diaryDislikedHints || []).slice(-9),
      dislikedSample.slice(0, 36),
    ];
  }

  trackDiaryEvent("diary_not_mine", {
    date: dateYmd,
    paragraphIdx,
    rewritten: true,
  });

  return { ok: true, store: saveLocalStoreSync(store) };
}

export function apiSupplementDiary(
  dateYmd: string,
  rawSupplement: string
): KnowShanStore {
  const clean = rawSupplement.trim();
  const store = loadLocalStoreSync();
  if (!clean) return store;

  store.diaries = (store.diaries || []).map((d) =>
    d.date === dateYmd
      ? {
          ...d,
          supplements: [...(d.supplements || []), clean],
        }
      : d
  );

  // §7 写入长期记忆供后续日记参考，但不塞入雪球候选池（§9.1 边界）
  const shortTag = clean.slice(0, 12);
  if (shortTag && !store.persona.zhihuInterests.includes(shortTag)) {
    store.persona.zhihuInterests = [
      ...store.persona.zhihuInterests.slice(0, 7),
      shortTag,
    ];
  }

  trackDiaryEvent("diary_supplement", {
    date: dateYmd,
    charCount: clean.length,
    savedToMemory: true,
  });

  return saveLocalStoreSync(store);
}

export function apiDeleteDiary(dateYmd: string): KnowShanStore {
  const store = loadLocalStoreSync();
  store.diaries = (store.diaries || []).filter((d) => d.date !== dateYmd);
  if (!(store.deletedDiaryDates || []).includes(dateYmd)) {
    store.deletedDiaryDates = [...(store.deletedDiaryDates || []), dateYmd];
  }
  trackDiaryEvent("diary_delete", { date: dateYmd });
  return saveLocalStoreSync(store);
}

export function apiToggleDiaryReminder(enabled: boolean): KnowShanStore {
  const store = loadLocalStoreSync();
  store.diaryReminderEnabled = enabled;
  return saveLocalStoreSync(store);
}

export function apiContinueFromDollVoice(voiceId: string): {
  store: KnowShanStore;
  sessionId: string;
} {
  const store = loadLocalStoreSync();
  const voice = store.dollVoiceRecords.find((v) => v.id === voiceId);
  if (voice?.linkedSessionId) {
    const existing = store.chatSessions.find((s) => s.id === voice.linkedSessionId);
    if (existing) {
      store.activeSessionId = existing.id;
      return { store: saveLocalStoreSync(store), sessionId: existing.id };
    }
  }
  return { store, sessionId: store.activeSessionId };
}

export function apiDeleteDollVoice(voiceId: string): KnowShanStore {
  const store = loadLocalStoreSync();
  store.dollVoiceRecords = store.dollVoiceRecords.filter((v) => v.id !== voiceId);
  return saveLocalStoreSync(store);
}
