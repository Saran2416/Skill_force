import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";

/* ---------------------------------------------------------------------------
   Recording (speech to text)
   --------------------------------------------------------------------------- */

// Ordered by preference. Safari records mp4/aac, Chrome/Firefox webm/opus.
const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

export function supportedRecordingMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  if (typeof MediaRecorder.isTypeSupported !== "function") return "audio/webm";
  return MIME_CANDIDATES.find((mime) => MediaRecorder.isTypeSupported(mime));
}

export type RecorderStatus =
  | "idle"
  | "recording"
  | "denied"
  | "unsupported"
  | "error";

export interface Recorder {
  status: RecorderStatus;
  seconds: number;
  level: number;
  error: string | null;
  start: () => Promise<boolean>;
  stop: () => Promise<Blob | null>;
  cancel: () => void;
}

function getAudioContext(): AudioContext | null {
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

export function useRecorder(maxSeconds = 90): Recorder {
  const [status, setStatus] = useState<RecorderStatus>(() =>
    supportedRecordingMime() ? "idle" : "unsupported",
  );
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const resolveRef = useRef<((blob: Blob | null) => void) | null>(null);

  const teardown = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const ctx = ctxRef.current;
    ctxRef.current = null;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => undefined);
    recorderRef.current = null;
    setLevel(0);
  }, []);

  useEffect(() => () => teardown(), [teardown]);

  const stop = useCallback((): Promise<Blob | null> => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      teardown();
      return Promise.resolve(null);
    }
    return new Promise<Blob | null>((resolve) => {
      resolveRef.current = resolve;
      recorder.stop();
    });
  }, [teardown]);

  // Hard stop at the configured limit so clips stay cheap to transcribe.
  useEffect(() => {
    if (status === "recording" && seconds >= maxSeconds) void stop();
  }, [status, seconds, maxSeconds, stop]);

  const start = useCallback(async (): Promise<boolean> => {
    if (recorderRef.current) return true;
    const mime = supportedRecordingMime();
    if (!mime) {
      setStatus("unsupported");
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream, { mimeType: mime });
      recorderRef.current = recorder;
      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const chunks = chunksRef.current;
        const blob = chunks.length ? new Blob(chunks, { type: mime }) : null;
        teardown();
        setStatus("idle");
        resolveRef.current?.(blob);
        resolveRef.current = null;
      };

      // Live level meter so the learner knows the mic is picking them up.
      const ctx = getAudioContext();
      if (ctx) {
        ctxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) {
            const centred = (data[i] - 128) / 128;
            sum += centred * centred;
          }
          setLevel(Math.min(1, Math.sqrt(sum / data.length) * 3.4));
          rafRef.current = window.requestAnimationFrame(tick);
        };
        rafRef.current = window.requestAnimationFrame(tick);
      }

      recorder.start(250);
      setSeconds(0);
      setError(null);
      setStatus("recording");
      timerRef.current = window.setInterval(() => {
        setSeconds((prev) => prev + 1);
      }, 1000);
      return true;
    } catch (err) {
      teardown();
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        setStatus("denied");
        setError("Microphone permission was denied. Allow it in the browser, or type your answer.");
      } else if (name === "NotFoundError") {
        setStatus("error");
        setError("No microphone was found. You can still type your answer.");
      } else {
        setStatus("error");
        setError("Could not start recording. Check the microphone and try again.");
      }
      return false;
    }
  }, [maxSeconds, stop, teardown]);

  const cancel = useCallback(() => {
    resolveRef.current?.(null);
    resolveRef.current = null;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      recorder.stop();
    }
    teardown();
    setStatus("idle");
  }, [teardown]);

  return { status, seconds, level, error, start, stop, cancel };
}

/* ---------------------------------------------------------------------------
   Playback (text to speech)
   --------------------------------------------------------------------------- */

const MUTE_KEY = "skillforce_voice_muted";

export interface Speech {
  speaking: boolean;
  muted: boolean;
  error: string | null;
  setMuted: (muted: boolean) => void;
  speak: (text: string, voice: string) => Promise<void>;
  stop: () => void;
}

export function useSpeech(enabled: boolean): Speech {
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMutedState] = useState(() => {
    try {
      return localStorage.getItem(MUTE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [error, setError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const requestRef = useRef(0);
  const cacheRef = useRef<Map<string, Blob>>(new Map());

  const stop = useCallback(() => {
    requestRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setSpeaking(false);
  }, []);

  useEffect(() => () => stop(), [stop]);

  const setMuted = useCallback(
    (next: boolean) => {
      setMutedState(next);
      try {
        localStorage.setItem(MUTE_KEY, String(next));
      } catch {
        /* private mode */
      }
      if (next) stop();
    },
    [stop],
  );

  const speak = useCallback(
    async (text: string, voice: string) => {
      const trimmed = text.trim();
      if (!trimmed || muted || !enabled) return;
      stop();
      const requestId = requestRef.current;
      setError(null);
      try {
        const key = `${voice}\u0000${trimmed}`;
        let blob = cacheRef.current.get(key);
        if (!blob) {
          blob = await api.postForAudio("/interview/speak", { text: trimmed, voice });
          if (blob.size === 0) throw new Error("Empty audio");
          cacheRef.current.set(key, blob);
          if (cacheRef.current.size > 20) {
            const oldest = cacheRef.current.keys().next().value;
            if (oldest !== undefined) cacheRef.current.delete(oldest);
          }
        }
        if (requestId !== requestRef.current) return;
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        urlRef.current = url;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          if (urlRef.current === url) urlRef.current = null;
          if (audioRef.current === audio) audioRef.current = null;
          setSpeaking(false);
        };
        audio.onerror = () => {
          setSpeaking(false);
          setError("Could not play the voice audio.");
        };
        setSpeaking(true);
        await audio.play();
      } catch {
        if (requestId === requestRef.current) {
          setSpeaking(false);
          setError("Voice playback is unavailable right now.");
        }
      }
    },
    [enabled, muted, stop],
  );

  return { speaking, muted, error, setMuted, speak, stop };
}

/* ---------------------------------------------------------------------------
   Small visual helper
   --------------------------------------------------------------------------- */

export function LevelMeter({ level, active }: { level: number; active: boolean }) {
  const bars = 18;
  return (
    <div className="flex h-7 items-center gap-[3px]" aria-hidden="true">
      {Array.from({ length: bars }).map((_, index) => {
        const threshold = (index + 1) / bars;
        const lit = active && level >= threshold * 0.72;
        const height = 6 + Math.round(threshold * 18);
        return (
          <span
            key={index}
            className="w-[3px] rounded-full transition-all duration-75"
            style={{
              height: `${height}px`,
              background: lit ? "var(--sf-accent)" : "var(--sf-border)",
              opacity: active ? 1 : 0.55,
            }}
          />
        );
      })}
    </div>
  );
}
