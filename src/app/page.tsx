"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  DEMO_CONFIG,
  validatePetName,
  withPetName,
} from "@/lib/demo-config";
import {
  AccessoryItem,
  HoardedItem,
  KnowShanStore,
  TouchReactionId,
  TouchZone,
} from "@/types/knowshan";
import KanShanStage2D from "@/components/KanShanStage2D";
import SnowballCreationSheet from "@/components/SnowballCreationSheet";
import BurrowChatModal from "@/components/BurrowChatModal";
import {
  apiFeedCodfishAtomic,
  apiGetState,
  apiMarkSnowballRollPlayed,
  apiOrganizeSnowballQuestion,
  apiPostState,
  apiResetZeroSession,
  apiSaveVoiceRecordAndEnqueueSnowball,
  apiSetQaFlags,
  apiTouchZone,
  apiUpdatePetName,
  subscribeCrossTabStore,
} from "@/lib/client-api";
import {
  PendingVoiceCapture,
  useHoldVoiceRecorder,
} from "@/lib/use-hold-voice-recorder";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

const KanShanStage3D = dynamic(() => import("@/components/KanShanStage3D"), {
  ssr: false,
  loading: () => <div className="w-full h-full" />,
});

type DrawerType =
  | null
  | "wardrobe"
  | "burrow"
  | "snowman"
  | "voice_preview"
  | "treasure"
  | "replies"
  | "settings";

const MBTI_MENU_GROUPS = [
  {
    group: "外交家 · NF",
    items: [
      { code: "INFP", title: "调停者", desc: "慢热细腻、共情护短" },
      { code: "INFJ", title: "提倡者", desc: "安静通透、懂你潜台词" },
      { code: "ENFP", title: "竞选者", desc: "脑洞元气、快乐小狗魂" },
      { code: "ENFJ", title: "主人公", desc: "温暖撑腰、善解人意" },
    ],
  },
  {
    group: "分析家 · NT",
    items: [
      { code: "INTJ", title: "建筑师", desc: "外冷内热、清醒理智" },
      { code: "INTP", title: "逻辑学家", desc: "深夜奇思、猫系松弛" },
      { code: "ENTJ", title: "指挥官", desc: "嘴硬心软、果断兜底" },
      { code: "ENTP", title: "辩论家", desc: "幽默拆台、专治内耗" },
    ],
  },
  {
    group: "守护者 · SJ",
    items: [
      { code: "ISTJ", title: "物流师", desc: "事事回音、稳重靠谱" },
      { code: "ISFJ", title: "守卫者", desc: "温柔妥帖、细节控" },
      { code: "ESTJ", title: "总经理", desc: "行动干脆、拆解烦恼" },
      { code: "ESFJ", title: "执政官", desc: "热情护犊、随时哄你" },
    ],
  },
  {
    group: "探险家 · SP",
    items: [
      { code: "ISFP", title: "探险家", desc: "浪漫随性、收集美好" },
      { code: "ISTP", title: "鉴赏家", desc: "淡定松弛、从不慌张" },
      { code: "ESTP", title: "企业家", desc: "潇洒直接、先干再说" },
      { code: "ESFP", title: "表演者", desc: "开心果、把日子变烟花" },
    ],
  },
];

// 明确独立标识的演示模拟转写样例（第八节：演示用模拟转写须独立标识，不能冒充真实麦克风识别；且不同样例生成不同问题）
const SIMULATED_ASR_SAMPLES = [
  {
    label: "演示模拟转写 A（汇报紧张）",
    text: "今天在新闻学院张老师的传播学专业课做小组汇报紧张到忘词了，下次上台怎么才能稳住不卡壳",
  },
  {
    label: "演示模拟转写 B（实习权衡）",
    text: "刚收到两个暑期实习通知，纠结该选自己喜欢但补贴少的内容岗，还是日薪更高但偏打杂的岗位",
  },
  {
    label: "演示模拟转写 C（素材过短测试）",
    text: "喂喂",
  },
];

// 各触摸热区至少两种表情动作组合，连续两次有效触摸避开相同反应（第二节）
const TOUCH_REACTION_POOL: Record<
  Exclude<TouchZone, "nose">,
  { id: TouchReactionId; label: string }[]
> = {
  crown: [
    { id: "crown_nuzzle", label: "闭起眼睛蹭了蹭你的手心" },
    { id: "crown_nod", label: "开心地连点了两下小脑袋" },
  ],
  cheek: [
    { id: "cheek_tilt_squint", label: "歪过脑袋眯起眼睛看你" },
    { id: "cheek_puff_shy", label: "鼓起腮帮子害羞地往后缩了一下" },
  ],
  body: [
    { id: "body_fluff_shake", label: "蓬松地抖了抖身上的白毛" },
    { id: "body_happy_hop", label: "欢快地原地蹦了一下" },
  ],
};

