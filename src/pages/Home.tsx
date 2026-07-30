import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { MetricsUpdate } from "../types/metrics";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { MetricCard } from "../components/MetricCard";
import { CpuBar } from "../components/CpuBar";
import { HealthScore } from "../components/HealthScore";
import { ExportPanel } from "../components/ExportPanel";

function fmtBytes(v: number): string {
  if (v === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(v) / Math.log(1024)), units.length - 1);
  return (v / 1024 ** i).toFixed(i > 0 ? 1 : 0) + " " + units[i];
}

function fmtDuration(secs: number): string {
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  parts.push(`${s}s`);
  return parts.join(" ");
}

function fmtRate(bps: number): string {
  if (bps <= 0) return "0 B/s";
  const units = ["B/s", "KB/s", "MB/s", "GB/s"];
  const i = Math.min(Math.floor(Math.log(bps) / Math.log(1024)), units.length - 1);
  return (bps / 1024 ** i).toFixed(i > 0 ? 1 : 0) + " " + units[i];
}

function toCSV(metrics: MetricsUpdate): string {
  const rows: string[][] = [];
  const push = (section: string, key: string, value: string) => rows.push([section, key, value]);
  push("CPU", "Total Usage %", metrics.cpu_total.toFixed(1));
  metrics.cpu_cores.forEach((c, i) => push("CPU", `Core ${i} %`, c.toFixed(1)));
  push("RAM", "Usage %", metrics.ram_total > 0 ? ((metrics.ram_used / metrics.ram_total) * 100).toFixed(1) : "0");
  push("RAM", "Used", fmtBytes(metrics.ram_used));
  push("RAM", "Total", fmtBytes(metrics.ram_total));
  metrics.disks.forEach((d) => {
    const pct = d.total > 0 ? ((d.used / d.total) * 100).toFixed(1) : "0";
    push("Disk", `${d.mount} Usage %`, pct);
    push("Disk", `${d.mount} Used`, fmtBytes(d.used));
    push("Disk", `${d.mount} Total`, fmtBytes(d.total));
  });
  push("Network", "Download B/s", String(metrics.network_rx));
  push("Network", "Upload B/s", String(metrics.network_tx));
  return rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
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
    ram_cached: 0,
    ram_available: 0,
    ram_free: 0,
    ram_committed: 0,
    processes_ext: [],
    disk_io: [],
    disk_smart: [],
    gpu: {
      present: false,
      name: "",
      vendor: "",
      driver_version: null,
      vram_total_mb: null,
      vram_used_mb: null,
      utilization_pct: null,
      temperature_c: null,
      power_draw_watts: null,
      power_limit_watts: null,
      fan_speed_pct: null,
      core_clock_mhz: null,
      memory_clock_mhz: null,
      max_core_clock_mhz: null,
      max_memory_clock_mhz: null,
      encoder_usage_pct: null,
      decoder_usage_pct: null,
    },
    temperatures: {
      cpu_c: null,
      gpu_c: null,
      gpu_peak_c: null,
      gpu_avg_c: null,
      gpu_min_c: null,
    },
    sensors: [],
    ram_used: 0,
    ram_total: 0,
    disks: [],
    network_rx: 0,
    network_tx: 0,
    uptime_secs: 0,
    processes: [],
  };
}

