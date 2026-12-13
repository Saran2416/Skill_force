import { useMemo } from "react";

const COLORS = ["#6f9bea", "#5fbd8b", "#e8c15a", "#de7a72", "#9db8ff", "#8fd6d1"];

interface Piece {
  left: number;
  delay: number;
  duration: number;
  color: string;
  size: number;
  rotate: number;
}

export default function Confetti({ active, pieces = 60 }: { active: boolean; pieces?: number }) {
  const items = useMemo<Piece[]>(
    () =>
      Array.from({ length: pieces }, (_, index) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        duration: 2 + Math.random() * 1.6,
        color: COLORS[index % COLORS.length],
        size: 6 + Math.random() * 6,
        rotate: Math.random() * 360,
      })),
    // Regenerate every time confetti is re-activated.
    [active, pieces],
  );

  if (!active) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
      {items.map((piece, index) => (
        <span
          key={index}
          className="sf-confetti-piece"
          style={{
            left: `${piece.left}%`,
            width: `${piece.size}px`,
            height: `${piece.size * 1.6}px`,
            background: piece.color,
            animationDelay: `${piece.delay}s`,
            animationDuration: `${piece.duration}s`,
            transform: `rotate(${piece.rotate}deg)`,
          }}
        />
      ))}
    </div>
  );
}
