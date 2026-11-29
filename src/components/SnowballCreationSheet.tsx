"use client";

import React, { useEffect, useState } from "react";
import { DEMO_CONFIG, withPetName } from "@/lib/demo-config";
import {
  apiOrganizeSnowballQuestion,
  apiPublishQuestionSnowball,
  apiSaveQuestionSnowballDraft,
  apiSetQaFlags,
} from "@/lib/client-api";
import { KnowShanStore, QuestionSnowball } from "@/types/knowshan";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

interface SnowballCreationSheetProps {
  store: KnowShanStore;
  initialSnowballId?: string;
  onClose: () => void;
  onStoreChange: (nextStore: KnowShanStore) => void;
  onPublishRewardSuccess: (nextStore: KnowShanStore) => void;
  showToast: (msg: string) => void;
}

const STATUS_LABELS: Record<
  QuestionSnowball["status"],
  { text: string; colorClass: string }
> = {
  pending_organize: { text: "待整理", colorClass: "bg-slate-100 text-slate-600" },
  organizing: { text: "整理中…", colorClass: "bg-blue-50 text-blue-600" },
  organize_failed: { text: "整理失败 · 可重试", colorClass: "bg-red-50 text-red-600" },
  insufficient_material: { text: "素材不足 · 请再说几句", colorClass: "bg-amber-50 text-amber-700" },
  pending_review: { text: "待审核", colorClass: "bg-sky-50 text-sky-700" },
  publishing: { text: "发布中…", colorClass: "bg-blue-100 text-blue-700" },
  publish_failed: { text: "发布未成功 · 可重试", colorClass: "bg-rose-50 text-rose-600" },
  published: { text: "已发布 · 已兑换银鳕鱼", colorClass: "bg-emerald-50 text-emerald-700" },
};

