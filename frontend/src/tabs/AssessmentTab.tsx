import { useEffect, useMemo, useState } from "react";
import { api, apiErrorMessage } from "../api";
import type { AppState, Quiz, ScoreResponse, ScoreResult } from "../types";
import {
  Alert,
  Card,
  EmptyState,
  PageHeader,
  Pill,
  SectionHead,
  Stat,
} from "../components/ui";
import { Select } from "../components/inputs";
import { LevelScale, ProgressRail } from "../components/charts";
import { Icon } from "../components/icons";

interface Props {
  state: AppState;
  onDone: (resp: ScoreResponse) => void;
  clearFlash: () => void;
}

export default function AssessmentTab({ state, onDone, clearFlash }: Props) {
  const candidateSkills = useMemo(() => {
    const names: string[] = [];
    state.profile.skills.forEach((skill) => names.push(skill.name));
    state.requirements?.requirements.forEach((item) => names.push(item.skill));
    state.roadmap?.steps.forEach((step) => names.push(step.skill));
    const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
    return unique.length > 0 ? unique : ["Python", "SQL", "JavaScript", "HTML"];
  }, [state.profile.skills, state.requirements?.requirements, state.roadmap?.steps]);

  const [skill, setSkill] = useState(candidateSkills[0]);

  useEffect(() => {
    if (!candidateSkills.includes(skill)) setSkill(candidateSkills[0]);
  }, [candidateSkills, skill]);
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
    return state.profile.skills.find((item) => item.name.trim().toLowerCase() === target)?.level ?? 0;
  })();

  const quizMatchesSelection =
    quiz !== null &&
    quiz.questions.length > 0 &&
    quizSkill !== null &&
    quizSkill.trim().toLowerCase() === skill.trim().toLowerCase();

  const flash = (message: string | null) => {
    clearFlash();
    setError(message);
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
      const ordered = quiz.questions.map((question) => answers[question.id] ?? 0);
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
    } catch (e) {
      setError(apiErrorMessage(e, "Failed to submit quiz."));
    } finally {
      setBusy(null);
    }
  };

  const totalQuestions = quiz?.questions.length ?? 0;
  const answeredCount = quiz
    ? quiz.questions.filter((question) => answers[question.id] !== undefined).length
    : 0;
  const allAnswered = quiz !== null && totalQuestions > 0 && answeredCount === totalQuestions;
  const currentQuestion = quiz?.questions[Math.min(questionIndex, Math.max(totalQuestions - 1, 0))];

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Assessment"
        title="Evidence, not guesswork."
        description="Test a skill with five questions, or record a known score. Every result updates the ledger, the route, and the match."
        meta={<Pill>{candidateSkills.length} skills on file</Pill>}
      />

      <div className="sf-stat-strip grid-cols-2 lg:grid-cols-4">
        <Stat label="Selected skill" value={skill} note={`current level ${currentLevel}/5`} />
        <Stat
          label="Assessments taken"
          value={String(state.scores.length)}
          note={state.scores.length > 0 ? "attempts recorded" : "no evidence yet"}
        />
        <Stat
          label="Average score"
          value={
            state.scores.length > 0
              ? `${Math.round(
                  state.scores.reduce((sum, item) => sum + item.score_percent, 0) /
                    state.scores.length,
                )}%`
              : "—"
          }
          note="across all attempts"
        />
        <Stat
          label="Pass line"
          value="70%"
          note="below flags a revision step"
        />
      </div>

      {error && <Alert kind="error">{error}</Alert>}

      <Card className="p-4">
        <div className="grid items-end gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <label className="sf-label" htmlFor="assessment-skill">
              Skill to assess
            </label>
            <Select
              id="assessment-skill"
              value={skill}
              onChange={(value) => {
                setSkill(value);
                flash(null);
              }}
              options={candidateSkills}
              ariaLabel="Select skill to assess"
            />
          </div>
          <div>
            <p className="sf-eyebrow">Current level</p>
            <p className="sf-num mt-1 text-lg font-semibold leading-none text-[var(--sf-heading)]">
              {currentLevel}
              <span className="text-sm font-normal text-[var(--sf-faint)]">/5</span>
            </p>
          </div>
          <div>
            <p className="sf-eyebrow">Quiz status</p>
            <p className="mt-1.5">
              <span
                className={`sf-status ${
                  quiz ? (quizMatchesSelection ? "sf-status-gap" : "sf-status-neutral") : "sf-status-neutral"
                }`}
              >
                {quiz ? (quizMatchesSelection ? "Ready" : "Other skill") : "Idle"}
              </span>
            </p>
          </div>
        </div>
      </Card>

      {quiz && !quizMatchesSelection && quizSkill && (
        <Alert kind="info">
          An active quiz for <strong>{quizSkill}</strong> is ready. Switch back to that skill to
          continue, or start a new quiz for {skill}.
        </Alert>
      )}

      <div className="grid gap-5 xl:grid-cols-[1.65fr_1fr]">
        <Card className="min-w-0 p-5">
          <SectionHead
            kicker="01 / Quiz"
            title={quizMatchesSelection ? `Five questions on ${skill}` : `Test ${skill}`}
            action={
              quiz && quizMatchesSelection ? (
                <button className="sf-btn sf-btn-ghost sf-btn-sm" onClick={clearQuiz}>
                  Clear quiz
                </button>
              ) : undefined
            }
          />

          {!quizMatchesSelection || !currentQuestion ? (
            <div className="border-t border-[var(--sf-border-soft)] pt-4">
              <p className="max-w-prose text-[0.84rem] leading-relaxed text-[var(--sf-muted)]">
                Five questions, scored immediately. A result at or above 70% raises your recorded
                level for this skill; below it, the roadmap adds a revision checkpoint.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  className="sf-btn sf-btn-primary"
                  disabled={busy !== null}
                  onClick={() => void generateQuiz()}
                >
                  {busy === "quiz" ? "Generating questions..." : `Generate a ${skill} quiz`}
                  <Icon name="arrowRight" size={13} />
                </button>
                <span className="sf-mono text-[0.62rem] uppercase tracking-[0.1em] text-[var(--sf-faint)]">
                  about 3 minutes
                </span>
              </div>
            </div>
          ) : (
            <div>
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <span className="sf-mono text-[0.66rem] text-[var(--sf-muted)]">
                  Question {questionIndex + 1} / {totalQuestions}
                </span>
                <span className="sf-mono text-[0.66rem] text-[var(--sf-muted)]">
                  {answeredCount} of {totalQuestions} answered
                </span>
              </div>

              <div
                className="flex flex-wrap gap-1"
                role="group"
                aria-label={`Question navigator: ${answeredCount} of ${totalQuestions} answered`}
              >
                {quiz.questions.map((question, index) => {
                  const isCurrent = index === questionIndex;
                  const isAnswered = answers[question.id] !== undefined;
                  return (
                    <button
                      key={question.id}
                      onClick={() => setQuestionIndex(index)}
                      className={`grid h-7 w-7 place-items-center border font-mono text-[0.62rem] transition ${
                        isCurrent
                          ? "border-[var(--sf-heading)] bg-[var(--sf-heading)] text-[var(--sf-surface)]"
                          : isAnswered
                            ? "border-[var(--sf-border)] bg-[var(--sf-surface-strong)] text-[var(--sf-success)]"
                            : "border-[var(--sf-border-soft)] bg-transparent text-[var(--sf-muted)] hover:border-[var(--sf-border)]"
                      }`}
                      aria-label={`Go to question ${index + 1}`}
                      aria-current={isCurrent ? "step" : undefined}
                    >
                      {index + 1}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 border-t border-[var(--sf-border)] pt-4">
                <p className="sf-kicker mb-2">Question {questionIndex + 1}</p>
                <p className="text-[0.95rem] font-medium leading-snug text-[var(--sf-heading)]">
                  {currentQuestion.q}
                </p>
                <div className="mt-3 divide-y divide-[var(--sf-border-soft)] border-y border-[var(--sf-border-soft)]">
                  {currentQuestion.options.map((option, index) => {
                    const selected = answers[currentQuestion.id] === index;
                    return (
                      <label
                        key={`${option}-${index}`}
                        className={`flex cursor-pointer items-center gap-3 px-1 py-2.5 text-[0.84rem] transition ${
                          selected
                            ? "bg-[var(--sf-accent-soft)] text-[var(--sf-heading)]"
                            : "hover:bg-[var(--sf-surface-strong)]"
                        }`}
                      >
                        <span
                          className={`grid h-5 w-5 shrink-0 place-items-center border font-mono text-[0.58rem] ${
                            selected
                              ? "border-[var(--sf-accent)] text-[var(--sf-accent-ink)]"
                              : "border-[var(--sf-border)] text-[var(--sf-faint)]"
                          }`}
                        >
                          {String.fromCharCode(65 + index)}
                        </span>
                        <input
                          type="radio"
                          className="sr-only"
                          name={currentQuestion.id}
                          checked={selected}
                          onChange={() =>
                            setAnswers((prev) => ({ ...prev, [currentQuestion.id]: index }))
                          }
                        />
                        <span>{option}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  className="sf-btn"
                  disabled={questionIndex === 0 || busy !== null}
                  onClick={() => setQuestionIndex((index) => Math.max(index - 1, 0))}
                >
                  <Icon name="chevronLeft" size={13} />
                  Previous
                </button>
                {questionIndex < totalQuestions - 1 ? (
                  <button
                    className="sf-btn flex-1"
                    disabled={busy !== null}
                    onClick={() =>
                      setQuestionIndex((index) => Math.min(index + 1, totalQuestions - 1))
                    }
                  >
                    Next question
                    <Icon name="chevronRight" size={13} />
                  </button>
                ) : (
                  <button
                    className="sf-btn sf-btn-primary flex-1"
                    disabled={busy !== null || !allAnswered}
                    title={allAnswered ? undefined : "Answer every question first"}
                    onClick={() => void submitQuiz()}
                  >
                    {busy === "submit" ? "Scoring answers..." : "Submit answers"}
                  </button>
                )}
              </div>
            </div>
          )}
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <SectionHead kicker="02 / Simulator" title="Test a score" />
            <div className="flex items-end justify-between gap-3">
              <label className="sf-label mb-0" htmlFor="sim-score">
                Simulated score
              </label>
              <span className="flex items-center gap-2">
                <span
                  className={`sf-status ${
                    simScore >= 70 ? "sf-status-met" : "sf-status-missing"
                  }`}
                >
                  {simScore >= 70 ? "Pass" : "Below line"}
                </span>
                <span className="sf-num text-2xl font-semibold leading-none text-[var(--sf-heading)]">
                  {simScore}%
                </span>
              </span>
            </div>
            <div className="relative mt-5">
              <span
                className="sf-mono absolute -top-4 -translate-x-1/2 whitespace-nowrap text-[0.6rem] uppercase tracking-[0.1em] text-[var(--sf-heading)]"
                style={{ left: "70%" }}
              >
                Pass 70
              </span>
              <div className="sf-bar-track relative" style={{ height: 8 }} aria-hidden="true">
                <div
                  className="sf-bar-fill"
                  style={{
                    width: `${simScore}%`,
                    background: simScore >= 70 ? "var(--sf-data)" : "var(--sf-accent)",
                  }}
                />
                <span
                  className="absolute inset-y-0 w-px bg-[var(--sf-heading)]"
                  style={{ left: "70%" }}
                />
              </div>
            </div>
            <input
              id="sim-score"
              type="range"
              min={0}
              max={100}
              step={5}
              value={simScore}
              onChange={(event) => setSimScore(Number(event.target.value))}
              className="mt-3 w-full accent-[var(--sf-accent)]"
              aria-label="Simulated score percentage"
              aria-valuetext={`${simScore} percent, ${simScore >= 70 ? "at or above" : "below"} the 70 percent pass line`}
            />
            <div className="sf-mono mt-1 flex justify-between text-[0.56rem] uppercase tracking-[0.1em] text-[var(--sf-faint)]">
              <span>0</span>
              <span>100</span>
            </div>
            <button
              className="sf-btn sf-btn-primary mt-4 w-full"
              disabled={busy !== null}
              onClick={() => void submitSimulated()}
            >
              {busy === "sim" ? "Calculating..." : `Record ${simScore}% for ${skill}`}
            </button>
            <p className="mt-2 text-[0.7rem] leading-relaxed text-[var(--sf-muted)]">
              {simScore >= 70
                ? "This would read as proficient and raise the recorded level."
                : "This would read as a revision point and add a checkpoint to the roadmap."}{" "}
              Simulating writes the score to your history so you can preview the effect.
            </p>
          </Card>

          <Card className="p-5">
            <SectionHead kicker="Latest result" title="What it means" />
            {lastResult ? (
              <div>
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="sf-eyebrow">{lastResult.skill}</p>
                    <p className="sf-num mt-1 text-4xl font-semibold leading-none text-[var(--sf-heading)]">
                      {Math.round(lastResult.score_percent)}
                      <span className="text-lg font-normal text-[var(--sf-faint)]">%</span>
                    </p>
                  </div>
                  <span
                    className={`sf-status ${
                      lastResult.weak ? "sf-status-missing" : "sf-status-met"
                    }`}
                  >
                    {lastResult.weak ? "Revise" : "Proficient"}
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-4 border-t border-[var(--sf-border-soft)] pt-3">
                  <div>
                    <p className="sf-eyebrow">Assigned level</p>
                    <p className="sf-num mt-1 text-sm font-medium text-[var(--sf-heading)]">
                      {lastResult.new_level}/5
                    </p>
                    <LevelScale
                      current={lastResult.new_level}
                      required={lastResult.new_level}
                      mode="value"
                      label={`Assigned level ${lastResult.new_level} of 5`}
                      className="mt-1.5"
                    />
                  </div>
                  <div>
                    <p className="sf-eyebrow">Next action</p>
                    <p className="mt-1 text-[0.78rem] leading-snug text-[var(--sf-ink-2)]">
                      {lastResult.weak ? "Roadmap adds a revision step." : "Level raised in the ledger."}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-[0.82rem] leading-relaxed text-[var(--sf-muted)]">
                Take a quiz or record a simulated score to see how the ledger responds.
              </p>
            )}
          </Card>
        </div>
      </div>

      <Card className="min-w-0 p-5">
        <SectionHead
          kicker="History"
          title="Assessment record"
          meta={
            state.scores.length > 0 ? (
              <span className="sf-mono text-[10px] text-[var(--sf-muted)]">
                {state.scores.length} entries
              </span>
            ) : undefined
          }
        />
        {state.scores.length > 0 ? (
          <div className="sf-scroll overflow-x-auto">
            <table className="sf-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Skill</th>
                  <th scope="col">Score</th>
                  <th scope="col">Level</th>
                  <th scope="col">Verdict</th>
                </tr>
              </thead>
              <tbody>
                {[...state.scores].reverse().map((score, index) => (
                  <tr key={`${score.skill}-${score.score_percent}-${index}`}>
                    <td className="sf-mono text-[0.62rem] text-[var(--sf-faint)]">
                      {String(state.scores.length - index).padStart(2, "0")}
                    </td>
                    <td className="sf-cell-lead">{score.skill}</td>
                    <td className="sf-mono text-[0.74rem]">
                      <div className="flex items-center gap-2">
                        <div className="hidden w-20 shrink-0 sm:block">
                          <ProgressRail
                            value={score.score_percent}
                            tone={score.weak ? "accent" : "data"}
                            label={`${score.skill} score`}
                          />
                        </div>
                        <span className="tabular-nums">
                          {Math.round(Number(score.score_percent))}%
                        </span>
                      </div>
                    </td>
                    <td className="sf-mono text-[0.74rem]">{score.new_level}/5</td>
                    <td>
                      <span className={`sf-status ${score.weak ? "sf-status-missing" : "sf-status-met"}`}>
                        {score.weak ? "Needs revision" : "Proficient"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No assessment evidence yet">
            Take a quiz or record a score to put a real result against a skill.
          </EmptyState>
        )}
      </Card>
    </div>
  );
}
