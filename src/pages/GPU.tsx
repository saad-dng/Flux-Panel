import { useEffect, useState } from "react";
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

export default function GPUPage() {
  const [m, setM] = useState<MetricsUpdate>(defaultMetrics);
  const g = m.gpu;

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      unlisten = await listen<MetricsUpdate>("metrics-update", (e) => {
        setM(e.payload);
      });
    })();
    return () => { unlisten?.(); };
  }, []);

  if (!g.present) {
    return (
      <div>
        <h1 className="mb-2 text-lg font-semibold" style={{ color: "var(--color-text)" }}>GPU</h1>
        <MetricCard title="GPU">
          <div style={{ color: "var(--color-text-dim)" }}>No GPU detected</div>
        </MetricCard>
      </div>
    );
  }

  const vramPct = g.vram_total_mb && g.vram_used_mb != null
    ? ((g.vram_used_mb / g.vram_total_mb) * 100).toFixed(1)
    : null;
  const vramUsed = g.vram_used_mb != null ? g.vram_used_mb : null;
  const vramTotal = g.vram_total_mb != null ? g.vram_total_mb : null;

  return (
    <div className="space-y-4">
      <h1 className="mb-2 text-lg font-semibold" style={{ color: "var(--color-text)" }}>GPU</h1>

      {/* Overview */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <MetricCard title="Utilization">
          {g.utilization_pct != null ? (
            <span className="text-2xl font-bold" style={{ color: "var(--color-sky)" }}>
              <AnimatedNumber value={g.utilization_pct} decimals={1} suffix="%" />
            </span>
          ) : (
            <span style={{ color: "var(--color-text-dim)" }}>Not supported on this GPU</span>
          )}
        </MetricCard>

        <MetricCard title="VRAM">
          {vramUsed != null && vramTotal != null ? (
            <>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-bold" style={{ color: "var(--color-emerald)" }}>
                  <AnimatedNumber value={parseFloat(vramPct!)} decimals={1} suffix="%" />
                </span>
              </div>
              <div className="mt-1 text-xs" style={{ color: "var(--color-text-muted)" }}>
                <AnimatedNumber value={vramUsed} decimals={0} suffix=" MB" />
                <span className="mx-1">/</span>
                <span>{vramTotal} MB</span>
              </div>
            </>
          ) : (
            <span style={{ color: "var(--color-text-dim)" }}>Not supported on this GPU</span>
          )}
        </MetricCard>

        <MetricCard title="Temperature">
          {g.temperature_c != null ? (
            <span className="text-2xl font-bold" style={{ color: "var(--color-rose)" }}>
              <AnimatedNumber value={g.temperature_c} decimals={0} suffix="°C" />
            </span>
          ) : (
            <span style={{ color: "var(--color-text-dim)" }}>Not supported on this GPU</span>
          )}
        </MetricCard>

        <MetricCard title="Power">
          {g.power_draw_watts != null ? (
            <>
              <span className="text-2xl font-bold" style={{ color: "var(--color-amber)" }}>
                <AnimatedNumber value={g.power_draw_watts} decimals={1} suffix=" W" />
              </span>
              {g.power_limit_watts != null && (
                <div className="mt-1 text-xs" style={{ color: "var(--color-text-dim)" }}>
                  Limit: {g.power_limit_watts.toFixed(0)} W
                </div>
              )}
            </>
          ) : (
            <span style={{ color: "var(--color-text-dim)" }}>Not supported on this GPU</span>
          )}
        </MetricCard>
      </div>

      {/* Clocks & Fan */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <MetricCard title="Clocks">
          {g.core_clock_mhz != null || g.memory_clock_mhz != null ? (
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span style={{ color: "var(--color-text-dim)" }}>Core</span>
                <span style={{ color: "var(--color-text)" }}>
                  {g.core_clock_mhz != null ? `${g.core_clock_mhz} MHz` : "—"}
                  {g.max_core_clock_mhz != null && (
                    <span style={{ color: "var(--color-text-dim)" }}>
                      {" "}/ max {g.max_core_clock_mhz} MHz
                    </span>
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: "var(--color-text-dim)" }}>Memory</span>
                <span style={{ color: "var(--color-text)" }}>
                  {g.memory_clock_mhz != null ? `${g.memory_clock_mhz} MHz` : "—"}
                  {g.max_memory_clock_mhz != null && (
                    <span style={{ color: "var(--color-text-dim)" }}>
                      {" "}/ max {g.max_memory_clock_mhz} MHz
                    </span>
                  )}
                </span>
              </div>
            </div>
          ) : (
            <span style={{ color: "var(--color-text-dim)" }}>Not supported on this GPU</span>
          )}
        </MetricCard>

        <MetricCard title="Fan">
          {g.fan_speed_pct != null ? (
            <span className="text-lg font-bold" style={{ color: "var(--color-cyan)" }}>
              <AnimatedNumber value={g.fan_speed_pct} decimals={0} suffix="%" />
            </span>
          ) : (
            <span style={{ color: "var(--color-text-dim)" }}>Not supported on this GPU</span>
          )}
        </MetricCard>
      </div>

      {/* Encoder/Decoder */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <MetricCard title="Encoder">
          {g.encoder_usage_pct != null ? (
            <span className="text-lg font-bold" style={{ color: "var(--color-violet)" }}>
              <AnimatedNumber value={g.encoder_usage_pct} decimals={1} suffix="%" />
            </span>
          ) : (
            <span style={{ color: "var(--color-text-dim)" }}>Not supported on this GPU</span>
          )}
        </MetricCard>

        <MetricCard title="Decoder">
          {g.decoder_usage_pct != null ? (
            <span className="text-lg font-bold" style={{ color: "var(--color-violet)" }}>
              <AnimatedNumber value={g.decoder_usage_pct} decimals={1} suffix="%" />
            </span>
          ) : (
            <span style={{ color: "var(--color-text-dim)" }}>Not supported on this GPU</span>
          )}
        </MetricCard>
      </div>

      {/* Static info */}
      <MetricCard title="Device Info">
        <div className="space-y-1 text-xs">
          <div className="flex justify-between">
            <span style={{ color: "var(--color-text-dim)" }}>Name</span>
            <span style={{ color: "var(--color-text)" }}>{g.name}</span>
          </div>
          <div className="flex justify-between">
            <span style={{ color: "var(--color-text-dim)" }}>Vendor</span>
            <span style={{ color: "var(--color-text)" }}>{g.vendor}</span>
          </div>
          {g.driver_version && (
            <div className="flex justify-between">
              <span style={{ color: "var(--color-text-dim)" }}>Driver</span>
              <span style={{ color: "var(--color-text)" }}>{g.driver_version}</span>
            </div>
          )}
          {g.vram_total_mb != null && (
            <div className="flex justify-between">
              <span style={{ color: "var(--color-text-dim)" }}>VRAM</span>
              <span style={{ color: "var(--color-text)" }}>{g.vram_total_mb} MB</span>
            </div>
          )}
        </div>
      </MetricCard>
    </div>
  );
}
