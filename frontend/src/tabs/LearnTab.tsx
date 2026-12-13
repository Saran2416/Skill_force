import { useCallback, useEffect, useMemo, useState } from "react";
import { api, apiErrorMessage } from "../api";
import type {
  AppState,
  GameSubmitResponse,
  GameSubmitResult,
  HeartsResponse,
  Lesson,
  LessonQuestion,
  LessonRecommendation,
  MutationResponse,
} from "../types";
import {
  Alert,
  Card,
  PageHeader,
  Pill,
  SectionHead,
  Spinner,
  Stat,
} from "../components/ui";
import { RingGauge, SegmentRail } from "../components/charts";
import { HeartsBar, StreakFlame, XPCounter } from "../components/gamification";
import { GameRenderer, hasAnswer, isAnswerCorrect } from "../components/games";
import type { GameFeedback } from "../components/games";
import { Icon } from "../components/icons";

interface Props {
  state: AppState;
  onDone: (resp: MutationResponse) => void;
  onNavigate: (tab: string) => void;
  initialSkill?: string | null;
}

type Phase = "loading" | "playing" | "feedback" | "complete" | "error" | "empty";

function formatAnswer(question: LessonQuestion): string {
  const value = question.correct_answer;
  if (Array.isArray(value)) return value.join(" → ");
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, string>)
      .map(([left, right]) => `${left} → ${right}`)
      .join(", ");
  }
  if (typeof value === "string") return value;
  if (question.steps.length > 0) return question.steps.join(" → ");
  return "See the explanation.";
}

function difficultyLabel(level: number): string {
  return level === 1 ? "Beginner" : level === 2 ? "Intermediate" : "Advanced";
}

