"use client";

import {
  DEMO_CONFIG,
  getBeijingDateString,
  validatePetName,
  withPetName,
} from "@/lib/demo-config";
import { ACCESSORIES, ALL_HOARD_TREASURES, createInitialStore } from "@/lib/seed";
import {
  analyzeWhisperText,
  autoTitleFromText,
  computePersonaMirror,
  extractQuestionFromTranscript,
  generateBurrowChatReply,
  redactPrivateTerms,
} from "@/lib/ai-engine";
import {
  AccessoryItem,
  ChatMessage,
  ChatSession,
  CodfishLedgerEntry,
  DollVoiceRecord,
  KnowShanStore,
  PetMood,
  QaSimulationFlags,
  QuestionSnowball,
  TouchZone,
} from "@/types/knowshan";

const STORAGE_KEY = "knowshan_store_v11";
const LEGACY_STORAGE_KEY = "knowshan_store_v10";
const SYNC_CHANNEL_NAME = "knowshan_v11_sync";
const IS_STATIC = process.env.NEXT_PUBLIC_STATIC_MODE === "true";

let inMemoryChain: Promise<unknown> = Promise.resolve();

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

/**
 * 订阅跨标签页状态更新（storage 事件 + BroadcastChannel 双重同步）
 */
export function subscribeCrossTabStore(onUpdate: (next: KnowShanStore) => void): () => void {
  if (typeof window === "undefined") return () => {};

  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY && e.newValue) {
      try {
        const parsed = normalizeStore(JSON.parse(e.newValue) as KnowShanStore);
        onUpdate(parsed);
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

/**
 * 规范化与旧存档无损升级（对应第八节：
 * 旧数据升级时保留已有名称和累计 XP，新增字段按默认值初始化；北京时间自然日跨天自动重置当日触摸 XP）
 */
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
    s.pet.codfishCount = DEMO_CONFIG.INITIAL_CODFISH_COUNT;
  }
  s.pet.codfishCount = Math.max(0, Math.floor(s.pet.codfishCount));

  // 自然日跨北京时间零点重置当日触摸 XP，保留累计 XP
  if (s.pet.touchXpDate !== todayBj) {
    s.pet.touchXpDate = todayBj;
    s.pet.dailyTouchXp = 0;
  } else if (typeof s.pet.dailyTouchXp !== "number" || Number.isNaN(s.pet.dailyTouchXp)) {
    s.pet.dailyTouchXp = 0;
  }

  if (!Array.isArray(s.chatSessions) || s.chatSessions.length === 0) {
    s.chatSessions = fallback.chatSessions;
    s.activeSessionId = fallback.activeSessionId;
  }
  if (!s.activeSessionId && s.chatSessions[0]) {
    s.activeSessionId = s.chatSessions[0].id;
  }
  if (!Array.isArray(s.dollVoiceRecords)) s.dollVoiceRecords = [];
  if (!Array.isArray(s.snowballs)) s.snowballs = [];
  if (!Array.isArray(s.codfishLedger)) s.codfishLedger = [];
  if (!Array.isArray(s.rewardedSnowballIds)) s.rewardedSnowballIds = [];
  if (!Array.isArray(s.consumedFeedOpIds)) s.consumedFeedOpIds = [];
  if (!Array.isArray(s.savedDrafts)) s.savedDrafts = [];
  if (!Array.isArray(s.publishedAnswers)) s.publishedAnswers = [];
  if (!Array.isArray(s.hoardedItems) || s.hoardedItems.length === 0) {
    s.hoardedItems = fallback.hoardedItems;
  }
  if (!Array.isArray(s.questions) || s.questions.length === 0) {
    s.questions = fallback.questions;
  }
  if (!s.qaFlags) {
    s.qaFlags = {
      failNextTranscribe: false,
      failNextOrganize: false,
      failNextPublish: false,
    };
  }
  s.schemaVersion = 11;
  return s;
}

