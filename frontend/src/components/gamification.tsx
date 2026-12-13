import type { AppNotification, BadgeDefinition, League } from "../types";
import { Icon, type IconName } from "./icons";
import { ProgressRail } from "./charts";

const LEAGUE_META: Record<League, { label: string; color: string; border: string; bg: string }> = {
  bronze: { label: "Bronze", color: "#8a5a34", border: "#dcc6b4", bg: "#f4e9df" },
  silver: { label: "Silver", color: "#626d76", border: "#cfd6da", bg: "#eef1f2" },
  gold: { label: "Gold", color: "#8a651b", border: "#e4d3a8", bg: "#f7efd9" },
  platinum: { label: "Platinum", color: "#3d6d6a", border: "#c4ddda", bg: "#e8f2f0" },
  diamond: { label: "Diamond", color: "#3b5688", border: "#c9d5e8", bg: "#eaf0f8" },
};

const BADGE_ICON: Record<string, IconName> = {
  spark: "spark",
  bolt: "bolt",
  book: "book",
  flame: "flame",
  target: "target",
  trophy: "trophy",
  star: "star",
  medal: "award",
};

export function LeagueBadge({ league }: { league: League }) {
  const meta = LEAGUE_META[league] ?? LEAGUE_META.bronze;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-[2px] border px-1.5 py-0.5 font-mono text-[0.58rem] font-medium uppercase tracking-[0.1em]"
      style={{ color: meta.color, borderColor: meta.border, background: meta.bg }}
      title={`${meta.label} league`}
    >
      <Icon name="award" size={11} />
      {meta.label}
    </span>
  );
}

export function XPCounter({ value, label = "XP" }: { value: number; label?: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className="sf-num text-[1.45rem] font-semibold leading-none text-[var(--sf-heading)]">
        {Number(value).toLocaleString()}
      </span>
      <span className="sf-eyebrow">{label}</span>
    </span>
  );
}

export function LevelBar({
  level,
  current,
  required,
}: {
  level: number;
  current: number;
  required: number;
}) {
  const pct = required > 0 ? Math.min(100, (current / required) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--sf-heading)]">Level {level}</span>
        <span className="sf-mono text-[0.62rem] text-[var(--sf-muted)]">
          {current}/{required} XP
        </span>
      </div>
      <div className="mt-1.5">
        <ProgressRail value={pct} label={`Level ${level} progress`} size="md" ticks />
      </div>
    </div>
  );
}

export function HeartsBar({
  hearts,
  max = 5,
  compact = false,
}: {
  hearts: number;
  max?: number;
  compact?: boolean;
}) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      title={`${hearts} of ${max} hearts`}
      aria-label={`${hearts} of ${max} hearts`}
      style={{ color: hearts > 0 ? "var(--sf-accent)" : "var(--sf-faint)" }}
    >
      {Array.from({ length: max }).map((_, index) => (
        <Icon
          key={index}
          name="heart"
          size={compact ? 12 : 15}
          strokeWidth={1.5}
          style={{
            color: index < hearts ? "var(--sf-accent)" : "var(--sf-border)",
            fill: index < hearts ? "currentColor" : "none",
          }}
        />
      ))}
    </span>
  );
}

export function StreakFlame({ streak }: { streak: number }) {
  const hot = streak >= 3;
  return (
    <span className="inline-flex items-baseline gap-1.5" title={`${streak}-day streak`}>
      <Icon
        name="flame"
        size={14}
        strokeWidth={1.5}
        style={{ color: hot ? "var(--sf-accent)" : "var(--sf-faint)", alignSelf: "center" }}
      />
      <span className="sf-num text-[1.05rem] font-semibold leading-none text-[var(--sf-heading)]">{streak}</span>
      <span className="sf-eyebrow">day{streak === 1 ? "" : "s"}</span>
    </span>
  );
}