export default function SnowballCreationSheet({
  store,
  initialSnowballId,
  onClose,
  onStoreChange,
  onPublishRewardSuccess,
  showToast,
}: SnowballCreationSheetProps) {
  const snowballs = store.snowballs || [];
  const [selectedId, setSelectedId] = useState<string>(
    initialSnowballId || store.activeSnowballId || snowballs[0]?.id || ""
  );

  const currentSnowball =
    snowballs.find((s) => s.id === selectedId) || snowballs[0] || null;

  const linkedRecord = currentSnowball
    ? store.dollVoiceRecords.find((r) => r.id === currentSnowball.recordId)
    : undefined;

  const [titleText, setTitleText] = useState("");
  const [detailText, setDetailText] = useState("");
  const [desensitized, setDesensitized] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [retryingOrganize, setRetryingOrganize] = useState(false);

  useEffect(() => {
    if (!currentSnowball) return;
    setTitleText(currentSnowball.questionTitle || "");
    setDesensitized(currentSnowball.desensitized ?? true);
    setDetailText(
      (currentSnowball.desensitized ?? true)
        ? currentSnowball.questionDetail || ""
        : currentSnowball.rawQuestionDetail || currentSnowball.questionDetail || ""
    );
    setLocalError(currentSnowball.errorMessage || null);
  }, [
    currentSnowball?.id,
    currentSnowball?.status,
    currentSnowball?.questionTitle,
    currentSnowball?.questionDetail,
    currentSnowball?.errorMessage,
  ]);

  if (!currentSnowball) {
    return (
      <div
        className="absolute inset-0 z-40 bg-[#2d4663]/20 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[420px] rounded-t-[34px] sm:rounded-[32px] bg-[#f9fbff]/98 border border-white shadow-xl p-6 space-y-4 text-center"
        >
          <div className="text-[15px] font-bold text-[#6e4720]">还没有待审阅的问题雪球</div>
          <p className="text-[13px] text-[#647890]">
            {withPetName(
              "先按住刘看山的黑鼻子说一段经历并点击「保存记录」，它就会蹲下帮你滚出问题雪球啦。",
              store.pet.name
            )}
          </p>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-[#63a4f7] text-white text-[13px] font-bold cursor-pointer"
          >
            去按住鼻子说话
          </button>
        </div>
      </div>
    );
  }

  const isLockedPublishing = currentSnowball.status === "publishing";
  const isPublished = currentSnowball.status === "published";
  const canReviewAndPublish =
    currentSnowball.status === "pending_review" ||
    currentSnowball.status === "publish_failed";

  const handleToggleDesensitize = (nextClean: boolean) => {
    setDesensitized(nextClean);
    setDetailText(
      nextClean
        ? currentSnowball.questionDetail
        : currentSnowball.rawQuestionDetail || currentSnowball.questionDetail
    );
  };

  const handleSaveDraftAndReturn = async () => {
    if (isLockedPublishing) return;
    if (!isPublished && (titleText.trim() || detailText.trim())) {
      const next = await apiSaveQuestionSnowballDraft(currentSnowball.id, {
        questionTitle: titleText,
        questionDetail: detailText,
        desensitized,
      });
      onStoreChange(next);
      showToast("问题草稿已保存，可随时回来继续处理");
    }
    onClose();
  };

  const handleRetryOrganize = async () => {
    if (retryingOrganize) return;
    setRetryingOrganize(true);
    setLocalError(null);
    try {
      const res = await apiOrganizeSnowballQuestion(currentSnowball.id);
      onStoreChange(res.store);
      if (res.snowball?.status === "pending_review") {
        showToast("重新整理成功，请审阅问题标题与说明");
      }
    } finally {
      setRetryingOrganize(false);
    }
  };

  const handleConfirmPublish = async () => {
    if (isLockedPublishing || isPublished) return;
    if (!titleText.trim()) {
      setLocalError("问题标题不能为空，请先填写问题标题");
      return;
    }
    setLocalError(null);

    const res = await apiPublishQuestionSnowball(currentSnowball.id, {
      questionTitle: titleText,
      questionDetail: detailText,
      desensitized,
    });
    onStoreChange(res.store);

    if (!res.ok) {
      setLocalError(res.errorMessage || "发布未成功，草稿已保留，请点击重试");
      showToast("发布未成功，银鳕鱼库存保持不变，可重试");
      return;
    }

    if (res.rewardGranted > 0) {
      onPublishRewardSuccess(res.store);
    } else {
      showToast("该雪球已发布并兑换过奖励，不会重复发鱼");
    }
  };

  const statusMeta = STATUS_LABELS[currentSnowball.status];
  const isRealZhihuApi = Boolean(DEMO_CONFIG.EXTERNAL_ZHIHU_PUBLISH_API_URL);

  return (
    <div
      className="absolute inset-0 z-40 bg-[#2d4663]/22 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={handleSaveDraftAndReturn}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[436px] max-h-[88vh] overflow-y-auto rounded-t-[34px] sm:rounded-[32px] bg-[#f9fbff]/98 backdrop-blur-xl border border-white shadow-[0_18px_48px_rgba(45,78,122,0.22)] p-5 pb-6 space-y-3.5"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${BASE_PATH}/kanshan-anim/laptop.gif`}
              alt=""
              className="w-9 h-9 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[15.5px] font-bold text-[#6e4720] truncate">
                审阅问题雪球
              </div>
              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${statusMeta.colorClass}`}
                >
                  {statusMeta.text}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#eef4fc] text-[#4a7ec7] text-[10.5px] font-semibold">
                  {currentSnowball.aiMode === "https_llm"
                    ? "远程模型提炼"
                    : "原话忠实提炼"}
                </span>
                {linkedRecord?.isSimulatedTranscript && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10.5px] font-bold">
                    演示模拟转写
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            disabled={isLockedPublishing}
            onClick={handleSaveDraftAndReturn}
            className="w-8 h-8 rounded-full bg-[#eef3fa] hover:bg-[#e2ebf7] disabled:opacity-40 flex items-center justify-center text-[#75889e] cursor-pointer shrink-0"
            title="保存草稿并返回"
          >
            <svg viewBox="0 0 20 20" className="w-4 h-4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="5" y1="5" x2="15" y2="15" />
              <line x1="15" y1="5" x2="5" y2="15" />
            </svg>
          </button>
        </div>

        {/* 多段录音雪球切换栏（验收：两段不同录音各生成与原话对应的不同问题） */}
        {snowballs.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {snowballs.map((sb, idx) => (
              <button
                key={sb.id}
                disabled={isLockedPublishing}
                onClick={() => setSelectedId(sb.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                  sb.id === currentSnowball.id
                    ? "bg-[#63a4f7] text-white"
                    : "bg-[#edf4fc] text-[#5c7ea8]"
                }`}
              >
                记录雪球 #{snowballs.length - idx}
                {sb.status === "published" ? " ✓" : ""}
              </button>
            ))}
          </div>
        )}

        {/* 整理中 / 整理失败 / 素材不足 状态卡片 */}
        {(currentSnowball.status === "pending_organize" ||
          currentSnowball.status === "organizing") && (
          <div className="p-4 rounded-[20px] bg-[#eef5ff] text-[13px] text-[#3b6eb5] font-semibold">
            {withPetName(
              "刘看山正在根据你刚才保存的录音原话提炼问句标题与补充说明，请稍候…",
              store.pet.name
            )}
          </div>
        )}

        {currentSnowball.status === "organize_failed" && (
          <div className="p-4 rounded-[20px] bg-[#fef2f2] border border-[#fecaca] space-y-2.5">
            <div className="text-[13px] font-bold text-[#dc2626]">
              {currentSnowball.errorMessage || "问题整理失败，录音记录已完整保留"}
            </div>
            <button
              disabled={retryingOrganize}
              onClick={handleRetryOrganize}
              className="px-4 py-2 rounded-full bg-[#ef4444] text-white text-[12.5px] font-bold cursor-pointer"
            >
              {retryingOrganize ? "正在重试整理…" : "重试整理（复用当前雪球 ID）"}
            </button>
          </div>
        )}

        {currentSnowball.status === "insufficient_material" && (
          <div className="p-4 rounded-[20px] bg-[#fffbeb] border border-[#fde68a] space-y-2">
            <div className="text-[13px] font-bold text-[#b45309]">
              {currentSnowball.errorMessage || "刚才录下的话有点短，再多说几句具体背景或疑问吧"}
            </div>
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-full bg-[#f59e0b] text-white text-[12px] font-bold cursor-pointer"
            >
              返回首页再按住鼻子说几句
            </button>
          </div>
        )}

        {/* 待审核 / 发布失败 / 已发布：问题标题 + 可选补充说明编辑器 */}
        {(canReviewAndPublish || isLockedPublishing || isPublished) && (
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-[12px] font-bold text-[#5a4636]">
                问题标题（必填，基于录音原话提炼）
              </label>
              <input
                disabled={isLockedPublishing || isPublished}
                value={titleText}
                onChange={(e) => setTitleText(e.target.value)}
                placeholder="请输入可发布的问句标题…"
                className="w-full rounded-[16px] bg-white border border-[#dbe8f8] px-3.5 py-2.5 text-[14px] font-bold text-[#3f3125] disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#93c5fd]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-bold text-[#5a4636]">
                  补充说明（选填，不补造未发生事实）
                </label>
                {currentSnowball.redactedTerms.length > 0 && !isPublished && (
                  <button
                    disabled={isLockedPublishing}
                    onClick={() => handleToggleDesensitize(!desensitized)}
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full cursor-pointer ${
                      desensitized
                        ? "bg-[#e7f5ee] text-[#1f7a4c]"
                        : "bg-[#edf2f7] text-[#647890]"
                    }`}
                  >
                    {desensitized ? "✓ 已隐去学校与真名" : "开启隐私脱敏"}
                  </button>
                )}
              </div>
              <textarea
                rows={4}
                disabled={isLockedPublishing || isPublished}
                value={detailText}
                onChange={(e) => setDetailText(e.target.value)}
                placeholder="可选补充说明（可留空或自由修改）…"
                className="w-full rounded-[18px] bg-white border border-[#dbe8f8] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#47382b] disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#93c5fd] resize-none"
              />
            </div>

            {/* 隐私与发布模式诚实标识（第四节 & 第八节） */}
            <div className="p-2.5 rounded-[14px] bg-[#f1f6fd] text-[11.5px] text-[#5c728d] space-y-1 leading-snug">
              <div>
                • 隐私边界：原始录音与完整转写仅留在私人树洞，发布载荷只包含上方确认后的问题标题与说明。
              </div>
              <div className="font-semibold text-[#3b6eb5]">
                • 发布模式：
                {isRealZhihuApi
                  ? "已连接外部知乎发问服务（校验真实成功回执后发鱼）"
                  : "Demo 模拟发布（本页验证完整发布回执与银鳕鱼 +1 链路，不会向知乎公网发帖）"}
              </div>
            </div>

            {localError && (
              <div className="p-3 rounded-[14px] bg-[#fef2f2] border border-[#fecaca] text-[12px] font-semibold text-[#dc2626]">
                {localError}
              </div>
            )}

            {/* 联调验收第 3 步快捷开关：先模拟一次发布失败，再成功重试 */}
            {!isPublished && (
              <label className="flex items-center justify-between px-3 py-2 rounded-[14px] bg-[#fff9eb] border border-[#fde68a]/80 text-[11.5px] text-[#92400e] cursor-pointer">
                <span>联调测试：模拟下一次确认发布失败（验证失败不发鱼、重试只发 1 条）</span>
                <input
                  type="checkbox"
                  disabled={isLockedPublishing}
                  checked={Boolean(store.qaFlags?.failNextPublish)}
                  onChange={async (e) => {
                    const next = await apiSetQaFlags({ failNextPublish: e.target.checked });
                    onStoreChange(next);
                  }}
                  className="accent-[#d97706] w-4 h-4 cursor-pointer"
                />
              </label>
            )}

            {isPublished ? (
              <div className="p-3.5 rounded-[18px] bg-[#ecfdf5] border border-[#a7f3d0] space-y-2">
                <div className="text-[13px] font-bold text-[#047857]">
                  ✓ 雪球已发布，已兑换 1 条银鳕鱼（回执：{currentSnowball.publishedId}）
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    onClick={() => {
                      const full = detailText.trim()
                        ? `${titleText.trim()}\n\n${detailText.trim()}`
                        : titleText.trim();
                      navigator.clipboard?.writeText(full).catch(() => {});
                      window.open(
                        `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(
                          titleText.trim()
                        )}`,
                        "_blank",
                        "noopener,noreferrer"
                      );
                      showToast("已复制问题文本并打开知乎页面");
                    }}
                    className="px-3.5 py-2 rounded-full bg-white text-[#2563eb] text-[12px] font-bold border border-[#bfdbfe] cursor-pointer"
                  >
                    复制问题去知乎看看 ↗
                  </button>
                  <button
                    onClick={onClose}
                    className="px-4 py-2 rounded-full bg-[#10b981] text-white text-[12.5px] font-bold cursor-pointer"
                  >
                    回首页喂银鳕鱼
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 pt-1">
                <button
                  disabled={isLockedPublishing}
                  onClick={handleSaveDraftAndReturn}
                  className="px-4 py-2.5 rounded-full bg-[#edf3fa] hover:bg-[#e1ecf8] disabled:opacity-45 text-[#5a6f86] text-[12.5px] font-bold cursor-pointer transition"
                >
                  保存草稿稍后处理
                </button>
                <button
                  disabled={isLockedPublishing || !titleText.trim()}
                  onClick={handleConfirmPublish}
                  className="flex-1 py-2.5 rounded-full bg-[#3b82f6] hover:bg-[#2563eb] disabled:opacity-50 text-white text-[13.5px] font-bold shadow-[0_6px_16px_rgba(37,99,235,0.25)] cursor-pointer transition"
                >
                  {isLockedPublishing
                    ? "发布中（请稍候）…"
                    : currentSnowball.status === "publish_failed"
                    ? "重试确认发布（领 1 条银鳕鱼）"
                    : "确认发布问题（领 1 条银鳕鱼）"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