function loadLocalStoreSync(): KnowShanStore {
  if (typeof window === "undefined") return createInitialStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return normalizeStore(JSON.parse(raw) as KnowShanStore);
    }
    // 兼容升级 v10 历史存档：保留已有用户昵称、MBTI、宠物名与累计 XP，其余新状态按 v1.0 零库存初始化
    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<KnowShanStore>;
      const upgraded = createInitialStore();
      if (legacy.persona?.nickname) upgraded.persona.nickname = legacy.persona.nickname;
      if (legacy.persona?.mbti) {
        upgraded.persona.mbti = legacy.persona.mbti;
        const mirror = computePersonaMirror(
          upgraded.persona.mbti,
          upgraded.persona.zhihuInterests
        );
        upgraded.persona.mirrorTrait = mirror.mirrorTrait;
        upgraded.persona.speakingStyle = mirror.speakingStyle;
      }
      if (typeof legacy.pet?.exp === "number") {
        upgraded.pet.exp = legacy.pet.exp;
        upgraded.pet.level = Math.floor(upgraded.pet.exp / 120) + 1;
      }
      if (typeof legacy.pet?.name === "string" && legacy.pet.name.trim()) {
        upgraded.pet.name = legacy.pet.name.trim();
      }
      if (Array.isArray(legacy.pet?.equippedItems)) {
        upgraded.pet.equippedItems = legacy.pet.equippedItems;
      }
      if (Array.isArray(legacy.pet?.unlockedItems)) {
        upgraded.pet.unlockedItems = legacy.pet.unlockedItems;
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(upgraded));
      return upgraded;
    }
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

/**
 * 跨标签页可串行化原子事务（Web Locks API + 内存队列兜底）
 * 确保奖励发放与喂食扣减在多标签页或连点时绝对串行，库存与收支明细同一次原子落盘。
 */
async function runSerializedStoreTx<T>(
  mutator: (latest: KnowShanStore) => Promise<{ store: KnowShanStore; result: T }> | { store: KnowShanStore; result: T }
): Promise<T> {
  const execute = async (): Promise<T> => {
    const current = loadLocalStoreSync();
    const { store: nextStore, result } = await mutator(current);
    saveLocalStoreSync(nextStore);
    return result;
  };

  if (typeof navigator !== "undefined" && "locks" in navigator && navigator.locks?.request) {
    return navigator.locks.request("knowshan_v11_atomic_tx", { mode: "exclusive" }, execute);
  }

  const nextPromise = inMemoryChain.then(execute, execute);
  inMemoryChain = nextPromise.then(
    () => undefined,
    () => undefined
  );
  return nextPromise;
}

function nowHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export async function apiGetState(): Promise<{
  store: KnowShanStore;
  accessories: AccessoryItem[];
}> {
  if (typeof window !== "undefined") {
    const hasLocal = window.localStorage.getItem(STORAGE_KEY);
    if (hasLocal) {
      return { store: loadLocalStoreSync(), accessories: ACCESSORIES };
    }
  }
  if (!IS_STATIC) {
    try {
      const res = await fetch("/api/state");
      if (res.ok) {
        const data = await res.json();
        if (data?.store) {
          const norm = saveLocalStoreSync(data.store);
          return { store: norm, accessories: data.accessories || ACCESSORIES };
        }
      }
    } catch {
      // Fallback to browser storage
    }
  }
  return { store: loadLocalStoreSync(), accessories: ACCESSORIES };
}

/**
 * 重置为全新零库存验收会话（对应第九节第 1 步）
 */
export async function apiResetZeroSession(): Promise<KnowShanStore> {
  return runSerializedStoreTx(() => {
    const fresh = createInitialStore();
    return { store: fresh, result: fresh };
  });
}

/**
 * 二 & 七：角色部位轻触与每日 20 点触摸经验封顶结算（北京时间 00:00 重置）
 * - 头顶 / 脸颊 / 身体每次有效轻触 +2 XP，当日上限 20 XP，达上限后继续给动作但停止加分
 * - 鼻子轻点仅提示「按住鼻子说话」，不打开麦克风，也不误加分
 */
