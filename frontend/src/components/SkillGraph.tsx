import { useMemo, useState } from "react";
import type { RequiredSkillRow } from "../types";

const STATUS_COLOR: Record<RequiredSkillRow["status"], string> = {
  met: "var(--sf-success)",
  gap: "var(--sf-accent)",
  missing: "var(--sf-danger)",
};

const WIDTH = 800;
const HEIGHT = 500;
const CENTER_X = WIDTH / 2;
const CENTER_Y = HEIGHT / 2;

type Node = {
  row: RequiredSkillRow;
  x: number;
  y: number;
  angle: number;
  radius: number;
};

/**
 * Radial dependency map. The target role sits at the centre; every required
 * skill is a node whose distance, size and colour encode the requirement.
 */
export default function SkillGraph({
  role,
  skills,
}: {
  role: string;
  skills: RequiredSkillRow[];
}) {
  const [selected, setSelected] = useState<string | null>(null);

  const nodes = useMemo<Node[]>(() => {
    const ordered = [...skills].sort(
      (a, b) => b.required - a.required || a.skill.localeCompare(b.skill),
    );
    const count = Math.max(ordered.length, 1);
    return ordered.map((row, index) => {
      const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
      const radius = 150 + (index % 3) * 20;
      return {
        row,
        x: CENTER_X + Math.cos(angle) * radius,
        y: CENTER_Y + Math.sin(angle) * radius,
        angle,
        radius,
      };
    });
  }, [skills]);

  const active =
    nodes.find((node) => node.row.skill === selected)?.row ?? nodes[0]?.row ?? null;

  if (nodes.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-[var(--sf-muted)]">
        No skill dependencies to map yet. Save a target role to generate the graph.
      </div>
    );
  }

  const ringPoints = nodes.map((node) => `${node.x},${node.y}`).join(" ");
  const roleLabel = role.length > 22 ? `${role.slice(0, 21)}…` : role;

  return (
    <div>
      <svg
        className="sf-graph"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Skill dependency graph for ${role}`}
      >
        {/* reference grid */}
        <line className="sf-graph-grid" x1={CENTER_X} y1="30" x2={CENTER_X} y2={HEIGHT - 30} />
        <line className="sf-graph-grid" x1="40" y1={CENTER_Y} x2={WIDTH - 40} y2={CENTER_Y} />
        {[90, 160, 230].map((r) => (
          <circle key={r} className="sf-graph-ring" cx={CENTER_X} cy={CENTER_Y} r={r} />
        ))}

        {/* dependency web between neighbouring skills */}
        <polygon points={ringPoints} fill="none" stroke="var(--sf-border-soft)" strokeWidth={0.8} opacity={0.7} />

        {/* role-to-skill links */}
        {nodes.map((node) => {
          const color = STATUS_COLOR[node.row.status];
          return (
            <line
              key={`edge-${node.row.skill}`}
              className={`sf-graph-edge ${node.row.status === "missing" ? "is-missing" : ""}`}
              x1={CENTER_X}
              y1={CENTER_Y}
              x2={node.x}
              y2={node.y}
              stroke={color}
              strokeWidth={1 + node.row.required * 0.25}
            />
          );
        })}

        {/* target role */}
        <circle cx={CENTER_X} cy={CENTER_Y} r={58} fill="var(--sf-surface-strong)" stroke="var(--sf-accent)" strokeWidth={1.5} />
        <circle cx={CENTER_X} cy={CENTER_Y} r={66} fill="none" stroke="var(--sf-accent)" strokeWidth={0.6} opacity={0.35} />
        <text x={CENTER_X} y={CENTER_Y - 10} textAnchor="middle" className="sf-graph-center">
          {roleLabel}
        </text>
        <text x={CENTER_X} y={CENTER_Y + 12} textAnchor="middle" className="sf-graph-sublabel">
          TARGET ROLE
        </text>

        {/* skill nodes */}
        {nodes.map((node) => {
          const color = STATUS_COLOR[node.row.status];
          const isActive = active?.skill === node.row.skill;
          const nodeRadius = 8 + node.row.required * 1.1;
          const cos = Math.cos(node.angle);
          const sin = Math.sin(node.angle);
          const labelX = CENTER_X + cos * (node.radius + nodeRadius + 14);
          const labelY = CENTER_Y + sin * (node.radius + nodeRadius + 10);
          const anchor = cos > 0.25 ? "start" : cos < -0.25 ? "end" : "middle";
          return (
            <g
              key={node.row.skill}
              className="sf-graph-node"
              role="button"
              tabIndex={0}
              aria-label={`${node.row.skill}, ${node.row.status}, current ${node.row.current} of required ${node.row.required}`}
              onClick={() => setSelected(node.row.skill)}
              onMouseEnter={() => setSelected(node.row.skill)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setSelected(node.row.skill);
                }
              }}
            >
              <circle
                className="sf-graph-node-ring"
                cx={node.x}
                cy={node.y}
                r={nodeRadius + 9}
                stroke={color}
                style={{ opacity: isActive ? 0.65 : undefined }}
              />
              <circle
                cx={node.x}
                cy={node.y}
                r={nodeRadius}
                fill="var(--sf-surface)"
                stroke={color}
                strokeWidth={2}
              />
              <circle
                className={node.row.status === "missing" ? "sf-graph-pulse" : ""}
                cx={node.x}
                cy={node.y}
                r={nodeRadius * 0.42}
                fill={color}
                opacity={0.5}
              />
              <text x={labelX} y={labelY} textAnchor={anchor} className="sf-graph-label">
                {node.row.skill}
              </text>
              <text x={labelX} y={labelY + 12} textAnchor={anchor} className="sf-graph-sublabel">
                {node.row.current}/{node.row.required}
              </text>
            </g>
          );
        })}
      </svg>

      {active && (
        <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[var(--sf-border-soft)] pt-3 sm:grid-cols-4">
          <div>
            <p className="sf-eyebrow">Selected node</p>
            <p className="font-semibold">{active.skill}</p>
          </div>
          <div>
            <p className="sf-eyebrow">Current / required</p>
            <p className="sf-mono text-sm">
              {active.current} / {active.required}
            </p>
          </div>
          <div>
            <p className="sf-eyebrow">Priority</p>
            <p className="sf-mono text-sm capitalize">{active.priority}</p>
          </div>
          <div>
            <p className="sf-eyebrow">Status</p>
            <p className="sf-mono text-sm uppercase" style={{ color: STATUS_COLOR[active.status] }}>
              {active.status}
            </p>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--sf-muted)]">
        <span className="sf-eyebrow mr-1">Signal</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="sf-status-dot text-[var(--sf-success)]" /> Met
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="sf-status-dot text-[var(--sf-accent)]" /> Gap
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="sf-status-dot text-[var(--sf-danger)]" /> Critical gap
        </span>
      </div>
    </div>
  );
}
