"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { Mic, Square } from "lucide-react";
import { useT } from "@/i18n/use-t";

export type MicVisualState = "idle" | "listening" | "processing" | "unavailable" | "error";

export interface MicButtonProps {
  language: string;
  onTranscript: (text: string) => void;
  onInterim?: (text: string) => void;
  onListeningChange?: (listening: boolean) => void;
  disabled?: boolean;
  visualState?: MicVisualState;
}

type SegmentStatus = "pending" | "success" | "failed";

type Segment = {
  index: number;
  promise: Promise<string>;
  resolve: (text: string) => void;
  status: SegmentStatus;
  text: string;
};

type RecordingSession = {
  stream: MediaStream;
  audioContext: AudioContext;
  analyser: AnalyserNode;
  frame: number | null;
  hardCap: ReturnType<typeof setTimeout> | null;
  recorder: MediaRecorder | null;
  segments: Segment[];
  nextSegmentIndex: number;
  nextInterimIndex: number;
  failedSegments: number;
  startedAt: number;
  segmentStartedAt: number;
  quietSince: number | null;
  noiseFloor: number;
  hasSpoken: boolean;
  lastVoiceAt: number;
  finishRequested: boolean;
  cancelled: boolean;
  finalizing: boolean;
};

const subscribeNoop = () => () => {};
const idleLevels = ["h-1", "h-2", "h-3", "h-2", "h-1"];
const listeningLevels = ["h-3", "h-5", "h-4", "h-5", "h-3"];

