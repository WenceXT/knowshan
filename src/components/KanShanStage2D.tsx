"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  HoardedItem,
  PetState,
  TouchReactionId,
  TouchZone,
} from "@/types/knowshan";

export interface KanShanStage2DProps {
  pet: PetState;
  hoardedItems: HoardedItem[];
  activeReaction: { id: TouchReactionId; seq: number } | null;
  isHuntingTreasure: boolean;
  isRecordingNose: boolean;
  isPressingNose: boolean;
  recordingSec: number;
  onTouchZone: (zone: TouchZone) => void;
  onNosePointerDown: () => void;
  onSelectHoardItem: (item: HoardedItem) => void;
  shouldSuppressClick: () => boolean;
}

function Treasure2DGlyph({ kind }: { kind: string }) {
  if (kind === "fish") {
    return (
      <svg viewBox="0 0 44 44" className="w-9 h-9">
        <ellipse cx="19" cy="22" rx="12" ry="7.8" fill="#7dd3fc" stroke="#ffffff" strokeWidth="2" />
        <polygon points="30,22 39,15 39,29" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.5" />
        <circle cx="13" cy="20" r="1.8" fill="#1e293b" />
      </svg>
    );
  }
  if (kind === "card" || kind === "plane") {
    return (
      <svg viewBox="0 0 44 44" className="w-9 h-9">
        <rect
          x="8"
          y="12"
          width="28"
          height="20"
          rx="5"
          transform="rotate(-7 22 22)"
          fill="#fef3c7"
          stroke="#ffffff"
          strokeWidth="2"
        />
        <circle cx="22" cy="22" r="4" fill="#fb7185" />
      </svg>
    );
  }
  if (kind === "cocoa") {
    return (
      <svg viewBox="0 0 44 44" className="w-9 h-9">
        <rect x="12" y="15" width="18" height="18" rx="5.5" fill="#fb7185" stroke="#ffffff" strokeWidth="2" />
        <ellipse cx="21" cy="16" rx="8" ry="3.5" fill="#fffbeb" />
        <path d="M30 18 A3.8 3.8 0 0 1 30 27" fill="none" stroke="#ffffff" strokeWidth="2.2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 44 44" className="w-9 h-9">
      <rect x="13" y="12" width="18" height="22" rx="7" fill="#bae6fd" fillOpacity="0.88" stroke="#ffffff" strokeWidth="2" />
      <rect x="16.5" y="8" width="11" height="4.5" rx="2.2" fill="#fb7185" />
      <path d="M22 16 L24 20.5 L29 21 L25 24.4 L26.2 29.2 L22 26.6 L17.8 29.2 L19 24.4 L15 21 L20 20.5 Z" fill="#fde047" />
    </svg>
  );
}

export default function KanShanStage2D({
  pet,
  hoardedItems,
  activeReaction,
  isHuntingTreasure,
  isRecordingNose,
  isPressingNose,
  recordingSec,
  onTouchZone,
  onNosePointerDown,
  onSelectHoardItem,
  shouldSuppressClick,
}: KanShanStage2DProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const [isBlinking, setIsBlinking] = useState(false);
  const [rxnId, setRxnId] = useState<TouchReactionId | null>(null);
  // 纯背景氛围阶段：calm -> roll_snow -> snowman -> stretch
  const [ambientPhase, setAmbientPhase] = useState<
    "calm" | "roll_snow" | "snowman" | "stretch"
  >("calm");

  useEffect(() => {
    if (!activeReaction) return;
    setRxnId(activeReaction.id);
    const dur =
      activeReaction.id === "feeding_happy" || activeReaction.id === "publish_celebrate"
        ? 1700
        : 950;
    const timer = setTimeout(() => setRxnId(null), dur);
    return () => clearTimeout(timer);
  }, [activeReaction]);

  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    const scheduleBlink = () => {
      const delay = 2500 + Math.random() * 1800;
      timeoutId = setTimeout(() => {
        setIsBlinking(true);
        setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 150);
      }, delay);
    };
    scheduleBlink();
    return () => clearTimeout(timeoutId);
  }, []);

  // 2D 纯氛围待机循环（自己玩雪、滚雪球、堆雪人，不弹任何框）
  useEffect(() => {
    const seq: ("calm" | "roll_snow" | "snowman" | "stretch")[] = [
      "calm",
      "roll_snow",
      "snowman",
      "stretch",
    ];
    let idx = 0;
    const iv = setInterval(() => {
      idx = (idx + 1) % seq.length;
      setAmbientPhase(seq[idx]);
    }, 5500);
    return () => clearInterval(iv);
  }, []);

  const handlePointerMove = (e: React.PointerEvent) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setLook({
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
    });
  };

  const handleZoneClick = (zone: TouchZone) => {
    if (shouldSuppressClick() || isRecordingNose) return;
    onTouchZone(zone);
  };

  const eq = pet.equippedItems || [];
  const faceX = look.x * 5;
  const faceY = look.y * 3;

  let bodyTransform = "translate(0px, 0px) scale(1, 1)";
  if (
    rxnId === "body_happy_hop" ||
    rxnId === "publish_celebrate" ||
    isHuntingTreasure
  ) {
    bodyTransform = "translate(0px, -24px) scale(0.96, 1.06)";
  } else if (rxnId === "cheek_tilt_squint") {
    bodyTransform = "rotate(7deg) translate(4px, 2px)";
  } else if (rxnId === "cheek_puff_shy") {
    bodyTransform = "translate(-12px, 4px) scale(1.07, 0.95)";
  } else if (rxnId === "crown_nuzzle") {
    bodyTransform = "rotate(-5deg) translate(0px, 5px) scale(1.04, 0.96)";
  } else if (rxnId === "crown_nod") {
    bodyTransform = "translate(0px, 7px) scale(1.03, 0.97)";
  } else if (ambientPhase === "stretch" && !rxnId) {
    bodyTransform = "translate(0px, -6px) scale(0.97, 1.04)";
  }

  const showHappyArcEye =
    isHuntingTreasure ||
    ambientPhase === "snowman" ||
    ambientPhase === "stretch" ||
    rxnId === "crown_nuzzle" ||
    rxnId === "crown_nod" ||
    rxnId === "body_happy_hop" ||
    rxnId === "feeding_happy" ||
    rxnId === "publish_celebrate";

  const spotClasses = [
    "left-[52%] bottom-[16%]",
    "right-[12%] bottom-[19%]",
    "left-[22%] top-[46%]",
  ];

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setLook({ x: 0, y: 0 })}
      className="relative w-full h-full overflow-hidden flex items-center justify-center select-none"
    >
      <style>{`
        @keyframes ks2d-breathe {
          0%, 100% { transform: translateY(0px) scale(1, 1); }
          50% { transform: translateY(-3px) scale(0.994, 1.012); }
        }
        @keyframes ks2d-shake {
          0%, 100% { transform: translateX(0) rotate(0deg); }
          25% { transform: translateX(-6px) rotate(-4deg); }
          75% { transform: translateX(6px) rotate(4deg); }
        }
        @keyframes ks2d-tail {
          0%, 100% { transform: rotate(-10deg); }
          50% { transform: rotate(12deg); }
        }
        @keyframes ks2d-bob {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-6px); }
        }
        @keyframes ks2d-amb-roll {
          0%, 100% { transform: translate(86px, 390px) rotate(0deg) scale(0.75); }
          50% { transform: translate(62px, 386px) rotate(-180deg) scale(0.95); }
        }
      `}</style>

      {/* 2D ARCTIC ROOM BACKGROUND */}
      <svg
        viewBox="0 0 500 800"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          <linearGradient id="wallGrad2d" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c4dcf7" />
            <stop offset="56%" stopColor="#e3effd" />
            <stop offset="100%" stopColor="#cde2fa" />
          </linearGradient>
          <linearGradient id="floorGrad2d" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d8e9fc" />
            <stop offset="100%" stopColor="#bad5f5" />
          </linearGradient>
          <linearGradient id="shellPetal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e8f3ff" />
            <stop offset="100%" stopColor="#b8d6f6" />
          </linearGradient>
        </defs>

        <rect x="0" y="0" width="500" height="545" fill="url(#wallGrad2d)" />
        <rect x="0" y="538" width="500" height="262" fill="url(#floorGrad2d)" />
        <rect x="0" y="532" width="500" height="10" fill="#eef6ff" opacity="0.85" />
        <polygon points="60,0 265,0 385,538 120,538" fill="#ffffff" opacity="0.22" />

        <g transform="translate(26, 368)">
          <ellipse cx="110" cy="182" rx="96" ry="16" fill="#94b9e3" opacity="0.38" />
          <path d="M24 128 C12 72, 42 46, 58 118 Z" fill="url(#shellPetal)" stroke="#9bc2ea" strokeWidth="2" />
          <path d="M50 124 C45 48, 80 28, 92 118 Z" fill="#cbe3fb" stroke="#9bc2ea" strokeWidth="2" />
          <path d="M84 122 C86 36, 128 36, 130 122 Z" fill="url(#shellPetal)" stroke="#9bc2ea" strokeWidth="2" />
          <path d="M122 118 C134 28, 170 48, 164 124 Z" fill="#cbe3fb" stroke="#9bc2ea" strokeWidth="2" />
          <path d="M154 118 C170 46, 200 72, 188 128 Z" fill="url(#shellPetal)" stroke="#9bc2ea" strokeWidth="2" />
          <rect x="18" y="126" width="180" height="48" rx="24" fill="#a8ccf0" stroke="#93bbe6" strokeWidth="2" />
          <ellipse cx="108" cy="128" rx="84" ry="20" fill="#e4f1fe" />
        </g>

        <g transform="translate(250, 596)">
          <ellipse cx="0" cy="14" rx="196" ry="52" fill="#8ec1f6" stroke="#7ab3ef" strokeWidth="2.5" />
          <ellipse cx="-146" cy="-24" rx="44" ry="20" transform="rotate(-12 -146 -24)" fill="#8ec1f6" stroke="#7ab3ef" strokeWidth="2" />
          <ellipse cx="-144" cy="-23" rx="29" ry="13" transform="rotate(-12 -144 -23)" fill="#f9fcff" />
          <ellipse cx="-54" cy="-46" rx="46" ry="20" transform="rotate(-4 -54 -46)" fill="#8ec1f6" stroke="#7ab3ef" strokeWidth="2" />
          <ellipse cx="-54" cy="-45" rx="31" ry="13" transform="rotate(-4 -54 -45)" fill="#f9fcff" />
          <ellipse cx="54" cy="-46" rx="46" ry="20" transform="rotate(4 54 -46)" fill="#8ec1f6" stroke="#7ab3ef" strokeWidth="2" />
          <ellipse cx="54" cy="-45" rx="31" ry="13" transform="rotate(4 54 -45)" fill="#f9fcff" />
          <ellipse cx="146" cy="-24" rx="44" ry="20" transform="rotate(12 146 -24)" fill="#8ec1f6" stroke="#7ab3ef" strokeWidth="2" />
          <ellipse cx="144" cy="-23" rx="29" ry="13" transform="rotate(12 144 -23)" fill="#f9fcff" />
          <ellipse cx="0" cy="15" rx="154" ry="39" fill="#f9fcff" />
        </g>
      </svg>

      {/* FLOATING ROOM TREASURES */}
      {hoardedItems.slice(0, 3).map((item, idx) => (
        <button
          key={item.id}
          onClick={() => onSelectHoardItem(item)}
          className={`group absolute ${spotClasses[idx]} z-20 flex flex-col items-center cursor-pointer transition`}
          style={{ animation: `ks2d-bob ${3.0 + idx * 0.4}s ease-in-out infinite` }}
        >
          <div className="relative flex items-center justify-center">
            <span className="absolute w-12 h-12 rounded-full bg-amber-200/55 blur-md group-hover:bg-amber-300/75 transition" />
            <Treasure2DGlyph kind={item.emoji} />
          </div>
          <span className="mt-0.5 px-2 py-0.5 rounded-full bg-[#fdfbf7]/90 shadow-2xs text-[10.5px] font-bold text-[#784315] whitespace-nowrap">
            {item.itemName}
          </span>
        </button>
      ))}

      {/* 2D STAGE SVG */}
      <div className="relative z-10 mt-10 flex items-center justify-center">
        <svg
          viewBox="0 0 380 460"
          className="w-[248px] sm:w-[272px] mt-8 h-auto overflow-visible drop-shadow-[0_12px_20px_rgba(92,130,178,0.16)]"
        >
          <defs>
            <linearGradient id="ksBody2d" x1="0.15" y1="0" x2="0.85" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="76%" stopColor="#f8fbff" />
              <stop offset="100%" stopColor="#e6f0fb" />
            </linearGradient>
          </defs>

          <ellipse cx="222" cy="418" rx="68" ry="12" fill="#8bb6e8" opacity="0.34" />

          {/* 纯背景氛围：自己滚雪球 / 堆小雪人（无点击弹窗，纯陪伴装饰） */}
          {ambientPhase === "roll_snow" && (
            <g pointerEvents="none" style={{ animation: "ks2d-amb-roll 2.8s ease-in-out infinite" }}>
              <circle cx="0" cy="0" r="24" fill="#ffffff" stroke="#cfe2f7" strokeWidth="2.5" />
              <circle cx="-7" cy="-6" r="4" fill="#dbeafe" />
            </g>
          )}
          {ambientPhase === "snowman" && (
            <g pointerEvents="none">
              <ellipse cx="68" cy="412" rx="34" ry="7" fill="#8bb6e8" opacity="0.26" />
              <ellipse cx="68" cy="390" rx="28" ry="23" fill="#ffffff" stroke="#cfe2f7" strokeWidth="2.5" />
              <circle cx="68" cy="354" r="18" fill="#ffffff" stroke="#cfe2f7" strokeWidth="2.5" />
              <circle cx="62" cy="352" r="2.2" fill="#1e2430" />
              <circle cx="74" cy="352" r="2.2" fill="#1e2430" />
            </g>
          )}

          {/* STANDING 2D LIU KANSHAN */}
          <g
            style={{
              transformOrigin: "220px 412px",
              transition: "transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1)",
              transform: bodyTransform,
            }}
          >
            <g
              style={{
                transformOrigin: "220px 380px",
                animation:
                  rxnId === "body_fluff_shake"
                    ? "ks2d-shake 0.48s ease-in-out 2"
                    : "ks2d-breathe 3.4s ease-in-out infinite",
              }}
            >
              <g
                onClick={() => handleZoneClick("body")}
                className="cursor-pointer"
                style={{
                  transformOrigin: "156px 298px",
                  animation: "ks2d-tail 2.1s ease-in-out infinite",
                }}
              >
                <circle cx="134" cy="300" r="24" fill="#f6faff" stroke="#cfdff2" strokeWidth="3" />
              </g>

              <g fill="#1f242e" onClick={() => handleZoneClick("body")} className="cursor-pointer">
                <rect x="184" y="338" width="22" height="68" rx="10" />
                <ellipse cx="198" cy="408" rx="20" ry="13" />
                <rect x="234" y="338" width="22" height="68" rx="10" />
                <ellipse cx="250" cy="408" rx="21" ry="13" />
              </g>

              <g
                style={{
                  transformOrigin: "162px 226px",
                  transition: "transform 240ms ease",
                  transform:
                    ambientPhase === "stretch" && !rxnId
                      ? "rotate(128deg)"
                      : ambientPhase === "roll_snow" || ambientPhase === "snowman"
                      ? "rotate(22deg)"
                      : "rotate(0deg)",
                }}
              >
                <path
                  d="M162 226 Q134 256 130 296"
                  fill="none"
                  stroke="#1f242e"
                  strokeWidth="17"
                  strokeLinecap="round"
                />
                <circle cx="129" cy="300" r="11" fill="#1f242e" />
              </g>

              <g
                style={{
                  transformOrigin: "278px 232px",
                  transition: "transform 240ms ease",
                  transform:
                    rxnId === "feeding_happy"
                      ? "rotate(-88deg)"
                      : ambientPhase === "stretch" && !rxnId
                      ? "rotate(-118deg)"
                      : "rotate(0deg)",
                }}
              >
                <path
                  d="M278 232 Q294 268 290 310"
                  fill="none"
                  stroke="#1f242e"
                  strokeWidth="17"
                  strokeLinecap="round"
                />
                <circle cx="289" cy="314" r="10.5" fill="#1f242e" />
                {(eq.includes("codfish_plush") || rxnId === "feeding_happy") && (
                  <g transform="translate(292, 316) rotate(18)">
                    <ellipse cx="12" cy="0" rx="16" ry="9" fill="#7dd3fc" stroke="#38bdf8" strokeWidth="2.2" />
                    <polygon points="26,0 37,-8 37,8" fill="#38bdf8" />
                    <circle cx="5" cy="-2" r="2" fill="#1e293b" />
                  </g>
                )}
              </g>

              <path
                d="
                  M 176 116
                  C 174 68, 190 60, 202 74
                  C 210 84, 214 102, 218 112
                  Q 230 110, 240 112
                  C 246 96, 254 70, 266 72
                  C 278 74, 282 98, 278 128
                  C 292 164, 292 246, 288 304
                  C 284 344, 256 356, 220 356
                  C 180 356, 152 342, 152 298
                  C 152 232, 160 162, 176 116
                  Z
                "
                fill="url(#ksBody2d)"
                stroke="#cfe0f5"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <path
                d="M 218 152 C 252 146, 294 148, 304 176 C 310 202, 276 222, 232 214"
                fill="#ffffff"
                stroke="#d5e4f7"
                strokeWidth="2.4"
                strokeLinecap="round"
              />

              <rect
                x="164"
                y="56"
                width="124"
                height="86"
                fill="transparent"
                className="cursor-pointer"
                onClick={() => handleZoneClick("crown")}
              />
              <rect
                x="160"
                y="142"
                width="105"
                height="76"
                fill="transparent"
                className="cursor-pointer"
                onClick={() => handleZoneClick("cheek")}
              />
              <rect
                x="148"
                y="218"
                width="146"
                height="142"
                fill="transparent"
                className="cursor-pointer"
                onClick={() => handleZoneClick("body")}
              />

              <g
                transform={`translate(${faceX}, ${faceY})`}
                onClick={() => handleZoneClick("cheek")}
                className="cursor-pointer"
              >
                {showHappyArcEye ? (
                  <path
                    d="M192 166 Q200 156 208 166"
                    fill="none"
                    stroke="#1b2029"
                    strokeWidth="4.4"
                    strokeLinecap="round"
                  />
                ) : isBlinking ||
                  rxnId === "cheek_tilt_squint" ||
                  rxnId === "nose_wrinkle_blink" ? (
                  <line
                    x1="193"
                    y1="164"
                    x2="207"
                    y2="164"
                    stroke="#1b2029"
                    strokeWidth="3.8"
                    strokeLinecap="round"
                  />
                ) : (
                  <ellipse
                    cx="200"
                    cy="164"
                    rx="4.8"
                    ry={isRecordingNose ? 7.8 : 6.8}
                    fill="#181d26"
                  />
                )}

                {eq.includes("thick_glasses") && (
                  <g fill="none" stroke="#252c3b" strokeWidth="5.5">
                    <rect x="180" y="146" width="40" height="34" rx="9" fill="#ffffff" fillOpacity="0.18" />
                    <line x1="162" y1="158" x2="180" y2="158" strokeLinecap="round" />
                    <path d="M220 156 Q244 148 264 154" strokeLinecap="round" />
                  </g>
                )}
              </g>

              <g
                transform={`translate(${faceX * 1.1}, ${faceY * 1.1})`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onNosePointerDown();
                }}
                className="cursor-pointer"
              >
                {isRecordingNose && (
                  <circle
                    cx="286"
                    cy="176"
                    r="36"
                    fill="none"
                    stroke="#3b82f6"
                    strokeWidth="3.5"
                    strokeDasharray="6 6"
                  />
                )}
                <ellipse
                  cx="286"
                  cy="176"
                  rx={rxnId === "nose_wrinkle_blink" ? 29 : 26}
                  ry={rxnId === "nose_wrinkle_blink" ? 21 : 25}
                  transform="rotate(-10 286 176)"
                  fill="#1b2029"
                />
              </g>

              {eq.includes("zhihu_scarf") && (
                <g pointerEvents="none">
                  <path
                    d="M158 214 Q222 232 282 216 L280 238 Q222 254 160 236 Z"
                    fill="#4a8df8"
                    stroke="#3b76d4"
                    strokeWidth="2.4"
                  />
                  <rect
                    x="234"
                    y="228"
                    width="24"
                    height="48"
                    rx="9"
                    transform="rotate(-8 234 228)"
                    fill="#3b82f6"
                  />
                </g>
              )}

              {eq.includes("camp_beanie") && (
                <g pointerEvents="none">
                  <circle cx="228" cy="70" r="9.5" fill="#fbbf24" />
                  <path d="M198 106 C200 78, 256 78, 258 106 Z" fill="#313b4e" />
                  <rect x="195" y="102" width="66" height="12" rx="6" fill="#fbbf24" />
                </g>
              )}

              {eq.includes("ear_muffs") && (
                <g pointerEvents="none">
                  <path d="M174 114 Q228 84 278 116" fill="none" stroke="#93c5fd" strokeWidth="5.5" />
                  <circle cx="172" cy="120" r="14" fill="#fda4af" stroke="#fb7185" strokeWidth="2" />
                  <circle cx="280" cy="120" r="14" fill="#fda4af" stroke="#fb7185" strokeWidth="2" />
                </g>
              )}
            </g>
          </g>
        </svg>
      </div>

      {(isRecordingNose || isPressingNose) && (
        <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-[31%] z-20">
          {isRecordingNose ? (
            <div className="px-3 py-1 rounded-full bg-[#2563eb]/92 text-white text-[11.5px] font-bold shadow-md flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#fca5a5] animate-ping" />
              <span>聆听中 {recordingSec}s · 松开结束</span>
            </div>
          ) : (
            <div className="px-2.5 py-1 rounded-full bg-[#3b82f6]/90 text-white text-[11px] font-bold shadow-xs whitespace-nowrap">
              继续按住开始录音…
            </div>
          )}
        </div>
      )}
    </div>
  );
}
