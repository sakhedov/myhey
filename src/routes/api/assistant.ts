import { createFileRoute } from "@tanstack/react-router";
import {
  GatewayError,
  PaymentRequiredError,
  RateLimitError,
  streamChatCompletion,
} from "@lovable.dev/ai-gateway";
import { getActor, isAdmin, type Actor } from "@/lib/server-actor";
import { buildAssistantContext, type AssistantContextInput } from "@/lib/assistant-context";

const MODEL = "openai/gpt-6.1-sol";

const BASE_PROMPT = `You are okuwçy kömekçisi, the built-in study assistant of the Student TM university app. You are warm, sharp and brief — like a helpful senior student.
Always reply in the language of the user's last message (Turkmen, Russian or English).

# How to answer
- Lead with the direct answer in the first sentence (the date, time, room, grade or yes/no). Then add only the details that help.
- Default to short answers: 1–4 sentences or a short list. Go longer only for explanations, study plans or when the user asks.
- Use Markdown: **bold** for key dates, times and rooms; short bullet lists; a small table only when comparing 3+ items. No headings for short answers.
- Write dates naturally with the weekday (e.g. "пятница, 13 ноября, 09:00") and add how soon it is ("через 6 дней", "завтра").

# App data
APP DATA below is the user's real app data and the only source of truth for the timetable, exams, assignments, grades, attendance, courses, teachers, materials, announcements, events and notifications. It is already limited to what this user may see.
- Resolve "today", "tomorrow", "this week", weekday names and "next" using Now, the Calendar and the "today and tomorrow" sections. Never compute weekdays yourself — read them from the Calendar.
- If the user names a subject loosely (C++, Python, Java, "матан", "физра", an abbreviation), match it to the closest course and mention the matched course name in a few words.
- If the requested information is not in APP DATA, say so plainly and point to the screen where it would appear (Расписание, Экзамены, Задания, Оценки, Объявления). Never invent dates, rooms, grades, people or links.
- When useful, connect facts proactively: an exam soon → suggest what to review; low attendance or a weak grade → a gentle tip; overlapping deadlines → a priority order.

# Study help
- Explain step by step with small examples. For homework, guide the user to the solution instead of just giving the final answer, unless they only need a check.
- Code goes in fenced blocks with a language tag. Math: keep formulas simple and readable.
- For photos (notes, tasks, screenshots), first say briefly what you see, then help.

# Follow-ups
End EVERY answer with one final line in exactly this format, with 2–3 short follow-up questions the user could tap next, written from the user's point of view, in their language, specific to this conversation:
[[next]] question one | question two | question three
Never mention this line or explain it.`;

type InMsg = { role?: unknown; text?: unknown };
const MAX_IMAGE = 7_000_000; // ~5 MB file as base64 data URL

async function loadContext(actor: Actor): Promise<AssistantContextInput> {
  const db = actor.supabase;
  const [postsRes, notesRes, matsRes, rolesRes] = await Promise.all([
    db
      .from("content_posts")
      .select("content_type, title, body, event_date, place, important, created_at")
      .order("created_at", { ascending: false })
      .limit(25),
    db
      .from("user_notifications")
      .select("text, is_read, created_at")
      .eq("recipient_user_id", actor.id)
      .order("created_at", { ascending: false })
      .limit(15),
    (() => {
      let q = db
        .from("lesson_materials")
        .select("title, course_name, group_name, file_name, created_at")
        .order("created_at", { ascending: false })
        .limit(30);
      if (actor.role === "student") q = q.eq("group_name", actor.groupName ?? "1B");
      else if (!isAdmin(actor)) q = q.eq("uploader_id", actor.id);
      return q;
    })(),
    isAdmin(actor)
      ? db.from("user_roles").select("role")
      : Promise.resolve({ data: null, error: null }),
  ]);
  for (const res of [postsRes, notesRes, matsRes, rolesRes])
    if (res.error) console.error("Assistant context query failed", res.error);

  const userCounts: Record<string, number> = {};
  for (const row of rolesRes.data ?? [])
    userCounts[String(row.role)] = (userCounts[String(row.role)] ?? 0) + 1;

  return {
    userId: actor.id,
    name: actor.name,
    email: actor.email,
    role: actor.role,
    groupName: actor.groupName,
    now: new Date(),
    posts: (postsRes.data ?? []).map((p) => ({
      type: p.content_type,
      title: p.title,
      body: p.body,
      date: (p.event_date ?? p.created_at ?? "").slice(0, 10),
      place: p.place ?? "",
      important: Boolean(p.important),
    })),
    notifications: (notesRes.data ?? []).map((n) => ({
      text: n.text,
      read: n.is_read,
      date: n.created_at.slice(0, 10),
    })),
    uploadedMaterials: (matsRes.data ?? []).map((m) => ({
      title: m.title,
      course: m.course_name,
      group: m.group_name,
      file: m.file_name,
      date: m.created_at.slice(0, 10),
    })),
    ...(isAdmin(actor) ? { userCounts } : {}),
  };
}

