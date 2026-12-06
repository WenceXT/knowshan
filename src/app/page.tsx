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
  CornerSnowball,
  HoardedItem,
  KnowShanStore,
  TouchReactionId,
  TouchZone,
} from "@/types/knowshan";
import KanShanStage2D from "@/components/KanShanStage2D";
import SnowballCreationSheet from "@/components/SnowballCreationSheet";
import BurrowChatModal from "@/components/BurrowChatModal";
import {
  apiConnectZhihuOpenPlatform,
  apiDisconnectZhihuOpenPlatform,
  apiFeedCodfish,
  apiGetState,
  apiMarkCornerSnowballRead,
  apiPostState,
  apiResetSession,
  apiSaveVoiceToMemoryPool,
  apiSelectChatSession,
  apiSpawnCornerSnowball,
  apiToggleDiaryReminder,
  apiTouchZone,
  apiUpdatePetName,
  subscribeCrossTabStore,
} from "@/lib/client-api";
import {
  checkServerZhihuStatus,
  getStoredZhihuKey,
} from "@/lib/zhihu-api";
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
    { id: "cheek_puff_shy", label: "鼓起腮帮子害羞地缩了一下" },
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
  const [burrowInitialTab, setBurrowInitialTab] = useState<"sessions" | "doll_voices">("sessions");
  const [activeCornerBallId, setActiveCornerBallId] = useState<string | null>(null);

  const [isFullWindow, setIsFullWindow] = useState(true);
  const [renderMode, setRenderMode] = useState<"3d" | "2d">("3d");

  const [toast, setToast] = useState<string | null>(null);
  // 左下角雪球刚长出来时的安静微提示（不弹窗、不打断用户）
  const [cornerWhisperHint, setCornerWhisperHint] = useState<string | null>(null);
  const [justSpawnedBallId, setJustSpawnedBallId] = useState<string | null>(null);

  const [selectedHoard, setSelectedHoard] = useState<HoardedItem | null>(null);
  const [activeReaction, setActiveReaction] = useState<{
    id: TouchReactionId;
    seq: number;
  } | null>(null);
  const [isFeedingLocked, setIsFeedingLocked] = useState(false);
  const [isHuntingTreasure, setIsHuntingTreasure] = useState(false);

  const [pendingCapture, setPendingCapture] = useState<PendingVoiceCapture | null>(null);

  // 宠物改名状态
  const [editingPetName, setEditingPetName] = useState(false);
  const [petNameDraft, setPetNameDraft] = useState("");
  const [petNameError, setPetNameError] = useState<string | null>(null);
  const [mbtiMenuOpen, setMbtiMenuOpen] = useState(false);

  // 知乎开放平台 (developer.zhihu.com) 官方 API Key 状态
  const [zhihuKeyInput, setZhihuKeyInput] = useState("");
  const [zhihuConnected, setZhihuConnected] = useState(false);
  const [isConnectingZhihu, setIsConnectingZhihu] = useState(false);
  const [zhihuStatusMsg, setZhihuStatusMsg] = useState<string | null>(null);

  const reactionSeqRef = useRef(0);
  const lastTouchMsRef = useRef(0);
  const lastReactionByZoneRef = useRef<Partial<Record<TouchZone, TouchReactionId>>>({});

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const triggerStageReaction = useCallback((id: TouchReactionId) => {
    reactionSeqRef.current += 1;
    setActiveReaction({ id, seq: reactionSeqRef.current });
  }, []);

  // 安静生长一颗左下角雪球（最多堆 3 颗，超过就等用户处理）
  const triggerQuietCornerSpawn = useCallback(() => {
    const res = apiSpawnCornerSnowball();
    if (res.spawned) {
      setStore(res.store);
      setJustSpawnedBallId(res.spawned.id);
      setCornerWhisperHint("结出了一颗新雪球");
      setTimeout(() => {
        setCornerWhisperHint((prev) => (prev === "结出了一颗新雪球" ? null : prev));
      }, 3600);
      setTimeout(() => {
        setJustSpawnedBallId((prev) => (prev === res.spawned?.id ? null : prev));
      }, 1200);
    }
  }, []);

  useEffect(() => {
    const savedKey = getStoredZhihuKey();
    if (savedKey) {
      setZhihuKeyInput(savedKey);
      setZhihuConnected(true);
    } else {
      checkServerZhihuStatus().then((ok) => {
        if (ok) {
          setZhihuConnected(true);
          setZhihuStatusMsg("已通过服务端环境变量自动接入知乎开放平台（真题匹配与知乎直答已就绪）");
        }
      });
    }
    apiGetState().then((d) => {
      setStore(d.store);
      setAccessories(d.accessories || []);
      setPetNameDraft(d.store.pet.name);
      if (d.store?.hoardedItems?.[0]) setSelectedHoard(d.store.hoardedItems[0]);
    });

    const unsub = subscribeCrossTabStore((next) => setStore(next));
    return unsub;
  }, []);

  // 时间节奏生长雪球：
  // 1) 若当前左下角为空，打开页面 3.2 秒后轻柔长出第 1 颗（让用户自然看到出现微动画，不弹窗打断）
  // 2) 此后严格按每 1 分钟（60 秒）长出 1 颗，最多堆满 3 颗自动暂停，等待用户处理后再继续生长
  useEffect(() => {
    if (!store) return;

    let firstTimer: ReturnType<typeof setTimeout> | null = null;
    if (store.cornerSnowballs.length === 0) {
      firstTimer = setTimeout(() => {
        triggerQuietCornerSpawn();
      }, DEMO_CONFIG.FIRST_CORNER_SNOWBALL_DELAY_MS);
    }

    const minuteIv = setInterval(() => {
      triggerQuietCornerSpawn();
    }, DEMO_CONFIG.CORNER_SNOWBALL_INTERVAL_MS);

    return () => {
      if (firstTimer) clearTimeout(firstTimer);
      clearInterval(minuteIv);
    };
  }, [store?.cornerSnowballs.length, Boolean(store), triggerQuietCornerSpawn]);

  const handleShortNoseTap = useCallback(async () => {
    if (isFeedingLocked) return;
    triggerStageReaction("nose_wrinkle_blink");
    const res = await apiTouchZone("nose");
    setStore(res.store);
    showToast("按住黑鼻子可以跟我说悄悄话哦");
  }, [isFeedingLocked, showToast, triggerStageReaction]);

  const handleValidCaptureReady = useCallback((capture: PendingVoiceCapture) => {
    setPendingCapture(capture);
    setDrawer("voice_preview");
  }, []);

  const recorder = useHoldVoiceRecorder({
    onShortNoseTap: handleShortNoseTap,
    onValidCaptureReady: handleValidCaptureReady,
    onStatusBanner: (msg) => showToast(msg),
  });

  const handleTouchZone = useCallback(
    async (zone: TouchZone) => {
      if (
        recorder.isRecording ||
        recorder.isPressing ||
        recorder.shouldSuppressFollowupClick() ||
        isFeedingLocked
      ) {
        return;
      }

      const now = Date.now();
      if (now - lastTouchMsRef.current < DEMO_CONFIG.TOUCH_COOLDOWN_MS) return;
      lastTouchMsRef.current = now;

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
    },
    [handleShortNoseTap, isFeedingLocked, recorder, triggerStageReaction]
  );

  // 点击左下角的某颗雪球：标记已读并打开 AI 预先整理好的想法面板
  const handleOpenCornerSnowball = (ball: CornerSnowball) => {
    const next = apiMarkCornerSnowballRead(ball.id);
    setStore(next);
    setActiveCornerBallId(ball.id);
    setDrawer("snowman");
  };

  const handleFeedCodfish = () => {
    if (isFeedingLocked || recorder.isRecording) return;
    const res = apiFeedCodfish();
    setStore(res.store);
    showToast(res.message);
    if (res.ok) {
      setIsFeedingLocked(true);
      triggerStageReaction("feeding_happy");
      setTimeout(() => setIsFeedingLocked(false), 1700);
    }
  };

  const handleSaveVoiceNote = async () => {
    if (!pendingCapture || !pendingCapture.transcript.trim()) return;
    const next = await apiSaveVoiceToMemoryPool({
      transcript: pendingCapture.transcript.trim(),
      durationSec: pendingCapture.durationSec,
      audioUrl: pendingCapture.audioUrl,
      entrySource: pendingCapture.entrySource,
      sessionId: pendingCapture.sessionId,
    });
    setStore(next);
    setPendingCapture(null);
    setDrawer(null);
    showToast("悄悄话已收进记忆池，过会儿可能会长成小雪球哦");
  };

  const handleSavePetName = () => {
    const check = validatePetName(petNameDraft);
    if (!check.valid) {
      setPetNameError(check.error || "名称格式不正确");
      return;
    }
    const res = apiUpdatePetName(check.trimmed);
    if (!res.ok || !res.store) {
      setPetNameError(res.error || "保存失败");
      return;
    }
    setStore(res.store);
    setPetNameDraft(res.store.pet.name);
    setPetNameError(null);
    setEditingPetName(false);
    showToast(`已改名为「${res.store.pet.name}」`);
  };

  const handleConnectZhihuApi = async () => {
    if (isConnectingZhihu) return;
    setIsConnectingZhihu(true);
    setZhihuStatusMsg(null);
    const res = await apiConnectZhihuOpenPlatform(zhihuKeyInput);
    setIsConnectingZhihu(false);
    setStore(res.store);
    setZhihuStatusMsg(res.message);
    if (res.ok) {
      setZhihuConnected(Boolean(getStoredZhihuKey()) || res.ok);
      showToast("已接入知乎开放平台，真题搜索与知乎直答已就绪！");
    }
  };

  const handleDisconnectZhihuApi = () => {
    const next = apiDisconnectZhihuOpenPlatform();
    setStore(next);
    setZhihuKeyInput("");
    setZhihuConnected(false);
    setZhihuStatusMsg("已断开知乎开放平台 Key，切回内置演示题库");
    showToast("已断开知乎 API 密钥");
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
  const activeQ =
    store.questions.find((q) => q.id === store.activeQuestionId) || store.questions[0];
  const displayBubbleText = withPetName(
    store.whispers[0]?.bubbleQuestion || activeQ.bubblePrompt || activeQ.title,
    petName
  );
  const levelBarPct = Math.min(100, Math.max(16, ((store.pet.exp % 120) / 120) * 100));
  const selectedCornerBall =
    store.cornerSnowballs.find((b) => b.id === activeCornerBallId) ||
    store.cornerSnowballs[0] ||
    null;

  return (
    <div className="h-screen w-screen overflow-hidden bg-gradient-to-br from-[#adc8ec] via-[#cde1f9] to-[#aac6eb] flex items-center justify-center select-none">
      <style>{`
        @keyframes ks-snowball-pop {
          0% { opacity: 0; transform: translateY(14px) scale(0.35); }
          70% { opacity: 1; transform: translateY(-3px) scale(1.08); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes ks-soft-float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-3px); }
        }
      `}</style>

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
        <div className="relative z-20 px-7 pt-3 pb-0.5 flex items-center justify-between text-[13px] font-semibold text-[#1e293b]">
          <span>拾话小看山</span>
          <span className="text-[11.5px] text-[#475569]">
            雪球 {store.cornerSnowballs.length}/{DEMO_CONFIG.MAX_CORNER_SNOWBALLS}
          </span>
        </div>

        {/* TOP HEADER ROW */}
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
                  {store.persona.mbti}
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

        {/* SUB-HEADER EXP & STATS */}
        <div className="relative z-20 px-4 pt-2 flex items-center justify-center gap-2 max-w-xl mx-auto">
          <div className="h-7 pr-3 pl-0.5 rounded-full bg-[#92aacb]/70 backdrop-blur-md flex items-center gap-1.5">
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
            <div className="w-9 h-2 rounded-full bg-slate-700/20 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-300 to-orange-400 rounded-full transition-all duration-300"
                style={{ width: `${levelBarPct}%` }}
              />
            </div>
            <span className="text-[11.5px] font-bold text-white">
              {store.pet.exp} XP
            </span>
          </div>

          <button
            onClick={() => setDrawer("replies")}
            className="h-7 pr-3 pl-1 rounded-full bg-[#92aacb]/65 backdrop-blur-md flex items-center gap-1.5 cursor-pointer"
            title="已分享的回音"
          >
            <span className="w-5 h-5 rounded-full bg-[#fdfbf7] flex items-center justify-center shadow-2xs">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-[#f472b6]">
                <ellipse cx="12" cy="15.5" rx="4.5" ry="3.6" />
                <circle cx="6.8" cy="10.5" r="1.8" />
                <circle cx="10.2" cy="8.2" r="1.8" />
                <circle cx="13.8" cy="8.2" r="1.8" />
                <circle cx="17.2" cy="10.5" r="1.8" />
              </svg>
            </span>
            <span className="text-[12.5px] font-bold text-white">
              {store.persona.zhihuStats.publishedCount}
            </span>
          </button>
        </div>

        {/* LEFT VERTICAL TOOLS */}
        <div className="absolute left-4 top-[168px] z-20 flex flex-col gap-3">
          <button
            onClick={() => {
              setPetNameDraft(store.pet.name);
              setPetNameError(null);
              setEditingPetName(false);
              setDrawer("settings");
            }}
            className="w-10 h-10 rounded-full bg-[#fdfbf7]/94 shadow-[0_3px_10px_rgba(120,150,190,0.18)] flex items-center justify-center active:scale-95 transition cursor-pointer"
            title="性格波长与设置"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-[#c86d1f]">
              <path d="M12 2a2.4 2.4 0 0 1 2.2 1.5 2.4 2.4 0 0 1 2.7-.5 2.4 2.4 0 0 1 1.1 2.5 2.4 2.4 0 0 1 2.1 1.6 2.4 2.4 0 0 1-.6 2.7 2.4 2.4 0 0 1 .6 2.7 2.4 2.4 0 0 1-2.1 1.6 2.4 2.4 0 0 1-1.1 2.5 2.4 2.4 0 0 1-2.7-.5A2.4 2.4 0 0 1 12 22a2.4 2.4 0 0 1-2.2-1.5 2.4 2.4 0 0 1-2.7.5 2.4 2.4 0 0 1-1.1-2.5 2.4 2.4 0 0 1-2.1-1.6 2.4 2.4 0 0 1 .6-2.7 2.4 2.4 0 0 1-.6-2.7A2.4 2.4 0 0 1 6 5.1a2.4 2.4 0 0 1 1.1-2.5 2.4 2.4 0 0 1 2.7.5A2.4 2.4 0 0 1 12 2zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
            </svg>
          </button>

          <button
            onClick={() => setDrawer("replies")}
            className="relative w-10 h-10 rounded-full bg-[#fdfbf7]/94 shadow-[0_3px_10px_rgba(120,150,190,0.18)] flex items-center justify-center active:scale-95 transition cursor-pointer"
            title="分享收到的回音"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-[#c86d1f]">
              <path d="M12 3a5 5 0 0 0-5 5v3.2L5.3 13.8a1 1 0 0 0 .8 1.6h11.8a1 1 0 0 0 .8-1.6L17 11.2V8a5 5 0 0 0-5-5zm-2 14a2 2 0 0 0 4 0h-4z" />
            </svg>
            {store.publishedAnswers.length > 0 && (
              <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#f97316] border-2 border-[#fdfbf7]" />
            )}
          </button>

          <button
            onClick={() => {
              const next = renderMode === "3d" ? "2d" : "3d";
              setRenderMode(next);
              showToast(next === "2d" ? `已切换为 2D ${petName}` : `已切换为 3D ${petName}`);
            }}
            className="w-10 h-10 rounded-full bg-[#fdfbf7]/94 shadow-[0_3px_10px_rgba(120,150,190,0.18)] flex flex-col items-center justify-center active:scale-95 transition cursor-pointer"
          >
            <span className="text-[12px] font-bold text-[#c86d1f] leading-none">
              {renderMode === "3d" ? "2D" : "3D"}
            </span>
            <span className="text-[8.5px] font-semibold text-[#9e6534] mt-0.5 leading-none">
              画风
            </span>
          </button>
        </div>

        {/* TOAST & TOPIC BUBBLE */}
        {toast && (
          <div className="absolute top-[154px] left-1/2 -translate-x-1/2 z-30 max-w-[90%] px-4 py-1.5 rounded-full bg-[#334e68]/90 backdrop-blur-md text-white text-[12.5px] font-medium shadow-sm text-center">
            {toast}
          </div>
        )}

        <button
          onClick={() => {
            setBurrowInitialTab("sessions");
            setDrawer("burrow");
          }}
          className={`absolute top-[194px] left-1/2 -translate-x-1/2 z-10 w-max ${
            isFullWindow ? "max-w-[268px] sm:max-w-[380px]" : "max-w-[248px]"
          } px-3.5 py-2 rounded-[22px] bg-[#fdfbf7]/94 hover:bg-[#fdfbf7] backdrop-blur-md shadow-[0_4px_16px_rgba(116,150,196,0.2)] flex items-start gap-2 text-left transition cursor-pointer`}
        >
          <span className="mt-0.5 w-4.5 h-4.5 rounded-full bg-[#63a4f7] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
            ?
          </span>
          <span className="text-[13px] font-bold text-[#6e4720] leading-snug">
            {recorder.isRecording
              ? `${petName}正在听你说悄悄话…（${recorder.elapsedSec}s）`
              : isHuntingTreasure
              ? "去雪原替你翻新物件咯…"
              : displayBubbleText}
          </span>
          <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-[#fdfbf7]/94 rotate-45" />
        </button>

        {/* FULL-BLEED 3D OR 2D STAGE (纯氛围待机玩雪、滚雪球、堆雪人，绝不自动弹框) */}
        <div className="absolute inset-0 z-0">
          {renderMode === "3d" ? (
            <KanShanStage3D
              pet={store.pet}
              hoardedItems={store.hoardedItems}
              activeReaction={activeReaction}
              isHuntingTreasure={isHuntingTreasure}
              isRecordingNose={recorder.isRecording}
              isPressingNose={recorder.isPressing}
              recordingSec={recorder.elapsedSec}
              onTouchZone={handleTouchZone}
              onNosePointerDown={() => recorder.beginHold("nose")}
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
              activeReaction={activeReaction}
              isHuntingTreasure={isHuntingTreasure}
              isRecordingNose={recorder.isRecording}
              isPressingNose={recorder.isPressing}
              recordingSec={recorder.elapsedSec}
              onTouchZone={handleTouchZone}
              onNosePointerDown={() => recorder.beginHold("nose")}
              onSelectHoardItem={(item) => {
                setSelectedHoard(item);
                setDrawer("treasure");
              }}
              shouldSuppressClick={recorder.shouldSuppressFollowupClick}
            />
          )}
        </div>

        {/* ============================================================= */}
        {/* BOTTOM-LEFT CORNER TIMED SNOWBALLS (最多堆 3 颗，安静待处理小物件) */}
        {/* ============================================================= */}
        <div className="absolute left-4 bottom-6 z-30 flex flex-col items-start gap-1.5">
          {/* 新雪球长出时的安静微提示（不打断操作，3.5 秒自动隐去） */}
          {cornerWhisperHint && (
            <div
              className="px-2.5 py-1 rounded-full bg-white/88 backdrop-blur-xs border border-[#dbeafe] text-[11px] font-semibold text-[#4a7ec7] shadow-2xs"
              style={{ animation: "ks-snowball-pop 380ms ease-out forwards" }}
            >
              ✦ {cornerWhisperHint}
            </div>
          )}

          {store.cornerSnowballs.length > 0 && (
            <div className="px-2.5 py-2 rounded-[26px] bg-white/52 backdrop-blur-md border border-white/80 shadow-[0_6px_20px_rgba(92,130,178,0.18)] flex items-end gap-2">
              {store.cornerSnowballs.map((ball, idx) => {
                const isJustBorn = ball.id === justSpawnedBallId;
                const sizes = ["w-11 h-11", "w-10 h-10", "w-9.5 h-9.5"];
                return (
                  <button
                    key={ball.id}
                    onClick={() => handleOpenCornerSnowball(ball)}
                    title="点开查看 AI 替你整理好的旧想法"
                    style={{
                      animation: isJustBorn
                        ? "ks-snowball-pop 460ms cubic-bezier(0.34, 1.56, 0.64, 1)"
                        : `ks-soft-float ${3.2 + idx * 0.4}s ease-in-out infinite`,
                    }}
                    className={`group relative ${
                      sizes[idx] || "w-10 h-10"
                    } rounded-full bg-gradient-to-br from-white via-[#f5faff] to-[#dbeafe] border-2 border-white shadow-[0_4px_12px_rgba(86,130,188,0.28)] hover:scale-108 active:scale-95 transition cursor-pointer flex items-center justify-center`}
                  >
                    {/* 雪球表面高光与微雪纹 */}
                    <span className="absolute top-1.5 left-2 w-2.5 h-1.5 rounded-full bg-white/95 rotate-[-20deg]" />
                    <span className="w-2 h-2 rounded-full bg-[#bfdbfe]/55 translate-x-1.5 translate-y-1" />

                    {/* 未读微光小点 */}
                    {ball.isUnread && (
                      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#60a5fa] ring-2 ring-white" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT PILL (喂食 + 树洞) */}
        <div className="absolute right-4 top-[250px] z-20 w-[62px] py-3.5 rounded-full bg-white/60 backdrop-blur-md border border-white/75 shadow-[0_6px_24px_rgba(125,158,200,0.18)] flex flex-col items-center gap-4">
          <button
            onClick={handleFeedCodfish}
            className="relative flex flex-col items-center gap-1 active:scale-95 transition cursor-pointer"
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
            {(store.pet.codfishCount || 0) > 0 && (
              <span className="absolute -top-0.5 -right-0.5 px-1.5 rounded-full bg-[#38bdf8] text-white text-[10px] font-bold">
                {store.pet.codfishCount}
              </span>
            )}
            <span className="text-[12.5px] font-bold text-[#784315]">喂食</span>
          </button>

          <button
            onClick={() => {
              setBurrowInitialTab("sessions");
              setDrawer("burrow");
            }}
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

        {/* BOTTOM-RIGHT CORNER (`出门`) */}
        <button
          onClick={handleGoOutdoors}
          className="absolute right-4 bottom-6 z-20 w-[62px] py-2.5 rounded-[26px] bg-white/62 hover:bg-white/75 backdrop-blur-md border border-white/80 shadow-[0_6px_24px_rgba(125,158,200,0.2)] flex flex-col items-center justify-center gap-0.5 active:scale-95 transition cursor-pointer"
          title="出门寻宝"
        >
          <div className="relative">
            <svg
              viewBox="0 0 48 48"
              className={`w-10 h-10 drop-shadow-2xs transition-transform duration-500 ${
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
            <span className="absolute top-0 right-0 w-3 h-3 rounded-full bg-[#facc15] border-2 border-white shadow-2xs" />
          </div>
          <span className="text-[12.5px] font-bold text-[#784315]">
            {isHuntingTreasure ? "寻宝中" : "出门"}
          </span>
        </button>

        {/* ============================================================= */}
        {/* 左下角雪球点开面板：AI 整理旧想法 + 低压力邀请 + 二次确认发布 */}
        {/* ============================================================= */}
        {drawer === "snowman" && selectedCornerBall && (
          <SnowballCreationSheet
            store={store}
            snowball={selectedCornerBall}
            onClose={() => setDrawer(null)}
            onStoreChange={setStore}
            onJumpToOriginalSource={(sessionId, voiceId) => {
              if (sessionId) {
                setStore(apiSelectChatSession(sessionId));
                setBurrowInitialTab("sessions");
              } else if (voiceId) {
                setBurrowInitialTab("doll_voices");
              } else {
                setBurrowInitialTab("sessions");
              }
              setDrawer("burrow");
            }}
            onOpenZhihuApiSettings={() => {
              setPetNameDraft(store.pet.name);
              setPetNameError(null);
              setEditingPetName(false);
              setDrawer("settings");
            }}
            onPublishedSuccess={(nextStore, expGained, jumpedToZhihu) => {
              setStore(nextStore);
              setDrawer(null);
              triggerStageReaction("publish_celebrate");
              showToast(
                withPetName(
                  jumpedToZhihu
                    ? `草稿已复制！在新打开的知乎页面点「写回答」粘贴即可 (+${expGained} XP)`
                    : `发布成功！经验 +${expGained} XP，刘看山开心地蹦了起来～`,
                  nextStore.pet.name
                )
              );
            }}
            showToast={showToast}
          />
        )}

        {/* 树洞会话与玩偶语音原文查看 */}
        {drawer === "burrow" && (
          <BurrowChatModal
            store={store}
            isFullWindow={isFullWindow}
            initialTab={burrowInitialTab}
            isRecordingShared={recorder.isRecording}
            isPressingShared={recorder.isPressing}
            recordingSecShared={recorder.elapsedSec}
            onHoldSpeakStart={(sessionId) => recorder.beginHold("burrow", sessionId)}
            onStoreChange={setStore}
            onClose={() => setDrawer(null)}
            showToast={showToast}
          />
        )}

        {/* 新录入语音保存面板 */}
        {drawer === "voice_preview" && pendingCapture && (
          <div className="absolute inset-0 z-40 bg-[#273e59]/22 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[420px] rounded-t-[34px] sm:rounded-[32px] bg-[#f9fbff]/98 border border-white shadow-xl p-5 pb-6 space-y-3.5"
            >
              <div className="text-[15px] font-bold text-[#6e4720]">
                {withPetName("我听见啦，要把这段悄悄话收进树洞记忆吗？", petName)}
              </div>
              <textarea
                rows={3}
                value={pendingCapture.transcript}
                onChange={(e) =>
                  setPendingCapture({ ...pendingCapture, transcript: e.target.value })
                }
                placeholder="检查或补充刚才说的悄悄话…"
                className="w-full rounded-[18px] bg-white border border-[#dbe8f8] p-3 text-[13.5px] text-[#3f3125] focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => {
                    setPendingCapture(null);
                    setDrawer(null);
                  }}
                  className="px-4 py-2 rounded-full bg-[#eef3fa] text-[#647890] text-[12.5px] font-bold cursor-pointer"
                >
                  取消
                </button>
                <button
                  disabled={!pendingCapture.transcript.trim()}
                  onClick={handleSaveVoiceNote}
                  className="px-5 py-2 rounded-full bg-[#63a4f7] disabled:opacity-40 text-white text-[13px] font-bold cursor-pointer"
                >
                  收进树洞
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 其他轻面板（小衣柜 / 小物件 / 已分享回音 / 性格波长与改名） */}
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
                className="w-full max-w-lg rounded-t-[36px] bg-[#f9fbff]/98 backdrop-blur-xl border-t border-white shadow-[0_-12px_40px_rgba(65,98,145,0.18)] p-5 pb-7 max-h-[72%] overflow-y-auto space-y-4"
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
                      {drawer === "replies" && "分享收到的温暖回音"}
                      {drawer === "settings" && "性格波长与设置"}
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
                        <span>知乎高赞回答</span>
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

                {drawer === "replies" && (
                  <div className="space-y-3">
                    {store.publishedAnswers.length > 0 ? (
                      store.publishedAnswers.map((ans) => (
                        <div
                          key={ans.id}
                          className="p-4 rounded-[22px] bg-[#fff9ed] border border-[#fde68a]/70 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12.5px] font-bold text-[#9a5b25]">
                              {ans.isAnonymous ? "匿名分享" : "公开分享"} · 收到 {ans.upvotes} 份赞同
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              {ans.zhihuUrl && (
                                <a
                                  href={ans.zhihuUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[11px] font-bold text-[#2563eb] hover:underline"
                                >
                                  去知乎看原题 ↗
                                </a>
                              )}
                              <span className="text-[11px] text-[#a38b73]">{ans.createdAt}</span>
                            </div>
                          </div>
                          <div className="text-[13px] font-bold text-[#4c3b2e]">
                            {ans.questionTitle}
                          </div>
                          <p className="text-[12px] text-[#6e5a49] line-clamp-2">{ans.content}</p>
                          <div className="space-y-1.5 pt-1">
                            {ans.warmComments.map((c, idx) => (
                              <div
                                key={idx}
                                className="p-2.5 rounded-[14px] bg-white/95 text-[12px] text-[#5c4a3a]"
                              >
                                <span className="font-bold text-[#784315]">{c.author}：</span>「{c.text}」
                              </div>
                            ))}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-4 rounded-[22px] bg-white text-[13px] text-[#6e7f94]">
                        还没有分享过雪球哦。点开左下角长出来的小雪球，看看 AI 替你整理好的旧想法吧～
                      </div>
                    )}
                  </div>
                )}

                {drawer === "settings" &&
                  (() => {
                    const allMbti = MBTI_MENU_GROUPS.flatMap((g) => g.items);
                    const curItem =
                      allMbti.find((m) => m.code === store.persona.mbti) || allMbti[0];
                    return (
                      <div className="space-y-3">
                        {/* 知乎开放平台官方 API 接入卡片 */}
                        <div className="p-4 rounded-[22px] bg-gradient-to-br from-[#eff6ff] to-white shadow-xs border border-[#bfdbfe] space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  zhihuConnected ? "bg-[#16a34a]" : "bg-[#3b82f6]"
                                }`}
                              />
                              <span className="text-[14px] font-bold text-[#1e3a8a]">
                                知乎开放平台官方 API
                              </span>
                            </div>
                            <a
                              href="https://developer.zhihu.com/profile"
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1 rounded-full bg-white border border-[#bfdbfe] text-[11.5px] font-bold text-[#2563eb] hover:bg-[#dbeafe]/50 transition"
                            >
                              1. 领免费 Key ↗
                            </a>
                          </div>

                          <p className="text-[11.5px] text-[#52657c] leading-relaxed">
                            用知乎号打开 <span className="font-semibold">developer.zhihu.com/profile</span> → 点「申请新 Access Secret」粘贴到下方，即可实时调通问题发现、热榜与知乎直答 AI（仅存你本机浏览器）。
                          </p>

                          <div className="flex items-center gap-2">
                            <input
                              type="password"
                              value={zhihuKeyInput}
                              onChange={(e) => setZhihuKeyInput(e.target.value)}
                              placeholder="粘贴 Access Secret…"
                              className="flex-1 min-w-0 rounded-[14px] bg-white border border-[#cbd5e1] px-3 py-2 text-[12.5px] text-[#1e293b] focus:outline-none focus:ring-2 focus:ring-[#93c5fd]"
                            />
                            <button
                              disabled={
                                isConnectingZhihu ||
                                (!zhihuKeyInput.trim() && !zhihuConnected)
                              }
                              onClick={handleConnectZhihuApi}
                              className="px-3.5 py-2 rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-45 text-white text-[12px] font-bold cursor-pointer transition shrink-0"
                            >
                              {isConnectingZhihu ? "验证中…" : zhihuConnected ? "同步热榜" : "验证连接"}
                            </button>
                            {zhihuConnected && (
                              <button
                                onClick={handleDisconnectZhihuApi}
                                className="px-2.5 py-2 rounded-full bg-[#eef3fa] text-[#647890] text-[11.5px] font-bold cursor-pointer shrink-0"
                              >
                                断开
                              </button>
                            )}
                          </div>

                          {zhihuStatusMsg && (
                            <div
                              className={`text-[11.5px] font-semibold ${
                                zhihuConnected ? "text-[#15803d]" : "text-[#b45309]"
                              }`}
                            >
                              {zhihuStatusMsg}
                            </div>
                          )}
                        </div>

                        {/* 宠物改名 */}
                        <div className="p-4 rounded-[22px] bg-white shadow-xs border border-[#e3eefb] space-y-2">
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="text-[11.5px] text-[#7c8da3]">当前伙伴名称</div>
                              <div className="text-[15px] font-bold text-[#4c3b2e]">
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
                                className="px-3.5 py-1.5 rounded-full bg-[#e8f2ff] text-[#2563eb] text-[12px] font-bold cursor-pointer"
                              >
                                修改名称
                              </button>
                            )}
                          </div>

                          {editingPetName && (
                            <div className="space-y-2 pt-2 border-t border-[#eef4fb]">
                              <input
                                value={petNameDraft}
                                onChange={(e) => {
                                  setPetNameDraft(e.target.value);
                                  if (petNameError) setPetNameError(null);
                                }}
                                placeholder="1–12 位中文、字母或数字…"
                                className="w-full rounded-[14px] bg-[#f8fbff] border border-[#cbd5e1] px-3.5 py-2 text-[14px] font-bold text-[#3f3125] focus:outline-none"
                              />
                              {petNameError && (
                                <div className="text-[12px] font-semibold text-[#dc2626]">
                                  {petNameError}
                                </div>
                              )}
                              <div className="flex justify-end gap-2">
                                <button
                                  onClick={() => setEditingPetName(false)}
                                  className="px-3.5 py-1.5 rounded-full bg-[#eef3fa] text-[#647890] text-[12px] font-bold cursor-pointer"
                                >
                                  取消
                                </button>
                                <button
                                  onClick={handleSavePetName}
                                  className="px-4 py-1.5 rounded-full bg-[#3b82f6] text-white text-[12px] font-bold cursor-pointer"
                                >
                                  保存
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* MBTI */}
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
                              {mbtiMenuOpen ? "收起" : "切换"}
                            </span>
                          </button>

                          {mbtiMenuOpen && (
                            <div className="border-t border-[#edf3fc] max-h-48 overflow-y-auto px-2.5 py-2 space-y-2 bg-[#fbfdff]">
                              {MBTI_MENU_GROUPS.map((grp) => (
                                <div key={grp.group} className="space-y-1">
                                  <div className="px-2 text-[11px] font-bold text-[#8ea2ba]">
                                    {grp.group}
                                  </div>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {grp.items.map((item) => (
                                      <button
                                        key={item.code}
                                        onClick={() => {
                                          postState({ action: "update_persona", mbti: item.code });
                                          setMbtiMenuOpen(false);
                                          showToast(`已切换为 ${item.code} · ${item.title}`);
                                        }}
                                        className={`px-3 py-2 rounded-[14px] text-left text-[12px] font-bold transition cursor-pointer ${
                                          store.persona.mbti === item.code
                                            ? "bg-[#e3f0ff] text-[#2b6cb0] ring-1.5 ring-[#63a4f7]"
                                            : "bg-white hover:bg-[#f2f7fe] text-[#4c3b2e] border border-[#eef4fb]"
                                        }`}
                                      >
                                        {item.code} · {item.title}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* §6.4 日记提醒开关（关闭后仅在日记本内可见，不弹提醒卡片） */}
                        <div className="px-4 py-3 rounded-[22px] bg-white shadow-xs border border-[#e3eefb] flex items-center justify-between gap-3">
                          <div>
                            <div className="text-[13px] font-bold text-[#4c3b2e]">
                              日记提醒
                            </div>
                            <div className="text-[11px] text-[#8496ab]">
                              开启后，当天日记写好时在树洞顶部轻声提醒
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              const nextEnabled = store.diaryReminderEnabled === false;
                              setStore(apiToggleDiaryReminder(nextEnabled));
                              showToast(
                                nextEnabled
                                  ? "已开启「日记提醒」"
                                  : "已关闭「日记提醒」，之后仅在日记本内静默更新"
                              );
                            }}
                            className={`px-3.5 py-1.5 rounded-full text-[12px] font-bold cursor-pointer transition shrink-0 ${
                              store.diaryReminderEnabled !== false
                                ? "bg-[#e8f2ff] text-[#2563eb]"
                                : "bg-[#eef3fa] text-[#7c8da3]"
                            }`}
                          >
                            {store.diaryReminderEnabled !== false ? "已开启" : "已关闭"}
                          </button>
                        </div>

                        {/* Demo 快捷体验按钮：不用等满 1 分钟也可手动催生一颗左下角雪球（最多 3 颗） */}
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            disabled={
                              store.cornerSnowballs.length >= DEMO_CONFIG.MAX_CORNER_SNOWBALLS
                            }
                            onClick={() => {
                              triggerQuietCornerSpawn();
                              setDrawer(null);
                            }}
                            className="flex-1 py-2.5 rounded-full bg-[#e8f2ff] hover:bg-[#dbeafe] disabled:opacity-45 text-[12.5px] font-bold text-[#2563eb] cursor-pointer transition"
                          >
                            {store.cornerSnowballs.length >= DEMO_CONFIG.MAX_CORNER_SNOWBALLS
                              ? "左下角已满 3 颗雪球"
                              : `Demo 加速：长出一颗雪球 (${store.cornerSnowballs.length}/3)`}
                          </button>

                          <button
                            onClick={() => {
                              setStore(apiResetSession());
                              setDrawer(null);
                              showToast("已重置演示状态");
                            }}
                            className="px-4 py-2.5 rounded-full bg-[#edf3fa] hover:bg-[#e1ecf8] text-[12.5px] font-bold text-[#647890] cursor-pointer"
                          >
                            重置
                          </button>
                        </div>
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
