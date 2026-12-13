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
import { Alert, Card, Metric, Pill } from "../components/ui";
import { ProgressBar } from "../components/inputs";
import { HeartsBar, StreakFlame, XPCounter } from "../components/gamification";
import Confetti from "../components/Confetti";
import { GameRenderer, hasAnswer, isAnswerCorrect } from "../components/games";
import type { GameFeedback } from "../components/games";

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

export default function LearnTab({
  state,
  onDone,
  onNavigate,
  initialSkill,
}: Props) {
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
  const progress = total > 0 ? (index / total) * 100 : 0;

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
      <div className="sf-animate flex min-h-[50vh] items-center justify-center">
        <Card className="p-6 text-center">
          <p className="sf-eyebrow">Learning</p>
          <p className="mt-2 text-sm font-semibold">Loading your next lesson...</p>
        </Card>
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
      <div className="sf-animate relative mx-auto max-w-xl space-y-5 py-6 text-center">
        <Confetti active />
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full border-2 border-[var(--sf-accent)] bg-[var(--sf-pill-bg)] text-4xl">
          🏆
        </div>
        <div>
          <p className="sf-eyebrow">Lesson complete</p>
          <h2 className="sf-page-title mt-1">{lesson?.title ?? "Great work!"}</h2>
          <p className="sf-muted">{completion.skill}</p>
        </div>

        <Card className="space-y-4 p-5">
          <XPCounter value={completion.xp_gained} label="XP earned" />
          <div className="grid grid-cols-3 gap-3">
            <Metric label="Correct" value={`${completion.correct_count}/${completion.total}`} />
            <Metric label="Best streak" value={`${completion.max_streak}`} />
            <Metric label="Hearts" value={`${completion.hearts_remaining}/5`} />
          </div>
          <div className="flex items-center justify-center gap-4">
            <StreakFlame streak={completion.streak} />
            {completion.level_up && <Pill>Level {completion.level}!</Pill>}
          </div>
          {completion.new_badges.length > 0 && (
            <div className="border-t border-[var(--sf-border-soft)] pt-3">
              <p className="sf-eyebrow mb-2">New badges</p>
              <div className="flex flex-wrap justify-center gap-2">
                {completion.new_badges.map((badge) => (
                  <Pill key={badge}>🏅 {badge}</Pill>
                ))}
              </div>
            </div>
          )}
        </Card>

        <div className="flex flex-wrap justify-center gap-2">
          <button
            className="sf-btn sf-btn-primary"
            onClick={() => {
              setCompletion(null);
              void loadNext();
            }}
          >
            Practise another lesson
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
      <div className="sf-animate space-y-4">
        <header>
          <p className="sf-eyebrow">Learning</p>
          <h2 className="sf-page-title">Lessons</h2>
          <p className="sf-muted">{recommendation?.reasoning ?? "Pick a skill to start learning."}</p>
        </header>
        <Card className="p-5">
          <p className="text-sm font-semibold">No lesson matched your plan yet.</p>
          <p className="sf-muted mt-1 text-xs">Choose a skill below to practise.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {alternatives.map((skill) => (
              <button key={skill} className="sf-btn" onClick={() => void loadNext(skill)}>
                {skill}
              </button>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="sf-animate space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="sf-eyebrow">Learning</p>
          <h2 className="sf-page-title">{lesson.title}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Pill>{lesson.skill}</Pill>
            <span className="sf-mono text-[11px] text-[var(--sf-muted)]">
              {lesson.estimated_minutes} min · {lesson.difficulty === 1 ? "Beginner" : lesson.difficulty === 2 ? "Intermediate" : "Advanced"}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <HeartsBar hearts={hearts} />
          <button
            className="sf-btn px-3 py-1.5 text-xs"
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
      </header>

      <div className="flex items-center gap-3">
        <div className="flex-1">
          <div className="mb-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--sf-muted)]">
            <span>
              Question {Math.min(index + 1, total)} of {total}
            </span>
            <span>+{lesson.xp_reward} XP</span>
          </div>
          <ProgressBar
            value={progress}
            label={`Lesson progress: question ${Math.min(index + 1, total)} of ${total}`}
          />
        </div>
      </div>

      {error && <Alert kind="error">{error}</Alert>}

      {lesson.content && (
        <Card className="p-4">
          <button
            className="flex w-full items-center justify-between text-left"
            onClick={() => setShowNotes((prev) => !prev)}
            aria-expanded={showNotes}
          >
            <span className="sf-subsection-title">Lesson notes</span>
            <span className="sf-mono text-[10px] text-[var(--sf-muted)]">{showNotes ? "Hide" : "Show"}</span>
          </button>
          {showNotes && (
            <pre className="mt-3 whitespace-pre-wrap border-t border-[var(--sf-border-soft)] pt-3 font-mono text-[12px] leading-relaxed text-[var(--sf-muted)]">
              {lesson.content}
            </pre>
          )}
        </Card>
      )}

      <Card className="p-5">
        {current.type !== "fill_blank" && (
          <p className="mb-4 text-base font-semibold leading-snug">{current.prompt}</p>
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
        <Card className="p-4">
          <div
            className="rounded-lg border px-4 py-3"
            style={{
              borderColor: feedback.isCorrect ? "var(--sf-success)" : "var(--sf-danger)",
              background: feedback.isCorrect ? "var(--sf-success-bg)" : "var(--sf-danger-bg)",
            }}
          >
            <p
              className="text-sm font-semibold"
              style={{ color: feedback.isCorrect ? "var(--sf-success)" : "var(--sf-danger)" }}
            >
              {feedback.isCorrect ? "Correct!" : "Not quite right"}
            </p>
            <p className="mt-1 text-sm">{current.explanation || (feedback.isCorrect ? "Nice work." : "Review the explanation and keep going.")}</p>
            {!feedback.isCorrect && (
              <p className="sf-muted mt-2 text-xs">
                Answer: <span className="font-mono text-[var(--sf-text)]">{formatAnswer(current)}</span>
              </p>
            )}
          </div>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {phase === "playing" ? (
          <button
            className="sf-btn sf-btn-primary flex-1"
            disabled={!answered}
            onClick={handleCheck}
          >
            Check answer
          </button>
        ) : (
          <button
            className="sf-btn sf-btn-primary flex-1"
            disabled={busy}
            onClick={handleContinue}
          >
            {busy ? "Scoring..." : index + 1 >= total ? "See results" : "Continue"}
          </button>
        )}
        <button className="sf-btn" onClick={() => onNavigate("Dashboard")}>
          Exit
        </button>
      </div>

      {heartsModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
          <Card className="w-full max-w-sm space-y-4 p-6 text-center">
            <div className="text-4xl" aria-hidden="true">💔</div>
            <h3 className="sf-section-title">Out of hearts!</h3>
            <p className="sf-muted text-sm">
              Take a breath, refill your hearts, and try the lesson again.
            </p>
            <div className="flex gap-2">
              <button className="sf-btn flex-1" onClick={() => setHeartsModal(false)}>
                Keep looking
              </button>
              <button className="sf-btn sf-btn-primary flex-1" disabled={busy} onClick={() => void refillHearts()}>
                Refill & retry
              </button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
