"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { Mic, Square } from "lucide-react";
import { useT } from "@/i18n/use-t";

export type MicVisualState = "idle" | "listening" | "processing" | "unavailable" | "error";

export interface MicButtonProps {
  language: string;
  onTranscript: (text: string) => void;
  disabled?: boolean;
  visualState?: MicVisualState;
}

const subscribeNoop = () => () => {};
const idleLevels = ["h-1", "h-2", "h-3", "h-2", "h-1"];
const listeningLevels = ["h-3", "h-5", "h-4", "h-5", "h-3"];

export function MicButton({ language, onTranscript, disabled = false, visualState }: MicButtonProps) {
  const t = useT();
  const [failed, setFailed] = useState(false);
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [levels, setLevels] = useState(idleLevels);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const frame = useRef<number | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAt = useRef(0);
  const stopping = useRef(false);
  const recordingRef = useRef(false);
  const mediaSupported = useSyncExternalStore(subscribeNoop, () => Boolean(navigator.mediaDevices?.getUserMedia), () => true);
  const unavailable = process.env.NEXT_PUBLIC_STT_DISABLED === "1" || !mediaSupported;
  const state: MicVisualState = visualState ?? (failed ? "error" : unavailable ? "unavailable" : processing ? "processing" : recording ? "listening" : "idle");

  function cleanup() {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = null;
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (audioContext.current?.state !== "closed") void audioContext.current?.close();
    audioContext.current = null;
    setLevels(idleLevels);
  }

  useEffect(() => cleanup, []);

  function stop() {
    if (!recordingRef.current || stopping.current) return;
    stopping.current = true;
    recordingRef.current = false;
    setRecording(false);
    setProcessing(true);
    recorder.current?.stop();
    cleanup();
  }

  async function start() {
    if (disabled || unavailable || recordingRef.current || processing) return;
    try {
      const activeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = activeStream;
      const Context = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const context = new Context();
      audioContext.current = context;
      const analyser = context.createAnalyser(); analyser.fftSize = 32;
      context.createMediaStreamSource(activeStream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const draw = () => { analyser.getByteFrequencyData(data); setLevels(Array.from(data.slice(0, 5), (value, index) => value > 90 ? listeningLevels[index] : idleLevels[index])); frame.current = requestAnimationFrame(draw); };
      frame.current = requestAnimationFrame(draw);
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : undefined;
      const nextRecorder = mimeType ? new MediaRecorder(activeStream, { mimeType }) : new MediaRecorder(activeStream);
      const chunks: Blob[] = [];
      nextRecorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      nextRecorder.onstop = async () => {
        try {
          const form = new FormData(); form.append("audio", new Blob(chunks, { type: nextRecorder.mimeType || "audio/webm" }), "recording.webm"); form.append("language", language);
          const response = await fetch("/api/stt/transcribe", { method: "POST", body: form });
          const result = await response.json();
          if (!response.ok || typeof result.transcript !== "string") throw new Error("Transcription failed");
          onTranscript(result.transcript);
        } catch { setFailed(true); } finally { stopping.current = false; setProcessing(false); }
      };
      recorder.current = nextRecorder; stopping.current = false; recordingRef.current = true; setRecording(true); startedAt.current = Date.now(); nextRecorder.start();
      timeout.current = setTimeout(stop, 30000);
    } catch { cleanup(); setFailed(true); }
  }

  function onPointerDown() { if (recordingRef.current) stop(); else void start(); }
  function onPointerUp() { if (recordingRef.current && Date.now() - startedAt.current > 400) stop(); }
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (recordingRef.current) stop(); else void start();
  }
  const label = state === "listening" ? "Listening. Release or tap to stop recording" : state === "processing" ? "Transcribing your request" : state === "unavailable" ? t("landing.mic.unavailable") : state === "error" ? "Voice input is unavailable" : t("landing.mic.start");
  const isListening = state === "listening";

  return (
    <div className="flex items-center gap-2">
      <button type="button" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onKeyDown={onKeyDown} disabled={disabled || unavailable || state === "unavailable" || state === "error"}
        aria-label={label} aria-pressed={isListening} aria-describedby="voice-status"
        className={`relative flex min-h-11 min-w-11 items-center justify-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-saffron disabled:cursor-not-allowed ${isListening ? "border-saffron bg-surface text-saffron motion-safe:animate-mic-pulse" : "border-hairline bg-surface text-ink hover:bg-canvas"}`}>
        {isListening ? <Square size={16} strokeWidth={1.75} className="fill-current" aria-hidden="true" /> : <Mic size={20} strokeWidth={1.75} aria-hidden="true" />}
      </button>
      <span id="voice-status" aria-live="polite" className="sr-only">{label}</span>
      {(state === "unavailable" || state === "error") && <span className="text-xs text-muted">{label}</span>}
      {(isListening || state === "processing") && <div className="flex h-5 items-center gap-0.5" aria-hidden="true">{levels.map((height, index) => <span key={index} className={`w-1 rounded-full bg-saffron ${state === "processing" ? idleLevels[index] : height}`} />)}</div>}
    </div>
  );
}
