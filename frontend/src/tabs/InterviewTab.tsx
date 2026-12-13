import { useEffect, useMemo, useRef, useState } from "react";
import { api, apiErrorMessage } from "../api";
import type {
  AppState,
  InterviewAnswerResult,
  InterviewCategory,
  InterviewMutationResponse,
  InterviewSession,
  MutationResponse,
  VoiceCapabilities,
  VoiceTranscript,
} from "../types";
import {
  Alert,
  Card,
  EmptyState,
  PageHeader,
  Pill,
  SectionHead,
  Spinner,
  Stat,
} from "../components/ui";
import { ProgressRail } from "../components/charts";
import { LevelMeter, useRecorder, useSpeech } from "../components/voice";
import { XPCounter } from "../components/gamification";
import { Icon } from "../components/icons";

interface Props {
  state: AppState;
  onDone: (resp: MutationResponse) => void;
  onNavigate: (tab: string) => void;
}

type Phase = "setup" | "asking" | "feedback" | "complete";

const CATEGORY_LABEL: Record<InterviewCategory, string> = {
  behavioral: "Behavioural",
  technical: "Technical",
  situational: "Situational",
  general: "General",
};

const CATEGORY_COLOR: Record<InterviewCategory, string> = {
  behavioral: "var(--sf-success)",
  technical: "var(--sf-data)",
  situational: "var(--sf-warn)",
  general: "var(--sf-muted)",
};

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;
}

function ScoreDial({ score, size = 128 }: { score: number; size?: number }) {
  const radius = (size - 14) / 2;
  const circumference = 2 * Math.PI * radius;
  const value = Math.max(0, Math.min(100, score));
  const dash = (value / 100) * circumference;
  const color =
    value >= 80
      ? "var(--sf-success)"
      : value >= 60
        ? "var(--sf-data)"
        : value >= 40
          ? "var(--sf-warn)"
          : "var(--sf-danger)";
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--sf-border-soft)"
          strokeWidth={9}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={9}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="sf-num text-3xl font-semibold" style={{ color }}>
          {value}
        </span>
        <span className="sf-mono text-[0.6rem] uppercase tracking-[0.14em] text-[var(--sf-faint)]">
          / 100
        </span>
      </div>
    </div>
  );
}