function ItemVectorIcon({ id }: { id: string }) {
  switch (id) {
    case "thick_glasses":
      return (
        <svg viewBox="0 0 36 36" className="w-8 h-8">
          <rect x="4" y="12" width="12" height="10" rx="4" fill="none" stroke="#2d3748" strokeWidth="3" />
          <rect x="20" y="12" width="12" height="10" rx="4" fill="none" stroke="#2d3748" strokeWidth="3" />
          <path d="M16 16 Q18 14 20 16" fill="none" stroke="#2d3748" strokeWidth="2.8" />
        </svg>
      );
    case "zhihu_scarf":
      return (
        <svg viewBox="0 0 36 36" className="w-8 h-8">
          <rect x="6" y="11" width="24" height="9" rx="4.5" fill="#60a5fa" />
          <rect x="19" y="17" width="8" height="13" rx="3.5" fill="#3b82f6" />
        </svg>
      );
    case "camp_beanie":
      return (
        <svg viewBox="0 0 36 36" className="w-8 h-8">
          <circle cx="18" cy="8" r="3.5" fill="#fbbf24" />
          <path d="M8 24 C8 13 28 13 28 24 Z" fill="#334155" />
          <rect x="7" y="23" width="22" height="4.5" rx="2.2" fill="#fbbf24" />
        </svg>
      );
    case "codfish_plush":
    case "fish":
    case "h-2":
      return (
        <svg viewBox="0 0 36 36" className="w-8 h-8">
          <ellipse cx="16" cy="18" rx="10" ry="6.5" fill="#7dd3fc" />
          <polygon points="25,18 32,12 32,24" fill="#38bdf8" />
          <circle cx="11" cy="16.5" r="1.5" fill="#1e293b" />
        </svg>
      );
    case "ear_muffs":
      return (
        <svg viewBox="0 0 36 36" className="w-8 h-8">
          <path d="M8 20 A10 10 0 0 1 28 20" fill="none" stroke="#93c5fd" strokeWidth="3" />
          <circle cx="8" cy="21" r="5" fill="#fda4af" />
          <circle cx="28" cy="21" r="5" fill="#fda4af" />
        </svg>
      );
    case "card":
    case "h-1":
      return (
        <svg viewBox="0 0 36 36" className="w-8 h-8">
          <rect x="7" y="8" width="22" height="20" rx="4" fill="#fef3c7" stroke="#f59e0b" strokeWidth="2" />
          <line x1="12" y1="14" x2="24" y2="14" stroke="#d97706" strokeWidth="2" strokeLinecap="round" />
          <line x1="12" y1="19" x2="20" y2="19" stroke="#d97706" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "star_jar":
      return (
        <svg viewBox="0 0 36 36" className="w-8 h-8">
          <rect x="13" y="6" width="10" height="4" rx="1.8" fill="#d97706" />
          <rect x="9" y="10" width="18" height="20" rx="6" fill="#dbeafe" stroke="#60a5fa" strokeWidth="2" />
          <path d="M18 14 L19.8 18 L24 18.5 L20.8 21.3 L21.7 25.5 L18 23.3 L14.3 25.5 L15.2 21.3 L12 18.5 L16.2 18 Z" fill="#facc15" />
        </svg>
      );
    case "cocoa":
      return (
        <svg viewBox="0 0 36 36" className="w-8 h-8">
          <rect x="8" y="13" width="17" height="16" rx="5" fill="#fb7185" />
          <ellipse cx="16.5" cy="14" rx="7.5" ry="3" fill="#fffbeb" />
          <path d="M25 16 A4 4 0 0 1 25 25" fill="none" stroke="#fb7185" strokeWidth="2.8" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 36 36" className="w-8 h-8">
          <circle cx="18" cy="18" r="10" fill="#fde047" />
        </svg>
      );
  }
}

export default function CozyKnowShanApp() {
  const [store, setStore] = useState<KnowShanStore | null>(null);
  const [accessories, setAccessories] = useState<AccessoryItem[]>([]);
  const [drawer, setDrawer] = useState<DrawerType>(null);
  const [selectedSnowballId, setSelectedSnowballId] = useState<string | undefined>(undefined);
  const [isFullWindow, setIsFullWindow] = useState(true);
  const [renderMode, setRenderMode] = useState<"3d" | "2d">("3d");

  const [toast, setToast] = useState<string | null>(null);
  const [voiceFeedbackBubble, setVoiceFeedbackBubble] = useState<string | null>(null);
  const [selectedHoard, setSelectedHoard] = useState<HoardedItem | null>(null);

  // 触摸反应、喂食优先锁、滚雪球动画进度
  const [activeReaction, setActiveReaction] = useState<{
    id: TouchReactionId;
    seq: number;
  } | null>(null);
  const [isFeedingLocked, setIsFeedingLocked] = useState(false);
  const [isHuntingTreasure, setIsHuntingTreasure] = useState(false);
  const [isRollingSnowball, setIsRollingSnowball] = useState(false);
  const [rollProgress, setRollProgress] = useState(0);

  // 录音完成后的转写预览与保存状态（第三节第 3 条）
  const [pendingCapture, setPendingCapture] = useState<PendingVoiceCapture | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [retryingAsr, setRetryingAsr] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // 名牌面板内的宠物改名独立状态（第六节）
  const [editingPetName, setEditingPetName] = useState(false);
  const [petNameDraft, setPetNameDraft] = useState("");
  const [petNameError, setPetNameError] = useState<string | null>(null);
  const [mbtiMenuOpen, setMbtiMenuOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);

  const reactionSeqRef = useRef(0);
  const lastTouchMsRef = useRef(0);
  const lastReactionByZoneRef = useRef<Partial<Record<TouchZone, TouchReactionId>>>({});
  const lastActivityMsRef = useRef<number>(0);
  const organizingIdsRef = useRef<Set<string>>(new Set());
  const rollingTargetIdRef = useRef<string | null>(null);
  const feedBusyRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const triggerStageReaction = useCallback((id: TouchReactionId) => {
    reactionSeqRef.current += 1;
    lastActivityMsRef.current = Date.now();
    setActiveReaction({ id, seq: reactionSeqRef.current });
  }, []);

  // 初始加载与跨标签页状态订阅
  useEffect(() => {
    lastActivityMsRef.current = Date.now();
    apiGetState().then((d) => {
      setStore(d.store);
      setAccessories(d.accessories || []);
      setPetNameDraft(d.store.pet.name);
      if (d.store?.hoardedItems?.[0]) setSelectedHoard(d.store.hoardedItems[0]);
    });

    const unsub = subscribeCrossTabStore((next) => {
      setStore(next);
    });
    return unsub;
  }, []);

  // 共用录音器（鼻子长按 + 树洞「按住说话」共用同一套逻辑）
  const handleShortNoseTap = useCallback(async () => {
    if (isFeedingLocked) return;
    triggerStageReaction("nose_wrinkle_blink");
    const res = await apiTouchZone("nose");
    setStore(res.store);
    showToast("按住鼻子说话，松开结束");
  }, [isFeedingLocked, showToast, triggerStageReaction]);

  const handleValidCaptureReady = useCallback(
    (capture: PendingVoiceCapture) => {
      lastActivityMsRef.current = Date.now();
      setPendingCapture(capture);

      // 第三节第 3 条：先给一句气泡反馈，语音播报可用时同步播放，文字反馈始终可见
      const feedbackLine = "我听见啦。你可以先看看我记下了什么。";
      setVoiceFeedbackBubble(feedbackLine);
      setTimeout(() => {
        setVoiceFeedbackBubble((prev) => (prev === feedbackLine ? null : prev));
      }, 6000);

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(feedbackLine);
          utter.lang = "zh-CN";
          utter.rate = 1.06;
          window.speechSynthesis.speak(utter);
        } catch {
          // ignore TTS failure
        }
      }

      setDrawer("voice_preview");
    },
    []
  );

  const consumeSimulateTranscribeFail = useCallback(async () => {
    if (!store?.qaFlags?.failNextTranscribe) return false;
    const next = await apiSetQaFlags({ failNextTranscribe: false });
    setStore(next);
    return true;
  }, [store?.qaFlags?.failNextTranscribe]);

  const recorder = useHoldVoiceRecorder({
    onShortNoseTap: handleShortNoseTap,
    onValidCaptureReady: handleValidCaptureReady,
    onStatusBanner: (msg) => showToast(msg),
    consumeSimulateTranscribeFail,
  });

  // 角色忙碌状态刷新（弹窗打开、正在录音、正在喂食、寻宝时刷新忙碌时间戳，确保关闭弹窗后连续空闲满 3 秒起播滚雪球）
  useEffect(() => {
    if (
      drawer !== null ||
      recorder.isRecording ||
      recorder.isPressing ||
      isFeedingLocked ||
      isHuntingTreasure
    ) {
      lastActivityMsRef.current = Date.now();
    }
  }, [
    drawer,
    recorder.isRecording,
    recorder.isPressing,
    isFeedingLocked,
    isHuntingTreasure,
  ]);

  // 当前主舞台关联的问题雪球（无已保存有效录音时为 null，地面无内容雪球）
  const activeSnowball =
    store && store.snowballs.length > 0
      ? store.snowballs.find((s) => s.id === store.activeSnowballId) || store.snowballs[0]
      : null;

  // 第四节：后台自动启动问题整理（与滚雪球动画播放独立跟踪）
  useEffect(() => {
    if (!activeSnowball) return;
    if (
      activeSnowball.status === "pending_organize" &&
      !organizingIdsRef.current.has(activeSnowball.id)
    ) {
      organizingIdsRef.current.add(activeSnowball.id);
      apiOrganizeSnowballQuestion(activeSnowball.id)
        .then((res) => {
          setStore(res.store);
        })
        .finally(() => {
          organizingIdsRef.current.delete(activeSnowball.id);
        });
    }
  }, [activeSnowball]);

  // 第四节：保存有效记录后，无弹窗、未录音且角色连续空闲 3 秒时，起播「蹲下聚雪 → 推雪球滚动变大」动画
  useEffect(() => {
    if (!activeSnowball || activeSnowball.rollAnimPlayed || isRollingSnowball) return;

    const iv = setInterval(() => {
      if (
        drawer !== null ||
        recorder.isRecording ||
        recorder.isPressing ||
        isFeedingLocked ||
        isHuntingTreasure
      ) {
        lastActivityMsRef.current = Date.now();
        return;
      }

      const idleElapsed = Date.now() - lastActivityMsRef.current;
      if (idleElapsed >= DEMO_CONFIG.IDLE_BEFORE_ROLL_MS) {
        clearInterval(iv);
        rollingTargetIdRef.current = activeSnowball.id;
        setIsRollingSnowball(true);
        setRollProgress(0);
      }
    }, 200);

    return () => clearInterval(iv);
  }, [
    activeSnowball,
    drawer,
    isFeedingLocked,
    isHuntingTreasure,
    isRollingSnowball,
    recorder.isPressing,
    recorder.isRecording,
  ]);

  // 驱动 3.6 秒平滑滚雪球动画帧（若中途打开弹窗或开始录音则中止并延后重播）
  useEffect(() => {
    if (!isRollingSnowball) return;
    if (drawer !== null || recorder.isRecording) {
      setIsRollingSnowball(false);
      setRollProgress(0);
      lastActivityMsRef.current = Date.now();
      return;
    }

    const startMs = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const p = Math.min(1, (now - startMs) / DEMO_CONFIG.ROLL_ANIM_DURATION_MS);
      setRollProgress(p);
      if (p < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setIsRollingSnowball(false);
        const targetId = rollingTargetIdRef.current;
        if (targetId) {
          apiMarkSnowballRollPlayed(targetId).then(setStore);
        }
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isRollingSnowball, drawer, recorder.isRecording]);

  // 二 & 七：头顶 / 脸颊 / 身体触摸处理（随机轮换避开连续重复 + 连点限频 + 每日 20 XP 上限）
  const handleTouchZone = useCallback(
    async (zone: TouchZone) => {
      // 长按录音和喂食动画优先，普通触摸不打断
      if (
        recorder.isRecording ||
        recorder.isPressing ||
        recorder.shouldSuppressFollowupClick() ||
        isFeedingLocked ||
        isRollingSnowball
      ) {
        return;
      }

      const now = Date.now();
      if (now - lastTouchMsRef.current < DEMO_CONFIG.TOUCH_COOLDOWN_MS) {
        return;
      }
      lastTouchMsRef.current = now;
      lastActivityMsRef.current = now;

      if (zone === "nose") {
        handleShortNoseTap();
        return;
      }

      const pool = TOUCH_REACTION_POOL[zone];
      const prevId = lastReactionByZoneRef.current[zone];
      const candidates = pool.filter((item) => item.id !== prevId);
      const chosen =
        candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
      lastReactionByZoneRef.current[zone] = chosen.id;

      triggerStageReaction(chosen.id);
      const res = await apiTouchZone(zone);
      setStore(res.store);

      const petName = res.store.pet.name;
      if (res.gainedXp > 0) {
        showToast(
          `${petName}${chosen.label} · 经验 +${res.gainedXp}（今日触摸 ${res.dailyTouchXp}/${DEMO_CONFIG.DAILY_TOUCH_XP_CAP}）`
        );
      } else {
        showToast(`${petName}${chosen.label} · 今日触摸经验已达上限`);
      }
    },
    [
      handleShortNoseTap,
      isFeedingLocked,
      isRollingSnowball,
      recorder,
      showToast,
      triggerStageReaction,
    ]
  );

  // 三.3：用户点击「保存记录」后才正式写入树洞并加入雪球整理队列
  const handleConfirmSaveVoiceRecord = async () => {
    if (!pendingCapture) return;
    const cleanText = pendingCapture.transcript.trim();
    if (!cleanText) {
      showToast("转写内容为空，无法保存入队；请补充文字、重试转写或重新录制");
      return;
    }

    const res = await apiSaveVoiceRecordAndEnqueueSnowball({
      transcript: cleanText,
      durationSec: pendingCapture.durationSec,
      audioUrl: pendingCapture.audioUrl,
      entrySource: pendingCapture.entrySource,
      isSimulatedTranscript: pendingCapture.isSimulatedTranscript,
      sessionId: pendingCapture.sessionId,
    });

    setStore(res.store);
    setSelectedSnowballId(res.snowball.id);
    setPendingCapture(null);
    setDrawer(null);
    lastActivityMsRef.current = Date.now();
    showToast(
      withPetName(
        `记录已保存！保持空闲 3 秒，看刘看山蹲下把问题雪球滚出来～`,
        res.store.pet.name
      )
    );
  };

  const handleCancelVoicePreview = () => {
    previewAudioRef.current?.pause();
    setPreviewPlaying(false);
    if (pendingCapture?.audioUrl) {
      URL.revokeObjectURL(pendingCapture.audioUrl);
    }
    setPendingCapture(null);
    setDrawer(null);
    showToast("已取消本次录音，未写入记录或雪球队列");
  };

  // 四：点击雪球或雪球旁状态胶囊
  const handleTapSnowballAction = async () => {
    if (!activeSnowball) return;
    lastActivityMsRef.current = Date.now();

    if (activeSnowball.status === "organize_failed") {
      showToast("正在重试整理该问题雪球…");
      const res = await apiOrganizeSnowballQuestion(activeSnowball.id);
      setStore(res.store);
      if (res.snowball?.status === "pending_review") {
        setSelectedSnowballId(activeSnowball.id);
        setDrawer("snowman");
      }
      return;
    }

    setSelectedSnowballId(activeSnowball.id);
    setDrawer("snowman");
  };

  // 五：手动点击「喂食」消耗 1 条银鳕鱼（库存为 0 只提示，无动画无奖励；防连点双花）
  const handleFeedCodfish = async () => {
    if (feedBusyRef.current || recorder.isRecording) return;
    feedBusyRef.current = true;
    try {
      const feedOpId = `feed-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const res = await apiFeedCodfishAtomic(feedOpId);
      setStore(res.store);

      if (!res.ok) {
        // 库存为 0：严格只弹提示，不播放吃鱼动画、不加经验
        showToast(res.message);
        return;
      }

      setIsFeedingLocked(true);
      triggerStageReaction("feeding_happy");
      showToast(res.message);
      setTimeout(() => {
        setIsFeedingLocked(false);
      }, 1700);
    } finally {
      setTimeout(() => {
        feedBusyRef.current = false;
      }, 320);
    }
  };

  // 六：保存宠物新名称
  const handleSavePetName = async () => {
    const check = validatePetName(petNameDraft);
    if (!check.valid) {
      setPetNameError(check.error || "名称格式不正确");
      return;
    }
    const res = await apiUpdatePetName(check.trimmed);
    if (!res.ok || !res.store) {
      setPetNameError(res.error || "保存失败");
      return;
    }
    setStore(res.store);
    setPetNameDraft(res.store.pet.name);
    setPetNameError(null);
    setEditingPetName(false);
    showToast(`宠物名称已更新为「${res.store.pet.name}」`);
  };

  const handleCancelPetName = () => {
    if (store) setPetNameDraft(store.pet.name);
    setPetNameError(null);
    setEditingPetName(false);
  };

  const postState = async (payload: Record<string, unknown>) => {
    const d = await apiPostState(payload);
    if (d.error) {
      showToast(d.error);
      return null;
    }
    if (d.store) setStore(d.store);
    if (d.accessories) setAccessories(d.accessories);
    return d.store || null;
  };

  const handleGoOutdoors = async () => {
    if (isHuntingTreasure || recorder.isRecording) return;
    setIsHuntingTreasure(true);
    lastActivityMsRef.current = Date.now();
    showToast(withPetName("刘看山跑去雪原寻宝啦…", store?.pet.name));
    const updated = await postState({ action: "refresh_hoard" });
    if (updated?.hoardedItems?.[0]) {
      setSelectedHoard(updated.hoardedItems[0]);
    }
    setTimeout(() => {
      setIsHuntingTreasure(false);
      showToast("叼回三件散发微光的小物件，点屋里看看吧");
    }, 850);
  };

  if (!store) {
    return <div className="h-screen w-screen bg-[#c5dbf5]" />;
  }

  const petName = store.pet.name || DEMO_CONFIG.DEFAULT_PET_NAME;
  const isTouchXpCapped = store.pet.dailyTouchXp >= DEMO_CONFIG.DAILY_TOUCH_XP_CAP;
  const activeQ =
    store.questions.find((q) => q.id === store.activeQuestionId) || store.questions[0];
  const rawBubbleText =
    voiceFeedbackBubble ||
    store.whispers[0]?.bubbleQuestion ||
    activeQ.bubblePrompt ||
    activeQ.title;
  const displayBubbleText = withPetName(rawBubbleText, petName);
  const levelBarPct = Math.min(100, Math.max(12, ((store.pet.exp % 120) / 120) * 100));

  return (
    <div className="h-screen w-screen overflow-hidden bg-gradient-to-br from-[#adc8ec] via-[#cde1f9] to-[#aac6eb] flex items-center justify-center select-none">
      {/* Desktop 3D/2D & Viewport Frame Switcher */}
      <div className="hidden sm:flex fixed top-4 right-4 z-50 items-center gap-2">
        <div className="flex items-center p-1 rounded-full bg-[#fdfbf7]/85 backdrop-blur-md shadow-xs">
          <button
            onClick={() => setRenderMode("3d")}
            className={`px-3 py-1 rounded-full text-[13px] font-bold transition cursor-pointer ${
              renderMode === "3d"
                ? "bg-[#63a4f7] text-white shadow-2xs"
                : "text-[#7a4b22] hover:bg-white/60"
            }`}
          >
            3D
          </button>
          <button
            onClick={() => setRenderMode("2d")}
            className={`px-3 py-1 rounded-full text-[13px] font-bold transition cursor-pointer ${
              renderMode === "2d"
                ? "bg-[#63a4f7] text-white shadow-2xs"
                : "text-[#7a4b22] hover:bg-white/60"
            }`}
          >
            2D
          </button>
        </div>

        <button
          onClick={() => setIsFullWindow(!isFullWindow)}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#fdfbf7]/85 hover:bg-[#fdfbf7] backdrop-blur-md shadow-xs text-[13px] font-semibold text-[#7a4b22] cursor-pointer transition"
        >
          <span>{isFullWindow ? "手机竖屏" : "铺满窗口"}</span>
        </button>
      </div>

      {/* MAIN STAGE */}
      <div
        className={`relative overflow-hidden bg-gradient-to-b from-[#9dc0ec] via-[#bfd8f6] to-[#a9caf0] ${
          isFullWindow
            ? "w-screen h-screen"
            : "w-full max-w-[430px] h-[100dvh] sm:h-[92vh] sm:max-h-[900px] sm:rounded-[46px] sm:border-[6px] sm:border-white/90 sm:shadow-[0_24px_80px_rgba(56,89,138,0.22)]"
        }`}
      >
        {/* Frosty Window Sunlight */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="absolute -top-24 left-10 w-[82%] h-[62%] opacity-65 blur-2xl"
            style={{
              background:
                "linear-gradient(155deg, rgba(255,255,255,0.92) 0%, rgba(235,246,255,0.45) 55%, rgba(219,234,254,0) 100%)",
              transform: "skewX(-16deg)",
            }}
          />
        </div>

        {/* STATUS BAR */}
        <div className="relative z-20 px-7 pt-3 pb-0.5 flex items-center justify-between text-[14px] font-semibold text-[#1e293b]">
          <div className="flex items-center gap-1.5">
            <span>知山 KnowShan</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11.5px] text-[#334155]">
            <span>银鳕鱼 {store.pet.codfishCount}</span>
          </div>
        </div>

        {/* TOP HEADER ROW (名牌展示当前宠物名 pet.name，点击打开「性格波长 + 修改宠物名称」) */}
        <div className="relative z-20 px-4 pt-1.5 flex items-center justify-between gap-2.5 max-w-xl mx-auto">
          <button
            onClick={() => {
              if (drawer) setDrawer(null);
            }}
            className="w-11 h-11 rounded-full bg-[#fdfbf7]/95 shadow-[0_3px_10px_rgba(120,150,190,0.18)] flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="#c86d1f" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>

          {/* Center Nameplate Pill */}
          <button
            onClick={() => {
              setPetNameDraft(store.pet.name);
              setPetNameError(null);
              setEditingPetName(false);
              setDrawer("settings");
            }}
            className="flex-1 h-13 rounded-full bg-[#fdfbf7]/95 shadow-[0_3px_12px_rgba(120,150,190,0.16)] px-2.5 flex items-center justify-between gap-2 active:scale-[0.99] transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#e6f2fe] border-2 border-white overflow-hidden flex items-center justify-center shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${BASE_PATH}/kanshan-anim/wave.gif`} alt={petName} className="w-10 h-10 object-cover" />
              </div>
              <div className="text-left leading-snug min-w-0">
                <div className="text-[15px] font-bold text-[#784315] truncate">
                  {petName}
                </div>
                <div className="text-[11.5px] font-medium text-[#9e6534] truncate">
                  {store.persona.nickname} · {store.persona.mbti}
                </div>
              </div>
            </div>

            <svg viewBox="0 0 36 36" className="w-9 h-9 shrink-0">
              <circle cx="18" cy="18" r="14.5" fill="none" stroke="#e0f2fe" strokeWidth="3.2" />
              <circle cx="18" cy="18" r="14.5" fill="none" stroke="#4cc3f7" strokeWidth="3.2" strokeDasharray="74 100" strokeLinecap="round" />
              <circle cx="18" cy="18" r="10" fill="none" stroke="#fef3c7" strokeWidth="3.2" />
              <circle cx="18" cy="18" r="10" fill="none" stroke="#fbbf24" strokeWidth="3.2" strokeDasharray="50 100" strokeLinecap="round" />
              <circle cx="18" cy="18" r="5.5" fill="none" stroke="#ffedd5" strokeWidth="3.2" />
              <circle cx="18" cy="18" r="5.5" fill="none" stroke="#fb923c" strokeWidth="3.2" strokeDasharray="28 100" strokeLinecap="round" />
            </svg>
          </button>

          {/* Wardrobe Button */}
          <button
            onClick={() => setDrawer("wardrobe")}
            className="w-11 h-11 rounded-full bg-[#8fa8cb]/80 backdrop-blur-md shadow-[0_3px_10px_rgba(120,150,190,0.2)] flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0"
          >
            <svg viewBox="0 0 28 28" className="w-6 h-6">
              <path
                d="M9 6 L19 6 L24 9.5 L21.2 13.5 L19 12 L19 22.5 L9 22.5 L9 12 L6.8 13.5 L4 9.5 Z"
                fill="#fde047"
                stroke="#eab308"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        {/* SUB-HEADER ROW (经验值、当日触摸经验上限提示、已发布计数、银鳕鱼库存) */}
        <div className="relative z-20 px-4 pt-2 flex items-center justify-between gap-2 max-w-xl mx-auto">
          <button
            onClick={() => {
              if (!activeSnowball) {
                showToast(
                  withPetName(
                    "还没有问题雪球，先按住刘看山的黑鼻子录一段话并保存吧",
                    petName
                  )
                );
                return;
              }
              handleTapSnowballAction();
            }}
            title="查看问题雪球"
            className="w-10 h-10 rounded-full bg-[#fdfbf7]/95 shadow-[0_3px_10px_rgba(120,150,190,0.18)] flex items-center justify-center active:scale-95 transition cursor-pointer shrink-0"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-[#c86d1f]">
              <path d="M14 5v4C7 9 4 14 3 19c2.5-3.5 6-5.1 11-5.1V18l7-6.5L14 5z" />
            </svg>
          </button>

          <div className="flex items-center gap-1.5 flex-wrap justify-center">
            {/* 累计 XP 与每日触摸经验上限提示（第七节） */}
            <div className="h-7 pr-2.5 pl-0.5 rounded-full bg-[#92aacb]/70 backdrop-blur-md flex items-center gap-1.5">
              <div className="relative w-7 h-7 -ml-1 flex items-center justify-center">
                <svg viewBox="0 0 32 32" className="w-7 h-7 drop-shadow-2xs">
                  <path
                    d="M16 2.5l3.9 7.9 8.7 1.3-6.3 6.1 1.5 8.7L16 22.4l-7.8 4.1 1.5-8.7-6.3-6.1 8.7-1.3z"
                    fill="#facc15"
                    stroke="#f59e0b"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="absolute text-[10.5px] font-bold text-[#784315] mt-0.5">
                  {store.pet.level}
                </span>
              </div>
              <div className="w-7 h-2 rounded-full bg-slate-700/20 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-300 to-orange-400 rounded-full"
                  style={{ width: `${levelBarPct}%` }}
                />
              </div>
              <span className="text-[11.5px] font-bold text-white">
                {store.pet.exp} XP
              </span>
            </div>

            {/* 每日触摸经验额度 / 封顶状态显示 */}
            <div
              className={`h-7 px-2.5 rounded-full backdrop-blur-md flex items-center text-[11px] font-bold ${
                isTouchXpCapped
                  ? "bg-[#fef3c7]/92 text-[#92400e]"
                  : "bg-[#92aacb]/65 text-white"
              }`}
            >
              {isTouchXpCapped
                ? "今日触摸经验已达上限"
                : `触摸 ${store.pet.dailyTouchXp}/${DEMO_CONFIG.DAILY_TOUCH_XP_CAP}`}
            </div>

            {/* 已发布问题雪球数 */}
            <button
              onClick={() => setDrawer("replies")}
              className="h-7 pr-2.5 pl-1 rounded-full bg-[#92aacb]/65 backdrop-blur-md flex items-center gap-1 cursor-pointer"
              title="已发布的问题雪球"
            >
              <span className="w-5 h-5 rounded-full bg-[#fdfbf7] flex items-center justify-center shadow-2xs text-[10px] font-bold text-[#3b82f6]">
                问
              </span>
              <span className="text-[12px] font-bold text-white">
                {store.publishedAnswers.length}
              </span>
            </button>
          </div>

          <div className="w-10 h-10 shrink-0 pointer-events-none" aria-hidden="true" />
        </div>

        {/* LEFT VERTICAL BUTTONS */}
        <div className="absolute left-4 top-[178px] z-20 flex flex-col gap-3.5">
          <button
            onClick={() => {
              setPetNameDraft(store.pet.name);
              setPetNameError(null);
              setEditingPetName(false);
              setDrawer("settings");
            }}
            className="w-11 h-11 rounded-full bg-[#fdfbf7]/94 shadow-[0_3px_10px_rgba(120,150,190,0.18)] flex items-center justify-center active:scale-95 transition cursor-pointer"
            title="性格波长与宠物改名"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-[#c86d1f]">
              <path d="M12 2a2.4 2.4 0 0 1 2.2 1.5 2.4 2.4 0 0 1 2.7-.5 2.4 2.4 0 0 1 1.1 2.5 2.4 2.4 0 0 1 2.1 1.6 2.4 2.4 0 0 1-.6 2.7 2.4 2.4 0 0 1 .6 2.7 2.4 2.4 0 0 1-2.1 1.6 2.4 2.4 0 0 1-1.1 2.5 2.4 2.4 0 0 1-2.7-.5A2.4 2.4 0 0 1 12 22a2.4 2.4 0 0 1-2.2-1.5 2.4 2.4 0 0 1-2.7.5 2.4 2.4 0 0 1-1.1-2.5 2.4 2.4 0 0 1-2.1-1.6 2.4 2.4 0 0 1 .6-2.7 2.4 2.4 0 0 1-.6-2.7A2.4 2.4 0 0 1 6 5.1a2.4 2.4 0 0 1 1.1-2.5 2.4 2.4 0 0 1 2.7.5A2.4 2.4 0 0 1 12 2zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
            </svg>
          </button>

          <button
            onClick={() => setDrawer("replies")}
            className="relative w-11 h-11 rounded-full bg-[#fdfbf7]/94 shadow-[0_3px_10px_rgba(120,150,190,0.18)] flex items-center justify-center active:scale-95 transition cursor-pointer"
            title="发布记录与银鳕鱼回执"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-[#c86d1f]">
              <path d="M12 3a5 5 0 0 0-5 5v3.2L5.3 13.8a1 1 0 0 0 .8 1.6h11.8a1 1 0 0 0 .8-1.6L17 11.2V8a5 5 0 0 0-5-5zm-2 14a2 2 0 0 0 4 0h-4z" />
            </svg>
            {store.publishedAnswers.length > 0 && (
              <span className="absolute top-2 right-2.5 w-2.5 h-2.5 rounded-full bg-[#f97316] border-2 border-[#fdfbf7]" />
            )}
          </button>

          <button
            onClick={() => setDrawer("burrow")}
            className="w-11 h-11 rounded-full bg-[#fdfbf7]/94 shadow-[0_3px_10px_rgba(120,150,190,0.18)] flex items-center justify-center active:scale-95 transition cursor-pointer"
            title="私人树洞记录"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
              <rect x="6" y="4" width="13" height="16" rx="3" fill="#c86d1f" />
              <line x1="4.5" y1="8" x2="7.5" y2="8" stroke="#fdfbf7" strokeWidth="2" strokeLinecap="round" />
              <line x1="4.5" y1="12" x2="7.5" y2="12" stroke="#fdfbf7" strokeWidth="2" strokeLinecap="round" />
              <line x1="4.5" y1="16" x2="7.5" y2="16" stroke="#fdfbf7" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>

          <button
            onClick={() => {
              const next = renderMode === "3d" ? "2d" : "3d";
              setRenderMode(next);
              showToast(
                next === "2d" ? `已切换为 2D ${petName}` : `已切换为 3D ${petName}`
              );
            }}
            className="w-11 h-11 rounded-full bg-[#fdfbf7]/94 shadow-[0_3px_10px_rgba(120,150,190,0.18)] flex flex-col items-center justify-center active:scale-95 transition cursor-pointer"
          >
            <span className="text-[13px] font-bold text-[#c86d1f] leading-none">
              {renderMode === "3d" ? "2D" : "3D"}
            </span>
            <span className="text-[9px] font-semibold text-[#9e6534] mt-0.5 leading-none">
              画风
            </span>
          </button>
        </div>

        {/* TOAST & HEAD BUBBLE (推荐问题浏览气泡 / 有效录音完成即时回应气泡) */}
        {toast && (
          <div className="absolute top-[158px] left-1/2 -translate-x-1/2 z-30 max-w-[90%] px-4 py-1.5 rounded-full bg-[#334e68]/92 backdrop-blur-md text-white text-[12.5px] font-semibold shadow-md text-center">
            {toast}
          </div>
        )}

        <button
          onClick={() => setDrawer("burrow")}
          className={`absolute top-[198px] left-1/2 -translate-x-1/2 z-10 w-max ${
            isFullWindow ? "max-w-[268px] sm:max-w-[380px]" : "max-w-[248px]"
          } px-3.5 py-2 rounded-[22px] bg-[#fdfbf7]/95 hover:bg-[#fdfbf7] backdrop-blur-md shadow-[0_4px_16px_rgba(116,150,196,0.2)] flex items-start gap-2 text-left transition cursor-pointer`}
        >
          <span
            className={`mt-0.5 w-4.5 h-4.5 rounded-full ${
              voiceFeedbackBubble ? "bg-[#10b981]" : "bg-[#63a4f7]"
            } text-white text-[11px] font-bold flex items-center justify-center shrink-0`}
          >
            {voiceFeedbackBubble ? "✓" : "?"}
          </span>
          <span className="text-[13px] font-bold text-[#6e4720] leading-snug">
            {recorder.isRecording
              ? `${petName}正在认真听你说…（${recorder.elapsedSec}s / 松开结束）`
              : isHuntingTreasure
              ? `去雪原替你翻新物件咯…`
              : displayBubbleText}
          </span>
          <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-[#fdfbf7]/95 rotate-45" />
        </button>

        {/* FULL-BLEED 3D OR 2D STAGE */}
        <div className="absolute inset-0 z-0">
          {renderMode === "3d" ? (
            <KanShanStage3D
              pet={store.pet}
              hoardedItems={store.hoardedItems}
              activeSnowball={activeSnowball}
              isRollingSnowball={isRollingSnowball}
              rollProgress={rollProgress}
              activeReaction={activeReaction}
              isHuntingTreasure={isHuntingTreasure}
              isRecordingNose={recorder.isRecording}
              isPressingNose={recorder.isPressing}
              recordingSec={recorder.elapsedSec}
              onTouchZone={handleTouchZone}
              onNosePointerDown={() => recorder.beginHold("nose")}
              onTapSnowballAction={handleTapSnowballAction}
              onSelectHoardItem={(item) => {
                setSelectedHoard(item);
                setDrawer("treasure");
              }}
              shouldSuppressClick={recorder.shouldSuppressFollowupClick}
            />
          ) : (
            <KanShanStage2D
              pet={store.pet}
              hoardedItems={store.hoardedItems}
              activeSnowball={activeSnowball}
              isRollingSnowball={isRollingSnowball}
              rollProgress={rollProgress}
              activeReaction={activeReaction}
              isHuntingTreasure={isHuntingTreasure}
              isRecordingNose={recorder.isRecording}
              isPressingNose={recorder.isPressing}
              recordingSec={recorder.elapsedSec}
              onTouchZone={handleTouchZone}
              onNosePointerDown={() => recorder.beginHold("nose")}
              onTapSnowballAction={handleTapSnowballAction}
              onSelectHoardItem={(item) => {
                setSelectedHoard(item);
                setDrawer("treasure");
              }}
              shouldSuppressClick={recorder.shouldSuppressFollowupClick}
            />
          )}
        </div>

        {/* RIGHT PILL (喂食银鳕鱼 + 树洞) */}
        <div className="absolute right-4 top-[250px] z-20 w-[64px] py-3.5 rounded-full bg-white/62 backdrop-blur-md border border-white/75 shadow-[0_6px_24px_rgba(125,158,200,0.18)] flex flex-col items-center gap-4">
          <button
            onClick={handleFeedCodfish}
            className="relative flex flex-col items-center gap-1 active:scale-95 transition cursor-pointer"
            title={
              store.pet.codfishCount > 0
                ? `消耗 1 条银鳕鱼喂给${petName}`
                : "发布一个雪球，就能获得银鳕鱼"
            }
          >
            <svg viewBox="0 0 40 40" className="w-10 h-10">
              <ellipse cx="20" cy="14" rx="11" ry="4.5" fill="#fdba74" />
              <path d="M8 15 L11 29 C11.5 31.5 28.5 31.5 29 29 L32 15 Z" fill="#f97316" />
              <ellipse cx="20" cy="14.5" rx="8.5" ry="3" fill="#9a3412" />
              <circle cx="20" cy="23.5" r="2.3" fill="#fff7ed" />
              <circle cx="16.8" cy="20.5" r="1.1" fill="#fff7ed" />
              <circle cx="20" cy="19.5" r="1.1" fill="#fff7ed" />
              <circle cx="23.2" cy="20.5" r="1.1" fill="#fff7ed" />
            </svg>
            <span
              className={`absolute -top-0.5 -right-1 min-w-[18px] px-1 rounded-full text-white text-[10px] font-bold text-center ${
                store.pet.codfishCount > 0 ? "bg-[#0284c7]" : "bg-[#94a3b8]"
              }`}
            >
              {store.pet.codfishCount}
            </span>
            <span className="text-[12.5px] font-bold text-[#784315]">喂食</span>
          </button>

          <button
            onClick={() => setDrawer("burrow")}
            className="flex flex-col items-center gap-1 active:scale-95 transition cursor-pointer"
          >
            <svg viewBox="0 0 40 40" className="w-10 h-10">
              <circle cx="24" cy="17" r="9.5" fill="#60a5fa" />
              <circle cx="22" cy="16" r="1.1" fill="#1e3a8a" />
              <circle cx="26" cy="16" r="1.1" fill="#1e3a8a" />
              <circle cx="16" cy="23" r="9.5" fill="#f472b6" />
              <circle cx="14" cy="22.5" r="1.1" fill="#831843" />
              <circle cx="18" cy="22.5" r="1.1" fill="#831843" />
            </svg>
            <span className="text-[12.5px] font-bold text-[#784315]">树洞</span>
          </button>
        </div>

        {/* BOTTOM SNOW DOME (`出门`) */}
        <div
          onClick={handleGoOutdoors}
          className="absolute -bottom-8 left-[-10%] right-[-10%] h-38 z-20 rounded-t-[100%] bg-gradient-to-b from-white/55 via-white/78 to-white/94 backdrop-blur-md border-t border-white/85 flex flex-col items-center pt-3 cursor-pointer hover:from-white/70 active:scale-[0.99] transition"
        >
          <div className="w-8 h-1 rounded-full bg-white mb-2.5" />
          <div className="relative">
            <svg
              viewBox="0 0 48 48"
              className={`w-12 h-12 drop-shadow-2xs transition-transform duration-500 ${
                isHuntingTreasure ? "rotate-180 scale-110" : ""
              }`}
            >
              <circle cx="24" cy="24" r="19" fill="#93d5ff" />
              <path
                d="M14 14 C18 13, 22 16, 21 21 C20 25, 14 26, 12 31 C9 27, 9 19, 14 14 Z"
                fill="#6ee7b7"
              />
              <path
                d="M28 11 C34 12, 39 18, 38 25 C36 30, 31 28, 29 34 C26 32, 26 24, 29 20 C31 17, 26 14, 28 11 Z"
                fill="#6ee7b7"
              />
            </svg>
            <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-[#facc15] border-2 border-white shadow-2xs" />
          </div>
          <span className="text-[14px] font-bold text-[#784315] mt-0.5">
            {isHuntingTreasure ? "寻宝中…" : "出门"}
          </span>
        </div>

        {/* ============================================================= */}
        {/* PURE QUESTION SNOWBALL REVIEW & PUBLISH SHEET                 */}
        {/* ============================================================= */}
        {drawer === "snowman" && (
          <SnowballCreationSheet
            store={store}
            initialSnowballId={selectedSnowballId}
            onClose={() => setDrawer(null)}
            onStoreChange={setStore}
            onPublishRewardSuccess={(nextStore) => {
              setStore(nextStore);
              triggerStageReaction("body_happy_hop");
              showToast("雪球已发布，获得 1 条银鳕鱼");
            }}
            showToast={showToast}
          />
        )}

        {/* ============================================================= */}
        {/* BURROW CHAT MODAL (共享按住说话逻辑 + 仅有效录音可团成雪球)   */}
        {/* ============================================================= */}
        {drawer === "burrow" && (
          <BurrowChatModal
            store={store}
            isFullWindow={isFullWindow}
            isRecordingShared={recorder.isRecording}
            isPressingShared={recorder.isPressing}
            recordingSecShared={recorder.elapsedSec}
            onHoldSpeakStart={(sessionId) => recorder.beginHold("burrow", sessionId)}
            onStoreChange={setStore}
            onClose={() => setDrawer(null)}
            onPackLinkedVoiceSnowball={(snowballId) => {
              setSelectedSnowballId(snowballId);
              setDrawer("snowman");
            }}
            showToast={showToast}
          />
        )}

        {/* ============================================================= */}
        {/* VOICE TRANSCRIPT PREVIEW & SAVE SHEET (第三节第 3 条)         */}
        {/* ============================================================= */}
        {drawer === "voice_preview" && pendingCapture && (
          <div className="absolute inset-0 z-40 bg-[#273e59]/25 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[432px] rounded-t-[34px] sm:rounded-[32px] bg-[#f9fbff]/98 border border-white shadow-2xl p-5 pb-6 space-y-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`${BASE_PATH}/kanshan-anim/wave.gif`}
                    alt=""
                    className="w-10 h-10 rounded-full bg-[#e6f2fe] object-cover shrink-0"
                  />
                  <div>
                    <div className="text-[14.5px] font-bold text-[#6e4720]">
                      我听见啦。你可以先看看我记下了什么。
                    </div>
                    <div className="text-[11.5px] text-[#6e829a] mt-0.5">
                      时长 {pendingCapture.durationSec} 秒 · 点「保存记录」后才会写入树洞并整理雪球
                    </div>
                  </div>
                </div>
              </div>

              {/* 原声回放与转写状态 */}
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[16px] bg-[#edf4fc]">
                <div className="flex items-center gap-2 text-[12px] font-bold text-[#3b6eb5]">
                  {pendingCapture.audioUrl ? (
                    <button
                      onClick={() => {
                        if (previewPlaying) {
                          previewAudioRef.current?.pause();
                          setPreviewPlaying(false);
                          return;
                        }
                        const audio = new Audio(pendingCapture.audioUrl);
                        previewAudioRef.current = audio;
                        setPreviewPlaying(true);
                        audio.onended = () => setPreviewPlaying(false);
                        audio.play().catch(() => setPreviewPlaying(false));
                      }}
                      className="cursor-pointer hover:underline"
                    >
                      {previewPlaying ? "■ 停止播放" : `▶ 回放原声（${pendingCapture.durationSec}"）`}
                    </button>
                  ) : (
                    <span>已采集语音片段</span>
                  )}
                </div>
                {pendingCapture.isSimulatedTranscript ? (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10.5px] font-bold">
                    演示模拟转写（非真实识别）
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-white text-[#4a7ec7] text-[10.5px] font-semibold">
                    {pendingCapture.transcribeStatus === "ready"
                      ? "实时语音转写"
                      : "待补充/重试转写"}
                  </span>
                )}
              </div>

              {/* 转写失败提示与「重试转写」入口 */}
              {pendingCapture.transcribeStatus === "failed" && (
                <div className="p-3 rounded-[16px] bg-[#fffbeb] border border-[#fde68a] space-y-2">
                  <div className="text-[12px] text-[#92400e] leading-snug">
                    {pendingCapture.errorMessage}
                  </div>
                  <button
                    disabled={retryingAsr}
                    onClick={async () => {
                      setRetryingAsr(true);
                      try {
                        const updated = await recorder.retryTranscribeCapture(pendingCapture);
                        setPendingCapture(updated);
                      } finally {
                        setRetryingAsr(false);
                      }
                    }}
                    className="px-3 py-1 rounded-full bg-[#f59e0b] text-white text-[11.5px] font-bold cursor-pointer"
                  >
                    {retryingAsr ? "正在重试转写…" : "重试转写"}
                  </button>
                </div>
              )}

              {/* 转写文本预览与手动纠正框 */}
              <div className="space-y-1">
                <label className="text-[12px] font-bold text-[#5a4636]">
                  转写内容预览（可自由修改纠正，为空无法保存）
                </label>
                <textarea
                  rows={3}
                  value={pendingCapture.transcript}
                  onChange={(e) =>
                    setPendingCapture({
                      ...pendingCapture,
                      transcript: e.target.value,
                    })
                  }
                  placeholder="在这里查看或补充你刚才说的原话…"
                  className="w-full rounded-[18px] bg-white border border-[#dbe8f8] p-3 text-[13.5px] text-[#3f3125] focus:outline-none focus:ring-2 focus:ring-[#93c5fd]"
                />
              </div>

              {/* 独立明确标注的演示模拟转写辅助填充（绝不默认冒充真实识别） */}
              <div className="space-y-1.5 pt-0.5">
                <div className="text-[11px] font-semibold text-[#7f92a8]">
                  若浏览器未开启语音识别，可选用带独立标识的演示模拟转写测试：
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SIMULATED_ASR_SAMPLES.map((sample, i) => (
                    <button
                      key={i}
                      onClick={() =>
                        setPendingCapture({
                          ...pendingCapture,
                          transcript: sample.text,
                          isSimulatedTranscript: true,
                          transcribeStatus: "ready",
                          errorMessage: undefined,
                        })
                      }
                      className="px-2.5 py-1 rounded-full bg-[#fff9eb] hover:bg-[#fef3c7] border border-[#fde68a] text-[11px] font-semibold text-[#92400e] cursor-pointer"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 操作区：取消 / 重录 / 保存记录 */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  onClick={handleCancelVoicePreview}
                  className="px-3.5 py-2.5 rounded-full bg-[#eef3fa] hover:bg-[#e2ebf7] text-[#647890] text-[12.5px] font-bold cursor-pointer"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    if (pendingCapture.audioUrl) URL.revokeObjectURL(pendingCapture.audioUrl);
                    setPendingCapture(null);
                    setDrawer(
                      pendingCapture.entrySource === "burrow" ? "burrow" : null
                    );
                    showToast("已清空当前预览，请重新按住说话录制");
                  }}
                  className="px-3.5 py-2.5 rounded-full bg-white border border-[#cbd5e1] text-[#475569] text-[12.5px] font-bold cursor-pointer"
                >
                  重录
                </button>
                <button
                  disabled={!pendingCapture.transcript.trim()}
                  onClick={handleConfirmSaveVoiceRecord}
                  className="flex-1 py-2.5 rounded-full bg-[#3b82f6] hover:bg-[#2563eb] disabled:opacity-40 text-white text-[13.5px] font-bold shadow-sm cursor-pointer transition"
                >
                  保存记录
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================= */}
        {/* WARDROBE / TREASURE / REPLIES / SETTINGS (含宠物改名与联调面板) */}
        {/* ============================================================= */}
        {drawer &&
          drawer !== "snowman" &&
          drawer !== "burrow" &&
          drawer !== "voice_preview" && (
            <div
              className="absolute inset-0 z-40 bg-[#334e68]/18 backdrop-blur-[2px] flex items-end justify-center"
              onClick={() => setDrawer(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg rounded-t-[36px] bg-[#f9fbff]/98 backdrop-blur-xl border-t border-white shadow-[0_-12px_40px_rgba(65,98,145,0.18)] p-5 pb-7 max-h-[76%] overflow-y-auto space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`${BASE_PATH}/kanshan-anim/idle.gif`}
                      alt=""
                      className="w-9 h-9 object-contain"
                    />
                    <span className="text-[16px] font-bold text-[#6e4720]">
                      {drawer === "wardrobe" && `${petName}的小衣柜`}
                      {drawer === "treasure" && (selectedHoard?.itemName || "屋里发光的小物件")}
                      {drawer === "replies" && "已发布问题与银鳕鱼账本"}
                      {drawer === "settings" && "性格波长与宠物改名"}
                    </span>
                  </div>
                  <button
                    onClick={() => setDrawer(null)}
                    className="w-8 h-8 rounded-full bg-[#e8f0fa] flex items-center justify-center text-[#6e829a] cursor-pointer"
                  >
                    <svg viewBox="0 0 20 20" className="w-4 h-4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                      <line x1="5" y1="5" x2="15" y2="15" />
                      <line x1="15" y1="5" x2="5" y2="15" />
                    </svg>
                  </button>
                </div>

                {/* 小衣柜 */}
                {drawer === "wardrobe" && (
                  <div className="grid grid-cols-3 gap-2.5">
                    {accessories.map((item) => {
                      const equipped = store.pet.equippedItems.includes(item.id);
                      const unlocked = store.pet.unlockedItems.includes(item.id);
                      const canAfford = store.pet.exp >= item.costExp;
                      return (
                        <button
                          key={item.id}
                          disabled={!unlocked && !canAfford}
                          onClick={() => postState({ action: "toggle_accessory", itemId: item.id })}
                          className={`p-3.5 rounded-[22px] text-center flex flex-col items-center gap-1.5 transition cursor-pointer ${
                            equipped
                              ? "bg-[#e1effe] ring-2 ring-[#7cb4f8]"
                              : unlocked || canAfford
                              ? "bg-white/90 shadow-xs hover:bg-white"
                              : "bg-slate-100/70 opacity-50"
                          }`}
                        >
                          <ItemVectorIcon id={item.id} />
                          <span className="text-[13px] font-bold text-[#5a4636] line-clamp-1">
                            {item.name}
                          </span>
                          <span className="text-[11px] font-medium text-[#8b9bb0]">
                            {equipped ? "穿戴中" : unlocked ? "换上" : `${item.costExp} XP`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 散落小物件 */}
                {drawer === "treasure" && selectedHoard && (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-[22px] bg-gradient-to-r from-[#fff9db] via-[#fef5c8] to-[#edf6ff] border border-[#fde68a]/80 flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-white/95 shadow-2xs flex items-center justify-center shrink-0">
                        <ItemVectorIcon id={selectedHoard.emoji || selectedHoard.id} />
                      </div>
                      <div className="leading-snug">
                        <div className="text-[12px] font-bold text-[#b46914]">
                          {petName}从外面衔回屋里的小物件
                        </div>
                        <div className="text-[13px] text-[#5c4a3a] mt-0.5">
                          {withPetName(selectedHoard.reason, petName)}
                        </div>
                      </div>
                    </div>

                    <div className="p-4 rounded-[22px] bg-white shadow-xs space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[12px] text-[#7c8da3]">
                        <span className="font-semibold text-[#528be0]">{selectedHoard.author}</span>
                        <span>知乎内容卡片</span>
                      </div>
                      <div className="text-[15px] font-bold text-[#4c3b2e] leading-snug">
                        {selectedHoard.postTitle}
                      </div>
                      <p className="text-[13px] text-[#64758b] leading-relaxed">
                        {selectedHoard.excerpt}
                      </p>
                      <div className="pt-1 flex items-center justify-between">
                        <a
                          href={selectedHoard.zhihuUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-4 py-2 rounded-full bg-[#e8f2ff] hover:bg-[#dbeafe] text-[13px] font-bold text-[#3b7dd8] transition"
                        >
                          翻开原帖看看 ›
                        </a>
                        <button
                          onClick={() => {
                            setDrawer(null);
                            handleGoOutdoors();
                          }}
                          className="text-[12px] font-semibold text-[#9a6b3b] hover:text-[#784315] cursor-pointer"
                        >
                          让{petName}再出门换一批
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* 已发布问题记录与银鳕鱼收支明细 */}
                {drawer === "replies" && (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-[18px] bg-[#edf5ff] flex items-center justify-between">
                      <span className="text-[13px] font-bold text-[#2b6cb0]">
                        当前银鳕鱼库存：{store.pet.codfishCount} 条
                      </span>
                      <span className="text-[11.5px] text-[#5c7ea8]">
                        累计收支记录 {store.codfishLedger.length} 笔
                      </span>
                    </div>

                    {store.codfishLedger.length > 0 && (
                      <div className="p-3 rounded-[18px] bg-white border border-[#e2ecf9] space-y-1.5">
                        <div className="text-[12px] font-bold text-[#5a4636]">银鳕鱼收支明细</div>
                        {store.codfishLedger.slice(0, 6).map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between text-[11.5px] py-1 border-b border-slate-100 last:border-0"
                          >
                            <span className="text-[#4c3b2e] truncate pr-2">{entry.note}</span>
                            <span
                              className={`font-bold shrink-0 ${
                                entry.delta > 0 ? "text-[#059669]" : "text-[#d97706]"
                              }`}
                            >
                              {entry.delta > 0 ? `+${entry.delta}` : entry.delta}（余 {entry.balanceAfter}）
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {store.publishedAnswers.length > 0 ? (
                      store.publishedAnswers.map((ans) => (
                        <div
                          key={ans.id}
                          className="p-4 rounded-[22px] bg-[#fff9ed] border border-[#fde68a]/70 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[12px] font-bold text-[#9a5b25]">
                              {ans.publishMode === "zhihu_api"
                                ? "真实发问回执 · 银鳕鱼 +1"
                                : "Demo 模拟发布 · 银鳕鱼 +1"}
                            </span>
                            <span className="text-[11px] text-[#a38b73]">{ans.createdAt}</span>
                          </div>
                          <div className="text-[13.5px] font-bold text-[#4c3b2e]">
                            {ans.questionTitle}
                          </div>
                          {ans.content && (
                            <p className="text-[12px] text-[#6e5a49]">{ans.content}</p>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="p-4 rounded-[22px] bg-white text-[13px] text-[#6e7f94]">
                        还没有发布过问题雪球。按住{petName}的黑鼻子录一段话并保存，滚出雪球后确认发布即可兑换 1 条银鳕鱼。
                      </div>
                    )}
                  </div>
                )}

                {/* 性格波长面板 + 修改宠物名称 + 联调验收工具（第六节 & 第九节） */}
                {drawer === "settings" &&
                  (() => {
                    const allMbti = MBTI_MENU_GROUPS.flatMap((g) => g.items);
                    const curItem =
                      allMbti.find((m) => m.code === store.persona.mbti) || allMbti[0];
                    return (
                      <div className="space-y-3.5">
                        {/* 六：修改宠物名称入口（独立于用户昵称与 MBTI） */}
                        <div className="p-4 rounded-[22px] bg-white shadow-xs border border-[#e3eefb] space-y-2.5">
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="text-[12px] font-semibold text-[#7c8da3]">
                                当前宠物名称（独立存储，用户昵称：{store.persona.nickname}）
                              </div>
                              <div className="text-[15px] font-bold text-[#4c3b2e] mt-0.5">
                                {store.pet.name}
                              </div>
                            </div>
                            {!editingPetName && (
                              <button
                                onClick={() => {
                                  setPetNameDraft(store.pet.name);
                                  setPetNameError(null);
                                  setEditingPetName(true);
                                }}
                                className="px-3.5 py-1.5 rounded-full bg-[#e8f2ff] hover:bg-[#dbeafe] text-[#2563eb] text-[12px] font-bold cursor-pointer"
                              >
                                修改宠物名称
                              </button>
                            )}
                          </div>

                          {editingPetName && (
                            <div className="space-y-2 pt-1 border-t border-[#eef4fb]">
                              <input
                                value={petNameDraft}
                                onChange={(e) => {
                                  setPetNameDraft(e.target.value);
                                  if (petNameError) setPetNameError(null);
                                }}
                                placeholder="请输入 1–12 位中文、字母或数字…"
                                className="w-full rounded-[14px] bg-[#f8fbff] border border-[#cbd5e1] px-3.5 py-2 text-[14px] font-bold text-[#3f3125] focus:outline-none focus:ring-2 focus:ring-[#63a4f7]"
                              />
                              {petNameError && (
                                <div className="text-[12px] font-semibold text-[#dc2626]">
                                  {petNameError}
                                </div>
                              )}
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={handleCancelPetName}
                                  className="px-3.5 py-1.5 rounded-full bg-[#eef3fa] text-[#647890] text-[12px] font-bold cursor-pointer"
                                >
                                  取消
                                </button>
                                <button
                                  onClick={handleSavePetName}
                                  className="px-4 py-1.5 rounded-full bg-[#3b82f6] text-white text-[12px] font-bold cursor-pointer"
                                >
                                  保存名称
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* 16 型 MBTI 性格波长选择 */}
                        <div className="rounded-[22px] bg-white shadow-xs border border-[#e3eefb] overflow-hidden">
                          <button
                            onClick={() => setMbtiMenuOpen(!mbtiMenuOpen)}
                            className="w-full px-4 py-3 flex items-center justify-between gap-2 hover:bg-[#f6faff] transition cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 text-left">
                              <span className="px-2.5 py-1 rounded-xl bg-[#63a4f7] text-white text-[12px] font-bold">
                                {curItem.code}
                              </span>
                              <div>
                                <div className="text-[13px] font-bold text-[#4c3b2e]">
                                  性格波长 · {curItem.title}
                                </div>
                                <div className="text-[11px] text-[#8496ab]">{curItem.desc}</div>
                              </div>
                            </div>
                            <span className="text-[12px] font-semibold text-[#528be0]">
                              {mbtiMenuOpen ? "收起" : "切换 MBTI"}
                            </span>
                          </button>

                          {mbtiMenuOpen && (
                            <div className="border-t border-[#edf3fc] max-h-48 overflow-y-auto px-2.5 py-2 space-y-2.5 bg-[#fbfdff]">
                              {MBTI_MENU_GROUPS.map((grp) => (
                                <div key={grp.group} className="space-y-1">
                                  <div className="px-2 text-[11px] font-bold text-[#8ea2ba]">
                                    {grp.group}
                                  </div>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {grp.items.map((item) => {
                                      const active = store.persona.mbti === item.code;
                                      return (
                                        <button
                                          key={item.code}
                                          onClick={() => {
                                            postState({ action: "update_persona", mbti: item.code });
                                            setMbtiMenuOpen(false);
                                            showToast(`已切换为 ${item.code} · ${item.title}`);
                                          }}
                                          className={`px-3 py-2 rounded-[14px] flex items-center justify-between text-left transition cursor-pointer ${
                                            active
                                              ? "bg-[#e3f0ff] ring-1.5 ring-[#63a4f7]"
                                              : "bg-white hover:bg-[#f2f7fe] border border-[#eef4fb]"
                                          }`}
                                        >
                                          <div className="min-w-0">
                                            <span className="text-[12px] font-bold text-[#4c3b2e]">
                                              {item.code} · {item.title}
                                            </span>
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* 联调验收开关与银鳕鱼收支查看（方便按第九节验收顺序自检异常分支） */}
                        <div className="p-3.5 rounded-[20px] bg-[#f4f8fd] border border-[#e2ecf9] space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[12px] font-bold text-[#475569]">
                              联调验收异常路径模拟开关
                            </span>
                            <button
                              onClick={() => setLedgerOpen(!ledgerOpen)}
                              className="text-[11px] font-semibold text-[#3b82f6] cursor-pointer"
                            >
                              {ledgerOpen ? "收起收支" : `银鳕鱼明细 (${store.codfishLedger.length})`}
                            </button>
                          </div>

                          <label className="flex items-center justify-between text-[12px] text-[#5a6f86] cursor-pointer">
                            <span>模拟下一次语音转写失败</span>
                            <input
                              type="checkbox"
                              checked={Boolean(store.qaFlags?.failNextTranscribe)}
                              onChange={async (e) =>
                                setStore(await apiSetQaFlags({ failNextTranscribe: e.target.checked }))
                              }
                              className="accent-[#3b82f6]"
                            />
                          </label>
                          <label className="flex items-center justify-between text-[12px] text-[#5a6f86] cursor-pointer">
                            <span>模拟下一次雪球问题整理失败</span>
                            <input
                              type="checkbox"
                              checked={Boolean(store.qaFlags?.failNextOrganize)}
                              onChange={async (e) =>
                                setStore(await apiSetQaFlags({ failNextOrganize: e.target.checked }))
                              }
                              className="accent-[#3b82f6]"
                            />
                          </label>
                          <label className="flex items-center justify-between text-[12px] text-[#5a6f86] cursor-pointer">
                            <span>模拟下一次问题发布失败</span>
                            <input
                              type="checkbox"
                              checked={Boolean(store.qaFlags?.failNextPublish)}
                              onChange={async (e) =>
                                setStore(await apiSetQaFlags({ failNextPublish: e.target.checked }))
                              }
                              className="accent-[#3b82f6]"
                            />
                          </label>

                          <div className="pt-1.5 border-t border-[#e2ecf9]">
                            <button
                              onClick={() => {
                                handleValidCaptureReady({
                                  entrySource: "nose",
                                  durationSec: 4,
                                  transcript: "",
                                  isSimulatedTranscript: true,
                                  transcribeStatus: "ready",
                                });
                              }}
                              className="w-full py-1.5 px-3 rounded-full bg-white hover:bg-[#eef5ff] border border-[#cbd5e1] text-[11.5px] font-bold text-[#3b6eb5] cursor-pointer transition"
                            >
                              无麦克风设备联调：打开演示语音转写预览
                            </button>
                          </div>

                          {ledgerOpen && (
                            <div className="pt-1.5 border-t border-[#e2ecf9] space-y-1 text-[11px] text-[#5a6f86]">
                              {store.codfishLedger.length === 0 ? (
                                <div>暂无银鳕鱼收支记录（当前库存 0）</div>
                              ) : (
                                store.codfishLedger.map((l) => (
                                  <div key={l.id} className="flex justify-between">
                                    <span className="truncate pr-2">{l.note}</span>
                                    <span className="font-bold">
                                      {l.delta > 0 ? `+${l.delta}` : l.delta} → 余{l.balanceAfter}
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          )}
                        </div>

                        <button
                          onClick={async () => {
                            const fresh = await apiResetZeroSession();
                            setStore(fresh);
                            setPetNameDraft(fresh.pet.name);
                            setDrawer(null);
                            showToast("已开启全新零库存验收会话");
                          }}
                          className="w-full py-2.5 rounded-full bg-[#edf3fa] hover:bg-[#e1ecf8] text-[13px] font-bold text-[#647890] cursor-pointer"
                        >
                          重置为新会话（零库存验收起点）
                        </button>
                      </div>
                    );
                  })()}
              </div>
            </div>
          )}
      </div>
    </div>
  );
}