export function DailyGoal({ progress, target }: { progress: number; target: number }) {
  const pct = target > 0 ? Math.min(100, (progress / target) * 100) : 0;
  const done = pct >= 100;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="sf-eyebrow">Today</span>
        <span className="sf-mono text-[0.62rem] text-[var(--sf-muted)]">
          {Math.min(progress, target)}/{target}
        </span>
      </div>
      <div className="sf-bar-track mt-1.5" role="progressbar" aria-label="Daily goal" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div
          className="sf-bar-fill"
          style={{ width: `${pct}%`, background: done ? "var(--sf-success)" : "var(--sf-heading)" }}
        />
      </div>
      <p className="mt-1 text-[0.66rem] text-[var(--sf-muted)]">
        {done ? "Goal met" : `${Math.max(target - progress, 0)} XP to close the day`}
      </p>
    </div>
  );
}

export function BadgeCard({ badge }: { badge: BadgeDefinition }) {
  return (
    <div
      className={`flex items-start gap-2 rounded-[2px] border p-2 transition ${
        badge.earned
          ? "border-[var(--sf-border)] bg-[var(--sf-surface)]"
          : "border-[var(--sf-border-soft)] bg-transparent opacity-55"
      }`}
      title={badge.description}
    >
      <span
        className={`grid h-6 w-6 shrink-0 place-items-center rounded-[1px] border ${
          badge.earned
            ? "border-[#e4d3a8] bg-[#f7efd9] text-[#8a651b]"
            : "border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] text-[var(--sf-faint)]"
        }`}
      >
        <Icon name={badge.earned ? BADGE_ICON[badge.icon] ?? "award" : "lock"} size={12} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[0.7rem] font-medium leading-tight text-[var(--sf-heading)]">
          {badge.name}
        </span>
        <span className="sf-mono mt-0.5 block truncate text-[0.52rem] uppercase tracking-[0.1em] text-[var(--sf-faint)]">
          {badge.earned ? "Earned" : badge.category}
        </span>
      </span>
    </div>
  );
}

export function BadgeGrid({ badges }: { badges: BadgeDefinition[] }) {
  return (
    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-2">
      {badges.map((badge) => (
        <BadgeCard key={badge.id} badge={badge} />
      ))}
    </div>
  );
}

function notificationIcon(type: AppNotification["type"]): IconName {
  switch (type) {
    case "badge_earned":
      return "award";
    case "achievement":
      return "star";
    case "heart_regen":
      return "heart";
    case "goal_update":
      return "target";
    case "streak_warning":
      return "flame";
    case "xp_gain":
      return "bolt";
    case "reminder":
      return "clock";
    default:
      return "bell";
  }
}

function formatWhen(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function NotificationList({
  notifications,
  onRead,
  onReadAll,
  compact = false,
}: {
  notifications: AppNotification[];
  onRead?: (id: string) => void;
  onReadAll?: () => void;
  compact?: boolean;
}) {
  const unread = notifications.filter((item) => !item.read).length;
  const visible = compact ? notifications.slice(0, 4) : notifications;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="sf-eyebrow">
          {unread > 0 ? `${unread} unread` : "All read"}
        </p>
        {unread > 0 && onReadAll && (
          <button className="sf-btn sf-btn-ghost sf-btn-sm" onClick={onReadAll}>
            Mark all read
          </button>
        )}
      </div>
      {visible.length === 0 && <p className="sf-muted text-xs">You are all caught up.</p>}
      <div className="divide-y divide-[var(--sf-border-soft)] border-y border-[var(--sf-border-soft)]">
        {visible.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onRead?.(item.id)}
            className={`flex w-full items-start gap-2.5 px-1 py-2.5 text-left transition hover:bg-[var(--sf-surface-strong)] ${
              item.read ? "opacity-70" : ""
            }`}
            title={item.read ? "Read notification" : "Mark as read"}
          >
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-[1px] border border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] text-[var(--sf-muted)]">
              <Icon name={notificationIcon(item.type)} size={12} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-[0.74rem] font-medium text-[var(--sf-heading)]">{item.title}</span>
                <span className="sf-mono shrink-0 text-[0.55rem] text-[var(--sf-faint)]">
                  {formatWhen(item.created_at)}
                </span>
              </span>
              <span className="mt-0.5 block text-[0.7rem] leading-snug text-[var(--sf-muted)]">
                {item.message}
              </span>
            </span>
            {!item.read && (
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sf-accent)]" aria-label="Unread" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