export function MicButton({
  language,
  onTranscript,
  onInterim,
  onListeningChange,
  disabled = false,
  visualState,
}: MicButtonProps) {
  const t = useT();
  const [failed, setFailed] = useState(false);
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [levels, setLevels] = useState(idleLevels);
  const sessionRef = useRef<RecordingSession | null>(null);
  const recordingRef = useRef(false);
  const pressStartedAt = useRef(0);
  const mediaSupported = useSyncExternalStore(
    subscribeNoop,
    () => Boolean(navigator.mediaDevices?.getUserMedia),
    () => true,
  );
  const unavailable = process.env.NEXT_PUBLIC_STT_DISABLED === "1" || !mediaSupported;
  const state: MicVisualState =
    visualState === "unavailable" || visualState === "error"
      ? visualState
      : failed
        ? "error"
        : processing
          ? "processing"
          : recording
            ? "listening"
            : visualState ?? "idle";

  function cleanupSession(session: RecordingSession) {
    if (session.frame !== null) cancelAnimationFrame(session.frame);
    if (session.hardCap) clearTimeout(session.hardCap);
    session.frame = null;
    session.hardCap = null;
    session.stream.getTracks().forEach((track) => track.stop());
    if (session.audioContext.state !== "closed") void session.audioContext.close();
    if (sessionRef.current === session) sessionRef.current = null;
    setLevels(idleLevels);
  }

  function flushInterim(session: RecordingSession) {
    while (session.nextInterimIndex < session.segments.length) {
      const segment = session.segments[session.nextInterimIndex];
      if (segment.status === "pending") break;
      session.nextInterimIndex += 1;
    }
    const joined = session.segments
      .filter((segment) => segment.status === "success" && segment.text)
      .sort((a, b) => a.index - b.index)
      .map((segment) => segment.text)
      .join(" ");
    if (joined) onInterim?.(joined);
  }

  function settleSegment(session: RecordingSession, segment: Segment, status: SegmentStatus, text = "") {
    if (segment.status !== "pending") return;
    segment.status = status;
    segment.text = text.trim();
    segment.resolve(segment.text);
    if (status === "failed") session.failedSegments += 1;
    flushInterim(session);
  }

  async function transcribe(blob: Blob, index: number): Promise<string> {
    const form = new FormData();
    form.append("audio", blob, `segment-${index}.webm`);
    form.append("language", language);
    const response = await fetch("/api/stt/transcribe", { method: "POST", body: form });
    const result = await response.json();
    if (!response.ok || typeof result.transcript !== "string") throw new Error("Transcription failed");
    return result.transcript;
  }

  async function finalizeSession(session: RecordingSession) {
    if (session.finalizing) return;
    session.finalizing = true;
    await Promise.all(session.segments.map((segment) => segment.promise));
    if (!session.cancelled) {
      if (session.segments.length > 0 && session.failedSegments === session.segments.length) setFailed(true);
      const joined = session.segments
        .filter((segment) => segment.status === "success" && segment.text)
        .sort((a, b) => a.index - b.index)
        .map((segment) => segment.text)
        .join(" ");
      if (joined) onTranscript(joined);
    }
    setProcessing(false);
    cleanupSession(session);
  }

  function startSegment(session: RecordingSession) {
    const index = session.nextSegmentIndex++;
    let resolveSegment!: (text: string) => void;
    const segment: Segment = {
      index,
      promise: new Promise((resolve) => { resolveSegment = resolve; }),
      resolve: resolveSegment,
      status: "pending",
      text: "",
    };
    session.segments.push(segment);
    const chunks: Blob[] = [];
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : undefined;
    const recorder = mimeType ? new MediaRecorder(session.stream, { mimeType }) : new MediaRecorder(session.stream);
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      if (session.cancelled || blob.size === 0) {
        settleSegment(session, segment, "success");
        if (session.finishRequested) void finalizeSession(session);
        return;
      }
      void transcribe(blob, index)
        .then((text) => {
          settleSegment(session, segment, "success", text);
          if (session.finishRequested) void finalizeSession(session);
        })
        .catch(() => {
          settleSegment(session, segment, "failed");
          if (session.finishRequested) void finalizeSession(session);
        });
    };
    session.recorder = recorder;
    session.segmentStartedAt = Date.now();
    session.quietSince = null;
    try {
      recorder.start();
    } catch {
      session.recorder = null;
      settleSegment(session, segment, "failed");
    }
  }

  function cutSegment(session: RecordingSession) {
    const current = session.recorder;
    if (!current || current.state === "inactive" || session.finishRequested) return;
    session.recorder = null;
    try {
      current.stop();
    } catch {
      const segment = session.segments[session.segments.length - 1];
      if (segment) settleSegment(session, segment, "failed");
    }
    if (!session.finishRequested) startSegment(session);
  }

  function stopSession(mode: "stop" | "cancel" = "stop") {
    const session = sessionRef.current;
    if (!session || session.finishRequested) return;
    session.finishRequested = true;
    session.cancelled = mode === "cancel";
    recordingRef.current = false;
    setRecording(false);
    setProcessing(true);
    onListeningChange?.(false);
    if (session.frame !== null) cancelAnimationFrame(session.frame);
    if (session.hardCap) clearTimeout(session.hardCap);
    session.frame = null;
    session.hardCap = null;
    const current = session.recorder;
    session.recorder = null;
    if (!current || current.state === "inactive") {
      void finalizeSession(session);
      return;
    }
    try {
      current.stop();
    } catch {
      const segment = session.segments[session.segments.length - 1];
      if (segment) settleSegment(session, segment, "failed");
      void finalizeSession(session);
    }
  }

  function start() {
    if (disabled || unavailable || recordingRef.current || processing) return;
    setFailed(false);
    void (async () => {
      let activeStream: MediaStream | undefined;
      try {
        activeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const Context = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audioContext = new Context();
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 32;
        audioContext.createMediaStreamSource(activeStream).connect(analyser);
        const session: RecordingSession = {
          stream: activeStream,
          audioContext,
          analyser,
          frame: null,
          hardCap: null,
          recorder: null,
          segments: [],
          nextSegmentIndex: 0,
          nextInterimIndex: 0,
          failedSegments: 0,
          startedAt: Date.now(),
          segmentStartedAt: Date.now(),
          quietSince: null,
          noiseFloor: 0.008,
          hasSpoken: false,
          lastVoiceAt: 0,
          finishRequested: false,
          cancelled: false,
          finalizing: false,
        };
        sessionRef.current = session;
        const frequencyData = new Uint8Array(analyser.frequencyBinCount);
        const timeData = new Uint8Array(analyser.fftSize);
        const draw = () => {
          if (sessionRef.current !== session || session.finishRequested) return;
          analyser.getByteFrequencyData(frequencyData);
          analyser.getByteTimeDomainData(timeData);
          let sum = 0;
          for (const value of timeData) {
            const sample = (value - 128) / 128;
            sum += sample * sample;
          }
          const rms = Math.sqrt(sum / timeData.length);
          session.noiseFloor = Math.min(session.noiseFloor, rms);
          const threshold = Math.max(0.02, session.noiseFloor * 2.5);
          const now = Date.now();
          const speaking = rms > threshold;
          if (speaking) {
            session.hasSpoken = true;
            session.lastVoiceAt = now;
            session.quietSince = null;
          } else if (session.quietSince === null) {
            session.quietSince = now;
          }
          setLevels(Array.from(frequencyData.slice(0, 5), (value, index) => value > 90 ? listeningLevels[index] : idleLevels[index]));
          if (session.hasSpoken && now - session.lastVoiceAt >= 1500) {
            stopSession("stop");
            return;
          }
          if (!session.hasSpoken && now - session.startedAt >= 8000) {
            stopSession("cancel");
            return;
          }
          const segmentAge = now - session.segmentStartedAt;
          const quietAge = session.quietSince === null ? 0 : now - session.quietSince;
          if (segmentAge >= 3000 || (segmentAge >= 1500 && quietAge >= 250)) cutSegment(session);
          session.frame = requestAnimationFrame(draw);
        };
        startSegment(session);
        if (!session.recorder) throw new Error("Could not start recording");
        session.frame = requestAnimationFrame(draw);
        session.hardCap = setTimeout(() => stopSession("stop"), 30000);
        recordingRef.current = true;
        setRecording(true);
        onListeningChange?.(true);
      } catch {
        activeStream?.getTracks().forEach((track) => track.stop());
        setFailed(true);
      }
    })();
  }

  useEffect(() => () => {
    const session = sessionRef.current;
    if (!session) return;
    session.cancelled = true;
    session.finishRequested = true;
    if (session.recorder && session.recorder.state !== "inactive") {
      try { session.recorder.stop(); } catch { /* unmount cleanup */ }
    }
    if (session.frame !== null) cancelAnimationFrame(session.frame);
    if (session.hardCap) clearTimeout(session.hardCap);
    session.stream.getTracks().forEach((track) => track.stop());
    if (session.audioContext.state !== "closed") void session.audioContext.close();
  }, []);

  function onPointerDown() {
    pressStartedAt.current = Date.now();
    if (recordingRef.current) stopSession("stop"); else start();
  }

  function onPointerUp() {
    if (recordingRef.current && Date.now() - pressStartedAt.current >= 400) stopSession("stop");
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    if (recordingRef.current) stopSession("stop"); else start();
  }

  const label = state === "listening"
    ? "Listening… pause to finish, or tap to stop"
    : state === "processing"
      ? "Transcribing your request"
      : state === "unavailable"
        ? t("landing.mic.unavailable")
        : state === "error"
          ? "Voice input is unavailable"
          : t("landing.mic.start");
  const isListening = state === "listening";

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onKeyDown={onKeyDown}
        disabled={disabled || unavailable || state === "unavailable" || state === "error"}
        aria-label={label}
        aria-pressed={isListening}
        aria-describedby="voice-status"
        className={`relative flex min-h-11 min-w-11 items-center justify-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron disabled:cursor-not-allowed ${isListening ? "border-saffron bg-surface text-saffron motion-safe:animate-mic-pulse" : "border-hairline bg-surface text-ink hover:bg-canvas"}`}
      >
        {isListening ? <Square size={16} strokeWidth={1.75} className="fill-current" aria-hidden="true" /> : <Mic size={20} strokeWidth={1.75} aria-hidden="true" />}
      </button>
      <span id="voice-status" aria-live="polite" className="sr-only">{label}</span>
      {(state === "unavailable" || state === "error") && <span className="text-xs text-muted">{label}</span>}
      {(isListening || state === "processing") && <div className="flex h-5 items-center gap-0.5" aria-hidden="true">{levels.map((height, index) => <span key={index} className={`w-1 rounded-full bg-saffron ${state === "processing" ? idleLevels[index] : height}`} />)}</div>}
    </div>
  );
}
