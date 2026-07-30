import { useEffect, useState } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import type { MetricsUpdate, FolderInfo } from "../types/metrics";
import { AnimatedNumber } from "../components/AnimatedNumber";
import { MetricCard } from "../components/MetricCard";
import { invoke } from "@tauri-apps/api/core";

function fmtBytes(v: number): string {
  if (v === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(v) / Math.log(1024)), units.length - 1);
  return (v / 1024 ** i).toFixed(i > 0 ? 1 : 0) + " " + units[i];
}

function fmtSpeed(bytesPerSec: number): string {
  if (bytesPerSec === 0) return "0 B/s";
  const abs = Math.abs(bytesPerSec);
  const units = ["B/s", "KB/s", "MB/s", "GB/s"];
  const i = Math.min(Math.floor(Math.log(abs) / Math.log(1024)), units.length - 1);
  return (abs / 1024 ** i).toFixed(i > 0 ? 1 : 0) + " " + units[i];
}

const CHART_COLORS = ["var(--color-teal)", "var(--color-border)"];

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

export default function StoragePage() {
  const [m, setM] = useState<MetricsUpdate>(defaultMetrics);
  const [scanPath, setScanPath] = useState("C:\\");
  const [scanning, setScanning] = useState(false);
  const [scanResults, setScanResults] = useState<FolderInfo[]>([]);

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

  const handleScan = async () => {
    setScanning(true);
    setScanResults([]);
    try {
      const result = await invoke<FolderInfo[]>("scan_folders", { path: scanPath });
      setScanResults(result.sort((a, b) => b.size_bytes - a.size_bytes));
    } catch {
      /* Tauri logs the error */
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="mb-2 text-lg font-semibold" style={{ color: "var(--color-text)" }}>
        Storage
      </h1>

      {/* Disk usage radial charts */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {m.disks.map((disk) => {
          const free = disk.total - disk.used;
          const pieData = [
            { name: "Used", value: disk.used },
            { name: "Free", value: Math.max(free, 0) },
          ];
          const usedPct = disk.total > 0 ? (disk.used / disk.total) * 100 : 0;
          return (
            <MetricCard key={disk.name + disk.mount} title={disk.name}>
              <div className="flex items-center gap-3">
                <div className="h-20 w-20 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={22}
                        outerRadius={32}
                        dataKey="value"
                        startAngle={90}
                        endAngle={-270}
                        animationBegin={0}
                        animationDuration={400}
                      >
                        {pieData.map((_, idx) => (
                          <Cell key={idx} fill={`var(${CHART_COLORS[idx]})`} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="min-w-0 flex-1 text-xs">
                  <div className="mb-1 truncate font-medium" style={{ color: "var(--color-text)" }}>
                    {disk.name}
                  </div>
                  <div className="truncate" style={{ color: "var(--color-text-dim)" }}>
                    {disk.mount}
                  </div>
                  <div className="mt-1" style={{ color: "var(--color-teal)" }}>
                    <AnimatedNumber value={usedPct} decimals={1} suffix="%" />
                  </div>
                  <div style={{ color: "var(--color-text-muted)" }}>
                    {fmtBytes(disk.used)} / {fmtBytes(disk.total)}
                  </div>
                </div>
              </div>
            </MetricCard>
          );
        })}
      </div>

      {/* SMART status */}
      <MetricCard title="SMART Status">
        {m.disk_smart.length === 0 ? (
          <div style={{ color: "var(--color-text-dim)" }}>Not Available</div>
        ) : (
          <div className="space-y-1">
            {m.disk_smart.map((s) => {
              const isOk = s.status === "OK" && !s.predicted;
              const isPredicted = s.predicted || s.status === "Predicted Fail";
              return (
                <div key={s.drive} className="flex items-center justify-between text-xs">
                  <span style={{ color: "var(--color-text)" }}>{s.drive}</span>
                  <span
                    style={{
                      color: isOk
                        ? "var(--color-green)"
                        : isPredicted
                          ? "var(--color-yellow)"
                          : "var(--color-text-dim)",
                    }}
                  >
                    {isOk ? "✅ OK" : isPredicted ? "⚠️ Predicted Fail" : "Not Available"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </MetricCard>

      {/* Disk I/O speeds */}
      <MetricCard title="Read / Write Speed">
        {m.disk_io.length === 0 ? (
          <div style={{ color: "var(--color-text-dim)" }}>—</div>
        ) : (
          <div className="space-y-1">
            {m.disk_io.map((io) => (
              <div key={io.mount} className="flex items-center justify-between text-xs">
                <span style={{ color: "var(--color-text)" }}>{io.mount}</span>
                <div className="flex gap-3">
                  <span style={{ color: "var(--color-teal)" }}>
                    ↓ {fmtSpeed(io.read_bytes_per_sec)}
                  </span>
                  <span style={{ color: "var(--color-orange)" }}>
                    ↑ {fmtSpeed(io.write_bytes_per_sec)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </MetricCard>

      {/* Largest folders scan */}
      <MetricCard title="Largest Folders">
        <div className="mb-2 flex items-center gap-2">
          <input
            className="flex-1 rounded border bg-transparent px-2 py-1 text-xs outline-none"
            style={{
              borderColor: "var(--color-border)",
              color: "var(--color-text)",
            }}
            value={scanPath}
            onChange={(e) => setScanPath(e.target.value)}
            placeholder="Enter path to scan..."
          />
          <button
            className="rounded px-3 py-1 text-xs font-medium transition-opacity hover:opacity-80 disabled:opacity-50"
            style={{ background: "var(--color-teal)", color: "#fff" }}
            onClick={handleScan}
            disabled={scanning || !scanPath.trim()}
          >
            {scanning ? "Scanning..." : "Scan Folders"}
          </button>
        </div>

        {scanning && (
          <div className="py-2 text-xs" style={{ color: "var(--color-text-dim)" }}>
            Scanning…
          </div>
        )}

        {!scanning && scanResults.length > 0 && (
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {scanResults.map((f) => (
              <div key={f.path} className="flex items-center justify-between text-xs">
                <span
                  className="max-w-64 truncate"
                  style={{ color: "var(--color-text)" }}
                  title={f.path}
                >
                  {f.path}
                </span>
                <span style={{ color: "var(--color-teal)" }}>
                  {fmtBytes(f.size_bytes)}
                </span>
              </div>
            ))}
          </div>
        )}

        {!scanning && scanResults.length === 0 && (
          <div style={{ color: "var(--color-text-dim)" }}>
            Click "Scan Folders" to analyse a directory
          </div>
        )}
      </MetricCard>
    </div>
  );
}
