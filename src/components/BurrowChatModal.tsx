"use client";

import React, { useEffect, useRef, useState } from "react";
import { withPetName } from "@/lib/demo-config";
import { ChatSession, DollVoiceRecord, KnowShanStore } from "@/types/knowshan";
import {
  apiContinueFromDollVoice,
  apiCreateNewChatSession,
  apiDeleteChatSession,
  apiDeleteDollVoice,
  apiSelectChatSession,
  apiSendBurrowMessage,
} from "@/lib/client-api";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

interface BurrowChatModalProps {
  store: KnowShanStore;
  isFullWindow: boolean;
  initialTab?: "sessions" | "doll_voices";
  isRecordingShared: boolean;
  isPressingShared: boolean;
  recordingSecShared: number;
  onHoldSpeakStart: (sessionId?: string) => void;
  onStoreChange: (next: KnowShanStore) => void;
  onClose: () => void;
  showToast: (msg: string) => void;
}

export default function BurrowChatModal({
  store,
  isFullWindow,
  initialTab = "sessions",
  isRecordingShared,
  isPressingShared,
  recordingSecShared,
  onHoldSpeakStart,
  onStoreChange,
  onClose,
  showToast,
}: BurrowChatModalProps) {
  const [sidebarTab, setSidebarTab] = useState<"sessions" | "doll_voices">(initialTab);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  const petName = store.pet.name;
  const activeSession: ChatSession =
    store.chatSessions.find((s) => s.id === store.activeSessionId) ||
    store.chatSessions[0];

  useEffect(() => {
    setSidebarTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession?.id, activeSession?.messages.length, sending]);

  const qLower = searchQuery.trim().toLowerCase();
  const filteredSessions = store.chatSessions.filter(
    (s) =>
      !qLower ||
      s.title.toLowerCase().includes(qLower) ||
      s.messages.some((m) => m.content.toLowerCase().includes(qLower))
  );
  const filteredVoices = store.dollVoiceRecords.filter(
    (v) => !qLower || v.transcript.toLowerCase().includes(qLower)
  );

  const handleSendText = async () => {
    const text = inputText.trim();
    if (!text || sending) return;
    setSending(true);
    setInputText("");

    try {
      const res = await apiSendBurrowMessage({
        sessionId: activeSession?.id,
        content: text,
      });
      onStoreChange(res.store);
    } finally {
      setSending(false);
    }
  };

  const handlePlayVoice = (id: string, transcript: string, audioUrl?: string) => {
    if (playingId === id) {
      audioPlayerRef.current?.pause();
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
      setPlayingId(null);
      return;
    }
    setPlayingId(id);
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audioPlayerRef.current = audio;
      audio.onended = () => setPlayingId(null);
      audio.play().catch(() => setPlayingId(null));
      return;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(transcript);
      utter.lang = "zh-CN";
      utter.rate = 1.02;
      utter.onend = () => setPlayingId(null);
      utter.onerror = () => setPlayingId(null);
      window.speechSynthesis.speak(utter);
    } else {
      setTimeout(() => setPlayingId(null), 1800);
    }
  };

  const handleContinueFromVoice = (v: DollVoiceRecord) => {
    const res = apiContinueFromDollVoice(v.id);
    onStoreChange(res.store);
    setSidebarTab("sessions");
    setDrawerOpen(false);
    showToast("已回到当时的对话上下文");
  };

  const showStaticSidebar = isFullWindow;

  return (
    <div
      className="absolute inset-0 z-40 bg-[#273e59]/22 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        if (!isRecordingShared && !isPressingShared) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${
          isFullWindow ? "h-[86vh] max-w-[820px] rounded-[32px]" : "h-[85%] rounded-t-[34px]"
        } bg-[#f7faff]/98 border border-white shadow-[0_18px_50px_rgba(38,70,112,0.22)] flex overflow-hidden relative`}
      >
        {/* SIDEBAR */}
        <div
          className={`${
            drawerOpen
              ? "flex absolute inset-y-0 left-0 z-30 w-[264px] shadow-xl"
              : showStaticSidebar
              ? "hidden md:flex md:w-[252px]"
              : "hidden"
          } shrink-0 bg-[#edf4fd] border-r border-white flex-col p-3.5 gap-2.5`}
        >
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onStoreChange(apiCreateNewChatSession());
                setSidebarTab("sessions");
                setDrawerOpen(false);
              }}
              className="flex-1 py-2 rounded-full bg-[#63a4f7] hover:bg-[#4e92ee] text-white text-[12.5px] font-bold cursor-pointer transition"
            >
              + 新对话
            </button>
            {drawerOpen && (
              <button
                onClick={() => setDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-white text-[#647890] flex items-center justify-center cursor-pointer"
              >
                ×
              </button>
            )}
          </div>

          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索历史对话或语音…"
            className="w-full px-3.5 py-1.5 rounded-full bg-white text-[12px] text-[#4c3b2e] placeholder:text-[#9cb0c6] focus:outline-none"
          />

          <div className="flex bg-white/75 p-0.5 rounded-full">
            <button
              onClick={() => setSidebarTab("sessions")}
              className={`flex-1 py-1.5 rounded-full text-[11.5px] font-bold transition cursor-pointer ${
                sidebarTab === "sessions"
                  ? "bg-white text-[#6e4720] shadow-2xs"
                  : "text-[#7a8da3]"
              }`}
            >
              冒泡对话 ({store.chatSessions.length})
            </button>
            <button
              onClick={() => setSidebarTab("doll_voices")}
              className={`flex-1 py-1.5 rounded-full text-[11.5px] font-bold transition cursor-pointer ${
                sidebarTab === "doll_voices"
                  ? "bg-white text-[#6e4720] shadow-2xs"
                  : "text-[#7a8da3]"
              }`}
            >
              玩偶语音 ({store.dollVoiceRecords.length})
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
            {sidebarTab === "sessions"
              ? filteredSessions.map((sess) => {
                  const isActive = sess.id === activeSession?.id;
                  const lastMsg = sess.messages[sess.messages.length - 1];
                  return (
                    <div
                      key={sess.id}
                      onClick={() => {
                        onStoreChange(apiSelectChatSession(sess.id));
                        setDrawerOpen(false);
                      }}
                      className={`group px-3 py-2.5 rounded-[16px] transition cursor-pointer ${
                        isActive
                          ? "bg-white ring-1.5 ring-[#63a4f7] shadow-2xs"
                          : "bg-white/60 hover:bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[12.5px] font-bold text-[#4c3b2e] truncate">
                          {sess.title}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onStoreChange(apiDeleteChatSession(sess.id));
                          }}
                          className="opacity-0 group-hover:opacity-100 text-[12px] text-[#a0b1c5] hover:text-[#ef4444] px-1 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                      <p className="text-[11px] text-[#7f92a8] truncate mt-0.5">
                        {withPetName(lastMsg?.content || "新对话", petName)}
                      </p>
                    </div>
                  );
                })
              : filteredVoices.map((v) => (
                  <div key={v.id} className="p-2.5 rounded-[16px] bg-white/90 space-y-1.5">
                    <div className="flex items-center justify-between text-[10.5px] text-[#8ea2ba]">
                      <span className="font-bold text-[#b46914]">
                        {v.sourceLabel} · {v.durationSec}&quot;
                      </span>
                      <button
                        onClick={() => onStoreChange(apiDeleteDollVoice(v.id))}
                        className="hover:text-[#ef4444] cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                    <p className="text-[12px] text-[#4c3b2e] leading-snug">
                      {v.transcript}
                    </p>
                    <div className="flex items-center justify-between pt-0.5">
                      <button
                        onClick={() => handlePlayVoice(v.id, v.transcript, v.audioUrl)}
                        className="text-[11px] font-bold text-[#4a7ec7] cursor-pointer"
                      >
                        {playingId === v.id ? "■ 停止" : "▶ 听原声"}
                      </button>
                      <button
                        onClick={() => handleContinueFromVoice(v)}
                        className="px-2.5 py-0.5 rounded-full bg-[#e8f2ff] text-[#3b7dd8] text-[11px] font-bold cursor-pointer"
                      >
                        接着聊 ›
                      </button>
                    </div>
                  </div>
                ))}
          </div>
        </div>

        {/* MAIN CHAT AREA */}
        <div className="flex-1 flex flex-col min-w-0 bg-gradient-to-b from-[#f9fbff] to-[#eff6ff]">
          <div className="px-4 py-3 bg-white/85 backdrop-blur-md border-b border-[#e8f0fb] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                onClick={() => setDrawerOpen(!drawerOpen)}
                className={`${
                  showStaticSidebar ? "md:hidden" : ""
                } w-8 h-8 rounded-full bg-[#edf4fc] text-[#4a7ec7] flex items-center justify-center shrink-0 cursor-pointer`}
              >
                <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <line x1="3.5" y1="6" x2="16.5" y2="6" />
                  <line x1="3.5" y1="10" x2="16.5" y2="10" />
                  <line x1="3.5" y1="14" x2="12.5" y2="14" />
                </svg>
              </button>

              <div className="w-8 h-8 rounded-full bg-[#e6f2fe] overflow-hidden shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${BASE_PATH}/kanshan-anim/wave.gif`} alt="" className="w-8 h-8 object-cover" />
              </div>

              <div className="min-w-0">
                <div className="text-[14px] font-bold text-[#5a3d20] truncate">
                  {activeSession?.title || `${petName}的树洞`}
                </div>
                <div className="text-[10.5px] text-[#7a8da3] truncate">
                  平时随便聊聊，旧想法会随时间悄悄长成左下角小雪球
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-[#eef3fa] hover:bg-[#e2ebf7] flex items-center justify-center text-[#75889e] cursor-pointer shrink-0"
            >
              <svg viewBox="0 0 20 20" className="w-4 h-4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <line x1="5" y1="5" x2="15" y2="15" />
                <line x1="15" y1="5" x2="5" y2="15" />
              </svg>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
            {activeSession?.messages.map((m) => {
              const isUser = m.role === "user";
              return (
                <div
                  key={m.id}
                  className={`flex items-end gap-2 ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {!isUser && (
                    <div className="w-7 h-7 rounded-full bg-white shadow-2xs overflow-hidden shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${BASE_PATH}/kanshan-anim/idle.gif`} alt="" className="w-7 h-7 object-contain" />
                    </div>
                  )}

                  <div
                    className={`max-w-[80%] px-3.5 py-2.5 rounded-[20px] text-[13.5px] leading-relaxed ${
                      isUser
                        ? "bg-[#63a4f7] text-white rounded-br-[6px]"
                        : "bg-white text-[#4c3b2e] shadow-[0_2px_10px_rgba(140,170,210,0.1)] rounded-bl-[6px]"
                    }`}
                  >
                    {m.inputType === "voice" && (
                      <button
                        onClick={() => handlePlayVoice(m.id, m.content, m.audioUrl)}
                        className={`flex items-center gap-1 text-[11px] font-bold mb-1 ${
                          isUser ? "text-white/95" : "text-[#4a7ec7]"
                        } cursor-pointer`}
                      >
                        <span>{playingId === m.id ? "■ 停止" : "▶ 语音记录"}</span>
                        {m.durationSec && <span>{m.durationSec}&quot;</span>}
                      </button>
                    )}
                    <div className="whitespace-pre-wrap">
                      {isUser ? m.content : withPetName(m.content, petName)}
                    </div>
                  </div>
                </div>
              );
            })}

            {sending && (
              <div className="text-[12px] text-[#8ea2ba] pl-9">{petName}正在听…</div>
            )}
            <div ref={scrollEndRef} />
          </div>

          <div className="p-3 bg-white/92 border-t border-[#e8f0fb]">
            <div className="flex items-center gap-2">
              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  onHoldSpeakStart(activeSession?.id);
                }}
                className={`px-3.5 py-2.5 rounded-full text-[12.5px] font-bold shrink-0 cursor-pointer transition select-none ${
                  isRecordingShared
                    ? "bg-[#2563eb] text-white shadow-md animate-pulse"
                    : isPressingShared
                    ? "bg-[#60a5fa] text-white"
                    : "bg-[#e8f2ff] hover:bg-[#dbeafe] text-[#2563eb]"
                }`}
              >
                {isRecordingShared
                  ? `聆听中 ${recordingSecShared}s · 松开结束`
                  : isPressingShared
                  ? "继续按住…"
                  : "按住说话"}
              </button>

              <input
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendText();
                  }
                }}
                placeholder={`跟 ${petName} 随便冒泡聊聊…`}
                className="flex-1 rounded-full bg-[#f3f7fd] px-4 py-2.5 text-[13.5px] text-[#3f3125] placeholder:text-[#9cb0c6] focus:outline-none focus:bg-white"
              />

              <button
                disabled={!inputText.trim() || sending}
                onClick={handleSendText}
                className="px-4 py-2.5 rounded-full bg-[#63a4f7] disabled:opacity-40 text-white text-[13px] font-bold shrink-0 cursor-pointer transition"
              >
                发送
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