export default function LearnTab({ state, onDone, onNavigate, initialSkill }: Props) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [recommendation, setRecommendation] = useState<LessonRecommendation | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [feedback, setFeedback] = useState<GameFeedback | null>(null);
  const [hearts, setHearts] = useState(state.gamification.hearts);
  const [heartsModal, setHeartsModal] = useState(false);
  const [completion, setCompletion] = useState<GameSubmitResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNotes, setShowNotes] = useState(false);

  const total = lesson?.questions.length ?? 0;
  const current = lesson?.questions[index] ?? null;
  const currentAnswer = current ? answers[current.id] : undefined;
  const answered = hasAnswer(currentAnswer);
  const answeredCount = lesson
    ? lesson.questions.filter((question) => hasAnswer(answers[question.id])).length
    : 0;
  const questionStates = lesson
    ? lesson.questions.map((question, questionIndex) => {
        if (questionIndex === index) return "current" as const;
        return hasAnswer(answers[question.id]) ? ("done" as const) : ("todo" as const);
      })
    : [];

  const resetRun = useCallback(
    (next: Lesson) => {
      setLesson(next);
      setIndex(0);
      setAnswers({});
      setFeedback(null);
      setCompletion(null);
      setShowNotes(false);
      setHearts(state.gamification.hearts);
    },
    [state.gamification.hearts],
  );

  const loadNext = useCallback(
    async (skill?: string) => {
      setError(null);
      setPhase("loading");
      try {
        const data = await api.get<LessonRecommendation>(
          `/lessons/next${skill ? `?skill=${encodeURIComponent(skill)}` : ""}`,
        );
        setRecommendation(data);
        if (data.lesson) {
          resetRun(data.lesson);
          setPhase("playing");
        } else {
          setLesson(null);
          setPhase("empty");
        }
      } catch (e) {
        setError(apiErrorMessage(e, "Failed to load a lesson."));
        setPhase("error");
      }
    },
    [resetRun],
  );

  useEffect(() => {
    void loadNext(initialSkill ?? undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setAnswer = (value: unknown) => {
    if (!current) return;
    setAnswers((prev) => ({ ...prev, [current.id]: value }));
  };

  const handleCheck = () => {
    if (!current || !answered || phase !== "playing") return;
    const correct = isAnswerCorrect(current, currentAnswer);
    setFeedback({ isCorrect: correct, correctAnswer: current.correct_answer });
    if (!correct) {
      setHearts((prev) => {
        const next = Math.max(0, prev - 1);
        if (next <= 0) window.setTimeout(() => setHeartsModal(true), 350);
        return next;
      });
    }
    setPhase("feedback");
  };

  const submitLesson = async () => {
    if (!lesson) return;
    setBusy(true);
    setError(null);
    try {
      const payload = lesson.questions.map((question) => ({
        question_id: question.id,
        answer: answers[question.id] ?? null,
      }));
      const resp = await api.post<GameSubmitResponse>("/games/submit", {
        game_type: "lesson",
        skill: lesson.skill,
        lesson_id: lesson.id,
        results: payload,
      });
      setCompletion(resp.result);
      setHearts(resp.result.hearts_remaining);
      setPhase("complete");
      onDone(resp);
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to submit your lesson."));
    } finally {
      setBusy(false);
    }
  };

  const handleContinue = () => {
    if (!lesson) return;
    if (index + 1 >= total) {
      void submitLesson();
      return;
    }
    setIndex((prev) => prev + 1);
    setFeedback(null);
    setPhase("playing");
  };

  const refillHearts = async () => {
    setBusy(true);
    try {
      const resp = await api.post<HeartsResponse>("/gamification/regen-hearts?refill=true");
      setHearts(resp.hearts);
      setHeartsModal(false);
      onDone(resp);
      if (lesson) {
        setIndex(0);
        setAnswers({});
        setFeedback(null);
        setPhase("playing");
      } else {
        void loadNext();
      }
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to refill hearts."));
    } finally {
      setBusy(false);
    }
  };

  const alternatives = useMemo(
    () => (recommendation?.recommended_skills ?? []).slice(0, 6),
    [recommendation],
  );

  if (phase === "loading") {
    return (
      <div className="flex min-h-[46vh] items-center justify-center">
        <Spinner label="Choosing your next lesson…" />
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="space-y-3">
        <Alert kind="error">{error ?? "Something went wrong."}</Alert>
        <button className="sf-btn sf-btn-primary" onClick={() => void loadNext()}>
          Try again
        </button>
      </div>
    );
  }

  if (phase === "complete" && completion) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 py-4">
        <div className="flex items-start gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center border border-[var(--sf-accent)] bg-[var(--sf-accent-soft)] text-[var(--sf-accent-ink)]">
            <Icon name="award" size={24} />
          </span>
          <div className="min-w-0">
            <p className="sf-kicker mb-1">Lesson complete</p>
            <h2 className="sf-page-title">{lesson?.title ?? "Lesson logged"}</h2>
            <p className="sf-muted mt-1">{completion.skill}</p>
          </div>
        </div>

        <div className="sf-stat-strip grid-cols-2 sm:grid-cols-4">
          <Stat label="XP earned" value={`+${completion.xp_gained}`} note="written to the ledger" large />
          <Stat
            label="Accuracy"
            value={`${completion.total > 0 ? Math.round((completion.correct_count / completion.total) * 100) : 0}%`}
            note={`${completion.correct_count} of ${completion.total} correct`}
          />
          <Stat label="Best streak" value={String(completion.max_streak)} note="in a row" />
          <Stat
            label="Hearts"
            value={`${completion.hearts_remaining}/${state.gamification.hearts_max ?? 5}`}
            note="remaining"
          />
        </div>

        <Card className="p-5">
          <div className="grid items-center gap-6 md:grid-cols-[auto_1fr]">
            <RingGauge
              parts={[
                {
                  label: "Correct",
                  value: completion.correct_count,
                  color: "var(--sf-success)",
                },
                {
                  label: "Missed",
                  value: Math.max(completion.total - completion.correct_count, 0),
                  color: "var(--sf-accent)",
                },
              ]}
              centerValue={`${completion.correct_count}/${completion.total}`}
              centerLabel="correct"
              size={148}
              thickness={12}
            />
            <div>
              <div className="flex flex-wrap items-center gap-5">
                <XPCounter value={state.gamification.xp} />
                <StreakFlame streak={completion.streak} />
                <HeartsBar hearts={completion.hearts_remaining} max={state.gamification.hearts_max ?? 5} />
                {completion.level_up && <Pill>Level {completion.level}</Pill>}
              </div>
              <p className="mt-3 max-w-prose text-[0.8rem] leading-relaxed text-[var(--sf-muted)]">
                {completion.total > 0 && completion.correct_count === completion.total
                  ? "A clean sweep. The next lesson will build on this skill."
                  : "Each missed question is queued for revision — the roadmap will resurface it."}
              </p>
              {completion.new_badges.length > 0 && (
                <div className="mt-4 border-t border-[var(--sf-border-soft)] pt-3">
                  <p className="sf-eyebrow mb-2">New badges</p>
                  <div className="flex flex-wrap gap-1.5">
                    {completion.new_badges.map((badge) => (
                      <span key={badge} className="sf-pill">
                        <Icon name="award" size={11} />
                        {badge}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </Card>

        <div className="flex flex-wrap gap-2">
          <button
            className="sf-btn sf-btn-primary"
            onClick={() => {
              setCompletion(null);
              void loadNext();
            }}
          >
            Practise another lesson
            <Icon name="arrowRight" size={13} />
          </button>
          <button className="sf-btn" onClick={() => onNavigate("Dashboard")}>
            Back to dashboard
          </button>
        </div>
      </div>
    );
  }

  if (phase === "empty" || !lesson || !current) {
    return (
      <div className="space-y-6">
        <PageHeader
          kicker="Learning"
          title="Lessons, matched to the gap."
          description={recommendation?.reasoning ?? "Pick a skill to start a short, scored lesson."}
        />
        <Card className="p-5">
          <SectionHead kicker="No match" title="Nothing queued for this plan yet" />
          <p className="text-[0.84rem] leading-relaxed text-[var(--sf-muted)]">
            Choose one of the skills below to practise directly, or set a target role in Profile to
            let the planner recommend lessons automatically.
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {alternatives.map((skill) => (
              <button key={skill} className="sf-chip" onClick={() => void loadNext(skill)}>
                {skill}
              </button>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  const isLast = index + 1 >= total;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--sf-border)] pb-4">
        <div className="min-w-0">
          <p className="sf-kicker mb-1.5">Lesson · {lesson.skill}</p>
          <h2 className="sf-page-title">{lesson.title}</h2>
          {lesson.description && (
            <p className="mt-1.5 max-w-prose text-[0.84rem] leading-relaxed text-[var(--sf-muted)]">
              {lesson.description}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Pill>{difficultyLabel(lesson.difficulty)}</Pill>
            <span className="sf-mono text-[0.64rem] uppercase tracking-[0.1em] text-[var(--sf-muted)]">
              {lesson.estimated_minutes} min · +{lesson.xp_reward} XP
            </span>
            <span className="sf-mono text-[0.64rem] uppercase tracking-[0.1em] text-[var(--sf-muted)]">
              {recommendation?.reasoning ?? ""}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <HeartsBar hearts={hearts} />
          <button
            className="sf-btn sf-btn-sm"
            onClick={() => {
              setFeedback(null);
              setIndex(0);
              setAnswers({});
              setCompletion(null);
              void loadNext();
            }}
          >
            New lesson
          </button>
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
          <span className="sf-mono text-[0.64rem] uppercase tracking-[0.1em] text-[var(--sf-muted)]">
            Question {Math.min(index + 1, total)} of {total}
          </span>
          <span className="sf-mono text-[0.64rem] uppercase tracking-[0.1em] text-[var(--sf-faint)]">
            {answeredCount} answered ·{" "}
            {feedback ? (feedback.isCorrect ? "Correct" : "Review") : "Awaiting answer"}
          </span>
        </div>
        <SegmentRail
          states={questionStates}
          label={`Lesson questions: ${answeredCount} of ${total} answered`}
        />
      </div>

      {error && <Alert kind="error">{error}</Alert>}

      {lesson.content && (
        <Card className="p-4">
          <button
            className="flex w-full items-center justify-between gap-2 text-left"
            onClick={() => setShowNotes((prev) => !prev)}
            aria-expanded={showNotes}
          >
            <span className="sf-eyebrow">Lesson notes</span>
            <span className="flex items-center gap-1 sf-mono text-[0.6rem] uppercase tracking-[0.1em] text-[var(--sf-muted)]">
              {showNotes ? "Hide" : "Show"}
              <Icon name={showNotes ? "chevronDown" : "chevronRight"} size={11} />
            </span>
          </button>
          {showNotes && (
            <pre className="mt-3 whitespace-pre-wrap border-t border-[var(--sf-border-soft)] pt-3 font-sans text-[0.82rem] leading-relaxed text-[var(--sf-ink-2)]">
              {lesson.content}
            </pre>
          )}
        </Card>
      )}

      <Card className="p-5">
        {current.type !== "fill_blank" && (
          <p className="mb-4 text-[1rem] font-medium leading-snug text-[var(--sf-heading)]">
            {current.prompt}
          </p>
        )}
        {current.hint && phase === "playing" && !answered && (
          <p className="mb-4 text-[0.74rem] leading-relaxed text-[var(--sf-faint)]">
            <span className="sf-eyebrow mr-2">Hint</span>
            {current.hint}
          </p>
        )}
        <GameRenderer
          key={current.id}
          question={current}
          value={currentAnswer}
          onChange={setAnswer}
          disabled={phase !== "playing"}
          feedback={feedback}
        />
      </Card>

      {phase === "feedback" && feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`border px-4 py-3 ${
            feedback.isCorrect
              ? "border-[#cfe0d5] bg-[var(--sf-success-bg)]"
              : "border-[#eed1ca] bg-[var(--sf-danger-bg)]"
          }`}
        >
          <p
            className="flex items-center gap-1.5 text-[0.84rem] font-semibold"
            style={{ color: feedback.isCorrect ? "var(--sf-success)" : "var(--sf-danger)" }}
          >
            <Icon name={feedback.isCorrect ? "check" : "close"} size={14} />
            {feedback.isCorrect ? "Correct" : "Not quite"}
          </p>
          <p className="mt-1 text-[0.82rem] leading-relaxed text-[var(--sf-ink-2)]">
            {current.explanation ||
              (feedback.isCorrect ? "Nice work." : "Review the explanation and keep going.")}
          </p>
          {!feedback.isCorrect && (
            <p className="mt-2 text-[0.72rem] text-[var(--sf-muted)]">
              Answer:{" "}
              <span className="sf-mono text-[var(--sf-text)]">{formatAnswer(current)}</span>
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {phase === "playing" ? (
          <button className="sf-btn sf-btn-primary flex-1" disabled={!answered} onClick={handleCheck}>
            Check answer
            <Icon name="check" size={13} />
          </button>
        ) : (
          <button className="sf-btn sf-btn-primary flex-1" disabled={busy} onClick={handleContinue}>
            {busy ? "Scoring…" : isLast ? "See results" : "Continue"}
            <Icon name="arrowRight" size={13} />
          </button>
        )}
        <button className="sf-btn" onClick={() => onNavigate("Dashboard")}>
          Exit
        </button>
      </div>

      {heartsModal && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[rgba(22,22,19,0.55)] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hearts-title"
          onKeyDown={(event) => {
            if (event.key === "Escape") setHeartsModal(false);
          }}
        >
          <Card className="w-full max-w-sm p-6 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center border border-[var(--sf-danger)] bg-[var(--sf-danger-bg)] text-[var(--sf-danger)]">
              <Icon name="heart" size={22} />
            </span>
            <h3 id="hearts-title" className="sf-section-title mt-4">
              Out of hearts
            </h3>
            <p className="sf-muted mt-1.5 text-[0.82rem]">
              Take a breath, refill your hearts, and run the lesson again.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                className="sf-btn flex-1"
                onClick={() => setHeartsModal(false)}
                autoFocus
              >
                Keep looking
              </button>
              <button
                className="sf-btn sf-btn-primary flex-1"
                disabled={busy}
                onClick={() => void refillHearts()}
              >
                Refill &amp; retry
              </button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
