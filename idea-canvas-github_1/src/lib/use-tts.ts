import { useCallback, useRef, useState } from "react";
import { createParser } from "eventsource-parser";

type State = "idle" | "loading" | "playing";

export function useTts() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [state, setState] = useState<State>("idle");
  const abortRef = useRef<AbortController | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const sourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const playheadRef = useRef(0);
  const pendingRef = useRef<Uint8Array>(new Uint8Array(0));

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    for (const s of sourcesRef.current) {
      try { s.stop(); } catch { /* noop */ }
    }
    sourcesRef.current = [];
    playheadRef.current = 0;
    pendingRef.current = new Uint8Array(0);
    setState("idle");
    setActiveId(null);
  }, []);

  const speak = useCallback(async (id: string, text: string) => {
    // Toggle off if same message
    if (activeId === id && state !== "idle") {
      stop();
      return;
    }
    stop();
    setActiveId(id);
    setState("loading");

    const ctx =
      ctxRef.current ?? new AudioContext({ sampleRate: 24000 });
    ctxRef.current = ctx;
    if (ctx.state === "suspended") await ctx.resume().catch(() => {});

    const controller = new AbortController();
    abortRef.current = controller;

    const playChunk = (incoming: Uint8Array) => {
      const bytes = new Uint8Array(pendingRef.current.length + incoming.length);
      bytes.set(pendingRef.current);
      bytes.set(incoming, pendingRef.current.length);
      const usable = bytes.length - (bytes.length % 2);
      pendingRef.current = bytes.slice(usable);
      if (usable === 0) return;
      const samples = new Int16Array(bytes.buffer, 0, usable / 2);
      const floats = Float32Array.from(samples, (s) => s / 32768);
      const buffer = ctx.createBuffer(1, floats.length, 24000);
      buffer.copyToChannel(floats, 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      if (playheadRef.current === 0) {
        playheadRef.current = ctx.currentTime + 0.05;
        setState("playing");
      } else {
        playheadRef.current = Math.max(playheadRef.current, ctx.currentTime);
      }
      source.start(playheadRef.current);
      playheadRef.current += buffer.duration;
      sourcesRef.current.push(source);
      source.onended = () => {
        sourcesRef.current = sourcesRef.current.filter((s) => s !== source);
      };
    };

    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`TTS failed: ${res.status}`);
      }
      const parser = createParser({
        onEvent(event) {
          let payload: { type: string; audio?: string };
          try { payload = JSON.parse(event.data); } catch { return; }
          if (payload.type !== "speech.audio.delta" || !payload.audio) return;
          const binary = atob(payload.audio);
          const arr = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) arr[i] = binary.charCodeAt(i);
          playChunk(arr);
        },
      });
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        parser.feed(value);
      }
      // Wait until playback finishes
      const finishAt = playheadRef.current;
      const remaining = Math.max(0, finishAt - ctx.currentTime);
      window.setTimeout(() => {
        if (abortRef.current === controller) {
          setState("idle");
          setActiveId(null);
          playheadRef.current = 0;
        }
      }, remaining * 1000 + 100);
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        console.error("[tts]", err);
      }
      setState("idle");
      setActiveId(null);
    }
  }, [activeId, state, stop]);

  return { speak, stop, activeId, state };
}