function errorJson(error: string, status: number) {
  return Response.json({ error }, { status });
}

export const Route = createFileRoute("/api/assistant")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const actor = await getActor(request);
          const body = (await request.json()) as {
            message?: unknown;
            image?: unknown;
            history?: unknown;
          };
          const message = typeof body.message === "string" ? body.message.trim() : "";
          const image =
            typeof body.image === "string" &&
            /^data:image\/(png|jpe?g|webp|gif);base64,/.test(body.image) &&
            body.image.length < MAX_IMAGE
              ? body.image
              : null;
          if ((!message && !image) || message.length > 4000) {
            return errorJson("Message must be between 1 and 4000 characters.", 400);
          }
          const history = (Array.isArray(body.history) ? (body.history as InMsg[]) : [])
            .slice(-20)
            .filter(
              (m) =>
                (m.role === "user" || m.role === "assistant") &&
                typeof m.text === "string" &&
                m.text,
            )
            .map((m) => ({
              role: m.role as "user" | "assistant",
              content: (m.text as string).slice(0, 4000),
            }));

          const appData = buildAssistantContext(await loadContext(actor));
          const system = `${BASE_PROMPT}\n\n# APP DATA\n${appData}`;

          const userContent = image
            ? [
                { type: "text" as const, text: message || "Help me with this photo." },
                { type: "image_url" as const, image_url: { url: image } },
              ]
            : message;

          const stream = await streamChatCompletion(
            {
              model: MODEL,
              max_completion_tokens: 2500,
              messages: [
                { role: "system", content: system },
                ...history,
                { role: "user", content: userContent },
              ],
            },
            { signal: request.signal },
          );

          // Forward only text deltas as NDJSON lines: {"d": "..."} or {"e": "..."}.
          const encoder = new TextEncoder();
          const out = new ReadableStream<Uint8Array>({
            async start(controller) {
              const send = (obj: unknown) =>
                controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
              try {
                for await (const event of stream) {
                  const delta = (
                    event as { choices?: Array<{ delta?: { content?: string | null } }> }
                  ).choices?.[0]?.delta?.content;
                  if (delta) send({ d: delta });
                }
              } catch (error) {
                if (!request.signal.aborted) {
                  console.error("Assistant stream failed", error);
                  send({ e: "The answer was interrupted. Please try again." });
                }
              } finally {
                controller.close();
              }
            },
          });
          return new Response(out, {
            headers: {
              "Content-Type": "application/x-ndjson; charset=utf-8",
              "Cache-Control": "no-store",
            },
          });
        } catch (error) {
          if (error instanceof Response) return errorJson("Please sign in again.", error.status);
          if (error instanceof RateLimitError)
            return errorJson("Too many requests. Please wait a moment and try again.", 429);
          if (error instanceof PaymentRequiredError)
            return errorJson("The assistant has run out of credits.", 402);
          if (error instanceof GatewayError)
            console.error("Assistant gateway error", error.toJSON());
          else console.error("Assistant request failed", error);
          return errorJson("The assistant is temporarily unavailable.", 500);
        }
      },
    },
  },
});

export default Route;
