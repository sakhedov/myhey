import { createFileRoute } from "@tanstack/react-router";
import { getActor } from "@/lib/server-actor";

const MODEL = "google/gemini-3.1-flash-tts-preview";
const VOICE = "Kore";

export const Route = createFileRoute("/api/speech")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          await getActor(request);
          const body = (await request.json()) as { text?: unknown };
          const text = typeof body.text === "string" ? body.text.trim().slice(0, 4000) : "";
          if (!text) return Response.json({ error: "Nothing to read." }, { status: 400 });

          const res = await fetch("https://ai.gateway.lovable.dev/v1/audio/speech", {
            method: "POST",
            headers: { Authorization: `Bearer ${process.env["LOVABLE_API_KEY"]}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              model: MODEL,
              contents: [{ role: "user", parts: [{ text: `Read clearly and naturally: ${text}` }] }],
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } },
              },
              stream_format: "audio",
            }),
          });
          if (res.status === 429) return Response.json({ error: "Too many requests. Try again shortly." }, { status: 429 });
          if (res.status === 402) return Response.json({ error: "Out of AI credits." }, { status: 402 });
          if (!res.ok || !res.body) {
            console.error("Speech failed", res.status, await res.text());
            return Response.json({ error: "Voice is temporarily unavailable." }, { status: res.status === 403 ? 403 : 502 });
          }
          return new Response(res.body, { headers: { "Content-Type": res.headers.get("Content-Type") ?? "audio/wav" } });
        } catch (error) {
          if (error instanceof Response) return Response.json({ error: "Please sign in again." }, { status: error.status });
          console.error("Speech request failed", error);
          return Response.json({ error: "Voice is temporarily unavailable." }, { status: 500 });
        }
      },
    },
  },
});

export default Route;
