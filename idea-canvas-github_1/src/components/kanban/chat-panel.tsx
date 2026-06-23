import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import ReactMarkdown from "react-markdown";
import { Sparkles, X, Send, Loader2, Trash2, Volume2, Square, Mic } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { listChatMessages, clearChatMessages } from "@/lib/chat.functions";
import { useTts } from "@/lib/use-tts";
import { useVoiceInput } from "@/lib/use-voice-input";
import { toast } from "sonner";

export function ChatPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const listFn = useServerFn(listChatMessages);
  const clearFn = useServerFn(clearChatMessages);

  const { data: history = [] } = useQuery({
    queryKey: ["chat_messages"],
    queryFn: () => listFn(),
  });

  const initial: UIMessage[] = useMemo(
    () =>
      history.map((m) => ({
        id: m.id,
        role: m.role,
        parts: [{ type: "text", text: m.content }],
      })) as UIMessage[],
    [history],
  );

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        headers: async (): Promise<Record<string, string>> => {
          const { data } = await supabase.auth.getSession();
          const token = data.session?.access_token;
          return token ? { Authorization: `Bearer ${token}` } : {};
        },
      }),
    [],
  );

  const { messages, sendMessage, status, setMessages } = useChat({
    transport,
    onError: (e) => toast.error(e.message),
    onFinish: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      qc.invalidateQueries({ queryKey: ["chat_messages"] });
    },
  });

  const tts = useTts();

  // hydrate from history once
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (!hydratedRef.current && initial.length > 0) {
      setMessages(initial);
      hydratedRef.current = true;
    }
  }, [initial, setMessages]);

  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const voice = useVoiceInput({
    onResult: (text) => {
      setInput((prev) => (prev ? `${prev.trimEnd()} ${text}` : text));
      inputRef.current?.focus();
    },
    onError: (msg) => toast.error(msg),
  });

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open, messages.length]);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status]);

  const isBusy = status === "submitted" || status === "streaming";

  // Live-refresh the board while tools are running mid-stream
  useEffect(() => {
    if (status === "streaming") {
      const t = setInterval(() => {
        qc.invalidateQueries({ queryKey: ["tasks"] });
      }, 1500);
      return () => clearInterval(t);
    }
  }, [status, qc]);

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || isBusy) return;
    void sendMessage({ text });
    setInput("");
  }

  async function clearHistory() {
    try {
      await clearFn();
      setMessages([]);
      qc.invalidateQueries({ queryKey: ["chat_messages"] });
      toast.success("Conversation cleared");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <>
      {open && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-foreground/40"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed md:relative right-0 top-0 h-full md:h-auto z-50 w-full sm:w-[420px] md:w-[380px] shrink-0 bg-card border-l border-border/60 flex flex-col transition-transform duration-300 ${
          open ? "translate-x-0" : "translate-x-full md:translate-x-full md:hidden"
        } ${open ? "md:flex" : ""}`}
      >
        <header className="flex items-center justify-between px-5 py-4 border-b border-border/60">
          <div className="flex items-center gap-2">
            <div className="size-8 rounded-xl bg-primary text-primary-foreground grid place-items-center">
              <Sparkles className="size-4" />
            </div>
            <div>
              <div className="font-bold">Ask Lumen</div>
              <div className="text-[11px] text-muted-foreground">Knows your board</div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              className="size-8 grid place-items-center rounded-lg hover:bg-muted"
              onClick={clearHistory}
              aria-label="Clear conversation"
              title="Clear conversation"
            >
              <Trash2 className="size-4" />
            </button>
            <button
              className="size-8 grid place-items-center rounded-lg hover:bg-muted"
              onClick={onClose}
              aria-label="Close chat"
            >
              <X className="size-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4">
          {messages.length === 0 && (
            <EmptyState onPick={(q) => { setInput(q); inputRef.current?.focus(); }} />
          )}
          {messages.map((m) => {
            const text = m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
            return m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary text-primary-foreground px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap">
                  {text}
                </div>
              </div>
            ) : (
              <div key={m.id} className="flex gap-2.5">
                <div className="size-7 rounded-full bg-primary/10 text-primary grid place-items-center shrink-0">
                  <Sparkles className="size-3.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm leading-relaxed prose prose-sm max-w-none prose-p:my-2 prose-ul:my-2 prose-headings:my-2">
                    <ReactMarkdown>{text}</ReactMarkdown>
                  </div>
                  {text.trim() && (
                    <button
                      onClick={() => tts.speak(m.id, stripMarkdown(text))}
                      className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground transition rounded-full px-2 py-1 hover:bg-muted"
                      aria-label={tts.activeId === m.id && tts.state !== "idle" ? "Stop audio" : "Play audio"}
                    >
                      {tts.activeId === m.id && tts.state === "loading" ? (
                        <><Loader2 className="size-3 animate-spin" /> Loading…</>
                      ) : tts.activeId === m.id && tts.state === "playing" ? (
                        <><Square className="size-3 fill-current" /> Stop</>
                      ) : (
                        <><Volume2 className="size-3" /> Listen</>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {isBusy && (
            <div className="flex gap-2.5">
              <div className="size-7 rounded-full bg-primary/10 text-primary grid place-items-center shrink-0">
                <Sparkles className="size-3.5" />
              </div>
              <div className="text-sm text-muted-foreground flex items-center gap-2">
                <Loader2 className="size-3.5 animate-spin" /> Thinking…
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={submit} className="p-3 border-t border-border/60">
          <div className="flex items-end gap-2 rounded-2xl bg-secondary/60 p-2 focus-within:ring-2 focus-within:ring-primary/30">
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={voice.state === "recording" ? "Listening…" : voice.state === "transcribing" ? "Transcribing…" : "What should I focus on next?"}
              className="flex-1 bg-transparent text-sm outline-none resize-none px-2 py-1.5 max-h-32"
            />
            <Button
              type="button"
              size="icon"
              variant={voice.state === "recording" ? "default" : "ghost"}
              onClick={() => voice.toggle()}
              disabled={isBusy || voice.state === "transcribing"}
              className="rounded-xl shrink-0"
              aria-label={voice.state === "recording" ? "Stop recording" : "Record voice message"}
              title="Voice input"
            >
              {voice.state === "transcribing" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : voice.state === "recording" ? (
                <Square className="size-4 fill-current" />
              ) : (
                <Mic className="size-4" />
              )}
            </Button>
            <Button
              type="submit"
              size="icon"
              disabled={isBusy || !input.trim()}
              className="rounded-xl shrink-0"
              aria-label="Send"
            >
              {isBusy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </Button>
          </div>
        </form>
      </aside>
    </>
  );
}

const SUGGESTIONS = [
  "What should I focus on next?",
  "Summarize my board",
  "What's overdue?",
  "Which urgent tasks are still in To Do?",
];

function stripMarkdown(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/(\*\*|__|\*|_|~~)/g, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/\n{2,}/g, ". ")
    .replace(/\s+/g, " ")
    .trim();
}

function EmptyState({ onPick }: { onPick: (q: string) => void }) {
  return (
    <div className="text-center py-6">
      <div className="mx-auto size-12 rounded-2xl bg-primary/10 text-primary grid place-items-center mb-3">
        <Sparkles className="size-6" />
      </div>
      <div className="font-bold mb-1">Hey, I'm Lumen.</div>
      <p className="text-sm text-muted-foreground mb-4">
        Ask me about your tasks or what to tackle next.
      </p>
      <div className="space-y-1.5 text-left">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => onPick(s)}
            className="w-full text-sm px-3 py-2 rounded-xl bg-secondary/70 hover:bg-secondary text-foreground transition"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}