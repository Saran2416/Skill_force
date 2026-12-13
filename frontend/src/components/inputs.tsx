import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "./icons";

/** Styled native select. `value` of "" renders the placeholder option. */
export function Select({
  value,
  onChange,
  options,
  placeholder,
  ariaLabel,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
  ariaLabel?: string;
  /** Wire this up with a visible <label htmlFor> in the caller. */
  id?: string;
}) {
  return (
    <select
      id={id}
      className="sf-select"
      value={value}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
    </select>
  );
}

/**
 * Chip-style multiselect: selected values render as removable pills, and the
 * available options live in a searchable dropdown panel.
 */
export function MultiSelect({
  values,
  onChange,
  options,
  placeholder,
  ariaLabel,
  searchable = false,
}: {
  values: string[];
  onChange: (values: string[]) => void;
  options: string[];
  placeholder?: string;
  ariaLabel?: string;
  searchable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const label = ariaLabel ?? placeholder ?? "Select options";

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const lower = query.trim().toLowerCase();
  const visible = options.filter((option) => !lower || option.toLowerCase().includes(lower));

  const toggle = (option: string) => {
    onChange(
      values.includes(option)
        ? values.filter((value) => value !== option)
        : [...values, option],
    );
  };

  return (
    <div ref={rootRef} className="relative">
      <div className="sf-input flex min-h-[38px] items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap gap-1">
          {values.length === 0 && (
            <span className="text-[var(--sf-faint)]">{placeholder ?? "Select"}</span>
          )}
          {values.map((value) => (
            <span key={value} className="sf-tag items-center">
              {value}
              <button
                type="button"
                aria-label={`Remove ${value}`}
                className="ml-0.5 text-[var(--sf-faint)] transition hover:text-[var(--sf-danger)]"
                onClick={() => toggle(value)}
              >
                <Icon name="close" size={9} />
              </button>
            </span>
          ))}
        </div>
        <button
          type="button"
          className="flex shrink-0 items-center gap-1 font-mono text-[0.56rem] uppercase tracking-[0.1em] text-[var(--sf-accent-ink)]"
          aria-label={label}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Close" : "Choose"}
          <Icon name={open ? "chevronDown" : "chevronRight"} size={10} />
        </button>
      </div>

      {open && (
        <div
          id={listId}
          role="group"
          aria-label={label}
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto border border-[var(--sf-border)] border-t-2 border-t-[var(--sf-heading)] bg-[var(--sf-surface)] p-1.5"
        >
          {searchable && (
            <input
              className="sf-input mb-1.5"
              placeholder="Search"
              aria-label={`Search ${label}`}
              value={query}
              autoFocus
              onChange={(event) => setQuery(event.target.value)}
            />
          )}
          {visible.length === 0 && (
            <div className="px-2 py-1.5 text-[0.78rem] text-[var(--sf-muted)]">No matches</div>
          )}
          {visible.map((option) => (
            <label
              key={option}
              className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-[0.8rem] transition hover:bg-[var(--sf-surface-strong)]"
            >
              <input
                type="checkbox"
                checked={values.includes(option)}
                onChange={() => toggle(option)}
                style={{ accentColor: "var(--sf-accent)" }}
              />
              <span>{option}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/*
 * Progress bars live in components/charts.tsx as ProgressRail so every track
 * in the product shares one geometry, one palette and one a11y contract.
 */
