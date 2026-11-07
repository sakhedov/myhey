import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  ImagePlus,
  Loader2,
  Share2,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { AppShell } from "@/components/app/AppShell";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import ThoughtLine from "@/components/app/ThoughtLine";
import { splitAnswer } from "@/lib/assistant-answer";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageAction,
  MessageActions,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputButton,
  PromptInputFooter,
  PromptInputHeader,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  usePromptInputAttachments,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { TooltipProvider } from "@/components/ui/tooltip";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  image?: string | undefined;
  /** Seconds until the first words arrived ("Thought for …"). */
  seconds?: number | undefined;
};
type Status = "ready" | "submitted" | "streaming" | "error";

export const Route = createFileRoute("/assistant")({
  head: () => ({
    meta: [
      { title: "AI Study Assistant — Student TM" },
      {
        name: "description",
        content: "An AI study assistant that knows your timetable, exams, deadlines and grades.",
      },
      { property: "og:title", content: "AI Study Assistant — Student TM" },
      {
        property: "og:description",
        content: "Ask about your schedule, exams and deadlines, or get help with any topic.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AssistantPage,
});

function plain(md: string) {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_#>`~|]/g, "")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

let currentAudio: HTMLAudioElement | null = null;

function AnswerActions({ text }: { text: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [voice, setVoice] = useState<"idle" | "loading" | "playing">("idle");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(
    () => () => {
      audioRef.current?.pause();
    },
    [],
  );

  async function copy() {
    await navigator.clipboard.writeText(plain(text));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  async function share() {
    const body = plain(text);
    if (navigator.share) {
      try {
        await navigator.share({ text: body });
      } catch {
        /* cancelled */
      }
    } else await copy();
  }
  async function speak() {
    if (voice === "playing") {
      audioRef.current?.pause();
      setVoice("idle");
      return;
    }
    if (voice === "loading") return;
    currentAudio?.pause();
    setVoice("loading");
    try {
      const res = await fetch("/api/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: plain(text) }),
      });
      if (!res.ok) throw new Error();
      const audio = new Audio(URL.createObjectURL(await res.blob()));
      audioRef.current = audio;
      currentAudio = audio;
      audio.onended = audio.onpause = () => {
        setVoice("idle");
      };
      await audio.play();
      setVoice("playing");
    } catch {
      setVoice("idle");
    }
  }
  return (
    <MessageActions className="-ml-2 text-muted-foreground">
      <MessageAction onClick={speak} label={t("ai.listen")} tooltip={t("ai.listen")}>
        {voice === "loading" ? (
          <Loader2 className="animate-spin" />
        ) : voice === "playing" ? (
          <Square className="fill-current" />
        ) : (
          <Volume2 />
        )}
      </MessageAction>
      <MessageAction onClick={copy} label={t("ai.copy")} tooltip={t("ai.copy")}>
        {copied ? <Check /> : <Copy />}
      </MessageAction>
      <MessageAction onClick={share} label={t("ai.share")} tooltip={t("ai.share")}>
        <Share2 />
      </MessageAction>
    </MessageActions>
  );
}

function ChipButton({ text, delay, onPick }: { text: string; delay: number; onPick: (q: string) => void }) {
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay, duration: 0.3, ease: "easeOut" }}
      whileTap={{ scale: 0.98 }}
      onClick={() => onPick(text)}
      className="shrink-0 whitespace-nowrap rounded-full border border-border/60 bg-muted/50 px-3.5 py-1.5 text-left text-[13px] leading-snug text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {text}
    </motion.button>
  );
}

function AttachmentPreview() {
  const attachments = usePromptInputAttachments();
  if (!attachments.files.length) return null;
  return (
    <PromptInputHeader className="px-3 pt-3">
      {attachments.files.map((file) => (
        <div key={file.id} className="relative">
          <img
            src={file.url}
            alt={file.filename ?? ""}
            className="size-14 rounded-xl border border-border object-cover"
          />
          <button
            type="button"
            onClick={() => attachments.remove(file.id)}
            aria-label="Remove"
            className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background"
          >
            <X className="size-3" />
          </button>
        </div>
      ))}
    </PromptInputHeader>
  );
}

function AttachButton({ disabled }: { disabled: boolean }) {
  const { t } = useI18n();
  const attachments = usePromptInputAttachments();
  return (
    <PromptInputButton
      onClick={() => attachments.openFileDialog()}
      disabled={disabled}
      aria-label={t("ai.attach")}
      tooltip={t("ai.attach")}
      className="rounded-full"
    >
      <ImagePlus className="size-4" />
    </PromptInputButton>
  );
}

function AssistantPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const role = user?.role === "superadmin" ? "admin" : (user?.role ?? "student");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<Status>("ready");
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const busy = status === "submitted" || status === "streaming";

  const suggestions =
    role === "teacher"
      ? [t("ai.te1"), t("ai.te2"), t("ai.te3"), t("ai.te4")]
      : role === "admin"
        ? [t("ai.ad1"), t("ai.ad2"), t("ai.ad3"), t("ai.ad4")]
        : [t("ai.st1"), t("ai.st2"), t("ai.st3"), t("ai.st4")];
  const intro =
    role === "teacher"
      ? t("ai.introTeacher")
      : role === "admin"
        ? t("ai.introAdmin")
        : t("ai.intro");
  const firstName = (user?.name ?? "").split(" ")[0] ?? "";

  const [stepCount, setStepCount] = useState(1);
  const stepTexts = [t("ai.step1"), t("ai.step2"), t("ai.step3")];

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    if (status !== "submitted") return;
    setStepCount(1);
    const a = setTimeout(() => setStepCount(2), 900);
    const b = setTimeout(() => setStepCount(3), 2400);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [status]);

  const send = useCallback(
    async (text: string, image?: string) => {
      const message = text.trim();
      if ((!message && !image) || busy) return;
      const history = messages
        .filter((m) => m.text)
        .map((m) => ({
          role: m.role,
          text: m.role === "assistant" ? splitAnswer(m.text).body : m.text,
        }));
      const assistantId = crypto.randomUUID();
      const started = performance.now();
      setError("");
      setMessages((current) => [
        ...current,
        { id: crypto.randomUUID(), role: "user", text: message, image },
        { id: assistantId, role: "assistant", text: "" },
      ]);
      setStatus("submitted");
      const controller = new AbortController();
      abortRef.current = controller;
      let answer = "";
      try {
        const response = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, image: image ?? null, history }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          const data = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error ?? "Request failed");
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let streamError = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            const chunk = JSON.parse(line) as { d?: string; e?: string };
            if (chunk.e) streamError = chunk.e;
            if (chunk.d) {
              answer += chunk.d;
              const snapshot = answer;
              setStatus("streaming");
              setMessages((current) =>
                current.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        text: snapshot,
                        seconds: m.seconds ?? (performance.now() - started) / 1000,
                      }
                    : m,
                ),
              );
            }
          }
        }
        if (streamError) throw new Error(streamError);
        if (!answer) throw new Error("The assistant returned an empty answer.");
        setStatus("ready");
      } catch (requestError) {
        const drop = (current: ChatMessage[]) =>
          current.filter((m) => !(m.id === assistantId && !m.text));
        setMessages(drop);
        if (controller.signal.aborted) {
          setStatus("ready");
          return;
        }
        setError(requestError instanceof Error ? requestError.message : "Something went wrong");
        setStatus("error");
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [busy, messages],
  );

  function handleSubmit(input: PromptInputMessage) {
    const image = input.files.find((f) => f.mediaType?.startsWith("image/"))?.url;
    void send(input.text, image);
  }

  function stop() {
    abortRef.current?.abort();
  }

  function startNewChat() {
    stop();
    setMessages([]);
    setError("");
    setStatus("ready");
  }

  function retry() {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    setMessages((current) => current.slice(0, current.indexOf(lastUser)));
    setError("");
    setStatus("ready");
    setTimeout(() => void send(lastUser.text, lastUser.image), 0);
  }

  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    if (!vv) return;
    const sync = () => {
      root.style.setProperty("--ai-vvh", `${vv.height}px`);
      root.style.setProperty("--ai-vvt", `${vv.offsetTop}px`);
    };
    sync();
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
      root.style.removeProperty("--ai-vvt");
      root.classList.remove("ai-typing");
      root.style.removeProperty("--ai-vvh");
    };
  }, []);

  const last = messages[messages.length - 1];

  return (
    <AppShell>
      <TooltipProvider delayDuration={300}>
        <div className="ai-chat-frame mx-auto flex w-full max-w-3xl flex-col">
          <Conversation className="min-h-0 flex-1">
            <ConversationContent className="ai-top-pad gap-7 px-0 pb-4">
              {messages.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.35, ease: "easeOut" }}
                  className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center py-10 text-center"
                >
                  <h2 className="text-2xl font-semibold tracking-tight">
                    {t("ai.greeting").replace("{name}", firstName || "👋")}
                  </h2>
                  <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
                    {intro}
                  </p>
                  <div className="no-scrollbar mt-6 flex w-full flex-nowrap gap-2 overflow-x-auto pb-1">
                    {suggestions.map((s, i) => (
                      <ChipButton key={s} text={s} delay={0.08 + i * 0.05} onPick={(q) => void send(q)} />
                    ))}
                  </div>
                </motion.div>
              ) : null}

              {messages.map((m) => {
                if (m.role === "user")
                  return (
                    <Message key={m.id} from="user">
                      {m.image ? (
                        <img
                          src={m.image}
                          alt=""
                          className="ml-auto max-h-56 max-w-[70%] rounded-2xl border border-border object-cover"
                        />
                      ) : null}
                      {m.text ? (
                        <MessageContent className="whitespace-pre-wrap break-words !rounded-[20px] !bg-muted px-4 py-2.5 text-[15px] !text-foreground">
                          {m.text}
                        </MessageContent>
                      ) : null}
                    </Message>
                  );
                const isLast = m.id === last?.id;
                const live = isLast && busy;
                const thinking = live && !m.text;
                const { body, followups } = splitAnswer(m.text, live);
                return (
                  <Message key={m.id} from="assistant" className="max-w-full">
                    <div className="flex min-w-0 flex-col gap-2">
                      <ThoughtLine
                        working={thinking}
                        elapsed={thinking ? undefined : m.seconds}
                        steps={thinking ? stepTexts.slice(0, stepCount) : stepTexts}
                        label={t("ai.thinking")}
                        doneLabel={t("ai.thoughtFor")}
                        fontSize={14}
                        color="var(--muted-foreground)"
                        className="text-muted-foreground"
                      />
                      {body ? (
                        <MessageContent className="w-full text-[15px] leading-relaxed">
                          <MessageResponse isAnimating={live}>{body}</MessageResponse>
                        </MessageContent>
                      ) : null}
                      {body && !live ? <AnswerActions text={body} /> : null}
                      {isLast && !busy && followups.length ? (
                        <div className="no-scrollbar mt-1 flex w-full flex-nowrap gap-2 overflow-x-auto pb-1">
                          {followups.map((q, i) => (
                            <ChipButton key={q} text={q} delay={0.05 + i * 0.05} onPick={(t) => void send(t)} />
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </Message>
                );
              })}

              {error ? (
                <div className="flex flex-col items-center gap-2 text-center">
                  <p className="text-sm text-destructive">{error}</p>
                  <button
                    type="button"
                    onClick={retry}
                    className="rounded-full border border-border px-3 py-1.5 text-xs font-semibold"
                  >
                    {t("ai.retry")}
                  </button>
                </div>
              ) : null}
            </ConversationContent>
            <ConversationScrollButton />
          </Conversation>

          <div className="shrink-0 space-y-2 pt-2">

            <PromptInput
              onSubmit={handleSubmit}
              accept="image/*"
              maxFiles={1}
              maxFileSize={5 * 1024 * 1024}
              onError={() => setError(t("ai.photoOnly"))}
              className="rounded-[24px] bg-background [&_[data-slot=input-group]]:rounded-[24px] [&_[data-slot=input-group]]:shadow-none"
            >
              <AttachmentPreview />
              <PromptInputTextarea
                placeholder={t("ai.placeholder")}
                maxLength={4000}
                className="!min-h-0 py-2.5 text-base"
                rows={1}
                onFocus={() => document.documentElement.classList.add("ai-typing")}
                onBlur={(e) => {
                  const next = e.relatedTarget as Node | null;
                  if (next && e.currentTarget.form?.contains(next)) return;
                  document.documentElement.classList.remove("ai-typing");
                }}
              />
              <PromptInputFooter className="px-2 pb-1.5 pt-0">
                <PromptInputTools>
                  <AttachButton disabled={busy} />
                </PromptInputTools>
                <PromptInputSubmit
                  status={status === "error" ? "ready" : status}
                  onStop={stop}
                  onPointerDown={(e) => e.preventDefault()}
                  onMouseDown={(e) => e.preventDefault()}
                  className="rounded-full"
                />
              </PromptInputFooter>
            </PromptInput>
          </div>
        </div>
      </TooltipProvider>
    </AppShell>
  );
}