export default function InterviewTab({ state, onDone, onNavigate }: Props) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [caps, setCaps] = useState<VoiceCapabilities | null>(null);
  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [role, setRole] = useState(state.profile.target_role || "Backend Engineer");
  const [count, setCount] = useState(5);
  const [voiceOn, setVoiceOn] = useState(true);
  const [voiceId, setVoiceId] = useState("aria");
  const [session, setSession] = useState<InterviewSession | null>(null);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState<InterviewAnswerResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recorder = useRecorder(caps?.max_seconds ?? 90);
  const speech = useSpeech(Boolean(caps?.tts) && voiceOn);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const current = session?.questions[index] ?? null;
  const recording = recorder.status === "recording";
  const total = session?.questions.length ?? 0;
  const words = wordCount(answer);
  const answeredCount = session?.answers.length ?? 0;

  useEffect(() => {
    let alive = true;
    void Promise.all([
      api.get<VoiceCapabilities>("/interview/voice").catch(() => null),
      api.get<InterviewSession[]>("/interview/sessions").catch(() => []),
    ]).then(([capabilities, history]) => {
      if (!alive) return;
      setCaps(capabilities);
      setSessions(history);
      if (capabilities && capabilities.voices.length > 0) {
        setVoiceId(capabilities.voices[0].id);
      }
      if (capabilities && !capabilities.tts) setVoiceOn(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (phase === "asking") textareaRef.current?.focus();
  }, [phase, index]);

  const bestScore = useMemo(
    () => sessions.reduce((best, item) => Math.max(best, item.overall_score), 0),
    [sessions],
  );

  const startSession = async () => {
    if (recording) recorder.cancel();
    setBusy(true);
    setError(null);
    try {
      const resp = await api.post<InterviewMutationResponse>("/interview/start", {
        role: role.trim(),
        question_count: count,
        voice: voiceOn,
      });
      onDone(resp);
      setSession(resp.session);
      setSessions((prev) => [resp.session, ...prev].slice(0, 20));
      setIndex(0);
      setAnswer("");
      setResult(null);
      setPhase("asking");
      const first = resp.session.questions[0];
      if (voiceOn && first) void speech.speak(first.question, voiceId);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not start the interview."));
    } finally {
      setBusy(false);
    }
  };

  const finishRecording = async () => {
    const blob = await recorder.stop();
    if (!blob) return;
    if (blob.size < 1200) {
      setError("That clip was too short — hold the mic and speak for a few seconds.");
      return;
    }
    setError(null);
    setTranscribing(true);
    try {
      const transcript = await api.postAudio<VoiceTranscript>("/interview/transcribe", blob);
      const text = transcript.text.trim();
      if (!text) {
        setError("No speech was detected. Try again a little closer to the mic.");
      } else {
        setAnswer((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
      }
    } catch (err) {
      setError(apiErrorMessage(err, "Could not transcribe that clip — you can type instead."));
    } finally {
      setTranscribing(false);
    }
  };

  const toggleRecording = async () => {
    if (recording) {
      await finishRecording();
      return;
    }
    speech.stop();
    setError(null);
    await recorder.start();
  };

  const submitAnswer = async () => {
    if (!session || !current) return;
    if (!answer.trim()) {
      setError("Record or type an answer before submitting.");
      return;
    }
    if (recording) await recorder.stop();
    setBusy(true);
    setError(null);
    try {
      const resp = await api.post<InterviewMutationResponse>("/interview/answer", {
        session_id: session.id,
        question_index: index,
        answer: answer.trim(),
      });
      onDone(resp);
      setSession(resp.session);
      setSessions((prev) =>
        prev.map((item) => (item.id === resp.session.id ? resp.session : item)),
      );
      const graded = resp.result as InterviewAnswerResult;
      setResult(graded);
      setPhase("feedback");
      if (voiceOn) {
        void speech.speak(`You scored ${graded.score} out of 100. ${graded.feedback}`, voiceId);
      }
    } catch (err) {
      setError(apiErrorMessage(err, "Could not submit that answer."));
    } finally {
      setBusy(false);
    }
  };

  const advance = () => {
    if (!session || !result) return;
    if (result.completed || result.next_index === null) {
      setPhase("complete");
      if (voiceOn) {
        void speech.speak(
          `Interview complete. Overall score ${result.overall_score} out of 100.`,
          voiceId,
        );
      }
      return;
    }
    const nextIndex = result.next_index;
    setIndex(nextIndex);
    setAnswer("");
    setResult(null);
    setPhase("asking");
    const next = session.questions[nextIndex];
    if (next && voiceOn) void speech.speak(next.question, voiceId);
  };

  const resumeSession = (target: InterviewSession) => {
    speech.stop();
    setSession(target);
    setResult(null);
    setAnswer("");
    setSessions((prev) => [target, ...prev.filter((item) => item.id !== target.id)]);
    if (target.completed) {
      setPhase("complete");
      return;
    }
    const nextIndex = target.questions.findIndex(
      (question) => !target.answers.some((item) => item.question_id === question.id),
    );
    setIndex(nextIndex >= 0 ? nextIndex : 0);
    setPhase("asking");
  };

  const resetToSetup = () => {
    speech.stop();
    if (recording) recorder.cancel();
    setSession(null);
    setResult(null);
    setAnswer("");
    setIndex(0);
    setPhase("setup");
    setError(null);
    void api
      .get<InterviewSession[]>("/interview/sessions")
      .then(setSessions)
      .catch(() => undefined);
  };

  /* -- shared header ------------------------------------------------------ */

  const historyCard = (
    <Card className="p-5">
      <SectionHead
        kicker="History"
        title="Past sessions"
        meta={
          <span className="sf-mono text-[0.68rem] text-[var(--sf-muted)]">
            {sessions.length} saved · best {bestScore}
          </span>
        }
      />
      {sessions.length === 0 ? (
        <EmptyState title="No interviews yet">
          Start one above — every session is scored and saved to your ledger.
        </EmptyState>
      ) : (
        <div className="sf-scroll overflow-x-auto">
          <table className="sf-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Role</th>
                <th scope="col">Score</th>
                <th scope="col">XP</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((item) => (
                <tr key={item.id}>
                  <td className="sf-cell-lead">{formatDate(item.created_at)}</td>
                  <td>{item.role}</td>
                  <td className="sf-num">{item.overall_score}</td>
                  <td className="sf-num">+{item.xp_earned}</td>
                  <td>
                    <span className={`sf-status ${item.completed ? "sf-status-met" : "sf-status-neutral"}`}>
                      {item.completed ? "Complete" : "In progress"}
                    </span>
                  </td>
                  <td className="text-right">
                    <button
                      type="button"
                      className="sf-btn sf-btn-sm"
                      onClick={() => resumeSession(item)}
                    >
                      {item.completed ? "Review" : "Resume"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );

  /* -- setup -------------------------------------------------------------- */

  if (phase === "setup") {
    return (
      <div className="space-y-6">
        <PageHeader
          kicker="Mock interview"
          title="Speak your answers. Get scored feedback."
          description="A voice-first rehearsal for your target role. Record an answer, edit the transcript, and get a deterministic score with what to fix next."
          meta={
            <div className="flex items-center gap-2">
              <Pill>voice + text</Pill>
              <XPCounter value={state.gamification.xp} />
            </div>
          }
        />

        {error && (
          <Alert kind="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <Card className="p-5">
          <div className="grid gap-5 sm:grid-cols-[1fr_auto]">
            <div>
              <label className="sf-label" htmlFor="interview-role">
                Target role
              </label>
              <input
                id="interview-role"
                className="sf-input mt-2 w-full"
                value={role}
                onChange={(event) => setRole(event.target.value)}
                placeholder="e.g. Backend Engineer"
                autoComplete="off"
              />
              <p className="sf-muted mt-2 text-[0.78rem]">
                Questions are seeded from the role, so a different role gives a different set.
              </p>
            </div>
            <div>
              <label className="sf-label" htmlFor="interview-count">
                Questions
              </label>
              <select
                id="interview-count"
                className="sf-select mt-2"
                value={count}
                onChange={(event) => setCount(Number(event.target.value))}
              >
                {[3, 5, 7].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-end gap-4 border-t border-[var(--sf-border-soft)] pt-4">
            <div>
              <span className="sf-label mb-2 block">Voice</span>
              <button
                type="button"
                className="sf-chip"
                aria-pressed={voiceOn}
                onClick={() => setVoiceOn((prev) => !prev)}
                disabled={!caps?.tts && !caps?.stt}
              >
                <Icon name={voiceOn ? "speaker" : "micOff"} size={12} />
                {voiceOn ? "Voice on" : "Voice off"}
              </button>
            </div>
            <div>
              <label className="sf-label mb-2 block" htmlFor="interview-voice">
                Narrator
              </label>
              <select
                id="interview-voice"
                className="sf-select"
                value={voiceId}
                onChange={(event) => setVoiceId(event.target.value)}
                disabled={!caps?.tts || !voiceOn}
              >
                {(caps?.voices ?? [{ id: "aria", label: "Aria — US female" }]).map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                className="sf-btn sf-btn-primary"
                onClick={() => void startSession()}
                disabled={busy || !role.trim()}
              >
                {busy ? "Starting…" : "Start interview"}
                <Icon name="arrowRight" size={13} />
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-2 border-t border-[var(--sf-border-soft)] pt-4 sm:grid-cols-2">
            <p className="sf-mono text-[0.68rem] leading-relaxed text-[var(--sf-muted)]">
              <Icon name="mic" size={11} className="mr-1 inline align-[-1px]" />
              Speech to text: {caps ? (caps.stt ? "ready (Whisper, on-device)" : "unavailable — typing still works") : "checking…"}
            </p>
            <p className="sf-mono text-[0.68rem] leading-relaxed text-[var(--sf-muted)]">
              <Icon name="speaker" size={11} className="mr-1 inline align-[-1px]" />
              Voice output: {caps ? (caps.tts ? `ready (${caps.tts_provider})` : "unavailable") : "checking…"}
            </p>
          </div>
        </Card>

        <div className="sf-stat-strip grid-cols-2 sm:grid-cols-4">
          <Stat label="Sessions" value={String(sessions.length)} note="saved" />
          <Stat label="Best score" value={String(bestScore)} note="out of 100" />
          <Stat label="XP from drills" value={String(state.gamification.xp)} note="lifetime" />
          <Stat
            label="Completed"
            value={String(sessions.filter((item) => item.completed).length)}
            note="full interviews"
          />
        </div>

        {historyCard}
      </div>
    );
  }

  /* -- asking ------------------------------------------------------------- */

  if (phase === "asking" && session && current) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--sf-border)] pb-4">
          <div className="min-w-0">
            <p className="sf-kicker mb-1.5">Mock interview · {session.role}</p>
            <h2 className="sf-page-title">
              Question {index + 1} <span className="sf-faint">/ {total}</span>
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Pill>
                <span
                  className="sf-legend-dot mr-1.5"
                  style={{ background: CATEGORY_COLOR[current.category] }}
                  aria-hidden="true"
                />
                {CATEGORY_LABEL[current.category]}
              </Pill>
              <span className="sf-mono text-[0.64rem] uppercase tracking-[0.1em] text-[var(--sf-muted)]">
                {current.focus}
              </span>
              <span className="sf-mono text-[0.64rem] uppercase tracking-[0.1em] text-[var(--sf-muted)]">
                {answeredCount}/{total} answered
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="sf-btn sf-btn-sm"
              onClick={() =>
                speech.speaking
                  ? speech.stop()
                  : void speech.speak(current.question, voiceId)
              }
              disabled={!caps?.tts}
            >
              <Icon name={speech.speaking ? "stop" : "speaker"} size={12} />
              {speech.speaking ? "Stop" : "Listen"}
            </button>
            <button
              type="button"
              className="sf-btn sf-btn-sm"
              onClick={resetToSetup}
              title="Leave this interview"
            >
              <Icon name="chevronLeft" size={12} />
              Exit
            </button>
          </div>
        </div>

        <ProgressRail
          value={Math.round((index / total) * 100)}
          label={`Question ${index + 1} of ${total}`}
          tone="accent"
          showValue
          valueText={`${index}/${total}`}
        />

        {error && (
          <Alert kind="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <Card className="p-5">
          <p className="text-[1.05rem] font-medium leading-relaxed text-[var(--sf-heading)]">
            {current.question}
          </p>
          <p className="sf-muted mt-3 border-l-2 border-[var(--sf-accent)] pl-3 text-[0.82rem]">
            {current.hint}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => void toggleRecording()}
              disabled={!caps?.stt || transcribing || busy}
              aria-label={recording ? "Stop recording" : "Start recording"}
              className="grid h-14 w-14 shrink-0 place-items-center rounded-full border-2 transition"
              style={{
                borderColor: recording ? "var(--sf-accent)" : "var(--sf-border)",
                background: recording ? "var(--sf-accent)" : "var(--sf-surface)",
                color: recording ? "#fff" : "var(--sf-ink-2)",
              }}
            >
              <Icon name={recording ? "stop" : "mic"} size={22} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                {recording
                  ? `Recording… ${formatClock(recorder.seconds)}`
                  : transcribing
                    ? "Transcribing your answer…"
                    : "Record your answer"}
              </p>
              <p className="sf-mono mt-1 text-[0.68rem] text-[var(--sf-muted)]">
                {!caps
                  ? "Checking voice support…"
                  : !caps.stt
                    ? "Speech recognition is unavailable — type your answer below."
                    : recording
                      ? "Press the button again to stop and transcribe, or cancel to discard."
                      : `Tap to record up to ${caps.max_seconds}s. You can edit the transcript before submitting.`}
              </p>
              {recording && (
                <div className="mt-2 flex items-center gap-3">
                  <LevelMeter level={recorder.level} active />
                  <button
                    type="button"
                    className="sf-btn sf-btn-sm"
                    onClick={() => recorder.cancel()}
                  >
                    Cancel
                  </button>
                </div>
              )}
              {recorder.error && (
                <p className="mt-2 text-[0.75rem]" style={{ color: "var(--sf-danger)" }}>
                  {recorder.error}
                </p>
              )}
            </div>
            {transcribing && <Spinner label="Transcribing…" />}
          </div>

          <label className="sf-label mt-5 block" htmlFor="interview-answer">
            Your answer
          </label>
          <textarea
            id="interview-answer"
            ref={textareaRef}
            className="sf-textarea mt-2 min-h-[170px] w-full leading-relaxed"
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            placeholder="Speak or type your answer. Be specific: context, mechanism, trade-off, result."
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="sf-mono text-[0.68rem] text-[var(--sf-muted)]">
              {words} words · aim for 60–100
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="sf-btn"
                onClick={() => setAnswer("")}
                disabled={!answer || busy}
              >
                Clear
              </button>
              <button
                type="button"
                className="sf-btn sf-btn-primary"
                onClick={() => void submitAnswer()}
                disabled={busy || !answer.trim()}
              >
                <Icon name="send" size={13} />
                {busy ? "Scoring…" : "Submit answer"}
              </button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  /* -- feedback ----------------------------------------------------------- */

  if (phase === "feedback" && session && result) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sf-border)] pb-4">
          <div>
            <p className="sf-kicker mb-1.5">Feedback · {session.role}</p>
            <h2 className="sf-page-title">
              Question {result.question_index + 1} of {total}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="sf-btn sf-btn-sm"
              onClick={() => void speech.speak(result.feedback, voiceId)}
              disabled={!caps?.tts}
            >
              <Icon name="speaker" size={12} />
              Replay feedback
            </button>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[190px_1fr]">
          <Card className="grid place-items-center p-5">
            <ScoreDial score={result.score} />
            <p className="sf-mono mt-2 text-center text-[0.66rem] uppercase tracking-[0.12em] text-[var(--sf-muted)]">
              +{result.xp_gained} XP
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-[0.95rem] font-medium leading-relaxed">{result.feedback}</p>
            {result.keywords.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {result.keywords.map((keyword) => (
                  <span key={keyword} className="sf-pill" style={{ color: "var(--sf-success)" }}>
                    {keyword}
                  </span>
                ))}
              </div>
            )}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="sf-eyebrow mb-2">What worked</p>
                <ul className="space-y-1.5 text-[0.82rem]">
                  {result.strengths.map((item) => (
                    <li key={item} className="flex gap-2">
                      <Icon name="check" size={12} className="mt-1 shrink-0" style={{ color: "var(--sf-success)" }} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="sf-eyebrow mb-2">What to sharpen</p>
                <ul className="space-y-1.5 text-[0.82rem]">
                  {result.improvements.map((item) => (
                    <li key={item} className="flex gap-2">
                      <Icon name="arrowUpRight" size={12} className="mt-1 shrink-0" style={{ color: "var(--sf-accent)" }} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>
        </div>

        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <XPCounter value={state.gamification.xp} />
              <span className="sf-mono text-[0.7rem] text-[var(--sf-muted)]">
                Overall {result.overall_score}/100
              </span>
              {result.level_up && <Pill>Level {result.level}</Pill>}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" className="sf-btn" onClick={() => setPhase("asking")}>
                <Icon name="chevronLeft" size={12} />
                Edit answer
              </button>
              <button type="button" className="sf-btn sf-btn-primary" onClick={advance}>
                {result.completed || result.next_index === null ? "See results" : "Next question"}
                <Icon name="arrowRight" size={13} />
              </button>
            </div>
          </div>
          {result.new_badges.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--sf-border-soft)] pt-3">
              <span className="sf-eyebrow mr-1">New badges</span>
              {result.new_badges.map((badge) => (
                <span key={badge} className="sf-pill">
                  <Icon name="award" size={11} />
                  {badge}
                </span>
              ))}
            </div>
          )}
        </Card>
      </div>
    );
  }

  /* -- complete ----------------------------------------------------------- */

  if (phase === "complete" && session) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 py-2">
        <PageHeader
          kicker="Interview complete"
          title={`Overall ${session.overall_score}/100`}
          description={`${session.role} · ${session.questions.length} questions · ${session.voice ? "voice session" : "text session"}`}
        />

        <div className="grid gap-5 sm:grid-cols-[200px_1fr]">
          <Card className="grid place-items-center p-5">
            <ScoreDial score={session.overall_score} size={150} />
          </Card>
          <div className="sf-stat-strip grid-cols-2">
            <Stat label="XP earned" value={`+${session.xp_earned}`} note="written to the ledger" large />
            <Stat label="Answers" value={String(session.answers.length)} note={`of ${session.questions.length}`} />
            <Stat label="Best answer" value={String(Math.max(0, ...session.answers.map((item) => item.score)))} note="single question" />
            <Stat label="League" value={state.gamification.league} note="current" />
          </div>
        </div>

        <Card className="p-5">
          <SectionHead kicker="Answer log" title="Every question, scored" />
          <div className="space-y-3">
            {session.questions.map((question, position) => {
              const answerRecord = session.answers.find(
                (item) => item.question_id === question.id,
              );
              return (
                <div
                  key={question.id}
                  className="border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] p-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[0.84rem] font-medium">
                      {position + 1}. {question.question}
                    </p>
                    <span className="sf-num shrink-0 text-sm">
                      {answerRecord ? answerRecord.score : "—"}
                    </span>
                  </div>
                  {answerRecord && (
                    <p className="sf-muted mt-1.5 text-[0.78rem]">{answerRecord.feedback}</p>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        <div className="flex flex-wrap gap-2">
          <button type="button" className="sf-btn sf-btn-primary" onClick={resetToSetup}>
            Start another interview
            <Icon name="arrowRight" size={13} />
          </button>
          <button type="button" className="sf-btn" onClick={() => onNavigate("Dashboard")}>
            Back to dashboard
          </button>
        </div>
      </div>
    );
  }

  return <Spinner label="Loading interview…" />;
}
