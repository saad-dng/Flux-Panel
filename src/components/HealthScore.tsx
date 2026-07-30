import { useState } from "react";
import type { MetricsUpdate } from "../types/metrics";
import { useHealthScore } from "../hooks/useHealthScore";

interface Props {
  metrics: MetricsUpdate;
  className?: string;
}

function scoreColor(score: number): string {
  if (score >= 90) return "var(--color-emerald)";
  if (score >= 70) return "var(--color-amber)";
  if (score >= 40) return "var(--color-orange, #f97316)";
  return "var(--color-rose)";
}

function subscoreBar(pct: number) {
  return (
    <div className="overflow-hidden rounded-full h-1.5" style={{ background: "var(--color-border)" }}>
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${pct}%`, background: scoreColor(pct) }}
      />
    </div>
  );
}

export function HealthScore({ metrics, className = "" }: Props) {
  const [expanded, setExpanded] = useState(false);
  const { score, label, subscores, details } = useHealthScore(metrics);

  return (
    <div
      className={`rounded-xl border backdrop-blur-sm ${className}`}
      style={{
        background: "var(--color-bg-card)",
        borderColor: "var(--color-border)",
      }}
    >
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-4 p-4 text-left transition-colors hover:opacity-80"
      >
        <div className="flex items-baseline gap-1 shrink-0">
          <span
            className="text-3xl font-bold tabular-nums"
            style={{ color: scoreColor(score) }}
          >
            {score}
          </span>
          <span className="text-xs" style={{ color: "var(--color-text-dim)" }}>
            /100
          </span>
        </div>

        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold" style={{ color: "var(--color-text)" }}>
            {label}
          </div>
          <div className="overflow-hidden rounded-full h-1.5 mt-1" style={{ background: "var(--color-border)" }}>
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${score}%`, background: scoreColor(score) }}
            />
          </div>
        </div>

        <span
          className="text-xs transition-transform"
          style={{ color: "var(--color-text-dim)", transform: expanded ? "rotate(180deg)" : "none" }}
        >
          ▼
        </span>
      </button>

      {expanded && (
        <div
          className="border-t px-4 pb-4 pt-3 space-y-3"
          style={{ borderColor: "var(--color-border)" }}
        >
          {([
            ["Temperature", subscores.temperature, "15%"],
            ["Storage", subscores.storage, "20%"],
            ["RAM", subscores.ram, "30%"],
            ["Background", subscores.background, "15%"],
            ["Disk Health", subscores.diskHealth, "20%"],
          ] as const).map(([name, val, weight]) => (
            <div key={name}>
              <div
                className="flex justify-between text-xs mb-1"
                style={{ color: "var(--color-text-muted)" }}
              >
                <span>{name}</span>
                <span>
                  <span style={{ color: scoreColor(val) }}>{val}</span>
                  <span className="ml-1" style={{ color: "var(--color-text-dim)" }}>
                    /100 · w{weight}
                  </span>
                </span>
              </div>
              {subscoreBar(val)}
            </div>
          ))}

          {details.length > 0 && (
            <div className="pt-1 space-y-1">
              {details.map((d, i) => (
                <div
                  key={i}
                  className="text-xs flex items-start gap-1.5"
                  style={{ color: "var(--color-rose)" }}
                >
                  <span className="mt-px shrink-0">⚠</span>
                  <span>{d}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
