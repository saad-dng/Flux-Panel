import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { MetricCard } from "../components/MetricCard";
import { AnimatedNumber } from "../components/AnimatedNumber";

interface StoredBenchmark {
  id: number;
  timestamp: number;
  cpu_score: number;
  ram_score: number;
  disk_score: number;
  overall_score: number;
  duration_secs: number;
  aborted: boolean;
  abort_reason: string;
}

function fmtDate(ts: number): string {
  return new Date(ts * 1000).toLocaleString();
}

export default function BenchmarkPage() {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ overall_score: number; cpu_score: number; ram_score: number; disk_score: number; duration_secs: number; aborted: boolean; abort_reason: string } | null>(null);
  const [history, setHistory] = useState<StoredBenchmark[]>([]);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      const h = await invoke<StoredBenchmark[]>("get_benchmark_results");
      setHistory(h);
    } catch { /* ignore */ }
  };

  const runBenchmark = async () => {
    setRunning(true);
    setResult(null);
    try {
      const r = await invoke<any>("run_benchmark");
      setResult(r);
      await loadHistory();
    } catch { /* ignore */ }
    setRunning(false);
  };

  const prevBest = history.length > 0 ? Math.max(...history.map(h => h.overall_score)) : 0;

  return (
    <div className="space-y-4">
      <h1 className="mb-2 text-lg font-semibold" style={{ color: "var(--color-text)" }}>Benchmark</h1>

      <MetricCard title="System Benchmark">
        <div className="mb-3 text-xs" style={{ color: "var(--color-text-muted)" }}>
          Benchmarks CPU, RAM, and disk speed. Tests are time-bounded (~12s total). Automatically aborts if GPU temperature exceeds 85°C.
        </div>
        <button
          onClick={runBenchmark}
          disabled={running}
          className="rounded-lg px-5 py-2 text-sm font-medium transition-opacity disabled:opacity-50"
          style={{ background: "var(--color-accent)", color: "#fff" }}
        >
          {running ? "Running..." : "Start Benchmark"}
        </button>

        {running && (
          <div className="mt-3 flex items-center gap-2 text-xs" style={{ color: "var(--color-text-dim)" }}>
            <span className="inline-block h-3 w-3 animate-pulse rounded-full" style={{ background: "var(--color-accent)" }} />
            Running stress tests...
          </div>
        )}

        {result && (
          <div className="mt-4 space-y-3">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold" style={{ color: result.overall_score >= 80 ? "var(--color-emerald)" : result.overall_score >= 50 ? "var(--color-amber)" : "var(--color-rose)" }}>
                <AnimatedNumber value={result.overall_score} decimals={1} />
              </span>
              <span className="text-xs" style={{ color: "var(--color-text-dim)" }}>/100</span>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg p-3" style={{ background: "var(--color-bg)", border: "1px solid var(--color-border)" }}>
                <div style={{ color: "var(--color-text-dim)" }}>CPU Score</div>
                <div className="text-lg font-bold" style={{ color: "var(--color-sky)" }}>{result.cpu_score.toFixed(0)}</div>
              </div>
              <div className="rounded-lg p-3" style={{ background: "var(--color-bg)", border: "1px solid var(--color-border)" }}>
                <div style={{ color: "var(--color-text-dim)" }}>RAM Score</div>
                <div className="text-lg font-bold" style={{ color: "var(--color-emerald)" }}>{result.ram_score.toFixed(0)}</div>
              </div>
              <div className="rounded-lg p-3" style={{ background: "var(--color-bg)", border: "1px solid var(--color-border)" }}>
                <div style={{ color: "var(--color-text-dim)" }}>Disk Score</div>
                <div className="text-lg font-bold" style={{ color: "var(--color-amber)" }}>{result.disk_score.toFixed(0)}</div>
              </div>
            </div>
            <div className="flex gap-4 text-[11px]" style={{ color: "var(--color-text-dim)" }}>
              <span>Duration: {result.duration_secs.toFixed(1)}s</span>
              {result.aborted && <span style={{ color: "var(--color-rose)" }}>Aborted: {result.abort_reason}</span>}
            </div>
            {prevBest > 0 && (
              <div className="text-xs" style={{ color: result.overall_score > prevBest ? "var(--color-emerald)" : "var(--color-text-dim)" }}>
                {result.overall_score > prevBest ? "New personal best!" : `Previous best: ${prevBest.toFixed(1)}`}
              </div>
            )}
          </div>
        )}
      </MetricCard>

      {history.length > 0 && (
        <MetricCard title="History">
          <div className="space-y-1 max-h-64 overflow-y-auto">
            {history.map((h) => (
              <div key={h.id} className="flex items-center justify-between rounded-lg px-3 py-2 text-xs" style={{ background: "var(--color-bg)" }}>
                <div className="flex items-center gap-2">
                  <span className="font-medium" style={{ color: h.overall_score >= 80 ? "var(--color-emerald)" : h.overall_score >= 50 ? "var(--color-amber)" : "var(--color-rose)" }}>
                    {h.overall_score.toFixed(1)}
                  </span>
                  <span style={{ color: "var(--color-text-dim)" }}>{fmtDate(h.timestamp)}</span>
                </div>
                <div className="flex gap-3" style={{ color: "var(--color-text-dim)" }}>
                  <span>CPU {h.cpu_score.toFixed(0)}</span>
                  <span>RAM {h.ram_score.toFixed(0)}</span>
                  <span>Disk {h.disk_score.toFixed(0)}</span>
                  {h.aborted && <span style={{ color: "var(--color-rose)" }}>ABORTED</span>}
                </div>
              </div>
            ))}
          </div>
        </MetricCard>
      )}
    </div>
  );
}
