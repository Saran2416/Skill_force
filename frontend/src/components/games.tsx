import { useEffect, useMemo, useRef, useState } from "react";
import type { LessonQuestion } from "../types";

export interface GameFeedback {
  isCorrect: boolean;
  correctAnswer: unknown;
}

function normalize(value: unknown): string {
  let text = String(value ?? "").trim();
  if (text.length >= 2 && text[0] === text[text.length - 1] && (text[0] === '"' || text[0] === "'")) {
    text = text.slice(1, -1);
  }
  return text.split(/\s+/).join(" ").toLowerCase();
}

function expectedPairs(question: LessonQuestion): Record<string, string> {
  if (question.correct_answer && typeof question.correct_answer === "object" && !Array.isArray(question.correct_answer)) {
    return question.correct_answer as Record<string, string>;
  }
  return Object.fromEntries(question.pairs.map((pair) => [pair.left, pair.right]));
}

function expectedOrder(question: LessonQuestion): string[] {
  return Array.isArray(question.correct_answer) ? (question.correct_answer as string[]) : question.steps;
}

export function isAnswerCorrect(question: LessonQuestion, answer: unknown): boolean {
  if (question.type === "multiple_choice" || question.type === "fill_blank" || question.type === "speed_round") {
    return normalize(answer) === normalize(question.correct_answer);
  }
  if (question.type === "match_pairs") {
    if (!answer || typeof answer !== "object" || Array.isArray(answer)) return false;
    const given = answer as Record<string, string>;
    const expected = expectedPairs(question);
    const keys = Object.keys(expected);
    if (Object.keys(given).length !== keys.length) return false;
    const normalized = Object.fromEntries(
      Object.entries(given).map(([key, value]) => [normalize(key), normalize(value)]),
    );
    return keys.every((key) => normalized[normalize(key)] === normalize(expected[key]));
  }
  if (question.type === "order_steps") {
    if (!Array.isArray(answer)) return false;
    const expected = expectedOrder(question);
    if (answer.length !== expected.length) return false;
    return expected.every((item, index) => normalize(answer[index]) === normalize(item));
  }
  return false;
}

export function hasAnswer(answer: unknown): boolean {
  if (answer === null || answer === undefined) return false;
  if (typeof answer === "string") return answer.trim().length > 0;
  if (Array.isArray(answer)) return answer.length > 0;
  if (typeof answer === "object") {
    const values = Object.values(answer as Record<string, unknown>);
    return values.length > 0 && values.some((value) => String(value ?? "").trim().length > 0);
  }
  return true;
}

function optionState(
  option: string,
  value: string,
  question: LessonQuestion,
  feedback: GameFeedback | null,
): "idle" | "selected" | "correct" | "wrong" {
  const selected = normalize(value) === normalize(option);
  if (!feedback) return selected ? "selected" : "idle";
  const correct = normalize(question.correct_answer) === normalize(option);
  if (correct) return "correct";
  if (selected) return "wrong";
  return "idle";
}

const OPTION_STYLES: Record<string, string> = {
  idle: "border-[var(--sf-border-soft)] hover:border-[var(--sf-border)] hover:bg-[var(--sf-surface-strong)]",
  selected: "border-[var(--sf-accent)] bg-[var(--sf-accent-soft)]",
  correct: "border-[#cfe0d5] bg-[var(--sf-success-bg)]",
  wrong: "border-[#eed1ca] bg-[var(--sf-danger-bg)]",
};

interface GameProps {
  question: LessonQuestion;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  feedback?: GameFeedback | null;
}

export function MultipleChoiceGame({ question, value, onChange, disabled, feedback }: GameProps) {
  const selected = typeof value === "string" ? value : "";

  useEffect(() => {
    if (disabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const number = Number(event.key);
      if (number >= 1 && number <= Math.min(4, question.options.length)) {
        event.preventDefault();
        onChange(question.options[number - 1]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disabled, question.options, onChange]);

  return (
    <div className="space-y-2">
      {question.options.map((option, index) => {
        const state = optionState(option, selected, question, feedback ?? null);
        return (
          <button
            key={`${option}-${index}`}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option)}
            className={`flex w-full items-center gap-3 border px-3 py-2.5 text-left text-[0.84rem] transition disabled:cursor-not-allowed ${OPTION_STYLES[state]}`}
          >
            <span className="grid h-5 w-5 shrink-0 place-items-center border border-[var(--sf-border)] font-mono text-[0.58rem] text-[var(--sf-muted)]">
              {String.fromCharCode(65 + index)}
            </span>
            <span>{option}</span>
          </button>
        );
      })}
    </div>
  );
}

export function FillBlankGame({ question, value, onChange, disabled, feedback }: GameProps) {
  const text = typeof value === "string" ? value : "";
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!disabled) inputRef.current?.focus();
  }, [disabled, question.id]);

  const border = feedback
    ? feedback.isCorrect
      ? "border-[var(--sf-success)]"
      : "border-[var(--sf-danger)]"
    : "border-[var(--sf-border)]";

  return (
    <div className="space-y-3">
      <p className="text-base font-semibold leading-relaxed">{question.prompt}</p>
      <div className="flex flex-wrap items-center gap-2 border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] p-4 font-mono text-[0.84rem]">
        {question.before && <span className="whitespace-pre-wrap">{question.before}</span>}
        <input
          ref={inputRef}
          className={`min-w-[8rem] flex-1 border-b bg-transparent px-2 py-1 font-mono text-[var(--sf-accent-ink)] outline-none ${border}`}
          value={text}
          disabled={disabled}
          aria-label="Answer"
          placeholder="type here"
          onChange={(event) => onChange(event.target.value)}
        />
        {question.after && <span className="whitespace-pre-wrap">{question.after}</span>}
      </div>
    </div>
  );
}

