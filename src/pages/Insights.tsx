import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

interface Insight {
  timestamp: number;
  process_name: string;
  pid: number;
  severity: string;
  message: string;
  metric: string;
  current_value: number;
  baseline_value: number;
}

function fmtTime(ts: number): string {
  return new Date(ts * 1000).toLocaleString();
}

export default function InsightsPage() {
  const [insights, setInsights] = useState<Insight[]>([]);

  useEffect(() => {
    loadInsights();
    const interval = setInterval(loadInsights, 5000);
    return () => clearInterval(interval);
  }, []);

  const loadInsights = async () => {
    try {
      const i = await invoke<Insight[]>("get_insights");
      setInsights(i);
    } catch { /* ignore */ }
  };

  return (
    <div className="space-y-4">
      <h1 className="mb-2 text-lg font-semibold" style={{ color: "var(--color-text)" }}>Insights</h1>

      {insights.length === 0 ? (
        <div className="rounded-xl border p-6 text-center text-xs" style={{ background: "var(--color-bg-card)", borderColor: "var(--color-border)", color: "var(--color-text-dim)" }}>
          No insights generated yet. Insights appear when metric patterns deviate from their baselines.
        </div>
      ) : (
        <div className="space-y-2">
          {insights.map((ins, i) => (
            <div
              key={i}
              className="rounded-xl border p-4"
              style={{
                background: "var(--color-bg-card)",
                borderColor: "var(--color-border)",
                borderLeft: `3px solid ${ins.severity === "warning" ? "var(--color-amber)" : "var(--color-sky)"}`,
              }}
            >
              <div className="flex items-start gap-3">
                <span className="text-base mt-0.5">{ins.severity === "warning" ? "⚠️" : "💡"}</span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs" style={{ color: "var(--color-text)" }}>
                    {ins.message}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[10px]" style={{ color: "var(--color-text-dim)" }}>
                    <span>Process: {ins.process_name}{ins.pid > 0 ? ` (PID ${ins.pid})` : ""}</span>
                    <span>Metric: {ins.metric}</span>
                    <span>Current: {ins.current_value.toFixed(1)}</span>
                    <span>Baseline: {ins.baseline_value.toFixed(1)}</span>
                    <span>{fmtTime(ins.timestamp)}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border p-4" style={{ background: "var(--color-bg-card)", borderColor: "var(--color-border)" }}>
        <div className="text-xs font-semibold mb-2" style={{ color: "var(--color-text-dim)" }}>How Insights Work</div>
        <div className="text-[11px] leading-relaxed" style={{ color: "var(--color-text-muted)" }}>
          FluxPanel builds a per-process baseline of CPU, RAM, disk I/O, GPU temperature, and system-wide metrics over a rolling 5-minute window. When a metric exceeds its historical average by a significant margin, an insight is generated. All analysis is fully local and deterministic — no external API calls or cloud services.
        </div>
      </div>
    </div>
  );
}
