import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/stt")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = process.env.LOVABLE_API_KEY;
        if (!apiKey) return new Response("Missing LOVABLE_API_KEY", { status: 500 });

        try {
          const form = await request.formData();
          const file = form.get("file");
          if (!(file instanceof Blob) || file.size < 512) {
            return new Response("Empty or missing audio", { status: 400 });
          }

          const mime = (file.type || "audio/webm").split(";")[0];
          const ext =
            mime === "audio/mp4" ? "mp4" :
            mime === "audio/mpeg" ? "mp3" :
            mime === "audio/wav" ? "wav" :
            mime === "audio/ogg" ? "ogg" :
            "webm";

          const upstream = new FormData();
          upstream.append("model", "openai/gpt-4o-mini-transcribe");
          upstream.append("file", file, `recording.${ext}`);

          const res = await fetch(
            "https://ai.gateway.lovable.dev/v1/audio/transcriptions",
            {
              method: "POST",
              headers: { Authorization: `Bearer ${apiKey}` },
              body: upstream,
              signal: request.signal,
            },
          );

          if (!res.ok) {
            const msg = await res.text().catch(() => "");
            return new Response(msg || `STT failed: ${res.status}`, { status: res.status });
          }
          const data = (await res.json()) as { text?: string };
          return Response.json({ text: data.text ?? "" });
        } catch (err) {
          if (request.signal.aborted) return new Response(null, { status: 499 });
          throw err;
        }
      },
    },
  },
});