export function MatchPairsGame({ question, value, onChange, disabled, feedback }: GameProps) {
  const answer = value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, string>)
    : {};
  const options = useMemo(() => question.pairs.map((pair) => pair.right), [question.pairs]);
  const expected = expectedPairs(question);

  const setPair = (left: string, right: string) => {
    onChange({ ...answer, [left]: right });
  };

  return (
    <div className="space-y-2">
      {question.pairs.map((pair) => {
        const chosen = answer[pair.left] ?? "";
        const correct = expected[pair.left];
        const state = feedback
          ? normalize(chosen) === normalize(correct)
            ? "correct"
            : "wrong"
          : chosen
            ? "selected"
            : "idle";
        return (
          <div
            key={pair.left}
            className={`flex flex-col gap-2 border p-2.5 sm:flex-row sm:items-center sm:justify-between ${OPTION_STYLES[state]}`}
          >
            <span className="text-sm font-semibold">{pair.left}</span>
            <select
              className="sf-select sm:max-w-[55%]"
              value={chosen}
              disabled={disabled}
              aria-label={`Match for ${pair.left}`}
              onChange={(event) => setPair(pair.left, event.target.value)}
            >
              <option value="">Choose a match</option>
              {options.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        );
      })}
    </div>
  );
}

export function OrderStepsGame({ question, onChange, disabled, feedback }: GameProps) {
  const [order, setOrder] = useState<string[]>(() => shuffle(question.steps));

  useEffect(() => {
    setOrder(shuffle(question.steps));
  }, [question.id, question.steps]);

  useEffect(() => {
    onChange(order);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order]);

  const move = (index: number, direction: -1 | 1) => {
    const next = [...order];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setOrder(next);
  };

  const expected = expectedOrder(question);

  return (
    <div className="space-y-2">
      {order.map((step, index) => {
        const state = feedback
          ? normalize(step) === normalize(expected[index])
            ? "correct"
            : "wrong"
          : "selected";
        return (
          <div
            key={`${step}-${index}`}
            className={`flex items-center gap-2 border px-2.5 py-2 ${OPTION_STYLES[state]}`}
          >
            <span className="grid h-5 w-5 shrink-0 place-items-center border border-[var(--sf-border-soft)] font-mono text-[0.58rem]">
              {index + 1}
            </span>
            <span className="flex-1 text-sm">{step}</span>
            <div className="flex shrink-0 gap-1">
              <button
                type="button"
                className="sf-btn sf-btn-sm px-2"
                disabled={disabled || index === 0}
                aria-label={`Move ${step} up`}
                onClick={() => move(index, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                className="sf-btn sf-btn-sm px-2"
                disabled={disabled || index === order.length - 1}
                aria-label={`Move ${step} down`}
                onClick={() => move(index, 1)}
              >
                ↓
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SpeedRoundGame(props: GameProps) {
  const { question, value, disabled, feedback, onChange } = props;
  const [seconds, setSeconds] = useState(15);
  const active = !disabled && !feedback && !hasAnswer(value);

  useEffect(() => {
    setSeconds(15);
  }, [question.id]);

  useEffect(() => {
    if (!active) return;
    if (seconds <= 0) return;
    const timer = window.setInterval(() => setSeconds((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [active, seconds]);

  // When the clock runs out with nothing selected, record a deliberate miss so
  // the lesson can move on instead of leaving "Check answer" disabled forever.
  useEffect(() => {
    if (active && seconds === 0) onChange("__timeout__");
  }, [active, seconds, onChange]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between font-mono text-[0.66rem]">
        <span className="sf-eyebrow">Speed round</span>
        <span style={{ color: seconds <= 5 ? "var(--sf-danger)" : "var(--sf-accent-ink)" }}>
          {seconds > 0 ? `${seconds}s` : "Time's up"}
        </span>
      </div>
      <MultipleChoiceGame {...props} disabled={props.disabled || seconds <= 0} />
    </div>
  );
}

export function GameRenderer(props: GameProps) {
  switch (props.question.type) {
    case "multiple_choice":
      return <MultipleChoiceGame {...props} />;
    case "fill_blank":
      return <FillBlankGame {...props} />;
    case "match_pairs":
      return <MatchPairsGame {...props} />;
    case "order_steps":
      return <OrderStepsGame {...props} />;
    case "speed_round":
      return <SpeedRoundGame {...props} />;
    default:
      return <p className="sf-muted">Unsupported question type: {props.question.type}</p>;
  }
}

function shuffle(items: string[]): string[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}
