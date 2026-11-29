import { useEffect, useMemo, useRef, useState } from "react";
import { api, apiErrorMessage } from "../api";
import type { AppState, ChatResponse } from "../types";
import { Alert, Card } from "../components/ui";

interface Props {
  state: AppState;
  explanation: string;
  onDone: (resp: ChatResponse) => void;
  clearFlash: () => void;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

/** Renders bold and inline code markers without injecting HTML. */
function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <div className="whitespace-pre-wrap text-sm leading-relaxed">
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return <strong key={i}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return (
            <code
              key={i}
              className="rounded bg-[var(--sf-border)] px-1"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </div>
  );
}

export default function MentorTab({ state, explanation, onDone, clearFlash }: Props) {
  const profile = state.profile;
  const targetRole = profile.target_role || "your target role";
  const targetCompany = profile.target_company;
  const welcome = useMemo(
    () =>
      `Ask me about ${targetRole}${targetCompany ? ` at ${targetCompany}` : ""}, ` +
      `your skill gaps, or your next steps.`,
    [targetRole, targetCompany],
  );

  const nextId = useRef(0);
  const makeMessage = (role: ChatMessage["role"], content: string): ChatMessage => ({
    id: `msg-${++nextId.current}`,
    role,
    content,
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    makeMessage("assistant", welcome),
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Keep the first assistant message in sync when the target role changes.
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 0 || prev[0].role !== "assistant" || prev[0].content === welcome) {
        return prev;
      }
      if (!prev[0].content.startsWith("Ask me about")) return prev;
      return [{ ...prev[0], content: welcome }, ...prev.slice(1)];
    });
  }, [welcome]);

  const send = async () => {
    const message = input.trim();
    if (!message || busy) return;
    clearFlash();
    setError(null);
    setInput("");
    setMessages((prev) => [...prev, makeMessage("user", message)]);
    setBusy(true);
    try {
      const resp = await api.post<ChatResponse>("/mentor/chat", { message });
      setMessages((prev) => [...prev, makeMessage("assistant", resp.reply)]);
      onDone(resp);
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to send your message."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sf-animate max-w-4xl space-y-5">
      <header>
        <h2 className="sf-page-title">Career Mentor</h2>
        <p className="sf-muted">Guidance based on your profile and progress.</p>
      </header>

      <section>
        <h3 className="sf-subsection-title">Recent Changes</h3>
        <Card className="mt-2 p-4 text-sm leading-relaxed">
          {explanation || "Save your profile or complete an assessment to see changes here."}
        </Card>
      </section>

      <hr className="border-[var(--sf-border)]" />

      <div className="flex items-center justify-between gap-3">
        <h3 className="sf-subsection-title">Chat with Mentor</h3>
        <button
          className="sf-btn px-3 py-1.5 text-xs"
          onClick={() => {
            setMessages([makeMessage("assistant", welcome)]);
            setError(null);
          }}
        >
          Clear chat
        </button>
      </div>

      {error && <Alert kind="error">{error}</Alert>}

      <div className="space-y-3">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                msg.role === "user"
                  ? "bg-[var(--sf-accent)] text-white"
                  : "border border-[var(--sf-border)] bg-[var(--sf-surface-strong)]"
              }`}
            >
              <RichText text={msg.content} />
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex justify-start">
            <div className="sf-muted rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface-strong)] px-4 py-3 text-sm">
              Thinking...
            </div>
          </div>
        )}
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input
          className="sf-input flex-1"
          placeholder="Ask about your plan, skills, or interviews"
          aria-label="Message your mentor"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button className="sf-btn sf-btn-primary" type="submit" disabled={busy || !input.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
