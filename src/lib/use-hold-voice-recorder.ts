"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO_CONFIG } from "@/lib/demo-config";

export type VoicePermissionStatus =
  | "idle"
  | "requesting"
  | "granted"
  | "denied"
  | "device_error";

export interface PendingVoiceCapture {
  entrySource: "nose" | "burrow";
  sessionId?: string;
  durationSec: number;
  audioBlob?: Blob;
  audioUrl?: string;
  transcript: string;
  isSimulatedTranscript: boolean;
  transcribeStatus: "transcribing" | "ready" | "failed";
  errorMessage?: string;
}

interface UseHoldVoiceRecorderOptions {
  onShortNoseTap: () => void;
  onValidCaptureReady: (capture: PendingVoiceCapture) => void;
  onStatusBanner: (msg: string, tone?: "info" | "warn" | "error") => void;
  consumeSimulateTranscribeFail?: () => Promise<boolean> | boolean;
}

export function useHoldVoiceRecorder({
  onShortNoseTap,
  onValidCaptureReady,
  onStatusBanner,
  consumeSimulateTranscribeFail,
}: UseHoldVoiceRecorderOptions) {
  const [isPressing, setIsPressing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSource, setRecordingSource] = useState<"nose" | "burrow">("nose");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [permissionStatus, setPermissionStatus] = useState<VoicePermissionStatus>("idle");

  // 用 Ref 持有最新回调，避免状态重渲染触发全局卸载清理误杀 350ms 长按定时器！
  const optsRef = useRef({
    onShortNoseTap,
    onValidCaptureReady,
    onStatusBanner,
    consumeSimulateTranscribeFail,
  });

  useEffect(() => {
    optsRef.current = {
      onShortNoseTap,
      onValidCaptureReady,
      onStatusBanner,
      consumeSimulateTranscribeFail,
    };
  }, [
    onShortNoseTap,
    onValidCaptureReady,
    onStatusBanner,
    consumeSimulateTranscribeFail,
  ]);

  const isHeldRef = useRef(false);
  const enteredLongPressRef = useRef(false);
  const isRecordingRef = useRef(false);
  const activeSourceRef = useRef<"nose" | "burrow">("nose");
  const activeSessionIdRef = useRef<string | undefined>(undefined);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const maxDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rmsRafRef = useRef<number>(0);
  const peakRmsRef = useRef<number>(0);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const speechRecRef = useRef<any>(null);
  const liveTranscriptRef = useRef<string>("");
  const speechErrorRef = useRef<string | null>(null);
  const startMsRef = useRef<number>(0);
  const suppressClickUntilRef = useRef<number>(0);

  const releaseMediaResources = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (tickTimerRef.current) {
      clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
    if (maxDurationTimerRef.current) {
      clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
    if (rmsRafRef.current) {
      cancelAnimationFrame(rmsRafRef.current);
      rmsRafRef.current = 0;
    }
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore
    }
    speechRecRef.current = null;

    if (mediaRecRef.current && mediaRecRef.current.state !== "inactive") {
      try {
        mediaRecRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }

    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const transcribeBlobViaExternalApi = useCallback(async (blob?: Blob): Promise<string | null> => {
    if (!DEMO_CONFIG.EXTERNAL_ASR_API_URL || !blob) return null;
    const form = new FormData();
    form.append("audio", blob, "voice.webm");
    const resp = await fetch(DEMO_CONFIG.EXTERNAL_ASR_API_URL, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(9000),
    });
    if (!resp.ok) throw new Error(`ASR HTTP ${resp.status}`);
    const data = await resp.json();
    return typeof data?.transcript === "string" ? data.transcript.trim() : null;
  }, []);

  const finalizeRecording = useCallback(
    async (reason: "released" | "max_limit") => {
      if (!isRecordingRef.current) return;
      isRecordingRef.current = false;
      setIsRecording(false);
      setIsPressing(false);
      suppressClickUntilRef.current = Date.now() + 480;

      const rawDurationSec = (Date.now() - startMsRef.current) / 1000;
      const peakRms = peakRmsRef.current;
      const capturedText = liveTranscriptRef.current.trim();
      const entrySource = activeSourceRef.current;
      const sessionId = activeSessionIdRef.current;

      let finalBlob: Blob | undefined;
      let finalAudioUrl: string | undefined;

      const mr = mediaRecRef.current;
      if (mr && mr.state !== "inactive") {
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          mr.addEventListener("stop", done, { once: true });
          try {
            mr.stop();
          } catch {
            resolve();
          }
          setTimeout(resolve, 260);
        });
      }

      if (audioChunksRef.current.length > 0) {
        finalBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        if (finalBlob.size > 0) {
          finalAudioUrl = URL.createObjectURL(finalBlob);
        }
      }

      releaseMediaResources();

      // 1. 最短有效时长校验（< 1 秒不形成记录）
      if (rawDurationSec < DEMO_CONFIG.MIN_RECORD_SEC) {
        optsRef.current.onStatusBanner("录音时间不足 1 秒，未生成记录，请按住多说两句", "warn");
        return;
      }

      // 2. 空音频检测（无语音识别词且全程静音无有效音频块）
      const isSilentEmpty =
        !capturedText && peakRms < 0.004 && (!finalBlob || finalBlob.size < 600);
      if (isSilentEmpty) {
        if (finalAudioUrl) URL.revokeObjectURL(finalAudioUrl);
        optsRef.current.onStatusBanner(
          "未检测到有效人声（空音频），请对着麦克风说话后重试",
          "warn"
        );
        return;
      }

      if (reason === "max_limit") {
        optsRef.current.onStatusBanner("已达单次最长 60 秒，自动结束录音", "info");
      }

      const durationRounded = Math.min(
        DEMO_CONFIG.MAX_RECORD_SEC,
        Math.max(1, Math.round(rawDurationSec))
      );

      const shouldFailTranscribe =
        (await Promise.resolve(optsRef.current.consumeSimulateTranscribeFail?.())) || false;

      if (shouldFailTranscribe) {
        optsRef.current.onValidCaptureReady({
          entrySource,
          sessionId,
          durationSec: durationRounded,
          audioBlob: finalBlob,
          audioUrl: finalAudioUrl,
          transcript: "",
          isSimulatedTranscript: false,
          transcribeStatus: "failed",
          errorMessage: "语音转写未成功（联调模拟失败），录音已保留，可点击「重试转写」或重新录制。",
        });
        return;
      }

      if (DEMO_CONFIG.EXTERNAL_ASR_API_URL && finalBlob) {
        try {
          const remoteText = await transcribeBlobViaExternalApi(finalBlob);
          if (remoteText) {
            optsRef.current.onValidCaptureReady({
              entrySource,
              sessionId,
              durationSec: durationRounded,
              audioBlob: finalBlob,
              audioUrl: finalAudioUrl,
              transcript: remoteText,
              isSimulatedTranscript: false,
              transcribeStatus: "ready",
            });
            return;
          }
        } catch {
          optsRef.current.onValidCaptureReady({
            entrySource,
            sessionId,
            durationSec: durationRounded,
            audioBlob: finalBlob,
            audioUrl: finalAudioUrl,
            transcript: capturedText,
            isSimulatedTranscript: false,
            transcribeStatus: "failed",
            errorMessage: "远程语音转写请求失败，当前录音已保留，可重试转写或手动补充纠正。",
          });
          return;
        }
      }

      if (capturedText) {
        optsRef.current.onValidCaptureReady({
          entrySource,
          sessionId,
          durationSec: durationRounded,
          audioBlob: finalBlob,
          audioUrl: finalAudioUrl,
          transcript: capturedText,
          isSimulatedTranscript: false,
          transcribeStatus: "ready",
        });
      } else {
        optsRef.current.onValidCaptureReady({
          entrySource,
          sessionId,
          durationSec: durationRounded,
          audioBlob: finalBlob,
          audioUrl: finalAudioUrl,
          transcript: "",
          isSimulatedTranscript: false,
          transcribeStatus: "failed",
          errorMessage:
            speechErrorRef.current ||
            "当前浏览器未返回自动语音识别文本，原声录音已保留；可点击「重试转写」、手动输入原话，或选用下方带独立标识的「演示模拟转写」。",
        });
      }
    },
    [releaseMediaResources, transcribeBlobViaExternalApi]
  );

  const abortInterruptedRecording = useCallback(
    (msg: string) => {
      if (!isRecordingRef.current && !isHeldRef.current) return;
      isHeldRef.current = false;
      const wasRec = isRecordingRef.current;
      isRecordingRef.current = false;
      setIsRecording(false);
      setIsPressing(false);
      suppressClickUntilRef.current = Date.now() + 480;
      releaseMediaResources();
      if (wasRec) {
        optsRef.current.onStatusBanner(msg, "warn");
      }
    },
    [releaseMediaResources]
  );

  const startCaptureAfterLongPress = useCallback(async () => {
    enteredLongPressRef.current = true;
    suppressClickUntilRef.current = Date.now() + 600;

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setPermissionStatus("device_error");
      setIsPressing(false);
      isHeldRef.current = false;
      optsRef.current.onStatusBanner(
        "当前浏览器或设备不支持麦克风采集，请检查浏览器权限或 HTTPS 环境",
        "error"
      );
      return;
    }

    setPermissionStatus("requesting");
    optsRef.current.onStatusBanner("正在请求麦克风权限…", "info");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      isHeldRef.current = false;
      setIsPressing(false);
      const errName = (err as Error)?.name || "";
      if (
        errName === "NotAllowedError" ||
        errName === "PermissionDeniedError" ||
        errName === "SecurityError"
      ) {
        setPermissionStatus("denied");
        optsRef.current.onStatusBanner(
          "麦克风权限已被拒绝，请在浏览器地址栏开启麦克风权限后再试",
          "error"
        );
      } else {
        setPermissionStatus("device_error");
        optsRef.current.onStatusBanner(
          "未检测到可用麦克风硬件（或权限受限），请连接麦克风后重试",
          "error"
        );
      }
      return;
    }

    setPermissionStatus("granted");

    // 第三节第 2 条：首次请求权限时，如果用户已松手，授权完成后立即释放麦克风并提示重新按住
    if (!isHeldRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      setIsPressing(false);
      optsRef.current.onStatusBanner("麦克风授权已完成，请重新按住说话", "info");
      return;
    }

    streamRef.current = stream;
    audioChunksRef.current = [];
    liveTranscriptRef.current = "";
    speechErrorRef.current = null;
    peakRmsRef.current = 0;
    startMsRef.current = Date.now();
    setElapsedSec(0);
    isRecordingRef.current = true;
    setIsRecording(true);

    const audioTrack = stream.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.onended = () => {
        if (isRecordingRef.current) {
          abortInterruptedRecording("麦克风连接中断，已停止采集，请重新按住录制");
        }
      };
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.fftSize);
        const sampleRms = () => {
          if (!isRecordingRef.current) return;
          analyser.getByteTimeDomainData(buf);
          let sumSq = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i] - 128) / 128;
            sumSq += v * v;
          }
          const rms = Math.sqrt(sumSq / buf.length);
          if (rms > peakRmsRef.current) peakRmsRef.current = rms;
          rmsRafRef.current = requestAnimationFrame(sampleRms);
        };
        rmsRafRef.current = requestAnimationFrame(sampleRms);
      }
    } catch {
      // ignore
    }

    try {
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      mr.start(200);
      mediaRecRef.current = mr;
    } catch {
      // ignore
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SR) {
      try {
        const rec = new SR();
        rec.lang = "zh-CN";
        rec.continuous = true;
        rec.interimResults = true;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        rec.onresult = (e: any) => {
          let text = "";
          for (let i = 0; i < e.results.length; i++) {
            text += e.results[i][0].transcript;
          }
          if (text.trim()) {
            liveTranscriptRef.current = text.trim();
          }
        };
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        rec.onerror = (ev: any) => {
          if (ev?.error && ev.error !== "no-speech" && ev.error !== "aborted") {
            speechErrorRef.current = `浏览器语音识别暂不可用（${ev.error}），原声录音已保留。`;
          }
        };
        rec.start();
        speechRecRef.current = rec;
      } catch {
        // ignore
      }
    }

    tickTimerRef.current = setInterval(() => {
      const sec = Math.min(
        DEMO_CONFIG.MAX_RECORD_SEC,
        Math.floor((Date.now() - startMsRef.current) / 1000)
      );
      setElapsedSec(sec);
    }, 200);

    maxDurationTimerRef.current = setTimeout(() => {
      if (isRecordingRef.current) {
        isHeldRef.current = false;
        finalizeRecording("max_limit");
      }
    }, DEMO_CONFIG.MAX_RECORD_SEC * 1000);
  }, [abortInterruptedRecording, finalizeRecording]);

  const beginHold = useCallback(
    (source: "nose" | "burrow", sessionId?: string) => {
      if (isRecordingRef.current || isHeldRef.current) return;
      isHeldRef.current = true;
      enteredLongPressRef.current = false;
      activeSourceRef.current = source;
      activeSessionIdRef.current = sessionId;
      setRecordingSource(source);
      setIsPressing(true);

      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      holdTimerRef.current = setTimeout(() => {
        holdTimerRef.current = null;
        if (isHeldRef.current) {
          startCaptureAfterLongPress();
        }
      }, DEMO_CONFIG.LONG_PRESS_MS);
    },
    [startCaptureAfterLongPress]
  );

  const endHold = useCallback(() => {
    if (!isHeldRef.current && !isRecordingRef.current) return;
    const wasHeldBeforeLongPress = isHeldRef.current && !enteredLongPressRef.current;
    const source = activeSourceRef.current;
    isHeldRef.current = false;
    setIsPressing(false);

    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    if (isRecordingRef.current) {
      finalizeRecording("released");
      return;
    }

    if (wasHeldBeforeLongPress) {
      if (source === "nose") {
        suppressClickUntilRef.current = Date.now() + 260;
        optsRef.current.onShortNoseTap();
      } else {
        optsRef.current.onStatusBanner("请按住不放开始说话，松开结束", "info");
      }
    }
  }, [finalizeRecording]);

  // 稳定挂载一次全局事件监听，不在重渲染时误触发清理！
  useEffect(() => {
    const onGlobalPointerUp = () => {
      if (isHeldRef.current || isRecordingRef.current) {
        endHold();
      }
    };
    const onGlobalPointerCancel = () => {
      if (isRecordingRef.current) {
        abortInterruptedRecording("触控被系统取消，录音已停止，请重新按住说话");
      } else if (isHeldRef.current) {
        isHeldRef.current = false;
        setIsPressing(false);
        releaseMediaResources();
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden && (isRecordingRef.current || isHeldRef.current)) {
        abortInterruptedRecording("页面切换至后台，录音已自动停止，请返回后重新录制");
      }
    };

    window.addEventListener("pointerup", onGlobalPointerUp);
    window.addEventListener("pointercancel", onGlobalPointerCancel);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.removeEventListener("pointerup", onGlobalPointerUp);
      window.removeEventListener("pointercancel", onGlobalPointerCancel);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      releaseMediaResources();
    };
  }, [abortInterruptedRecording, endHold, releaseMediaResources]);

  const shouldSuppressFollowupClick = useCallback(() => {
    return Date.now() < suppressClickUntilRef.current;
  }, []);

  const retryTranscribeCapture = useCallback(
    async (capture: PendingVoiceCapture): Promise<PendingVoiceCapture> => {
      const shouldFail =
        (await Promise.resolve(optsRef.current.consumeSimulateTranscribeFail?.())) || false;
      if (shouldFail) {
        return {
          ...capture,
          transcribeStatus: "failed",
          errorMessage: "重试转写未成功（联调模拟失败），录音仍已保留，可再次重试。",
        };
      }
      if (DEMO_CONFIG.EXTERNAL_ASR_API_URL && capture.audioBlob) {
        try {
          const text = await transcribeBlobViaExternalApi(capture.audioBlob);
          if (text) {
            return {
              ...capture,
              transcript: text,
              isSimulatedTranscript: false,
              transcribeStatus: "ready",
              errorMessage: undefined,
            };
          }
        } catch {
          return {
            ...capture,
            transcribeStatus: "failed",
            errorMessage: "连接外部转写服务失败，录音仍保留，请稍后重试或手动输入。",
          };
        }
      }
      if (capture.transcript.trim()) {
        return {
          ...capture,
          transcribeStatus: "ready",
          errorMessage: undefined,
        };
      }
      return {
        ...capture,
        transcribeStatus: "failed",
        errorMessage:
          "实时语音流无法离线二次识别，原声录音已保留；你可以直接听原声手动输入，或点击下方「演示模拟转写」测试后续流程。",
      };
    },
    [transcribeBlobViaExternalApi]
  );

  return {
    isPressing,
    isRecording,
    recordingSource,
    elapsedSec,
    permissionStatus,
    beginHold,
    endHold,
    abortInterruptedRecording,
    shouldSuppressFollowupClick,
    retryTranscribeCapture,
  };
}
