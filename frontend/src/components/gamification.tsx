import type { AppNotification, BadgeDefinition, League } from "../types";

const LEAGUE_META: Record<League, { label: string; emoji: string; color: string; bg: string }> = {
  bronze: { label: "Bronze", emoji: "🥉", color: "#d39a6a", bg: "rgba(211,154,106,0.14)" },
  silver: { label: "Silver", emoji: "🥈", color: "#c3ccd4", bg: "rgba(195,204,212,0.14)" },
  gold: { label: "Gold", emoji: "🥇", color: "#e8c15a", bg: "rgba(232,193,90,0.14)" },
  platinum: { label: "Platinum", emoji: "💠", color: "#8fd6d1", bg: "rgba(143,214,209,0.14)" },
  diamond: { label: "Diamond", emoji: "💎", color: "#9db8ff", bg: "rgba(157,184,255,0.16)" },
};

const BADGE_EMOJI: Record<string, string> = {
  spark: "✨",
  bolt: "⚡",
  book: "📚",
  flame: "🔥",
  target: "🎯",
  trophy: "🏆",
  star: "⭐",
  medal: "🏅",
};

export function LeagueBadge({ league }: { league: League }) {
  const meta = LEAGUE_META[league] ?? LEAGUE_META.bronze;
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider"
      style={{ color: meta.color, borderColor: `${meta.color}66`, background: meta.bg }}
      title={`${meta.label} league`}
    >
      <span aria-hidden="true">{meta.emoji}</span>
      {meta.label}
    </span>
  );
}

export function XPCounter({ value, label = "XP" }: { value: number; label?: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="font-mono text-2xl font-semibold text-[var(--sf-accent)]">
        {Number(value).toLocaleString()}
      </span>
      <span className="sf-eyebrow">{label}</span>
    </div>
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
      <div className="flex items-center justify-between text-xs">
        <span className="font-mono font-semibold text-[var(--sf-heading)]">Level {level}</span>
        <span className="sf-mono text-[var(--sf-muted)]">
          {current}/{required} XP
        </span>
      </div>
      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--sf-border)]">
        <div
          className="h-full rounded-full bg-[var(--sf-accent)] transition-all duration-700"
          style={{ width: `${pct}%` }}
        />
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
      className={`inline-flex items-center gap-0.5 ${compact ? "text-sm" : "text-base"}`}
      title={`${hearts} of ${max} hearts`}
      aria-label={`${hearts} of ${max} hearts`}
    >
      {Array.from({ length: max }).map((_, index) => (
        <span
          key={index}
          style={{ color: index < hearts ? "var(--sf-danger)" : "var(--sf-border)" }}
          aria-hidden="true"
        >
          {index < hearts ? "♥" : "♡"}
        </span>
      ))}
    </span>
  );
}

export function StreakFlame({ streak }: { streak: number }) {
  const hot = streak >= 3;
  return (
    <span className="inline-flex items-center gap-1.5" title={`${streak}-day streak`}>
      <span className={hot ? "drop-shadow-[0_0_6px_rgba(222,122,114,0.65)]" : "opacity-60"} aria-hidden="true">
        🔥
      </span>
      <span className="font-mono text-sm font-semibold" style={{ color: hot ? "var(--sf-danger)" : "var(--sf-muted)" }}>
        {streak}
      </span>
      <span className="sf-eyebrow">day{streak === 1 ? "" : "s"}</span>
    </span>
  );
}

export function DailyGoal({ progress, target }: { progress: number; target: number }) {
  const pct = target > 0 ? Math.min(100, (progress / target) * 100) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="sf-eyebrow">Daily goal</span>
        <span className="sf-mono text-[var(--sf-muted)]">
          {Math.min(progress, target)}/{target}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--sf-border)]">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, background: pct >= 100 ? "var(--sf-success)" : "var(--sf-accent)" }}
        />
      </div>
    </div>
  );
}

export function BadgeCard({ badge }: { badge: BadgeDefinition }) {
  return (
    <div
      className={`rounded-xl border p-3 text-center transition ${
        badge.earned
          ? "border-[var(--sf-accent)]/50 bg-[var(--sf-pill-bg)]"
          : "border-[var(--sf-border-soft)] bg-[var(--sf-surface-strong)] opacity-55"
      }`}
      title={badge.description}
    >
      <div className="text-2xl" aria-hidden="true">
        {BADGE_EMOJI[badge.icon] ?? "🏅"}
      </div>
      <p className="mt-1 text-xs font-semibold leading-tight">{badge.name}</p>
      <p className="sf-mono mt-0.5 text-[9px] uppercase tracking-wider text-[var(--sf-muted)]">
        {badge.earned ? "Earned" : badge.category}
      </p>
    </div>
  );
}

export function BadgeGrid({ badges }: { badges: BadgeDefinition[] }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
      {badges.map((badge) => (
        <BadgeCard key={badge.id} badge={badge} />
      ))}
    </div>
  );
}

function notificationIcon(type: AppNotification["type"]): string {
  switch (type) {
    case "badge_earned":
      return "🏅";
    case "achievement":
      return "⭐";
    case "heart_regen":
      return "♥";
    case "goal_update":
      return "🎯";
    case "streak_warning":
      return "🔥";
    case "xp_gain":
      return "⚡";
    default:
      return "🔔";
  }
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
  const visible = compact ? notifications.slice(0, 5) : notifications;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="sf-eyebrow">
          Notifications {unread > 0 ? <span className="text-[var(--sf-accent)]">({unread} new)</span> : null}
        </p>
        {unread > 0 && onReadAll && (
          <button className="sf-btn px-2 py-1 text-[10px]" onClick={onReadAll}>
            Mark all read
          </button>
        )}
      </div>
      {visible.length === 0 && <p className="sf-muted text-xs">You are all caught up.</p>}
      {visible.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onRead?.(item.id)}
          className={`w-full rounded-lg border px-3 py-2 text-left transition ${
            item.read
              ? "border-[var(--sf-border-soft)] bg-[var(--sf-surface)]"
              : "border-[var(--sf-accent)]/40 bg-[var(--sf-pill-bg)]"
          }`}
        >
          <div className="flex items-start gap-2">
            <span aria-hidden="true">{notificationIcon(item.type)}</span>
            <div className="min-w-0">
              <p className="text-xs font-semibold">{item.title}</p>
              <p className="sf-muted text-[11px] leading-snug">{item.message}</p>
            </div>
            {!item.read && (
              <span
                className="ml-auto mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sf-accent)]"
                aria-label="Unread"
              />
            )}
          </div>
        </button>
      ))}
    </div>
  );
}