export async function apiTouchZone(zone: TouchZone): Promise<{
  store: KnowShanStore;
  gainedXp: number;
  dailyTouchXp: number;
  isCapped: boolean;
}> {
  return runSerializedStoreTx((store) => {
    const timeStr = nowHHMM();
    const todayBj = getBeijingDateString();
    if (store.pet.touchXpDate !== todayBj) {
      store.pet.touchXpDate = todayBj;
      store.pet.dailyTouchXp = 0;
    }

    if (zone === "nose") {
      store.pet.lastSyncAt = `${timeStr} · 轻触鼻头`;
      return {
        store,
        result: {
          store,
          gainedXp: 0,
          dailyTouchXp: store.pet.dailyTouchXp,
          isCapped: store.pet.dailyTouchXp >= DEMO_CONFIG.DAILY_TOUCH_XP_CAP,
        },
      };
    }

    const remaining = Math.max(0, DEMO_CONFIG.DAILY_TOUCH_XP_CAP - store.pet.dailyTouchXp);
    const gainedXp = Math.min(DEMO_CONFIG.TOUCH_XP_PER_TAP, remaining);

    store.pet.dailyTouchXp += gainedXp;
    store.pet.exp += gainedXp;
    store.pet.level = Math.floor(store.pet.exp / 120) + 1;
    store.pet.mood = zone === "cheek" ? "sly" : "happy";
    store.pet.energy = Math.min(100, store.pet.energy + 2);
    store.pet.lastSyncAt = `${timeStr} · 互动已保存`;

    const isCapped = store.pet.dailyTouchXp >= DEMO_CONFIG.DAILY_TOUCH_XP_CAP;
    return {
      store,
      result: {
        store,
        gainedXp,
        dailyTouchXp: store.pet.dailyTouchXp,
        isCapped,
      },
    };
  });
}

/**
 * 六：修改宠物名称（去首尾空格后 1–12 个中文/字母/数字，与用户昵称和 MBTI 独立存储）
 */
export async function apiUpdatePetName(rawName: string): Promise<{
  ok: boolean;
  error?: string;
  store?: KnowShanStore;
}> {
  const check = validatePetName(rawName);
  if (!check.valid) {
    return { ok: false, error: check.error };
  }
  return runSerializedStoreTx((store) => {
    store.pet.name = check.trimmed;
    store.pet.lastSyncAt = `${nowHHMM()} · 宠物已改名`;
    return {
      store,
      result: { ok: true, store },
    };
  });
}

/**
 * 设置联调测试辅助模拟开关（模拟转写失败 / 整理失败 / 发布失败）
 */
export async function apiSetQaFlags(patch: Partial<QaSimulationFlags>): Promise<KnowShanStore> {
  return runSerializedStoreTx((store) => {
    store.qaFlags = { ...store.qaFlags, ...patch };
    return { store, result: store };
  });
}

/**
 * 三 & 四：用户点击「保存记录」后，正式写入树洞私人语音记录并创建唯一「问题雪球」加入待整理队列
 * （默认一条有效录音记录对应一个唯一雪球 ID，重试始终复用该 ID）
 */
