import { createFileRoute } from "@tanstack/react-router";

type Body = { text?: string; voice?: string };

export const Route = createFileRoute("/api/tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = process.env.LOVABLE_API_KEY;
        if (!apiKey) return new Response("Missing LOVABLE_API_KEY", { status: 500 });

        const { text, voice } = (await request.json()) as Body;
        if (!text || !text.trim()) return new Response("Missing text", { status: 400 });

        try {
          const upstream = await fetch("https://ai.gateway.lovable.dev/v1/audio/speech", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "openai/gpt-4o-mini-tts",
              input: text.slice(0, 4000),
              voice: voice || "alloy",
              stream_format: "sse",
              response_format: "pcm",
              instructions:
                "Speak in a warm, focused, friendly tone — like a calm productivity coach.",
            }),
            signal: request.signal,
          });

          if (!upstream.ok) {
            const msg = await upstream.text().catch(() => "");
            return new Response(msg || `TTS failed: ${upstream.status}`, {
              status: upstream.status,
            });
          }
          return new Response(upstream.body, {
            headers: { "Content-Type": "text/event-stream" },
          });
        } catch (err) {
          if (request.signal.aborted) return new Response(null, { status: 499 });
          throw err;
        }
      },
    },
  },
});