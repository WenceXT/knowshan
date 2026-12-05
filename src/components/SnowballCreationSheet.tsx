"use client";

import React, { useEffect, useState } from "react";
import { DEMO_CONFIG, withPetName } from "@/lib/demo-config";
import {
  apiDismissCornerSnowball,
  apiKeepSnowballForLater,
  apiPublishCornerSnowball,
  apiRematchSnowballWithRealZhihu,
} from "@/lib/client-api";
import {
  getZhihuQuestionTargetUrl,
  hasZhihuKeyConfigured,
} from "@/lib/zhihu-api";
import { CornerSnowball, KnowShanStore } from "@/types/knowshan";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

interface SnowballCreationSheetProps {
  store: KnowShanStore;
  snowball: CornerSnowball;
  onClose: () => void;
  onStoreChange: (nextStore: KnowShanStore) => void;
  onJumpToOriginalSource: (sessionId?: string, voiceId?: string) => void;
  onOpenZhihuApiSettings: () => void;
  onPublishedSuccess: (
    nextStore: KnowShanStore,
    expGained: number,
    jumpedToZhihu: boolean
  ) => void;
  showToast: (msg: string) => void;
}

function copyTextFallback(text: string) {
  try {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "true");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  } catch {
    // ignore
  }
}

export default function SnowballCreationSheet({
  store,
  snowball,
  onClose,
  onStoreChange,
  onJumpToOriginalSource,
  onOpenZhihuApiSettings,
  onPublishedSuccess,
  showToast,
}: SnowballCreationSheetProps) {
  const memory =
    store.memoryPool.find((m) => m.id === snowball.memoryId) || store.memoryPool[0];
  const matchedQuestion =
    store.questions.find((q) => q.id === memory?.matchedQuestionId) ||
    store.questions[0];

  // Step 1 = 整理想法回顾与低压力邀请；Step 2 = 草稿编辑与二次确认发布
  const [step, setStep] = useState<"invite" | "compose">("invite");
  const [showRawOriginal, setShowRawOriginal] = useState(false);

  const [desensitized, setDesensitized] = useState<boolean>(
    snowball.desensitized ?? true
  );
  // 默认匿名（对应第 5 条要求）
  const [isAnonymous, setIsAnonymous] = useState<boolean>(
    snowball.anonymous ?? true
  );
  const [draftText, setDraftText] = useState<string>(
    snowball.editedDraft ?? memory?.draftContent ?? ""
  );
  // 二次确认状态
  const [confirmingPublish, setConfirmingPublish] = useState(false);
  const [isRematching, setIsRematching] = useState(false);

  useEffect(() => {
    setStep("invite");
    setShowRawOriginal(false);
    setConfirmingPublish(false);
    setDesensitized(snowball.desensitized ?? true);
    setIsAnonymous(snowball.anonymous ?? true);
    setDraftText(
      snowball.editedDraft ??
        ((snowball.desensitized ?? true)
          ? memory?.draftContent
          : memory?.rawDraftContent) ??
        ""
    );
  }, [snowball.id, snowball.editedDraft, snowball.anonymous, snowball.desensitized, memory]);

  if (!memory) return null;

  const petName = store.pet.name || DEMO_CONFIG.DEFAULT_PET_NAME;

  // 选择「先放着」：雪球继续留在左下角
  const handleKeepForLater = () => {
    const next = apiKeepSnowballForLater(snowball.id, {
      editedDraft: step === "compose" ? draftText : snowball.editedDraft,
      anonymous: isAnonymous,
      desensitized,
    });
    onStoreChange(next);
    onClose();
  };

  // 选择「不用了」：雪球消失，该条旧想法仍留在记忆池里，后续还可能被重新随机到
  const handleDismiss = () => {
    const next = apiDismissCornerSnowball(snowball.id);
    onStoreChange(next);
    showToast("小雪球轻轻化开啦，这段回忆还替你收在树洞里");
    onClose();
  };

  const handleToggleDesensitized = (nextClean: boolean) => {
    setDesensitized(nextClean);
    if (!snowball.editedDraft) {
      setDraftText(nextClean ? memory.draftContent : memory.rawDraftContent);
    }
  };

  const targetZhihuUrl = getZhihuQuestionTargetUrl(matchedQuestion);

  const handleRematchRealQuestion = async () => {
    if (isRematching) return;
    if (!hasZhihuKeyConfigured()) {
      showToast("先在设置中粘贴知乎开放平台免费 Key，即可实时搜全站真题");
      onOpenZhihuApiSettings();
      return;
    }
    setIsRematching(true);
    const res = await apiRematchSnowballWithRealZhihu(snowball.id);
    setIsRematching(false);
    onStoreChange(res.store);
    showToast(res.message);
  };

  // 二次确认方式 A（主推）：自动复制草稿 + 跳去真实知乎问题页写回答 + 结算经验与银鳕鱼
  const handlePublishAndJumpToZhihu = () => {
    if (!draftText.trim()) return;
    copyTextFallback(draftText.trim());
    const res = apiPublishCornerSnowball(snowball.id, {
      content: draftText,
      isAnonymous,
      desensitized,
    });
    window.open(res.targetZhihuUrl, "_blank", "noopener,noreferrer");
    onPublishedSuccess(res.store, res.expGained, true);
  };

  // 二次确认方式 B：仅在知山内试发留存（方便演示不切出页面）
  const handlePublishLocalOnly = () => {
    if (!draftText.trim()) return;
    const res = apiPublishCornerSnowball(snowball.id, {
      content: draftText,
      isAnonymous,
      desensitized,
    });
    onPublishedSuccess(res.store, res.expGained, false);
  };

  return (
    <div
      className="absolute inset-0 z-40 bg-[#273e59]/22 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={handleKeepForLater}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[436px] max-h-[88vh] overflow-y-auto rounded-t-[34px] sm:rounded-[32px] bg-[#f9fbff]/98 backdrop-blur-xl border border-white shadow-[0_18px_48px_rgba(45,78,122,0.22)] p-5 pb-6 space-y-3.5"
      >
        {step === "invite" ? (
          <>
            {/* 顶部轻标题 */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-full bg-[#e6f2fe] flex items-center justify-center shrink-0">
                  <span className="w-3.5 h-3.5 rounded-full bg-white shadow-2xs border border-[#bfdbfe]" />
                </span>
                <span className="text-[14px] font-bold text-[#6e4720] truncate">
                  {withPetName("刘看山替你攒下的一颗旧想法", petName)}
                </span>
              </div>
              <button
                onClick={handleKeepForLater}
                className="w-8 h-8 rounded-full bg-[#eef3fa] hover:bg-[#e2ebf7] flex items-center justify-center text-[#75889e] cursor-pointer shrink-0"
                title="先放着"
              >
                <svg viewBox="0 0 20 20" className="w-4 h-4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <line x1="5" y1="5" x2="15" y2="15" />
                  <line x1="15" y1="5" x2="5" y2="15" />
                </svg>
              </button>
            </div>

            {/* 1. AI 预先整理好的想法：标题 + 摘要 + 要点 + 原文溯源 */}
            <div className="p-4 rounded-[22px] bg-white border border-[#e3eefb] shadow-[0_2px_12px_rgba(148,179,214,0.1)] space-y-2.5">
              <div className="text-[15px] font-bold text-[#3f3125] leading-snug">
                {memory.organizedTitle}
              </div>

              <p className="text-[12.5px] text-[#5c6f84] leading-relaxed">
                {memory.organizedSummary}
              </p>

              <ul className="space-y-1.5 pt-0.5">
                {memory.organizedPoints.map((pt, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-[12px] text-[#4c3b2e] leading-snug"
                  >
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#63a4f7] shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>

              {/* 来源溯源条（可展开原文，也可点回去看原对话/原语音） */}
              <div className="pt-2 border-t border-[#eef4fb] space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <button
                    onClick={() => setShowRawOriginal(!showRawOriginal)}
                    className="text-[#528be0] font-semibold hover:underline text-left truncate cursor-pointer"
                  >
                    {memory.sourceLabel} {showRawOriginal ? "▴" : "· 看原文 ▾"}
                  </button>
                  <button
                    onClick={() =>
                      onJumpToOriginalSource(
                        memory.linkedSessionId,
                        memory.linkedVoiceId
                      )
                    }
                    className="px-2.5 py-0.5 rounded-full bg-[#eef5ff] hover:bg-[#dbeafe] text-[#3b7dd8] font-bold shrink-0 cursor-pointer"
                  >
                    回原记录 ›
                  </button>
                </div>

                {showRawOriginal && (
                  <div className="p-2.5 rounded-[14px] bg-[#f6f9fe] text-[12px] text-[#64758b] leading-relaxed">
                    「{memory.originalText}」
                  </div>
                )}
              </div>
            </div>

            {/* 2. 匹配到的一个知乎问题 */}
            <div className="p-3.5 rounded-[20px] bg-[#eef5ff] space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#528be0]">
                <span className="truncate">
                  匹配到的知乎问题 · {matchedQuestion.topic.replace(/^知乎问题\s*·\s*/, "")}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={handleRematchRealQuestion}
                    disabled={isRematching}
                    className="px-2 py-0.5 rounded-full bg-white/85 hover:bg-white text-[#2563eb] font-bold cursor-pointer transition disabled:opacity-50"
                    title="调用知乎开放平台搜索实时真题"
                  >
                    {isRematching ? "检索中…" : "搜真题 ↻"}
                  </button>
                  <a
                    href={targetZhihuUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline font-bold"
                  >
                    原问题 ↗
                  </a>
                </div>
              </div>
              <div className="text-[13.5px] font-bold text-[#374151] leading-snug">
                {matchedQuestion.title}
              </div>
            </div>

            {/* 3. 刘看山低压力邀请 + 三个选择（去发帖 / 先放着 / 不用了） */}
            <div className="p-3.5 rounded-[22px] bg-[#fffaf0] border border-[#fde68a]/65 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`${BASE_PATH}/kanshan-anim/wave.gif`}
                alt={petName}
                className="w-10 h-10 rounded-full bg-white object-cover shrink-0"
              />
              <div className="text-[13px] font-bold text-[#6e4720] leading-snug">
                “这个问题，我们好像真的经历过。要不要分享一下？”
              </div>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <button
                onClick={handleDismiss}
                className="px-3.5 py-2.5 rounded-full text-[#7c8da3] hover:bg-[#eef3fa] text-[12.5px] font-semibold cursor-pointer transition"
              >
                不用了
              </button>
              <button
                onClick={handleKeepForLater}
                className="px-4 py-2.5 rounded-full bg-[#edf3fa] hover:bg-[#e1ecf8] text-[#52657c] text-[13px] font-bold cursor-pointer transition"
              >
                先放着
              </button>
              <button
                onClick={() => setStep("compose")}
                className="flex-1 py-2.5 rounded-full bg-[#63a4f7] hover:bg-[#4e92ee] text-white text-[13.5px] font-bold shadow-[0_6px_16px_rgba(78,146,238,0.28)] cursor-pointer transition"
              >
                去发帖
              </button>
            </div>
          </>
        ) : (
          /* ============================================================= */
          /* STEP 2: 发帖确认流程（草稿可改、默认匿名、二次确认）          */
          /* ============================================================= */
          <>
            <div className="flex items-center justify-between gap-2">
              <button
                onClick={() => {
                  setConfirmingPublish(false);
                  setStep("invite");
                }}
                className="text-[13px] font-bold text-[#528be0] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>‹ 返回想法摘要</span>
              </button>
              <span className="text-[12px] font-semibold text-[#8496ab]">
                草稿可自由修改
              </span>
            </div>

            <div className="p-3 rounded-[18px] bg-[#eef5ff] text-[13px] font-bold text-[#374151] leading-snug">
              {matchedQuestion.title}
            </div>

            <textarea
              rows={6}
              value={draftText}
              onChange={(e) => {
                setDraftText(e.target.value);
                if (confirmingPublish) setConfirmingPublish(false);
              }}
              placeholder="在这里自由调整你的回答草稿…"
              className="w-full rounded-[20px] bg-white border border-[#dbe8f8] p-3.5 text-[13px] leading-relaxed text-[#3f3125] focus:outline-none focus:ring-2 focus:ring-[#93c5fd] resize-none"
            />

            {/* 默认匿名 + 隐私脱敏 */}
            <div className="px-3.5 py-2.5 rounded-[18px] bg-[#f4f8fd] space-y-2 text-[12.5px]">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-bold text-[#4c3b2e]">
                  匿名发布（默认开启，不展示个人主页身份）
                </span>
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => {
                    setIsAnonymous(e.target.checked);
                    setConfirmingPublish(false);
                  }}
                  className="accent-[#63a4f7] w-4 h-4 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[#5c728d]">
                  隐私脱敏保护（自动隐去学校与老师姓名）
                </span>
                <input
                  type="checkbox"
                  checked={desensitized}
                  onChange={(e) => {
                    handleToggleDesensitized(e.target.checked);
                    setConfirmingPublish(false);
                  }}
                  className="accent-[#63a4f7] w-4 h-4 cursor-pointer"
                />
              </label>
            </div>

            {/* 二次确认区 */}
            {!confirmingPublish ? (
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  onClick={handleKeepForLater}
                  className="px-4 py-2.5 rounded-full bg-[#edf3fa] hover:bg-[#e1ecf8] text-[#52657c] text-[13px] font-bold cursor-pointer"
                >
                  先放着
                </button>
                <button
                  disabled={!draftText.trim()}
                  onClick={() => setConfirmingPublish(true)}
                  className="flex-1 py-2.5 rounded-full bg-[#63a4f7] hover:bg-[#4e92ee] disabled:opacity-40 text-white text-[13.5px] font-bold shadow-[0_6px_16px_rgba(78,146,238,0.25)] cursor-pointer transition"
                >
                  下一步：发布确认
                </button>
              </div>
            ) : (
              <div className="p-3.5 rounded-[20px] bg-[#eef6ff] border border-[#bfdbfe] space-y-2.5">
                <div className="text-[12.5px] font-bold text-[#2b548f] leading-snug">
                  二次确认：将以「{isAnonymous ? "匿名身份" : store.persona.nickname}」自动复制回答草稿并打开对应知乎问题页，粘贴即可发帖（+{DEMO_CONFIG.PUBLISH_EXP_REWARD} XP）。
                </div>
                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={() => setConfirmingPublish(false)}
                    className="px-3 py-2 rounded-full bg-white text-[#5c728d] text-[12px] font-bold cursor-pointer shrink-0"
                  >
                    再改改
                  </button>
                  <button
                    onClick={handlePublishLocalOnly}
                    className="px-3 py-2 rounded-full bg-white text-[#3b7dd8] text-[12px] font-semibold cursor-pointer shrink-0"
                    title="不打开新标签页，仅在知山站内模拟发布拿奖励"
                  >
                    仅站内试发
                  </button>
                  <button
                    onClick={handlePublishAndJumpToZhihu}
                    className="flex-1 py-2 px-3 rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[12.5px] font-bold shadow-sm cursor-pointer transition truncate"
                  >
                    复制并去知乎发帖 ↗
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