export async function apiSaveVoiceRecordAndEnqueueSnowball(params: {
  transcript: string;
  durationSec: number;
  audioUrl?: string;
  entrySource: "nose" | "burrow";
  isSimulatedTranscript?: boolean;
  sessionId?: string;
}): Promise<{
  store: KnowShanStore;
  record: DollVoiceRecord;
  snowball: QuestionSnowball;
}> {
  return runSerializedStoreTx(async (store) => {
    const timeStr = nowHHMM();
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const recordId = `rec-${stamp}`;
    const snowballId = `sb-${stamp}`;
    const text = params.transcript.trim();

    const record: DollVoiceRecord = {
      id: recordId,
      snowballId,
      transcript: text,
      durationSec: Math.max(1, Math.round(params.durationSec)),
      audioUrl: params.audioUrl,
      entrySource: params.entrySource,
      isSimulatedTranscript: Boolean(params.isSimulatedTranscript),
      sourceLabel:
        params.entrySource === "nose"
          ? withPetName("按住刘看山鼻子录音", store.pet.name)
          : "树洞按住说话录音",
      createdAt: `今天 ${timeStr}`,
      allowForCreation: true,
    };

    // 同步写入树洞会话记录（原始录音与完整转写留在私人树洞里）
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
        linkedVoiceId: recordId,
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
      source: params.entrySource === "nose" ? "doll" : "web",
      audioUrl: params.audioUrl,
      durationSec: record.durationSec,
      voiceRecordId: recordId,
      isSimulatedTranscript: record.isSimulatedTranscript,
      createdAt: timeStr,
    };

    const replyMsg: ChatMessage = {
      id: `m-k-${stamp}`,
      sessionId: targetSess.id,
      role: "kanshan",
      content: withPetName(
        "我把你刚才亲口说的这段话收进私人树洞啦！等我空闲下来，就蹲在地毯上帮你把问题雪球滚出来～",
        store.pet.name
      ),
      inputType: "text",
      source: "web",
      createdAt: timeStr,
    };

    targetSess.messages = [...targetSess.messages, userMsg, replyMsg];
    targetSess.updatedAt = timeStr;
    targetSess.linkedVoiceId = recordId;
    if (targetSess.title === "树洞日常陪伴" || targetSess.title === "新的树洞对话") {
      targetSess.title = autoTitleFromText(text, store.pet.name);
    }

    record.linkedSessionId = targetSess.id;
    store.dollVoiceRecords = [record, ...store.dollVoiceRecords];
    store.activeSessionId = targetSess.id;
    store.chatSessions = [
      targetSess,
      ...store.chatSessions.filter((s) => s.id !== targetSess!.id),
    ];

    // 更新顶部经历气泡
    const whisper = await analyzeWhisperText(text, "hardware_nose", store.persona, store.pet.name);
    store.whispers = [whisper, ...store.whispers.slice(0, 14)];

    // 创建唯一对应的问题雪球（初始状态：待整理 pending_organize，滚雪球动画未播放 rollAnimPlayed: false）
    const snowball: QuestionSnowball = {
      id: snowballId,
      recordId,
      status: "pending_organize",
      rollAnimPlayed: false,
      questionTitle: "",
      questionDetail: "",
      rawQuestionDetail: "",
      redactedTerms: [],
      desensitized: true,
      aiMode: "local_faithful",
      rewardClaimed: false,
      createdAt: `今天 ${timeStr}`,
      updatedAt: timeStr,
    };

    store.snowballs = [snowball, ...store.snowballs];
    store.activeSnowballId = snowballId;
    store.pet.snowballProgress = 35;
    store.pet.lastSyncAt = `${timeStr} · 录音已保存，待滚雪球整理`;

    return { store, result: { store, record, snowball } };
  });
}

/**
 * 四：标记该雪球的「蹲下聚雪 → 推雪球滚动变大」动画已播放完成（与 AI 整理状态独立跟踪）
 */
export async function apiMarkSnowballRollPlayed(snowballId: string): Promise<KnowShanStore> {
  return runSerializedStoreTx((store) => {
    const sb = store.snowballs.find((x) => x.id === snowballId);
    if (sb) {
      sb.rollAnimPlayed = true;
      store.pet.snowballProgress = 100;
    }
    return { store, result: store };
  });
}

/**
 * 四：执行（或重试）指定雪球的问题提炼整理（复用同一 snowballId）
 * 状态流转：待整理 / 整理失败 -> 整理中 -> 待审核（或 素材不足 / 整理失败）
 */
export async function apiOrganizeSnowballQuestion(snowballId: string): Promise<{
  store: KnowShanStore;
  snowball?: QuestionSnowball;
}> {
  // 第 1 步：置为「整理中 organizing」
  let recordTranscript = "";
  let shouldSimulateFail = false;

  await runSerializedStoreTx((store) => {
    const sb = store.snowballs.find((x) => x.id === snowballId);
    if (sb && sb.status !== "published") {
      sb.status = "organizing";
      sb.errorMessage = undefined;
      sb.updatedAt = nowHHMM();
      const rec = store.dollVoiceRecords.find((r) => r.id === sb.recordId);
      recordTranscript = rec?.transcript || "";
    }
    if (store.qaFlags?.failNextOrganize) {
      shouldSimulateFail = true;
      store.qaFlags.failNextOrganize = false;
    }
    return { store, result: store };
  });

  // 留出清晰可观察的整理耗时，让界面上「正在整理」状态自然可见
  await new Promise((r) => setTimeout(r, 900));

  if (shouldSimulateFail) {
    return runSerializedStoreTx((store) => {
      const sb = store.snowballs.find((x) => x.id === snowballId);
      if (sb) {
        sb.status = "organize_failed";
        sb.errorMessage = "问题整理未成功（联调模拟失败），语音记录已完整保留，点击重试即可恢复。";
        sb.updatedAt = nowHHMM();
      }
      return { store, result: { store, snowball: sb } };
    });
  }

  const extracted = await extractQuestionFromTranscript(recordTranscript);

  return runSerializedStoreTx<{ store: KnowShanStore; snowball?: QuestionSnowball }>((store) => {
    const sb = store.snowballs.find((x) => x.id === snowballId);
    if (!sb) return { store, result: { store } };

    if (!extracted.ok) {
      sb.status = extracted.insufficient ? "insufficient_material" : "organize_failed";
      sb.errorMessage = extracted.errorMessage || "问题整理失败，请点击重试。";
      sb.aiMode = extracted.aiMode;
      sb.updatedAt = nowHHMM();
      return { store, result: { store, snowball: sb } };
    }

    sb.status = "pending_review";
    sb.questionTitle = extracted.questionTitle;
    sb.questionDetail = extracted.questionDetail;
    sb.rawQuestionDetail = extracted.rawQuestionDetail;
    sb.redactedTerms = extracted.redactedTerms;
    sb.aiMode = extracted.aiMode;
    sb.errorMessage = undefined;
    sb.updatedAt = nowHHMM();

    // 同步更新顶部气泡为刚整理出的真实问题
    if (store.whispers[0]) {
      store.whispers[0].bubbleQuestion = extracted.questionTitle;
    }

    return { store, result: { store, snowball: sb } };
  });
}

