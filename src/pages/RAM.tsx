import { useEffect, useState } from "react";
import type { MetricsUpdate } from "../types/metrics";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { MetricCard } from "../components/MetricCard";

function fmtBytes(v: number): string {
  if (v === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(v) / Math.log(1024)), units.length - 1);
  return (v / 1024 ** i).toFixed(i > 0 ? 1 : 0) + " " + units[i];
}

function fmtRate(v: number): string {
  if (v <= 0) return "0 B/s";
  const units = ["B/s", "KB/s", "MB/s", "GB/s"];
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
    ram_used: 0,
    ram_total: 0,
    ram_cached: 0,
    ram_available: 0,
    ram_free: 0,
    ram_committed: 0,
    processes_ext: [],
    disk_io: [],
    disk_smart: [],
    disks: [],
    network_rx: 0,
    network_tx: 0,
    uptime_secs: 0,
    processes: [],
  };
}

export default function RAMPage() {
  const [m, setM] = useState<MetricsUpdate>(defaultMetrics);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      unlisten = await listen<MetricsUpdate>("metrics-update", (e) => {
        setM(e.payload);
      });
    })();
    return () => {
      unlisten?.();
    };
  }, []);

  const total = m.ram_total;
  const used = m.ram_used;
  const cached = m.ram_cached;
  const free = m.ram_free;
  const committed = m.ram_committed;

  const usedPct = total > 0 ? (used / total) * 100 : 0;
  const cachedPct = total > 0 ? (cached / total) * 100 : 0;
  const freePct = total > 0 ? (free / total) * 100 : 0;

  const top = [...m.processes_ext]
    .sort((a, b) => b.memory - a.memory)
    .slice(0, 20);

  return (
    <div className="space-y-4">
      <h1
        className="mb-2 text-lg font-semibold"
        style={{ color: "var(--color-text)" }}
      >
        RAM
      </h1>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Memory Map Bar */}
        <MetricCard title="Memory Map" className="lg:col-span-2">
          <div className="mb-3 flex items-baseline gap-2">
            <span
              className="text-2xl font-bold"
              style={{ color: "var(--color-emerald)" }}
            >
              <AnimatedNumber value={usedPct} decimals={1} suffix="%" />
            </span>
            <span style={{ color: "var(--color-text-muted)" }}>
              <AnimatedNumber value={used} format={fmtBytes} />
              <span className="mx-1">/</span>
              <AnimatedNumber value={total} format={fmtBytes} />
            </span>
          </div>

          <div className="mb-3 overflow-hidden rounded" style={{ background: "var(--color-border)" }}>
            <div className="flex h-5">
              <div
                className="transition-[width] duration-300 ease-out"
                style={{
                  width: `${Math.min(usedPct, 100)}%`,
                  background: "var(--color-emerald)",
                }}
                title={`Used: ${fmtBytes(used)}`}
              />
              <div
                className="transition-[width] duration-300 ease-out"
                style={{
                  width: `${Math.min(cachedPct, 100)}%`,
                  background: "var(--color-sky)",
                }}
                title={`Cached: ${fmtBytes(cached)}`}
              />
              <div
                className="flex-1 transition-[width] duration-300 ease-out"
                style={{
                  background: "var(--color-border)",
                }}
                title={`Free: ${fmtBytes(free)}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <div style={{ color: "var(--color-text-dim)" }}>Used</div>
              <div style={{ color: "var(--color-emerald)" }}>
                <AnimatedNumber value={usedPct} decimals={1} suffix="%" />
                <span className="ml-1" style={{ color: "var(--color-text-muted)" }}>
                  <AnimatedNumber value={used} format={fmtBytes} />
                </span>
              </div>
            </div>
            <div>
              <div style={{ color: "var(--color-text-dim)" }}>Cached</div>
              <div style={{ color: "var(--color-sky)" }}>
                <AnimatedNumber value={cachedPct} decimals={1} suffix="%" />
                <span className="ml-1" style={{ color: "var(--color-text-muted)" }}>
                  <AnimatedNumber value={cached} format={fmtBytes} />
                </span>
              </div>
            </div>
            <div>
              <div style={{ color: "var(--color-text-dim)" }}>Free</div>
              <div style={{ color: "var(--color-text-muted)" }}>
                <AnimatedNumber value={freePct} decimals={1} suffix="%" />
                <span className="ml-1" style={{ color: "var(--color-text-dim)" }}>
                  <AnimatedNumber value={free} format={fmtBytes} />
                </span>
              </div>
            </div>
          </div>
        </MetricCard>

        {/* Committed Memory */}
        <MetricCard title="Committed Memory">
          <div className="space-y-2 text-xs">
            <div>
              <div style={{ color: "var(--color-text-dim)" }}>Committed</div>
              <div className="text-base font-bold" style={{ color: "var(--color-amber)" }}>
                <AnimatedNumber value={committed} format={fmtBytes} />
              </div>
            </div>
            <div>
              <div style={{ color: "var(--color-text-dim)" }}>Total</div>
              <div style={{ color: "var(--color-text)" }}>
                <AnimatedNumber value={total} format={fmtBytes} />
              </div>
            </div>
            <div>
              <div style={{ color: "var(--color-text-dim)" }}>Committed %</div>
              <div style={{ color: "var(--color-text-muted)" }}>
                <AnimatedNumber
                  value={total > 0 ? (committed / total) * 100 : 0}
                  decimals={1}
                  suffix="%"
                />
              </div>
            </div>
          </div>
        </MetricCard>
      </div>

      {/* Top Apps by RAM */}
      <MetricCard title="Top Processes by RAM">
        {top.length === 0 ? (
          <div style={{ color: "var(--color-text-dim)" }}>—</div>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="w-full text-[11px]" style={{ color: "var(--color-text-muted)" }}>
              <thead>
                <tr className="text-left" style={{ color: "var(--color-text-dim)" }}>
                  <th className="pr-3">Name</th>
                  <th className="pr-3">PID</th>
                  <th className="pr-3 text-right">RAM</th>
                  <th className="pr-3 text-right">CPU%</th>
                  <th className="pr-3 text-right">Disk R</th>
                  <th className="text-right">Disk W</th>
                </tr>
              </thead>
              <tbody>
                {top.map((p) => (
                  <tr key={p.pid} className="transition-colors hover:brightness-125">
                    <td className="max-w-40 truncate pr-3">{p.name}</td>
                    <td className="pr-3" style={{ color: "var(--color-text-dim)" }}>{p.pid}</td>
                    <td className="pr-3 text-right">{fmtBytes(p.memory)}</td>
                    <td className="pr-3 text-right">{p.cpu.toFixed(1)}%</td>
                    <td className="pr-3 text-right">{fmtRate(p.disk_read_bytes)}</td>
                    <td className="text-right">{fmtRate(p.disk_write_bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </MetricCard>
    </div>
  );
}
