import { useEffect, useMemo, useRef, useState } from "react";
import { api, apiErrorMessage } from "../api";
import type { AppState, ChatResponse, StepStatus } from "../types";
import { Alert, Card, PageHeader, SectionHead } from "../components/ui";
import { LevelScale } from "../components/charts";
import { Icon } from "../components/icons";

const STEP_LABEL: Record<StepStatus, string> = {
  todo: "To do",
  doing: "In progress",
  done: "Complete",
  revision: "Revise",
};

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
    <div className="whitespace-pre-wrap text-[0.84rem] leading-relaxed text-[var(--sf-ink-2)]">
      {parts.map((part, index) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <strong key={index} className="font-semibold text-[var(--sf-heading)]">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return (
            <code key={index} className="sf-mono border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] px-1 text-[0.78rem]">
              {part.slice(1, -1)}
            </code>
          );
        }
        return <span key={index}>{part}</span>;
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
      `your skill gaps, or the next checkpoint on your roadmap.`,
    [targetRole, targetCompany],
  );

  const nextId = useRef(0);
  const transcriptRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    const node = transcriptRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, busy]);

  const send = async (override?: string) => {
    const message = (override ?? input).trim();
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

  const suggestions = [
    `What should I learn next for ${targetRole}?`,
    "Which gaps matter most?",
    "How should I prepare for the interview?",
  ];

  const nextStep = state.roadmap?.steps.find((step) => step.status !== "done");

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Mentor"
        title="A second read on the plan."
        description={`Guidance grounded in your profile, gaps, and progress${targetCompany ? ` toward ${targetCompany}` : ""}.`}
        meta={
          <span className="sf-status sf-status-neutral">
            <Icon name="spark" size={11} />
            Profile-aware
          </span>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="flex min-w-0 flex-col p-0">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--sf-border-soft)] px-5 py-3">
            <div>
              <p className="sf-eyebrow">Transcript</p>
              <p className="text-[0.8rem] font-medium text-[var(--sf-heading)]">Career mentor</p>
            </div>
            <button
              className="sf-btn sf-btn-ghost sf-btn-sm"
              onClick={() => {
                setMessages([makeMessage("assistant", welcome)]);
                setError(null);
              }}
            >
              Clear
            </button>
          </div>

          <div
            ref={transcriptRef}
            className="sf-scroll flex min-h-[22rem] flex-1 flex-col gap-4 overflow-y-auto px-5 py-4"
            role="log"
            aria-label="Mentor transcript"
            aria-live="polite"
            aria-relevant="additions"
          >
            {messages.map((message) =>
              message.role === "assistant" ? (
                <div key={message.id} className="max-w-[92%] border-l-2 border-[var(--sf-border)] pl-3">
                  <p className="sf-eyebrow mb-1 flex items-center gap-1.5">
                    <Icon name="spark" size={10} className="text-[var(--sf-accent)]" />
                    Mentor
                  </p>
                  <RichText text={message.content} />
                </div>
              ) : (
                <div
                  key={message.id}
                  className="ml-auto max-w-[85%] border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] px-3.5 py-2.5"
                >
                  <p className="sf-eyebrow mb-1 text-right">You</p>
                  <p className="whitespace-pre-wrap text-[0.84rem] leading-relaxed text-[var(--sf-ink-2)]">
                    {message.content}
                  </p>
                </div>
              ),
            )}
            {busy && (
              <div className="border-l-2 border-[var(--sf-border-soft)] pl-3">
                <p className="sf-eyebrow mb-1 flex items-center gap-1.5">
                  <Icon name="spark" size={10} className="text-[var(--sf-accent)]" />
                  Mentor
                </p>
                <p className="text-[0.8rem] text-[var(--sf-muted)]">Reading your ledger…</p>
              </div>
            )}
          </div>

          {error && (
            <div className="px-5 pb-3">
              <Alert kind="error">{error}</Alert>
            </div>
          )}

          <form
            className="border-t border-[var(--sf-border)] p-3"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <div className="flex gap-2">
              <input
                className="sf-input flex-1"
                placeholder="Ask about your plan, gaps, or interviews"
                aria-label="Message your mentor"
                value={input}
                onChange={(event) => setInput(event.target.value)}
              />
              <button
                className="sf-btn sf-btn-primary"
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Send message"
              >
                <Icon name="send" size={14} />
                Send
              </button>
            </div>
          </form>
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <SectionHead kicker="Recent changes" title="What the agents logged" />
            <div className="border-l-2 border-[var(--sf-accent)] pl-3">
              <p className="text-[0.84rem] leading-relaxed text-[var(--sf-ink-2)]">
                {explanation || "Save your profile or complete an assessment to see changes here."}
              </p>
            </div>
          </Card>

          {nextStep && (
            <Card className="p-5">
              <SectionHead kicker="Current checkpoint" title={nextStep.skill} />
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span
                  className={`sf-status ${
                    nextStep.status === "done"
                      ? "sf-status-met"
                      : nextStep.status === "doing"
                        ? "sf-status-gap"
                        : nextStep.status === "revision"
                          ? "sf-status-missing"
                          : "sf-status-neutral"
                  }`}
                >
                  {STEP_LABEL[nextStep.status] ?? nextStep.status}
                </span>
                <span className="sf-mono text-[0.62rem] uppercase tracking-[0.1em] text-[var(--sf-muted)]">
                  target level {nextStep.target_level}/5
                </span>
              </div>
              <div className="mt-3">
                <LevelScale
                  current={nextStep.target_level}
                  required={nextStep.target_level}
                  mode="value"
                  label={`Target level ${nextStep.target_level} of 5`}
                />
              </div>
              {nextStep.mini_project && (
                <p className="mt-3 border-t border-[var(--sf-border-soft)] pt-2 text-[0.8rem] leading-relaxed text-[var(--sf-muted)]">
                  {nextStep.mini_project}
                </p>
              )}
            </Card>
          )}

          <Card className="p-5">
            <SectionHead kicker="Prompts" title="Start with" />
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="sf-chip normal-case"
                  onClick={() => void send(prompt)}
                  disabled={busy}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