/**
 * 四：保存问题雪球草稿（允许编辑标题与补充说明，返回稍后处理）
 */
export async function apiSaveQuestionSnowballDraft(
  snowballId: string,
  patch: {
    questionTitle: string;
    questionDetail: string;
    desensitized: boolean;
  }
): Promise<KnowShanStore> {
  return runSerializedStoreTx((store) => {
    const sb = store.snowballs.find((x) => x.id === snowballId);
    if (sb && sb.status !== "published") {
      sb.questionTitle = patch.questionTitle;
      sb.questionDetail = patch.questionDetail;
      sb.desensitized = patch.desensitized;
      sb.updatedAt = nowHHMM();
    }
    return { store, result: store };
  });
}

/**
 * 五：确认发布问题雪球并原子兑换 1 条银鳕鱼
 * - 状态流转：待审核 -> 发布中（锁按钮） -> 已发布（失败则回到 publish_failed 待重试，保留草稿、库存不变）
 * - 发布载荷仅包含确认后的问题标题与补充说明，不包含原始录音或完整私人转写
 * - 同一 snowballId 无论重试、回调或跨标签页刷新，终身只发放 1 次银鳕鱼奖励
 */
export async function apiPublishQuestionSnowball(
  snowballId: string,
  confirmedPayload: {
    questionTitle: string;
    questionDetail: string;
    desensitized: boolean;
  }
): Promise<{
  ok: boolean;
  alreadyRewarded?: boolean;
  rewardGranted: number;
  errorMessage?: string;
  publishedPayloadSent?: { questionTitle: string; questionDetail: string };
  store: KnowShanStore;
}> {
  const cleanTitle = confirmedPayload.questionTitle.trim();
  const cleanDetail = confirmedPayload.questionDetail.trim();

  if (!cleanTitle) {
    const cur = loadLocalStoreSync();
    return {
      ok: false,
      rewardGranted: 0,
      errorMessage: "问题标题不能为空，请填写后再确认发布",
      store: cur,
    };
  }

  let simulatePublishFail = false;
  let alreadyPublished = false;

  // 第 1 步：加锁置为「发布中 publishing」，保存最新审阅草稿
  await runSerializedStoreTx((store) => {
    const sb = store.snowballs.find((x) => x.id === snowballId);
    if (!sb) return { store, result: null };
    if (sb.status === "published") {
      alreadyPublished = true;
      return { store, result: null };
    }
    sb.questionTitle = cleanTitle;
    sb.questionDetail = cleanDetail;
    sb.desensitized = confirmedPayload.desensitized;
    sb.status = "publishing";
    sb.errorMessage = undefined;
    sb.updatedAt = nowHHMM();

    if (store.qaFlags?.failNextPublish) {
      simulatePublishFail = true;
      store.qaFlags.failNextPublish = false;
    }
    return { store, result: null };
  });

  if (alreadyPublished) {
    const cur = loadLocalStoreSync();
    return {
      ok: true,
      alreadyRewarded: true,
      rewardGranted: 0,
      store: cur,
    };
  }

  // 严格隔离发布载荷：仅包含用户确认后的问题字段，绝不上传原始录音与完整转写
  const outboundPayload = {
    questionTitle: cleanTitle,
    questionDetail: cleanDetail,
  };

  await new Promise((r) => setTimeout(r, 650));

  if (simulatePublishFail) {
    return runSerializedStoreTx((store) => {
      const sb = store.snowballs.find((x) => x.id === snowballId);
      const errMsg = "发布未成功（联调模拟失败），问题草稿已保留，未发放银鳕鱼，可点击重试。";
      if (sb) {
        sb.status = "publish_failed";
        sb.errorMessage = errMsg;
        sb.updatedAt = nowHHMM();
      }
      return {
        store,
        result: {
          ok: false,
          rewardGranted: 0,
          errorMessage: errMsg,
          store,
        },
      };
    });
  }

  let publishMode: "zhihu_api" | "demo_simulated" = "demo_simulated";
  let publishedId = `demo-pub-${snowballId}-${Date.now()}`;

  // 若配置了真实外部发问接口，须核对成功回执后再进入发鱼事务
  if (DEMO_CONFIG.EXTERNAL_ZHIHU_PUBLISH_API_URL) {
    try {
      const resp = await fetch(DEMO_CONFIG.EXTERNAL_ZHIHU_PUBLISH_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(outboundPayload),
        signal: AbortSignal.timeout(9000),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const resJson = await resp.json();
      if (!resJson?.publishedId && !resJson?.ok) {
        throw new Error("未收到有效发布成功回执");
      }
      publishMode = "zhihu_api";
      publishedId = String(resJson.publishedId || `zhihu-${Date.now()}`);
    } catch {
      return runSerializedStoreTx((store) => {
        const sb = store.snowballs.find((x) => x.id === snowballId);
        const errMsg = "外部发布接口调用失败，草稿已完整保留，库存不变，请重试。";
        if (sb) {
          sb.status = "publish_failed";
          sb.errorMessage = errMsg;
          sb.updatedAt = nowHHMM();
        }
        return {
          store,
          result: {
            ok: false,
            rewardGranted: 0,
            errorMessage: errMsg,
            store,
          },
        };
      });
    }
  }

  // 第 2 步：收到成功结果后，在同一跨标签页原子事务中标记已兑换 + 银鳕鱼库存 +1 + 写入收支明细
  return runSerializedStoreTx<{
    ok: boolean;
    alreadyRewarded?: boolean;
    rewardGranted: number;
    errorMessage?: string;
    publishedPayloadSent?: { questionTitle: string; questionDetail: string };
    store: KnowShanStore;
  }>((store) => {
    const timeStr = nowHHMM();
    const sb = store.snowballs.find((x) => x.id === snowballId);
    if (!sb) {
      return {
        store,
        result: { ok: false, rewardGranted: 0, errorMessage: "未找到对应雪球", store },
      };
    }

    const alreadyClaimed =
      sb.rewardClaimed ||
      store.rewardedSnowballIds.includes(snowballId) ||
      store.codfishLedger.some((l) => l.type === "publish_reward" && l.opId === snowballId);

    sb.status = "published";
    sb.publishMode = publishMode;
    sb.publishedId = sb.publishedId || publishedId;
    sb.rewardClaimed = true;
    sb.errorMessage = undefined;
    sb.updatedAt = timeStr;

    let rewardGranted = 0;
    if (!alreadyClaimed) {
      rewardGranted = DEMO_CONFIG.CODFISH_REWARD_PER_SNOWBALL;
      store.pet.codfishCount += rewardGranted;
      store.rewardedSnowballIds = [...store.rewardedSnowballIds, snowballId];

      const ledgerEntry: CodfishLedgerEntry = {
        id: `led-pub-${Date.now()}`,
        opId: snowballId,
        type: "publish_reward",
        delta: +rewardGranted,
        balanceAfter: store.pet.codfishCount,
        snowballId,
        note: `发布问题《${cleanTitle.slice(0, 18)}${cleanTitle.length > 18 ? "…" : ""}》兑换奖励`,
        createdAt: `今天 ${timeStr}`,
      };
      store.codfishLedger = [ledgerEntry, ...store.codfishLedger];

      store.publishedAnswers = [
        {
          id: `ans-${snowballId}`,
          snowballId,
          publishedId: sb.publishedId,
          publishMode,
          creationType: "ask",
          questionId: sb.id,
          questionTitle: cleanTitle,
          content: cleanDetail,
          desensitized: confirmedPayload.desensitized,
          redactedTerms: sb.redactedTerms,
          createdAt: `今天 ${timeStr}`,
          upvotes: 1,
          warmComments: [
            {
              author: publishMode === "zhihu_api" ? "知乎发问回执" : "Demo 模拟发布回执",
              avatar: "",
              text:
                publishMode === "zhihu_api"
                  ? `问题已通过接口正式发布（回执 ID：${sb.publishedId}）`
                  : `已完成 Demo 模拟发布确认（回执 ID：${sb.publishedId}，仅在本演示内生效，未向公网发帖）`,
              time: "刚刚",
            },
          ],
        },
        ...store.publishedAnswers.filter((a) => a.snowballId !== snowballId),
      ];

      store.persona.zhihuStats.publishedCount = store.publishedAnswers.length;
      store.pet.exp += 30;
      store.pet.level = Math.floor(store.pet.exp / 120) + 1;
      store.pet.mood = "happy";
      store.pet.lastSyncAt = `${timeStr} · 雪球已发布，银鳕鱼 +${rewardGranted}`;
    }

    return {
      store,
      result: {
        ok: true,
        alreadyRewarded: alreadyClaimed,
        rewardGranted,
        publishedPayloadSent: outboundPayload,
        store,
      },
    };
  });
}

/**
 * 五：手动点击「喂食」消耗 1 条银鳕鱼（独立操作 ID 防重 + 跨标签页串行事务防双花）
 * - 库存为 0 时：不扣减、不加经验、不播动画，仅返回 empty: true
 */
export async function apiFeedCodfishAtomic(feedOpId: string): Promise<{
  ok: boolean;
  empty?: boolean;
  duplicate?: boolean;
  message: string;
  store: KnowShanStore;
}> {
  return runSerializedStoreTx<{
    ok: boolean;
    empty?: boolean;
    duplicate?: boolean;
    message: string;
    store: KnowShanStore;
  }>((store) => {
    if (
      store.consumedFeedOpIds.includes(feedOpId) ||
      store.codfishLedger.some((l) => l.type === "feed_consume" && l.opId === feedOpId)
    ) {
      return {
        store,
        result: {
          ok: false,
          duplicate: true,
          message: "该次喂食已结算",
          store,
        },
      };
    }

    if ((store.pet.codfishCount || 0) < DEMO_CONFIG.CODFISH_FEED_COST) {
      return {
        store,
        result: {
          ok: false,
          empty: true,
          message: "发布一个雪球，就能获得银鳕鱼",
          store,
        },
      };
    }

    const timeStr = nowHHMM();
    store.pet.codfishCount -= DEMO_CONFIG.CODFISH_FEED_COST;
    store.consumedFeedOpIds = [...store.consumedFeedOpIds, feedOpId];

    const ledgerEntry: CodfishLedgerEntry = {
      id: `led-feed-${Date.now()}`,
      opId: feedOpId,
      type: "feed_consume",
      delta: -DEMO_CONFIG.CODFISH_FEED_COST,
      balanceAfter: store.pet.codfishCount,
      note: withPetName("手动喂给刘看山 1 条银鳕鱼", store.pet.name),
      createdAt: `今天 ${timeStr}`,
    };
    store.codfishLedger = [ledgerEntry, ...store.codfishLedger];

    store.pet.mood = "happy";
    store.pet.energy = Math.min(100, store.pet.energy + 10);
    store.pet.exp += 10;
    store.pet.level = Math.floor(store.pet.exp / 120) + 1;
    store.pet.lastSyncAt = `${timeStr} · 喂食消耗 1 条银鳕鱼`;

    return {
      store,
      result: {
        ok: true,
        message: withPetName(
          `喂了 1 条银鳕鱼，${store.pet.name}开心地吃掉啦（剩余 ${store.pet.codfishCount} 条）`,
          store.pet.name
        ),
        store,
      },
    };
  });
}

export async function apiPostState(payload: Record<string, unknown>): Promise<{
  store?: KnowShanStore;
  accessories?: AccessoryItem[];
  error?: string;
}> {
  if (payload.action === "reset_storyline") {
    const fresh = await apiResetZeroSession();
    return { store: fresh, accessories: ACCESSORIES };
  }

  return runSerializedStoreTx<{
    store?: KnowShanStore;
    accessories?: AccessoryItem[];
    error?: string;
  }>((store) => {
    const syncTime = `${nowHHMM()} · 已同步`;

    if (payload.action === "toggle_accessory") {
      const itemId = payload.itemId as string;
      const item = ACCESSORIES.find((a) => a.id === itemId);
      if (!item) return { store, result: { error: "未找到该配饰" } };
      if (!store.pet.unlockedItems.includes(itemId)) {
        if (store.pet.exp < item.costExp) {
          return { store, result: { error: "经验还差一点，多摸摸它或互动攒点经验吧" } };
        }
        store.pet.unlockedItems.push(itemId);
      }
      if (store.pet.equippedItems.includes(itemId)) {
        store.pet.equippedItems = store.pet.equippedItems.filter((id) => id !== itemId);
      } else {
        store.pet.equippedItems.push(itemId);
      }
      store.pet.lastSyncAt = syncTime;
      return { store, result: { store, accessories: ACCESSORIES } };
    }

    if (payload.action === "update_persona") {
      if (typeof payload.mbti === "string") store.persona.mbti = payload.mbti;
      if (typeof payload.nickname === "string" && payload.nickname.trim()) {
        store.persona.nickname = payload.nickname.trim();
      }
      const mirror = computePersonaMirror(store.persona.mbti, store.persona.zhihuInterests);
      store.persona.mirrorTrait = mirror.mirrorTrait;
      store.persona.speakingStyle = mirror.speakingStyle;
      return { store, result: { store, accessories: ACCESSORIES } };
    }

    if (payload.action === "refresh_hoard") {
      const firstId = store.hoardedItems[0]?.id;
      const curIdx = ALL_HOARD_TREASURES.findIndex((t) => t.id === firstId);
      const nextStart = curIdx < 0 ? 0 : (curIdx + 3) % ALL_HOARD_TREASURES.length;
      store.hoardedItems = ALL_HOARD_TREASURES.slice(nextStart, nextStart + 3);
      store.pet.mood = "happy";
      store.pet.exp += 6;
      store.pet.level = Math.floor(store.pet.exp / 120) + 1;
      store.pet.lastSyncAt = syncTime;
      return { store, result: { store, accessories: ACCESSORIES } };
    }

    return { store, result: { store, accessories: ACCESSORIES } };
  });
}

// =========================================================================
// 树洞日常文字聊天与会话管理（仅普通文字输入不生成内容雪球）
// =========================================================================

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
    title: initialTitle || "新的树洞对话",
    createdAt: `今天 ${timeStr}`,
    updatedAt: timeStr,
    source: "web",
    allowForCreation: true,
    messages: [
      {
        id: `m-welcome-${Date.now()}`,
        role: "kanshan",
        content: withPetName(
          "新翻开一页树洞啦～想打字随便聊聊都可以；如果要生成问题雪球，记得按住下方「按住说话」（或回首页按住刘看山的鼻子）录一段语音并保存哦。",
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
    return apiCreateNewChatSession("新的树洞对话");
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
  return runSerializedStoreTx(async (store) => {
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

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sessionId: session.id,
      role: "user",
      content: params.content.trim(),
      inputType: "text",
      source: "web",
      createdAt: timeStr,
    };

    session.messages = [...session.messages, userMsg];
    session.updatedAt = timeStr;
    if (session.title === "树洞日常陪伴" || session.title === "新的树洞对话") {
      session.title = autoTitleFromText(params.content, store.pet.name);
    }

    const replyText = await generateBurrowChatReply(
      session.messages,
      params.content,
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

    // 注意：仅输入文字不生成内容雪球（严格遵循第四节验收要求）
    return { store, result: { store } };
  });
}

export function apiContinueFromDollVoice(voiceId: string): {
  store: KnowShanStore;
  sessionId: string;
} {
  const store = loadLocalStoreSync();
  const voice = store.dollVoiceRecords.find((v) => v.id === voiceId);
  if (!voice) return { store, sessionId: store.activeSessionId };

  if (voice.linkedSessionId) {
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

export function redactPreviewForUi(text: string) {
  return redactPrivateTerms(text);
}
