import { useMemo, useState } from "react";
import { api, apiErrorMessage } from "../api";
import type { AppState, Quiz, ScoreResponse, ScoreResult } from "../types";
import { Alert, Card, Metric, Pill } from "../components/ui";
import { ProgressBar, Select } from "../components/inputs";

interface Props {
  state: AppState;
  explanation: string;
  onDone: (resp: ScoreResponse) => void;
  clearFlash: () => void;
}

export default function AssessmentTab({ state, explanation, onDone, clearFlash }: Props) {
  const candidateSkills = useMemo(() => {
    const names: string[] = [];
    state.profile.skills.forEach((s) => names.push(s.name));
    state.requirements?.requirements.forEach((r) => names.push(r.skill));
    state.roadmap?.steps.forEach((s) => names.push(s.skill));
    const unique = [...new Set(names.map((s) => s.trim()).filter(Boolean))];
    return unique.length > 0 ? unique : ["Python", "SQL", "JavaScript", "HTML"];
  }, [state.profile.skills, state.requirements?.requirements, state.roadmap?.steps]);

  const [skill, setSkill] = useState(candidateSkills[0]);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [quizSkill, setQuizSkill] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [simScore, setSimScore] = useState(75);
  const [lastResult, setLastResult] = useState<ScoreResult | null>(null);
  const [busy, setBusy] = useState<"quiz" | "sim" | "submit" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currentLevel = (() => {
    const target = skill.trim().toLowerCase();
    return state.profile.skills.find((s) => s.name.trim().toLowerCase() === target)?.level ?? 0;
  })();

  const quizMatchesSelection =
    quiz !== null &&
    quiz.questions.length > 0 &&
    quizSkill !== null &&
    quizSkill.trim().toLowerCase() === skill.trim().toLowerCase();

  const flash = (msg: string | null) => {
    clearFlash();
    setError(msg);
  };

  const generateQuiz = async () => {
    flash(null);
    setBusy("quiz");
    try {
      const resp = await api.post<{ quiz: Quiz }>("/assessment/quiz/generate", { skill });
      setQuiz(resp.quiz);
      setQuizSkill(skill);
      setAnswers({});
      setQuestionIndex(0);
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to generate quiz."));
    } finally {
      setBusy(null);
    }
  };

  const clearQuiz = () => {
    setQuiz(null);
    setQuizSkill(null);
    setAnswers({});
    setQuestionIndex(0);
    flash(null);
  };

  const submitSimulated = async () => {
    flash(null);
    setBusy("sim");
    try {
      const resp = await api.post<ScoreResponse>("/assessment/simulate", {
        skill,
        percent: simScore,
      });
      setLastResult(resp.result);
      onDone(resp);
      if (resp.error) setError(resp.error);
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to simulate score."));
    } finally {
      setBusy(null);
    }
  };

  const submitQuiz = async () => {
    if (!quiz) return;
    flash(null);
    setBusy("submit");
    try {
      const ordered = quiz.questions.map((q) => answers[q.id] ?? 0);
      const resp = await api.post<ScoreResponse>("/assessment/quiz/submit", {
        quiz,
        answers: ordered,
      });
      setLastResult(resp.result);
      onDone(resp);
      setQuiz(null);
      setQuizSkill(null);
      setAnswers({});
      setQuestionIndex(0);
      if (resp.error) setError(resp.error);
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to submit quiz."));
    } finally {
      setBusy(null);
    }
  };

  const showFeedback = lastResult !== null || Boolean(explanation);
  const totalQuestions = quiz?.questions.length ?? 0;
  const answeredCount = quiz
    ? quiz.questions.filter((q) => answers[q.id] !== undefined).length
    : 0;
  const currentQuestion = quiz?.questions[Math.min(questionIndex, Math.max(totalQuestions - 1, 0))];

  return (
    <div className="sf-animate space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sf-eyebrow">Workspace / Assessment</p>
          <h2 className="sf-page-title">Skill Verification</h2>
          <p className="sf-muted">Validate proficiency with a live quiz or a simulated score.</p>
        </div>
        <Pill>
          <span className="sf-status-dot text-[var(--sf-accent)]" />
          {candidateSkills.length} skills available
        </Pill>
      </header>

      {error && <Alert kind="error">{error}</Alert>}

      {/* target selection */}
      <Card className="p-4">
        <div className="grid items-end gap-4 md:grid-cols-[2fr_1fr_1fr]">
          <div>
            <label className="sf-label">Select Skill to Assess</label>
            <Select
              value={skill}
              onChange={(v) => {
                setSkill(v);
                flash(null);
              }}
              options={candidateSkills}
              ariaLabel="Select Skill to Assess"
            />
          </div>
          <Metric label="Current Level" value={`${currentLevel}/5`} />
          <Metric label="Quiz Status" value={quiz ? (quizMatchesSelection ? "Ready" : "Switch skill") : "Idle"} />
        </div>
      </Card>

      {quiz && !quizMatchesSelection && quizSkill && (
        <Alert kind="info">
          An active quiz for <strong>{quizSkill}</strong> is available. Select that skill to
          continue, or clear the active quiz.
        </Alert>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        {/* live quiz */}
        <Card className="relative min-w-0 overflow-hidden p-4">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "radial-gradient(circle at 15% 0%, rgba(111,155,234,0.11), transparent 48%)",
            }}
          />
          <div className="relative">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="sf-eyebrow">01 / Verification</p>
                <h3 className="sf-section-title">Live Quiz</h3>
              </div>
              {quiz && quizMatchesSelection && (
                <button className="sf-btn text-xs" onClick={clearQuiz}>
                  Clear Quiz
                </button>
              )}
            </div>

            {!quizMatchesSelection || !currentQuestion ? (
              <div className="rounded-lg border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] p-5">
                <p className="text-lg font-semibold">Test your knowledge of {skill}</p>
                <p className="sf-muted mt-1 text-sm">
                  Generate a five-question multiple-choice assessment. Results update your level
                  and roadmap automatically.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="sf-pill">5 questions</span>
                  <span className="sf-pill">Multiple choice</span>
                  <span className="sf-pill">Auto-scored</span>
                </div>
                <button
                  className="sf-btn sf-btn-primary mt-5 w-full font-mono text-xs uppercase tracking-wider"
                  disabled={busy !== null}
                  onClick={() => void generateQuiz()}
                >
                  {busy === "quiz" ? "Generating quiz…" : "Generate Quiz"}
                </button>
              </div>
            ) : (
              <div>
                <div className="mb-4">
                  <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[var(--sf-muted)]">
                    <span>
                      Question {questionIndex + 1} / {totalQuestions}
                    </span>
                    <span>{answeredCount} answered</span>
                  </div>
                  <ProgressBar value={(answeredCount / Math.max(totalQuestions, 1)) * 100} />
                  <div className="mt-3 flex flex-wrap gap-1">
                    {quiz.questions.map((q, i) => (
                      <button
                        key={q.id}
                        onClick={() => setQuestionIndex(i)}
                        className={`grid h-6 w-6 place-items-center rounded border font-mono text-[10px] transition ${
                          i === questionIndex
                            ? "border-[var(--sf-accent)] bg-[var(--sf-pill-bg)] text-[var(--sf-accent)]"
                            : answers[q.id] !== undefined
                              ? "border-[var(--sf-success)] text-[var(--sf-success)]"
                              : "border-[var(--sf-border-soft)] text-[var(--sf-muted)]"
                        }`}
                        aria-label={`Go to question ${i + 1}`}
                      >
                        {i + 1}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] p-4">
                  <p className="sf-eyebrow mb-2">Question {questionIndex + 1}</p>
                  <p className="text-sm font-semibold">{currentQuestion.q}</p>
                  <div className="mt-3 space-y-2">
                    {currentQuestion.options.map((opt, i) => {
                      const selected = answers[currentQuestion.id] === i;
                      return (
                        <label
                          key={i}
                          className={`flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm transition ${
                            selected
                              ? "border-[var(--sf-accent)] bg-[var(--sf-pill-bg)]"
                              : "border-[var(--sf-border-soft)] hover:border-[var(--sf-border)]"
                          }`}
                        >
                          <input
                            type="radio"
                            name={currentQuestion.id}
                            checked={selected}
                            onChange={() =>
                              setAnswers((prev) => ({ ...prev, [currentQuestion.id]: i }))
                            }
                            style={{ accentColor: "var(--sf-accent)" }}
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    className="sf-btn"
                    disabled={questionIndex === 0 || busy !== null}
                    onClick={() => setQuestionIndex((i) => Math.max(i - 1, 0))}
                  >
                    Previous
                  </button>
                  {questionIndex < totalQuestions - 1 ? (
                    <button
                      className="sf-btn flex-1"
                      disabled={busy !== null}
                      onClick={() => setQuestionIndex((i) => Math.min(i + 1, totalQuestions - 1))}
                    >
                      Next Question
                    </button>
                  ) : (
                    <button
                      className="sf-btn sf-btn-primary flex-1 font-mono text-xs uppercase tracking-wider"
                      disabled={busy !== null}
                      onClick={() => void submitQuiz()}
                    >
                      {busy === "submit" ? "Scoring answers…" : "Submit Quiz Answers"}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </Card>

        {/* simulation and feedback */}
        <div className="space-y-4">
          <Card className="p-4">
            <p className="sf-eyebrow">02 / Simulation</p>
            <h3 className="sf-section-title mb-2">Score Simulator</h3>
            <p className="sf-muted text-xs">Test how a result changes your plan.</p>
            <div className="mt-4 flex items-end justify-between">
              <span className="sf-eyebrow">Simulated Score</span>
              <span className="sf-mono text-2xl font-semibold text-[var(--sf-accent)]">
                {simScore}%
              </span>
            </div>
            <input
              id="sim-score"
              type="range"
              min={0}
              max={100}
              step={5}
              value={simScore}
              onChange={(e) => setSimScore(Number(e.target.value))}
              className="mt-3 w-full accent-[var(--sf-accent)]"
            />
            <button
              className="sf-btn sf-btn-primary mt-4 w-full font-mono text-xs uppercase tracking-wider"
              disabled={busy !== null}
              onClick={() => void submitSimulated()}
            >
              {busy === "sim" ? "Calculating…" : "Submit Score"}
            </button>
          </Card>

          {showFeedback && (
            <Card className="p-4">
              <p className="sf-eyebrow">Latest result</p>
              <h3 className="sf-section-title mb-3">Feedback</h3>
              {lastResult && (
                <div className="space-y-3">
                  <Metric label="Score" value={`${Number(lastResult.score_percent).toLocaleString()}%`} />
                  <Metric label="Assigned Level" value={`${lastResult.new_level}/5`} />
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-[var(--sf-muted)]">Status</span>
                    <span
                      className="font-mono text-xs font-semibold uppercase"
                      style={{ color: lastResult.weak ? "var(--sf-danger)" : "var(--sf-success)" }}
                    >
                      {lastResult.weak ? "Needs Revision" : "Proficient"}
                    </span>
                  </div>
                </div>
              )}
              {explanation && (
                <div className="mt-3">
                  <Alert kind="info">
                    <strong>Mentor Insights &amp; System Changes:</strong>
                    <p className="mt-1.5 whitespace-pre-wrap">{explanation}</p>
                  </Alert>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>

      {/* history */}
      {state.scores.length > 0 && (
        <Card className="p-4">
          <p className="sf-eyebrow">Activity</p>
          <h3 className="sf-section-title mb-3">Assessment History</h3>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--sf-border)] text-left">
                  <th className="py-2 pr-3 sf-eyebrow">Skill</th>
                  <th className="px-3 py-2 sf-eyebrow">Score %</th>
                  <th className="px-3 py-2 sf-eyebrow">Level</th>
                  <th className="pl-3 py-2 sf-eyebrow">Weak Area</th>
                </tr>
              </thead>
              <tbody>
                {[...state.scores].reverse().map((score, i) => (
                  <tr key={i} className="border-b border-[var(--sf-border-soft)]">
                    <td className="py-2 pr-3 font-medium">{score.skill}</td>
                    <td className="sf-mono px-3 py-2">
                      {Number(score.score_percent).toLocaleString()}%
                    </td>
                    <td className="sf-mono px-3 py-2">{score.new_level}/5</td>
                    <td className="pl-3 py-2">
                      <span
                        className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase"
                        style={{ color: score.weak ? "var(--sf-danger)" : "var(--sf-success)" }}
                      >
                        <span className="sf-status-dot" />
                        {score.weak ? "Yes" : "No"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
