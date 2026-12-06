"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  DIARY_SIGNATURE,
  computeDiaryStats,
  formatBeijingDateOffset,
  formatChineseDateLabel,
  getDiaryFirstLinePreview,
  trackDiaryEvent,
} from "@/lib/diary-engine";
import {
  apiDeleteDiary,
  apiMarkDiaryRead,
  apiNotMineRewriteDiary,
  apiSupplementDiary,
  apiToggleDiaryFavorite,
} from "@/lib/client-api";
import { DiaryEntry, DiaryWeather, KnowShanStore } from "@/types/knowshan";

interface DiaryBookPanelProps {
  store: KnowShanStore;
  initialDate?: string | null;
  onStoreChange: (next: KnowShanStore) => void;
  onBackToChat: () => void;
  showToast: (msg: string) => void;
}

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

function weatherBadgeIcon(weather: DiaryWeather): string {
  switch (weather) {
    case "落雪":
      return "❄";
    case "晴":
      return "☀";
    case "极夜":
      return "☾";
    case "大风":
      return "〰";
    default:
      return "❄";
  }
}

export default function DiaryBookPanel({
  store,
  initialDate = null,
  onStoreChange,
  onBackToChat,
  showToast,
}: DiaryBookPanelProps) {
  const todayYmd = useMemo(() => formatBeijingDateOffset(0), []);
  const diaries = useMemo(
    () =>
      [...(store.diaries || [])].sort((a, b) => b.date.localeCompare(a.date)),
    [store.diaries]
  );
  const handwrittenNotes = store.handwrittenNotes || [];

  const [viewMode, setViewMode] = useState<"calendar" | "list" | "favorites">(
    "calendar"
  );
  const [subPage, setSubPage] = useState<"book" | "detail" | "notes">(
    initialDate ? "detail" : "book"
  );
  const [activeDate, setActiveDate] = useState<string | null>(initialDate);

  // 当前日历翻到的年月（YYYY-MM）
  const [currentYm, setCurrentYm] = useState<string>(() =>
    (initialDate || todayYmd).slice(0, 7)
  );

  // 详情页状态
  const [selectedParagraphIdx, setSelectedParagraphIdx] = useState<
    number | null
  >(null);
  const [rewriting, setRewriting] = useState(false);
  const [supplementOpen, setSupplementOpen] = useState(false);
  const [supplementDraft, setSupplementDraft] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // 左右滑动手势切换前一天/后一天
  const touchStartXRef = useRef<number | null>(null);

  const diaryByDate = useMemo(() => {
    const map = new Map<string, DiaryEntry>();
    for (const d of diaries) {
      map.set(d.date, d);
    }
    return map;
  }, [diaries]);

  const stats = useMemo(
    () => computeDiaryStats(diaries, todayYmd),
    [diaries, todayYmd]
  );

  // 最早可翻到的月份（支持一直翻回第一篇日记所在月）
  const earliestYm = useMemo(() => {
    if (diaries.length === 0) return todayYmd.slice(0, 7);
    const oldest = diaries[diaries.length - 1].date.slice(0, 7);
    return oldest < todayYmd.slice(0, 7) ? oldest : todayYmd.slice(0, 7);
  }, [diaries, todayYmd]);

  const latestYm = todayYmd.slice(0, 7);

  // 初次指定日期进入时标记已读
  useEffect(() => {
    if (initialDate && diaryByDate.has(initialDate)) {
      setActiveDate(initialDate);
      setSubPage("detail");
      onStoreChange(apiMarkDiaryRead(initialDate));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDate]);

  useEffect(() => {
    if (subPage === "book" && viewMode !== "favorites") {
      trackDiaryEvent("diary_list_view", {
        viewType: viewMode,
        month: currentYm,
      });
    }
  }, [subPage, viewMode, currentYm]);

  const openEntryDetail = (entry: DiaryEntry) => {
    setActiveDate(entry.date);
    setSelectedParagraphIdx(null);
    setSupplementOpen(false);
    setSupplementDraft("");
    setConfirmDeleteOpen(false);
    setSubPage("detail");
    const nextStore = apiMarkDiaryRead(entry.date);
    onStoreChange(nextStore);
  };

  const shiftMonth = (delta: number) => {
    const [yStr, mStr] = currentYm.split("-");
    const y = Number(yStr);
    const m = Number(mStr);
    const d = new Date(y, m - 1 + delta, 1);
    const nextYm = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}`;
    if (nextYm < earliestYm || nextYm > latestYm) return;
    setCurrentYm(nextYm);
  };

  // 生成当月日历网格（周一为首列）
  const calendarCells = useMemo(() => {
    const [yStr, mStr] = currentYm.split("-");
    const year = Number(yStr);
    const month = Number(mStr);
    const firstDayWeek = new Date(year, month - 1, 1).getDay(); // 0=周日..6=周六
    const leadingBlanks = (firstDayWeek + 6) % 7;
    const daysInMonth = new Date(year, month, 0).getDate();

    const cells: Array<{ ymd: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({ ymd: null, dayNum: null });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const ymd = `${year}-${String(month).padStart(2, "0")}-${String(
        day
      ).padStart(2, "0")}`;
      cells.push({ ymd, dayNum: day });
    }
    return cells;
  }, [currentYm]);

  const activeEntry = activeDate ? diaryByDate.get(activeDate) || null : null;

  // 计算前一篇（更早一天）与后一篇（更近一天）
  const activeIdxInDesc = activeEntry
    ? diaries.findIndex((d) => d.date === activeEntry.date)
    : -1;
  const olderEntry =
    activeIdxInDesc >= 0 && activeIdxInDesc < diaries.length - 1
      ? diaries[activeIdxInDesc + 1]
      : null;
  const newerEntry =
    activeIdxInDesc > 0 ? diaries[activeIdxInDesc - 1] : null;

  const handleNotMine = async () => {
    if (!activeEntry || rewriting) return;
    const targetIdx =
      selectedParagraphIdx !== null
        ? selectedParagraphIdx
        : activeEntry.paragraphs.length - 1;
    setRewriting(true);
    try {
      const res = await apiNotMineRewriteDiary(activeEntry.date, targetIdx);
      if (res.ok) {
        onStoreChange(res.store);
        showToast("这句不像我？我记下来，下次不这么写");
      } else {
        showToast("暂时未能改写，已记下你的标记，稍后可重试");
      }
    } finally {
      setRewriting(false);
    }
  };

  const handleSubmitSupplement = () => {
    if (!activeEntry) return;
    const clean = supplementDraft.trim();
    if (!clean) return;
    const next = apiSupplementDiary(activeEntry.date, clean);
    onStoreChange(next);
    setSupplementDraft("");
    setSupplementOpen(false);
    showToast("已补进这一页日记，并记入长期记忆");
  };

  const handleToggleFavorite = () => {
    if (!activeEntry) return;
    const res = apiToggleDiaryFavorite(activeEntry.date);
    onStoreChange(res.store);
    showToast(res.isFavorited ? "已收进日记「收藏」" : "已移出「收藏」");
  };

  const handleConfirmDelete = () => {
    if (!activeEntry) return;
    const next = apiDeleteDiary(activeEntry.date);
    onStoreChange(next);
    setConfirmDeleteOpen(false);
    setActiveDate(null);
    setSubPage("book");
    showToast("已删掉这一篇，这天的位置会留空");
  };

  // =========================================================================
  // 子页面 A：「我的手记」（历史旧本子迁移，标注「我写的」，绝不混入代写日记）
  // =========================================================================
  if (subPage === "notes") {
    return (
      <div className="flex-1 flex flex-col min-w-0 bg-gradient-to-b from-[#fcfaf6] to-[#f4efe6]">
        <div className="px-4 py-3 bg-white/85 backdrop-blur-md border-b border-[#ece4d8] flex items-center justify-between gap-2">
          <button
            onClick={() => setSubPage("book")}
            className="px-3 py-1.5 rounded-full bg-[#f3ede2] hover:bg-[#e8dfd0] text-[#5e4b38] text-[12.5px] font-bold cursor-pointer transition"
          >
            ‹ 返回日记本
          </button>
          <div className="text-[14px] font-bold text-[#4c3b2e]">
            我的手记（{handwrittenNotes.length}）
          </div>
          <div className="w-16" />
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          <div className="px-3.5 py-2.5 rounded-[16px] bg-[#f5efe5] text-[12px] text-[#7a6855] leading-relaxed">
            这里原样保留着以前你亲笔写下的碎碎念，统一标注「我写的」，不会与「另一个我」代写的日记混在一起。
          </div>

          {handwrittenNotes.map((note) => (
            <div
              key={note.id}
              className="p-4 rounded-[20px] bg-[#fffdf9] border border-[#ebe2d3] shadow-[0_2px_10px_rgba(120,95,68,0.05)] space-y-2"
            >
              <div className="flex items-center justify-between text-[11.5px] text-[#8d7b68]">
                <span>{note.createdAt}</span>
                <span className="px-2 py-0.5 rounded-full bg-[#efe7da] text-[#6d5843] font-bold text-[10.5px]">
                  我写的
                </span>
              </div>
              <p className="text-[13.5px] text-[#3e3124] leading-relaxed whitespace-pre-wrap">
                {note.content}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 子页面 B：日记详情页（整页纸张排版 + 固定日期/落款 + 局部「不是我」重写 + 左右滑动翻天）
  // =========================================================================
  if (subPage === "detail" && activeEntry) {
    const effectiveTargetIdx =
      selectedParagraphIdx !== null
        ? selectedParagraphIdx
        : activeEntry.paragraphs.length - 1;

    return (
      <div
        className="flex-1 flex flex-col min-w-0 bg-[#f5f1ea]"
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartXRef.current === null) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
          const dx = endX - touchStartXRef.current;
          touchStartXRef.current = null;
          if (dx > 56 && olderEntry) {
            openEntryDetail(olderEntry);
          } else if (dx < -56 && newerEntry) {
            openEntryDetail(newerEntry);
          }
        }}
      >
        {/* 详情页顶部栏 */}
        <div className="px-4 py-3 bg-[#fbf9f4]/92 backdrop-blur-md border-b border-[#e8e0d2] flex items-center justify-between gap-2">
          <button
            onClick={() => setSubPage("book")}
            className="px-3 py-1.5 rounded-full bg-[#ede6da] hover:bg-[#e3dacb] text-[#5a4734] text-[12.5px] font-bold cursor-pointer transition"
          >
            ‹ 日记本
          </button>

          <div className="flex items-center gap-1.5">
            <button
              disabled={!olderEntry}
              onClick={() => olderEntry && openEntryDetail(olderEntry)}
              className="px-2.5 py-1 rounded-full bg-white border border-[#e5dccd] disabled:opacity-35 text-[11.5px] font-semibold text-[#6b5844] cursor-pointer transition"
              title="翻到前一篇"
            >
              ‹ 前一篇
            </button>
            <button
              disabled={!newerEntry}
              onClick={() => newerEntry && openEntryDetail(newerEntry)}
              className="px-2.5 py-1 rounded-full bg-white border border-[#e5dccd] disabled:opacity-35 text-[11.5px] font-semibold text-[#6b5844] cursor-pointer transition"
              title="翻到后一篇"
            >
              后一篇 ›
            </button>
          </div>

          <button
            onClick={() => setConfirmDeleteOpen((v) => !v)}
            className="px-2.5 py-1 rounded-full text-[11.5px] text-[#9b8a78] hover:text-[#dc2626] hover:bg-white cursor-pointer transition"
          >
            删除
          </button>
        </div>

        {/* 删除二次确认条（§10 标准文案） */}
        {confirmDeleteOpen && (
          <div className="px-4 py-2.5 bg-[#fef2f2] border-b border-[#fecaca] flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-[#991b1b]">
              删掉这一篇？这天的位置会留空
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-2.5 py-1 rounded-full bg-white text-[#64748b] text-[11.5px] font-bold cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-3 py-1 rounded-full bg-[#dc2626] text-white text-[11.5px] font-bold cursor-pointer"
              >
                确认删掉
              </button>
            </div>
          </div>
        )}

        {/* 整页信纸排版区 */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-7 py-5 flex justify-center">
          <div className="w-full max-w-[560px] rounded-[24px] bg-[#fffdf8] border border-[#ebe3d4] shadow-[0_10px_32px_rgba(92,72,50,0.07)] px-6 sm:px-8 py-7 flex flex-col justify-between min-h-[360px]">
            <div className="space-y-5">
              {/* 固定日期行 + 雪原天气 */}
              <div className="pb-3.5 border-b border-dashed border-[#e6ddd0] flex items-center justify-between gap-2">
                <div className="text-[14.5px] font-bold text-[#4a3a2a] tracking-wide">
                  {formatChineseDateLabel(activeEntry.date)} ·{" "}
                  <span className="text-[#5c7a99]">
                    {weatherBadgeIcon(activeEntry.weather)} {activeEntry.weather}
                  </span>
                </div>
                {activeEntry.isQuiet && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#eef4fb] text-[#5b7c9e] text-[11px] font-semibold">
                    ❄ 这天很安静
                  </span>
                )}
              </div>

              {/* 第一人称正文（可点选某一段针对性触发「不是我」） */}
              <div className="space-y-3.5 pt-1">
                {activeEntry.paragraphs.map((para, idx) => {
                  const isSelected = selectedParagraphIdx === idx;
                  return (
                    <p
                      key={idx}
                      onClick={() =>
                        setSelectedParagraphIdx(isSelected ? null : idx)
                      }
                      className={`text-[14.5px] leading-[1.9] text-[#3b2f23] tracking-[0.01em] rounded-[12px] px-2.5 py-1.5 -mx-2.5 transition cursor-pointer select-text ${
                        isSelected
                          ? "bg-[#f3ece0] ring-1 ring-[#d8c8b0]"
                          : "hover:bg-[#faf6ee]"
                      }`}
                      title="点选该段后可点下方「不是我」单独重写"
                    >
                      {para}
                    </p>
                  );
                })}
              </div>

              {/* 用户追加的真实补充（§7 补充一句） */}
              {activeEntry.supplements && activeEntry.supplements.length > 0 && (
                <div className="pt-3 border-t border-[#f0e9dc] space-y-2">
                  {activeEntry.supplements.map((sup, idx) => (
                    <div
                      key={idx}
                      className="text-[13px] leading-relaxed text-[#6b5844] bg-[#faf6ee] rounded-[12px] px-3 py-2"
                    >
                      <span className="font-bold text-[#8c7358] mr-1.5">
                        我补了一句 ·
                      </span>
                      {sup}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 固定落款：「—— 你的另一个我」（§4.1 严禁改为刘看山） */}
            <div className="pt-8 mt-6 flex items-end justify-between gap-2">
              <div className="text-[11px] text-[#a39482]">
                {selectedParagraphIdx !== null
                  ? `已选中第 ${selectedParagraphIdx + 1} 段 · 可点「不是我」重写该段`
                  : "点选任意一段可单独纠偏 · 仅你自己可见"}
              </div>
              <div className="text-[13.5px] font-bold text-[#5e4c3a] tracking-wider shrink-0">
                {DIARY_SIGNATURE}
              </div>
            </div>
          </div>
        </div>

        {/* 「补充一句」展开输入条（§10 标准占位文案） */}
        {supplementOpen && (
          <div className="px-4 py-2.5 bg-[#fbf9f4] border-t border-[#e8e0d2] flex items-center gap-2">
            <input
              value={supplementDraft}
              onChange={(e) => setSupplementDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSubmitSupplement();
                }
              }}
              placeholder="想补一句真的？"
              className="flex-1 rounded-full bg-white border border-[#ded4c3] px-4 py-2 text-[13px] text-[#3b2f23] placeholder:text-[#a59684] focus:outline-none"
            />
            <button
              disabled={!supplementDraft.trim()}
              onClick={handleSubmitSupplement}
              className="px-4 py-2 rounded-full bg-[#5e4c3a] disabled:opacity-40 text-white text-[12.5px] font-bold cursor-pointer transition"
            >
              写入
            </button>
          </div>
        )}

        {/* 底部三大反馈按钮：「不是我」（突出） / 「补充一句」 / 「收藏」——严格无任何对外发布按钮（§9） */}
        <div className="px-4 py-3 bg-white/95 border-t border-[#e8e0d2] flex items-center justify-between gap-2.5">
          <button
            disabled={rewriting}
            onClick={handleNotMine}
            className="flex-1 py-2.5 px-3 rounded-full bg-[#fff4ed] hover:bg-[#ffedd5] border border-[#fdba74] text-[#9a3412] text-[12.5px] font-bold cursor-pointer transition"
          >
            {rewriting
              ? "正在重写…"
              : selectedParagraphIdx !== null
              ? `不是我（重写第 ${effectiveTargetIdx + 1} 段）`
              : "不是我"}
          </button>

          <button
            onClick={() => setSupplementOpen((v) => !v)}
            className={`flex-1 py-2.5 px-3 rounded-full border text-[12.5px] font-bold cursor-pointer transition ${
              supplementOpen
                ? "bg-[#5e4c3a] text-white border-[#5e4c3a]"
                : "bg-[#f7f3ec] hover:bg-[#efe8dc] text-[#5a4734] border-[#e4dacb]"
            }`}
          >
            补充一句
          </button>

          <button
            onClick={handleToggleFavorite}
            className={`py-2.5 px-4 rounded-full border text-[12.5px] font-bold cursor-pointer transition shrink-0 ${
              activeEntry.isFavorited
                ? "bg-[#fef3c7] border-[#f59e0b] text-[#92400e]"
                : "bg-[#f7f3ec] hover:bg-[#efe8dc] border-[#e4dacb] text-[#5a4734]"
            }`}
          >
            {activeEntry.isFavorited ? "★ 已收藏" : "☆ 收藏"}
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 主视图：日记本（日历视图默认 / 列表视图 / 收藏栏 + 底部「我写的手记」）
  // =========================================================================
  const [curYearNum, curMonthNum] = currentYm.split("-").map(Number);
  const displayedList =
    viewMode === "favorites"
      ? diaries.filter((d) => d.isFavorited)
      : diaries;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-gradient-to-b from-[#fbfaf7] to-[#f2eee6]">
      {/* 顶部栏：返回聊天 + 标题统计 + 视图切换 */}
      <div className="px-4 py-3 bg-white/88 backdrop-blur-md border-b border-[#e8e1d5] flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5">
          <button
            onClick={onBackToChat}
            className="px-3 py-1.5 rounded-full bg-[#edf4fc] hover:bg-[#dfeaf8] text-[#3b6fb6] text-[12px] font-bold cursor-pointer transition"
          >
            ‹ 返回树洞
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[14.5px] font-bold text-[#4a3a2a]">日记</span>
              <span className="text-[11px] font-semibold text-[#8c7b67]">
                今年共 {stats.yearCount} 篇 · 连续 {stats.streakDays} 天
              </span>
            </div>
            <div className="text-[10.5px] text-[#988774]">
              「另一个我」替你记下的日常 · 仅你自己可见
            </div>
          </div>
        </div>

        {/* 日历 / 列表 / 收藏 切换 */}
        <div className="flex bg-[#f1ece2] p-0.5 rounded-full">
          <button
            onClick={() => setViewMode("calendar")}
            className={`px-3 py-1 rounded-full text-[11.5px] font-bold cursor-pointer transition ${
              viewMode === "calendar"
                ? "bg-white text-[#4a3a2a] shadow-2xs"
                : "text-[#8a7966]"
            }`}
          >
            日历
          </button>
          <button
            onClick={() => setViewMode("list")}
            className={`px-3 py-1 rounded-full text-[11.5px] font-bold cursor-pointer transition ${
              viewMode === "list"
                ? "bg-white text-[#4a3a2a] shadow-2xs"
                : "text-[#8a7966]"
            }`}
          >
            列表
          </button>
          <button
            onClick={() => setViewMode("favorites")}
            className={`px-3 py-1 rounded-full text-[11.5px] font-bold cursor-pointer transition ${
              viewMode === "favorites"
                ? "bg-white text-[#92400e] shadow-2xs"
                : "text-[#8a7966]"
            }`}
          >
            收藏
          </button>
        </div>
      </div>

      {/* 主体内容区 */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3">
        {diaries.length === 0 ? (
          /* §10 日记本空态标准文案 */
          <div className="py-16 text-center space-y-2">
            <div className="text-[24px]">📖</div>
            <div className="text-[13.5px] font-semibold text-[#6e5d4b]">
              今天还没有日记，聊几句，我就开始写
            </div>
          </div>
        ) : viewMode === "calendar" ? (
          <div className="space-y-2.5">
            {/* 月份翻页条（可一直翻到第一篇所在月，如 2026 年 11 月） */}
            <div className="flex items-center justify-between px-2 py-1">
              <button
                disabled={currentYm <= earliestYm}
                onClick={() => shiftMonth(-1)}
                className="px-3 py-1 rounded-full bg-white border border-[#e6ded0] disabled:opacity-35 text-[12px] font-bold text-[#5e4c3a] cursor-pointer transition"
              >
                ‹ 上一月
              </button>
              <div className="text-[14px] font-bold text-[#4a3a2a]">
                {curYearNum} 年 {curMonthNum} 月
              </div>
              <button
                disabled={currentYm >= latestYm}
                onClick={() => shiftMonth(1)}
                className="px-3 py-1 rounded-full bg-white border border-[#e6ded0] disabled:opacity-35 text-[12px] font-bold text-[#5e4c3a] cursor-pointer transition"
              >
                下一月 ›
              </button>
            </div>

            {/* 星期表头 */}
            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-[#9a8976] px-0.5">
              {WEEKDAYS.map((w) => (
                <div key={w}>{w}</div>
              ))}
            </div>

            {/* 每天一格：有日记显示雪点 + 首句摘要（≤ 20 字），无日记留空 */}
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell.ymd || !cell.dayNum) {
                  return <div key={`blank-${idx}`} className="h-[68px]" />;
                }
                const entry = diaryByDate.get(cell.ymd);
                const isToday = cell.ymd === todayYmd;

                return (
                  <button
                    key={cell.ymd}
                    onClick={() => {
                      if (entry) {
                        openEntryDetail(entry);
                      } else {
                        showToast("这天没有日记");
                      }
                    }}
                    className={`h-[72px] p-1.5 rounded-[14px] text-left flex flex-col justify-between border transition cursor-pointer overflow-hidden ${
                      entry
                        ? "bg-[#fffdf9] hover:bg-white border-[#dfd5c5] shadow-[0_2px_6px_rgba(120,95,68,0.05)]"
                        : "bg-white/40 hover:bg-white/65 border-[#ece5d9]/80"
                    } ${isToday ? "ring-1.5 ring-[#63a4f7]" : ""}`}
                  >
                    <div className="w-full flex items-center justify-between">
                      <span
                        className={`text-[11.5px] font-bold ${
                          entry ? "text-[#4a3a2a]" : "text-[#b0a292]"
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {entry && (
                        <span
                          className={`text-[11px] ${
                            entry.isQuiet
                              ? "text-[#8eb4dc]"
                              : entry.isUnread
                              ? "text-[#3b82f6]"
                              : "text-[#6da0d6]"
                          }`}
                          title={entry.isQuiet ? "这天很安静" : entry.weather}
                        >
                          {entry.isQuiet ? "•" : "❄"}
                        </span>
                      )}
                    </div>

                    {entry ? (
                      <div
                        className={`text-[9.5px] leading-[1.25] line-clamp-2 ${
                          entry.isQuiet
                            ? "text-[#8fa3b8] italic"
                            : "text-[#6e5d4b]"
                        }`}
                      >
                        {getDiaryFirstLinePreview(entry)}
                      </div>
                    ) : (
                      <div />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : displayedList.length === 0 ? (
          <div className="py-14 text-center text-[13px] text-[#8a7966]">
            还没有收藏过哪一天的日记哦
          </div>
        ) : (
          /* 列表视图 / 收藏栏（严格倒序，最新在最上） */
          <div className="space-y-2.5">
            {displayedList.map((entry) => (
              <div
                key={entry.id}
                onClick={() => openEntryDetail(entry)}
                className="p-4 rounded-[20px] bg-[#fffdf9] hover:bg-white border border-[#e7dfd1] shadow-[0_2px_10px_rgba(110,88,62,0.04)] cursor-pointer transition space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-bold text-[#4a3a2a]">
                      {formatChineseDateLabel(entry.date)} · {entry.weather}
                    </span>
                    {entry.isQuiet && (
                      <span className="px-2 py-0.5 rounded-full bg-[#eef4fb] text-[#5b7c9e] text-[10.5px] font-semibold">
                        这天很安静
                      </span>
                    )}
                    {entry.isUnread && (
                      <span className="w-2 h-2 rounded-full bg-[#3b82f6]" />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[12px] text-[#b48a4e]">
                    {entry.isFavorited && <span>★</span>}
                    <span className="text-[#a89886]">›</span>
                  </div>
                </div>
                <p className="text-[12.5px] text-[#6a5846] line-clamp-2 leading-relaxed">
                  {entry.paragraphs[0]}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* §8 底部历史旧本子迁移入口：仅当写过旧内容时展示「我写的手记（N）」 */}
      {handwrittenNotes.length > 0 && (
        <div className="px-4 py-2.5 bg-[#f7f3eb] border-t border-[#e7dfd1]">
          <button
            onClick={() => setSubPage("notes")}
            className="w-full px-3.5 py-2 rounded-[14px] bg-white/85 hover:bg-white border border-[#e5dccd] flex items-center justify-between text-[12px] font-semibold text-[#6b5844] cursor-pointer transition"
          >
            <span>我写的手记（{handwrittenNotes.length}）</span>
            <span className="text-[11px] text-[#9b8a76]">以前我亲笔写的 ›</span>
          </button>
        </div>
      )}
    </div>
  );
}