function ClickableCard({
  title,
  route,
  children,
  className,
}: {
  title: string;
  route: string;
  children: React.ReactNode;
  className?: string;
}) {
  const navigate = useNavigate();
  return (
    <div
      onClick={() => navigate(route)}
      className="cursor-pointer transition-opacity hover:opacity-80"
    >
      <MetricCard title={title} className={className}>
        {children}
      </MetricCard>
    </div>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const [m, setM] = useState<MetricsUpdate>(defaultMetrics);
  const mRef = useRef(m);
  mRef.current = m;

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      unlisten = await listen<MetricsUpdate>("metrics-update", (e) => {
        setM(e.payload);
      });
    })();
    const handleExport = async (e: Event) => {
      const fmt = (e as CustomEvent).detail;
      const metrics = mRef.current;
      try {
        const { save } = await import("@tauri-apps/plugin-dialog");
        const { invoke } = await import("@tauri-apps/api/core");
        if (fmt === "json") {
          const fp = await save({ filters: [{ name: "JSON", extensions: ["json"] }] });
          if (!fp) return;
          await invoke("export_metrics_json", { metricsJson: JSON.stringify(metrics, null, 2), path: fp });
        } else if (fmt === "csv") {
          const fp = await save({ filters: [{ name: "CSV", extensions: ["csv"] }] });
          if (!fp) return;
          await invoke("export_metrics_csv", { csv: toCSV(metrics), path: fp });
        }
      } catch { /* user cancelled */ }
    };
    document.addEventListener("fluxpanel-export", handleExport);
    return () => {
      unlisten?.();
      document.removeEventListener("fluxpanel-export", handleExport);
    };
  }, []);

  const cpuCores = m.cpu_cores;
  const ramPct = m.ram_total > 0 ? (m.ram_used / m.ram_total) * 100 : 0;

  return (
    <div>
      <HealthScore metrics={m} />

      <div className="mb-4 flex items-center justify-between">
        <h1
          className="text-lg font-semibold tracking-wide"
          style={{ color: "var(--color-text)" }}
        >
          Pulse
        </h1>
        <button
          onClick={() => navigate("/startup")}
          className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors hover:opacity-80"
          style={{
            background: "rgba(59,130,246,0.15)",
            color: "rgb(96,165,250)",
            border: "1px solid rgba(59,130,246,0.3)",
          }}
        >
          Startup Analyzer
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        <ClickableCard title="CPU" route="/cpu" className="col-span-2">
          <div className="mb-2 flex items-baseline gap-1">
            <span
              className="text-2xl font-bold"
              style={{ color: "var(--color-sky)" }}
            >
              <AnimatedNumber value={m.cpu_total} decimals={1} suffix="%" />
            </span>
          </div>
          <CpuBar cores={cpuCores} />
        </ClickableCard>

        <ClickableCard title="GPU" route="/gpu">
          <div style={{ color: "var(--color-text-dim)" }}>
            — Not yet implemented
          </div>
        </ClickableCard>

        <ClickableCard title="RAM" route="/ram">
          <div className="flex items-baseline gap-1">
            <span
              className="text-2xl font-bold"
              style={{ color: "var(--color-emerald)" }}
            >
              <AnimatedNumber value={ramPct} decimals={1} suffix="%" />
            </span>
          </div>
          <div
            className="mt-1 text-xs"
            style={{ color: "var(--color-text-muted)" }}
          >
            <AnimatedNumber value={m.ram_used} format={fmtBytes} />
            <span className="mx-1">/</span>
            <AnimatedNumber value={m.ram_total} format={fmtBytes} />
          </div>
        </ClickableCard>

        <ClickableCard title="Storage" route="/storage" className="col-span-2">
          <div className="space-y-1">
            {m.disks.length === 0 && (
              <span style={{ color: "var(--color-text-dim)" }}>—</span>
            )}
            {m.disks.map((d, i) => {
              const pct = d.total > 0 ? (d.used / d.total) * 100 : 0;
              return (
                <div key={i}>
                  <div
                    className="flex justify-between text-[11px]"
                    style={{ color: "var(--color-text-muted)" }}
                  >
                    <span className="truncate">{d.mount}</span>
                    <span>
                      <AnimatedNumber value={pct} decimals={1} suffix="%" />
                    </span>
                  </div>
                  <div className="mb-1 overflow-hidden rounded" style={{ background: "var(--color-border)" }}>
                    <div
                      className="h-2 rounded transition-[width] duration-300 ease-out"
                      style={{
                        width: `${Math.min(pct, 100)}%`,
                        background: "var(--color-amber)",
                      }}
                    />
                  </div>
                  <div className="text-[10px]" style={{ color: "var(--color-text-dim)" }}>
                    <AnimatedNumber value={d.used} format={fmtBytes} />
                    <span className="mx-1">/</span>
                    <AnimatedNumber value={d.total} format={fmtBytes} />
                  </div>
                </div>
              );
            })}
          </div>
        </ClickableCard>

        <ClickableCard title="Network" route="/network" className="col-span-2">
          <div className="space-y-1">
            <div className="flex justify-between">
              <span style={{ color: "var(--color-text-muted)" }}>↓ Download</span>
              <span style={{ color: "var(--color-cyan)" }}>
                <AnimatedNumber value={m.network_rx} format={fmtRate} />
              </span>
            </div>
            <div className="flex justify-between">
              <span style={{ color: "var(--color-text-muted)" }}>↑ Upload</span>
              <span style={{ color: "var(--color-cyan)" }}>
                <AnimatedNumber value={m.network_tx} format={fmtRate} />
              </span>
            </div>
          </div>
        </ClickableCard>

        <ClickableCard title="Temperature" route="/temperature">
          <div style={{ color: "var(--color-text-dim)" }}>
            — Not yet implemented
          </div>
        </ClickableCard>

        <ClickableCard title="Power" route="">
          <div style={{ color: "var(--color-text-dim)" }}>
            — Not yet implemented
          </div>
        </ClickableCard>

        <ClickableCard title="Uptime" route="">
          <span
            className="text-2xl font-bold"
            style={{ color: "var(--color-violet)" }}
          >
            <AnimatedNumber value={m.uptime_secs} format={fmtDuration} />
          </span>
        </ClickableCard>
      </div>

      <div className="mt-4">
        <ExportPanel metrics={m} />
      </div>

      {/* Process list */}
      <details className="mt-4">
        <summary
          className="cursor-pointer text-xs font-semibold uppercase tracking-wider"
          style={{ color: "var(--color-text-dim)" }}
        >
          Processes ({m.processes.length})
        </summary>
        <div className="mt-2 max-h-64 overflow-y-auto">
          <table className="w-full text-[11px]" style={{ color: "var(--color-text-muted)" }}>
            <thead>
              <tr className="text-left" style={{ color: "var(--color-text-dim)" }}>
                <th className="pr-3">PID</th>
                <th className="pr-3">Name</th>
                <th className="pr-3 text-right">CPU%</th>
                <th className="text-right">RAM</th>
              </tr>
            </thead>
            <tbody>
              {m.processes.slice(0, 100).map((p) => (
                <tr key={p.pid} className="transition-colors hover:brightness-125">
                  <td className="pr-3" style={{ color: "var(--color-text-dim)" }}>{p.pid}</td>
                  <td className="max-w-40 truncate pr-3">{p.name}</td>
                  <td className="pr-3 text-right">{p.cpu.toFixed(1)}%</td>
                  <td className="text-right">{fmtBytes(p.memory)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
