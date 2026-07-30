import { useEffect, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { MetricsUpdate } from "../types/metrics";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { MetricCard } from "../components/MetricCard";
import { useCpuHistoryStore, type CpuSnapshot } from "../store/cpuHistory";

function fmtBytes(v: number): string {
  if (v === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(v) / Math.log(1024)), units.length - 1);
  return (v / 1024 ** i).toFixed(i > 0 ? 1 : 0) + " " + units[i];
}

function defaultMetrics(): MetricsUpdate {
  return {
    cpu_total: 0,
    cpu_cores: [],
    cpu_frequencies: [],
    cpu_static: {
      brand: "",
      physical_cores: 0,
      logical_cores: 0,
      max_freq_mhz: null,
      cache_l2_kb: null,
      cache_l3_kb: null,
    },
    top_cpu_process: null,
    gpu: {
      present: false, name: "", vendor: "", driver_version: null,
      vram_total_mb: null, vram_used_mb: null, utilization_pct: null,
      temperature_c: null, power_draw_watts: null, power_limit_watts: null,
      fan_speed_pct: null, core_clock_mhz: null, memory_clock_mhz: null,
      max_core_clock_mhz: null, max_memory_clock_mhz: null,
      encoder_usage_pct: null, decoder_usage_pct: null,
    },
    temperatures: { cpu_c: null, gpu_c: null, gpu_peak_c: null, gpu_avg_c: null, gpu_min_c: null },
    sensors: [],
    ram_cached: 0,
    ram_available: 0,
    ram_free: 0,
    ram_committed: 0,
    processes_ext: [],
    disk_io: [],
    disk_smart: [],
    ram_used: 0,
    ram_total: 0,
    disks: [],
    network_rx: 0,
    network_tx: 0,
    uptime_secs: 0,
    processes: [],
  };
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export default function CPUPage() {
  const [m, setM] = useState<MetricsUpdate>(defaultMetrics);
  const addSnapshot = useCpuHistoryStore((s) => s.addSnapshot);
  const history = useCpuHistoryStore((s) => s.history);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      unlisten = await listen<MetricsUpdate>("metrics-update", (e) => {
        const payload = e.payload;
        setM(payload);
        addSnapshot({
          time: Date.now(),
          total: payload.cpu_total,
          cores: payload.cpu_cores,
        });
      });
    })();
    return () => {
      unlisten?.();
    };
  }, []);

  const { cpu_static: s } = m;
  const hasCache = s.cache_l2_kb !== null || s.cache_l3_kb !== null;
  const baseClockNote =
    s.max_freq_mhz === null
      ? "Not available on this hardware"
      : null;

  const topProc = m.top_cpu_process;

  const chartData: CpuSnapshot[] = history;

  return (
    <div className="space-y-4">
      <h1
        className="mb-2 text-lg font-semibold"
        style={{ color: "var(--color-text)" }}
      >
        CPU
      </h1>

      {/* Top row: chart + static info */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Rolling chart */}
        <MetricCard title="Usage (5 min)" className="lg:col-span-2">
          <div className="mb-1 flex items-baseline gap-2">
            <span
              className="text-2xl font-bold"
              style={{ color: "var(--color-sky)" }}
            >
              <AnimatedNumber value={m.cpu_total} decimals={1} suffix="%" />
            </span>
          </div>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
                <defs>
                  <linearGradient id="cpuFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-sky)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--color-sky)" stopOpacity={0.04} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="2 2"
                  stroke="var(--color-border)"
                  strokeOpacity={0.4}
                />
                <XAxis
                  dataKey="time"
                  tickFormatter={formatTime}
                  tick={{ fontSize: 10, fill: "var(--color-text-dim)" }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={40}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 10, fill: "var(--color-text-dim)" }}
                  axisLine={false}
                  tickLine={false}
                  width={32}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--color-bg-card)",
                    border: "1px solid var(--color-border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  labelFormatter={(ts: unknown) => formatTime(ts as number)}
                  formatter={(v: unknown) => [`${(v as number).toFixed(1)}%`, "CPU"]}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  stroke="var(--color-sky)"
                  strokeWidth={2}
                  fill="url(#cpuFill)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </MetricCard>

        {/* Static CPU info */}
        <MetricCard title="CPU Info">
          <div className="space-y-2 text-xs">
            {s.brand && (
              <div>
                <span style={{ color: "var(--color-text-dim)" }}>Model</span>
                <div className="truncate" style={{ color: "var(--color-text)" }}>
                  {s.brand}
                </div>
              </div>
            )}
            <div className="flex gap-4">
              <div>
                <span style={{ color: "var(--color-text-dim)" }}>Cores</span>
                <div style={{ color: "var(--color-text)" }}>
                  {s.physical_cores || "?"}P / {s.logical_cores || "?"}L
                </div>
              </div>
              <div>
                <span style={{ color: "var(--color-text-dim)" }}>Threads</span>
                <div style={{ color: "var(--color-text)" }}>{m.cpu_frequencies.length}</div>
              </div>
            </div>

            {hasCache && (
              <div>
                <span style={{ color: "var(--color-text-dim)" }}>Cache</span>
                <div style={{ color: "var(--color-text)" }}>
                  {s.cache_l2_kb !== null && `L2 ${(s.cache_l2_kb / 1024).toFixed(1)} MB`}
                  {s.cache_l2_kb !== null && s.cache_l3_kb !== null && " / "}
                  {s.cache_l3_kb !== null && `L3 ${(s.cache_l3_kb / 1024).toFixed(1)} MB`}
                </div>
              </div>
            )}

            <div>
              <span style={{ color: "var(--color-text-dim)" }}>Base Clock</span>
              {baseClockNote ? (
                <div
                  className="italic"
                  style={{ color: "var(--color-text-dim)" }}
                >
                  {baseClockNote}
                </div>
              ) : (
                <div style={{ color: "var(--color-text)" }}>
                  {s.max_freq_mhz! > 1000
                    ? `${(s.max_freq_mhz! / 1000).toFixed(2)} GHz`
                    : `${s.max_freq_mhz} MHz`}
                </div>
              )}
            </div>
          </div>
        </MetricCard>
      </div>

      {/* Per-core bars */}
      <MetricCard title="Per-Core Usage">
        {m.cpu_cores.length === 0 ? (
          <div style={{ color: "var(--color-text-dim)" }}>—</div>
        ) : (
          <div className="space-y-1">
            {m.cpu_cores.map((u, i) => {
              const freq = m.cpu_frequencies[i];
              const freqStr =
                freq !== undefined
                  ? freq > 1000
                    ? `${(freq / 1000).toFixed(2)} GHz`
                    : `${freq} MHz`
                  : "";
              return (
                <div key={i} className="flex items-center gap-2">
                  <span
                    className="w-6 text-right text-[10px]"
                    style={{ color: "var(--color-text-dim)" }}
                  >
                    {i}
                  </span>
                  <div
                    className="flex-1 overflow-hidden rounded"
                    style={{ background: "var(--color-border)" }}
                  >
                    <div
                      className="h-3 rounded transition-[width] duration-300 ease-out"
                      style={{
                        width: `${Math.min(u, 100)}%`,
                        background: "var(--color-sky)",
                      }}
                    />
                  </div>
                  <span
                    className="w-10 text-right text-[10px]"
                    style={{ color: "var(--color-text-muted)" }}
                  >
                    <AnimatedNumber value={u} decimals={1} suffix="%" />
                  </span>
                  {freqStr && (
                    <span
                      className="w-20 text-right text-[10px]"
                      style={{ color: "var(--color-text-dim)" }}
                    >
                      {freqStr}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </MetricCard>

      {/* Top CPU process */}
      <MetricCard title="Top CPU Process">
        {topProc ? (
          <div className="flex items-center justify-between text-xs">
            <span className="max-w-48 truncate" style={{ color: "var(--color-text)" }}>
              {topProc.name}
            </span>
            <div className="flex gap-4">
              <span style={{ color: "var(--color-sky)" }}>
                {topProc.cpu.toFixed(1)}%
              </span>
              <span style={{ color: "var(--color-text-muted)" }}>
                {fmtBytes(topProc.memory)}
              </span>
              <span style={{ color: "var(--color-text-dim)" }}>PID {topProc.pid}</span>
            </div>
          </div>
        ) : (
          <div style={{ color: "var(--color-text-dim)" }}>—</div>
        )}
      </MetricCard>
    </div>
  );
}
