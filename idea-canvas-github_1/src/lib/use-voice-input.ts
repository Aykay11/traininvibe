import { useCallback, useRef, useState } from "react";

type State = "idle" | "recording" | "transcribing";

export function useVoiceInput(opts: {
  onResult: (text: string) => void;
  onError?: (message: string) => void;
}) {
  const [state, setState] = useState<State>("idle");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const cleanup = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
    chunksRef.current = [];
  }, []);

  const start = useCallback(async () => {
    if (typeof window === "undefined") return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      opts.onError?.("Voice input isn't supported in this browser.");
      return;
    }
    const mime = ["audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    if (!mime) {
      opts.onError?.("This browser can't record a supported audio format.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      opts.onError?.("Microphone access denied.");
      return;
    }
    streamRef.current = stream;
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    chunksRef.current = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = async () => {
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType });
      cleanup();
      if (blob.size < 1024) {
        setState("idle");
        opts.onError?.("That recording was too short — please try again.");
        return;
      }
      setState("transcribing");
      try {
        const form = new FormData();
        form.append("file", blob, `recording.${mime === "audio/mp4" ? "mp4" : "webm"}`);
        const res = await fetch("/api/stt", { method: "POST", body: form });
        if (!res.ok) {
          const msg = await res.text().catch(() => "");
          throw new Error(msg || `Transcription failed (${res.status})`);
        }
        const data = (await res.json()) as { text?: string };
        const text = (data.text ?? "").trim();
        if (text) opts.onResult(text);
        else opts.onError?.("Didn't catch that — please try again.");
      } catch (err) {
        opts.onError?.((err as Error).message);
      } finally {
        setState("idle");
      }
    };
    recorderRef.current = recorder;
    recorder.start();
    setState("recording");
  }, [cleanup, opts]);

  const stop = useCallback(() => {
    const r = recorderRef.current;
    if (r && r.state !== "inactive") r.stop();
  }, []);

  const toggle = useCallback(() => {
    if (state === "recording") stop();
    else if (state === "idle") void start();
  }, [state, start, stop]);

  return { state, start, stop, toggle };
}