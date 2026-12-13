import type { ReactNode, SVGProps } from "react";

export type IconName =
  | "dashboard"
  | "learn"
  | "catalogue"
  | "profile"
  | "requirements"
  | "gap"
  | "roadmap"
  | "assessment"
  | "mentor"
  | "mic"
  | "micOff"
  | "speaker"
  | "stop"
  | "flame"
  | "heart"
  | "bolt"
  | "target"
  | "trophy"
  | "check"
  | "close"
  | "lock"
  | "arrowUpRight"
  | "arrowRight"
  | "chevronLeft"
  | "chevronRight"
  | "chevronDown"
  | "menu"
  | "logout"
  | "search"
  | "spark"
  | "external"
  | "info"
  | "alert"
  | "clock"
  | "layers"
  | "flag"
  | "plus"
  | "minus"
  | "eye"
  | "eyeOff"
  | "activity"
  | "trendingUp"
  | "barChart"
  | "circleDot"
  | "award"
  | "star"
  | "book"
  | "shield"
  | "refresh"
  | "send"
  | "user"
  | "bell"
  | "dot";

const PATHS: Record<IconName, ReactNode> = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="4" rx="1" />
      <rect x="14" y="11" width="7" height="10" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
    </>
  ),
  learn: (
    <>
      <path d="M2.5 4.5h6.2A3.3 3.3 0 0 1 12 7.8v11.7a2.8 2.8 0 0 0-2.8-2.8H2.5Z" />
      <path d="M21.5 4.5h-6.2A3.3 3.3 0 0 0 12 7.8v11.7a2.8 2.8 0 0 1 2.8-2.8h6.7Z" />
    </>
  ),
  catalogue: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1Z" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.5 20.2a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  requirements: (
    <>
      <path d="M8 3.5h8" />
      <path d="M9 3.5v2.2h6V3.5" />
      <path d="M6.2 5.7h11.6A1.7 1.7 0 0 1 19.5 7.4v12.4a1.7 1.7 0 0 1-1.7 1.7H6.2a1.7 1.7 0 0 1-1.7-1.7V7.4a1.7 1.7 0 0 1 1.7-1.7Z" />
      <path d="m8 12 1.4 1.4L12 10.8" />
      <path d="m8 17 1.4 1.4L12 15.8" />
      <path d="M14 12.4h2.4M14 17.4h2.4" />
    </>
  ),
  gap: (
    <>
      <path d="M4 7h7" />
      <path d="M16 7h4" />
      <circle cx="13.5" cy="7" r="2.1" />
      <path d="M4 17h4" />
      <path d="M14 17h6" />
      <circle cx="10.5" cy="17" r="2.1" />
    </>
  ),
  roadmap: (
    <>
      <circle cx="6" cy="6" r="2.2" />
      <circle cx="18" cy="18" r="2.2" />
      <path d="M8.2 6H13a3 3 0 0 1 3 3v0a3 3 0 0 0 3 3h.8" />
      <path d="M15.8 18H11a3 3 0 0 1-3-3v0a3 3 0 0 0-3-3H4" />
    </>
  ),
  assessment: (
    <>
      <path d="M8 3.5h8" />
      <path d="M9 3.5v2.2h6V3.5" />
      <path d="M6.2 5.7h11.6A1.7 1.7 0 0 1 19.5 7.4v12.4a1.7 1.7 0 0 1-1.7 1.7H6.2a1.7 1.7 0 0 1-1.7-1.7V7.4a1.7 1.7 0 0 1 1.7-1.7Z" />
      <path d="m7.8 14 2.6 2.6 5.8-6.1" />
    </>
  ),
  mentor: (
    <>
      <path d="M4 5.5h16v11H9l-5 4Z" />
      <path d="M8 9.5h8M8 13h5" />
    </>
  ),
  flame: (
    <path d="M12 2.8c.8 3.4-1.2 4.5-2.4 6.1a4.7 4.7 0 0 0-1.1 3.1c0 2.6 1.6 4.8 3.5 4.8s3.5-2.2 3.5-4.8c0-1.3-.5-2.4-1.2-3.3.2 1.4-.6 2.2-1.3 2.2-.9 0-1.4-.8-1.2-2.2.4-2.4 1.7-4 2.7-5.6-1.5-.1-2.9.4-4.1 1.1" />
  ),
  heart: (
    <path d="M12 20.4s-7.4-4.5-7.4-10A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.4 2.8c0 5.5-7.4 10-7.4 10Z" />
  ),
  bolt: <path d="m13.4 2.8-8 11.1h5.3l-.1 7.3 8-11.1h-5.3Z" />,
  target: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <circle cx="12" cy="12" r="4.6" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 4h8v5.2a4 4 0 0 1-8 0Z" />
      <path d="M8 5.5H5.2a2.7 2.7 0 0 0 2.8 4.2M16 5.5h2.8a2.7 2.7 0 0 1-2.8 4.2" />
      <path d="M12 13.2V17M8.5 20h7M9.8 17h4.4" />
    </>
  ),
  check: <path d="m4.5 12.5 4.5 4.5 10.5-10.5" />,
  close: <path d="M5 5l14 14M19 5 5 19" />,
  lock: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="1.4" />
      <path d="M8 10V7.6a4 4 0 0 1 8 0V10" />
    </>
  ),
  arrowUpRight: <path d="M6 18 18 6M8 6h10v10" />,
  arrowRight: <path d="M4 12h16M14 6l6 6-6 6" />,
  chevronLeft: <path d="m14 6-6 6 6 6" />,
  chevronRight: <path d="m10 6 6 6-6 6" />,
  chevronDown: <path d="m5 9 7 7 7-7" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  logout: (
    <>
      <path d="M14 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19H14" />
      <path d="M16 8.5 19.5 12 16 15.5M10 12h9.5" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.3" />
      <path d="m16 16 4 4" />
    </>
  ),
  spark: (
    <>
      <path d="m12 2.8 1.9 6.3 6.3 1.9-6.3 1.9-1.9 6.3-1.9-6.3-6.3-1.9 6.3-1.9Z" />
    </>
  ),
  external: (
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M18 14v4.4a1.6 1.6 0 0 1-1.6 1.6H5.6A1.6 1.6 0 0 1 4 18.4V7.6A1.6 1.6 0 0 1 5.6 6H10" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.7" />
      <path d="M12 10.8v5.4M12 7.8h.01" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3.5 21 20H3Z" />
      <path d="M12 9v4.8M12 17h.01" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.7" />
      <path d="M12 7v5.4l3.4 2" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 9 5-9 5-9-5Z" />
      <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
    </>
  ),
  flag: (
    <>
      <path d="M6 21V4" />
      <path d="M6 4h10.5l-1.7 4 1.7 4H6" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  eye: (
    <>
      <path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.6" />
    </>
  ),
  eyeOff: (
    <>
      <path d="m3.5 3.5 17 17" />
      <path d="M10.4 6.1A9.9 9.9 0 0 1 12 5.8c6 0 9.5 6.2 9.5 6.2a16 16 0 0 1-3 3.6" />
      <path d="M6.4 6.4A16.3 16.3 0 0 0 2.5 12S6 18.2 12 18.2c1.5 0 2.8-.4 4-.9" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
  activity: <path d="M2.8 12h4l2.4-6.4 4.3 12.8 2.4-6.4h5.3" />,
  trendingUp: (
    <>
      <path d="m3.5 16.5 5.2-5.2 3.6 3.6 7.2-7.2" />
      <path d="M14.8 7.7h5.3v5.3" />
    </>
  ),
  barChart: (
    <>
      <path d="M4 20V4" />
      <path d="M4 20h16" />
      <path d="M8 17v-5M12.5 17V8M17 17v-8" />
    </>
  ),
  circleDot: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none" />
    </>
  ),
  award: (
    <>
      <circle cx="12" cy="9" r="5.4" />
      <path d="m8.7 13.4-1.2 7 4.5-2.4 4.5 2.4-1.2-7" />
    </>
  ),
  star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z" />,
  book: (
    <>
      <path d="M4 4.5h6a2 2 0 0 1 2 2v13a2.3 2.3 0 0 0-2.3-2.3H4Z" />
      <path d="M20 4.5h-6a2 2 0 0 0-2 2v13a2.3 2.3 0 0 1 2.3-2.3H20Z" />
    </>
  ),
  shield: (
    <>
      <path d="M12 2.8 20 6v5.3c0 5-3.4 8.3-8 9.9-4.6-1.6-8-4.9-8-9.9V6Z" />
      <path d="m8.8 11.8 2.2 2.2 4.2-4.5" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 0 0-14.9-3.8L3 10" />
      <path d="M3 4.5V10h5.5" />
      <path d="M4 13a8 8 0 0 0 14.9 3.8L21 14" />
      <path d="M21 19.5V14h-5.5" />
    </>
  ),
  send: <path d="M21 3 10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5Z" />,
  user: (
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.5 20.2a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  bell: (
    <>
      <path d="M18 9.5a6 6 0 0 0-12 0c0 6-2.3 7.1-2.3 7.1h16.6S18 15.5 18 9.5Z" />
      <path d="M10.2 20a2.2 2.2 0 0 0 3.6 0" />
    </>
  ),
  dot: <circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none" />,
  mic: (
    <>
      <path d="M12 3.2a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3Z" />
      <path d="M6.4 11.4a5.6 5.6 0 0 0 11.2 0M12 17v3.4M8.8 20.4h6.4" />
    </>
  ),
  micOff: (
    <>
      <path d="M9 8.6V6.2a3 3 0 0 1 5.6-1.4M15 10.7v.5a3 3 0 0 1-4.4 2.7" />
      <path d="M6.4 11.4a5.6 5.6 0 0 0 8.2 4.9M12 17v3.4M8.8 20.4h6.4" />
      <path d="m4.2 4.2 15.6 15.6" />
    </>
  ),
  speaker: (
    <>
      <path d="M4 9.6h3.4L12 6.1v11.8L7.4 14.4H4Z" />
      <path d="M15.6 9.2a4 4 0 0 1 0 5.6M18 6.8a7.4 7.4 0 0 1 0 10.4" />
    </>
  ),
  stop: <rect x="6.6" y="6.6" width="10.8" height="10.8" rx="1.4" />,
};

export function Icon({
  name,
  size = 16,
  strokeWidth = 1.6,
  className,
  ...rest
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
} & Omit<SVGProps<SVGSVGElement>, "name">) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}
