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

function defaultMetrics(): MetricsUpdate {
  return {
    cpu_total: 0, cpu_cores: [], cpu_frequencies: [],
    cpu_static: { brand: "", physical_cores: 0, logical_cores: 0, max_freq_mhz: null, cache_l2_kb: null, cache_l3_kb: null },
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
    ram_cached: 0, ram_available: 0, ram_free: 0, ram_committed: 0,
    processes_ext: [], disk_io: [], disk_smart: [],
    ram_used: 0, ram_total: 0, disks: [], network_rx: 0, network_tx: 0,
    uptime_secs: 0, processes: [],
  };
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

const MAX_TEMP_HISTORY = 300;

export default function TemperaturePage() {
  const [m, setM] = useState<MetricsUpdate>(defaultMetrics);
  const [gpuTempHistory, setGpuTempHistory] = useState<{ time: number; temp: number }[]>([]);
  const t = m.temperatures;

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      unlisten = await listen<MetricsUpdate>("metrics-update", (e) => {
        const p = e.payload;
        setM(p);
        if (p.temperatures.gpu_c != null) {
          setGpuTempHistory((prev) =>
            [...prev.slice(-(MAX_TEMP_HISTORY - 1)), { time: Date.now(), temp: p.temperatures.gpu_c! }]
          );
        }
      });
    })();
    return () => { unlisten?.(); };
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="mb-2 text-lg font-semibold" style={{ color: "var(--color-text)" }}>Temperature</h1>

      {/* GPU temp card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MetricCard title="GPU Temperature" className="lg:col-span-2">
          {t.gpu_c != null ? (
            <>
              <div className="mb-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold" style={{ color: "var(--color-rose)" }}>
                  <AnimatedNumber value={t.gpu_c} decimals={0} suffix="°C" />
                </span>
              </div>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={gpuTempHistory} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
                    <defs>
                      <linearGradient id="tempFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--color-rose)" stopOpacity={0.3} />
                        <stop offset="100%" stopColor="var(--color-rose)" stopOpacity={0.04} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="2 2" stroke="var(--color-border)" strokeOpacity={0.4} />
                    <XAxis
                      dataKey="time"
                      tickFormatter={formatTime}
                      tick={{ fontSize: 10, fill: "var(--color-text-dim)" }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={40}
                    />
                    <YAxis
                      domain={["dataMin - 5", "dataMax + 5"]}
                      tick={{ fontSize: 10, fill: "var(--color-text-dim)" }}
                      axisLine={false}
                      tickLine={false}
                      width={28}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "var(--color-bg-card)",
                        border: "1px solid var(--color-border)",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                      labelFormatter={(ts: unknown) => formatTime(ts as number)}
                      formatter={(v: unknown) => [`${(v as number).toFixed(1)}°C`, "GPU"]}
                    />
                    <Area
                      type="monotone"
                      dataKey="temp"
                      stroke="var(--color-rose)"
                      strokeWidth={2}
                      fill="url(#tempFill)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </>
          ) : (
            <div className="flex items-center" style={{ color: "var(--color-text-dim)" }}>
              GPU temperature sensor not found — requires NVIDIA GPU with NVML support
            </div>
          )}
        </MetricCard>

        {/* Stats */}
        <MetricCard title="Session Stats">
          {t.gpu_c != null ? (
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span style={{ color: "var(--color-text-dim)" }}>Current</span>
                <span style={{ color: "var(--color-rose)" }}>
                  <AnimatedNumber value={t.gpu_c} decimals={1} suffix="°C" />
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: "var(--color-text-dim)" }}>Peak</span>
                <span style={{ color: "var(--color-text)" }}>
                  {t.gpu_peak_c != null ? `${t.gpu_peak_c.toFixed(1)}°C` : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: "var(--color-text-dim)" }}>Min</span>
                <span style={{ color: "var(--color-text)" }}>
                  {t.gpu_min_c != null ? `${t.gpu_min_c.toFixed(1)}°C` : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: "var(--color-text-dim)" }}>Average</span>
                <span style={{ color: "var(--color-text)" }}>
                  {t.gpu_avg_c != null ? `${t.gpu_avg_c.toFixed(1)}°C` : "—"}
                </span>
              </div>
            </div>
          ) : (
            <div style={{ color: "var(--color-text-dim)" }}>
              No temperature data available
            </div>
          )}
        </MetricCard>
      </div>

      {/* CPU temp card */}
      <MetricCard title="CPU Temperature">
        <div style={{ color: "var(--color-text-dim)" }}>
          {t.cpu_c != null
            ? `${t.cpu_c.toFixed(1)}°C`
            : "Not available in v1 — requires a kernel sensor driver (e.g. LibreHardwareMonitor)"}
        </div>
      </MetricCard>

      {/* Motherboard / VRM temp */}
      <MetricCard title="Motherboard / VRM">
        <div style={{ color: "var(--color-text-dim)" }}>
          Not available in v1 — requires a kernel sensor driver (e.g. LibreHardwareMonitor)
        </div>
      </MetricCard>
    </div>
  );
}
