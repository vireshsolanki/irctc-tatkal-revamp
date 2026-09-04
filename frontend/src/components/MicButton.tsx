"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Mic, Square } from "lucide-react";
import { useT } from "@/i18n/use-t";

export interface MicButtonProps {
  language: string;
  onTranscript: (text: string) => void;
  disabled?: boolean;
}

const subscribeNoop = () => () => {};

export function MicButton({ language, onTranscript, disabled = false }: MicButtonProps) {
  const t = useT();
  const [requestFailed, setRequestFailed] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>([0.2, 0.2, 0.2, 0.2, 0.2]);

  const isMediaSupported = useSyncExternalStore(
    subscribeNoop,
    () => typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia),
    () => true
  );

  const unavailable =
    process.env.NEXT_PUBLIC_STT_DISABLED === "1" ||
    !isMediaSupported ||
    requestFailed;

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const pointerDownTimeRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);
  const isStoppingRef = useRef<boolean>(false);

  const cleanupAudio = () => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      void audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    setLevels([0.2, 0.2, 0.2, 0.2, 0.2]);
  };

  useEffect(() => {
    return () => {
      cleanupAudio();
    };
  }, []);

  const stopRecording = () => {
    if (!recording || isStoppingRef.current) return;
    isStoppingRef.current = true;
    setRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    cleanupAudio();
  };

  const startRecording = async () => {
    if (disabled || unavailable || recording) return;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setRequestFailed(true);
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 32;
      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateMeters = () => {
        analyser.getByteFrequencyData(dataArray);
        const step = Math.floor(dataArray.length / 5);
        const nextLevels = [0, 1, 2, 3, 4].map((i) => {
          const val = dataArray[i * step] || 0;
          return Math.min(1, Math.max(0.15, val / 200));
        });
        setLevels(nextLevels);
        animFrameRef.current = requestAnimationFrame(updateMeters);
      };
      animFrameRef.current = requestAnimationFrame(updateMeters);

      const mimeType = typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : undefined;

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      const chunks: Blob[] = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const audioBlob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        try {
          const formData = new FormData();
          formData.append("audio", audioBlob, "recording.webm");
          formData.append("language", language);

          const res = await fetch("/api/stt/transcribe", {
            method: "POST",
            body: formData,
          });

          if (!res.ok) {
            setRequestFailed(true);
            return;
          }

          const result = await res.json();
          if (result && typeof result.transcript === "string") {
            onTranscript(result.transcript);
          }
        } catch {
          setRequestFailed(true);
        } finally {
          isStoppingRef.current = false;
        }
      };

      isStoppingRef.current = false;
      setRecording(true);
      setElapsed(0);
      recorder.start();

      let currentElapsed = 0;
      timerRef.current = setInterval(() => {
        currentElapsed += 1;
        setElapsed(currentElapsed);
        if (currentElapsed >= 30) {
          stopRecording();
        }
      }, 1000);
    } catch {
      cleanupAudio();
      setRequestFailed(true);
    }
  };

  if (unavailable) {
    return (
      <span role="alert" className="text-xs text-muted">
        {t("landing.mic.unavailable")}
      </span>
    );
  }

  const handlePointerDown = () => {
    if (disabled) return;
    if (recording) {
      stopRecording();
    } else {
      pointerDownTimeRef.current = Date.now();
      void startRecording();
    }
  };

  const handlePointerUp = () => {
    if (disabled || !recording) return;
    const duration = Date.now() - pointerDownTimeRef.current;
    if (duration > 400) {
      stopRecording();
    }
  };

  const countdownSeconds = 30 - elapsed;
  const showCountdown = recording && elapsed >= 25;

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        aria-label={recording ? t("landing.mic.stop") : t("landing.mic.start")}
        className={`flex min-h-11 min-w-11 items-center justify-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-rail ${
          recording
            ? "bg-rail text-chrome"
            : "border border-hairline bg-canvas text-ink hover:bg-hairline"
        }`}
      >
        {recording ? <Square size={16} className="fill-current" /> : <Mic size={18} />}
      </button>

      {recording && (
        <div className="flex items-center gap-2">
          <div className="flex h-5 items-center gap-0.5" aria-hidden="true">
            {levels.map((lvl, index) => (
              <span
                key={index}
                className="w-1 rounded-full bg-rail"
                style={{
                  height: `${Math.max(4, Math.round(lvl * 18))}px`,
                  opacity: Math.max(0.3, lvl),
                }}
              />
            ))}
          </div>
          {showCountdown && (
            <span className="text-xs font-semibold tabular-nums text-muted">
              {countdownSeconds}s
            </span>
          )}
        </div>
      )}
    </div>
  );
}
