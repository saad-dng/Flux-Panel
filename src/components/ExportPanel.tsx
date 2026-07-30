import type { MetricsUpdate } from "../types/metrics";

interface ExportPanelProps {
  metrics: MetricsUpdate;
}

function fmtBytes(v: number): string {
  if (v === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(v) / Math.log(1024)), units.length - 1);
  return (v / 1024 ** i).toFixed(i > 0 ? 1 : 0) + " " + units[i];
}

function toCSV(metrics: MetricsUpdate): string {
  const rows: string[][] = [];
  const push = (section: string, key: string, value: string) => {
    rows.push([section, key, value]);
  };

  push("CPU", "Total Usage %", metrics.cpu_total.toFixed(1));
  metrics.cpu_cores.forEach((c, i) => push("CPU", `Core ${i} %`, c.toFixed(1)));
  metrics.cpu_frequencies.forEach((f, i) => push("CPU", `Core ${i} MHz`, f.toFixed(0)));
  const cpuStatic = metrics.cpu_static;
  push("CPU", "Brand", cpuStatic.brand);
  push("CPU", "Physical Cores", String(cpuStatic.physical_cores));
  push("CPU", "Logical Cores", String(cpuStatic.logical_cores));

  const ramPct = metrics.ram_total > 0 ? ((metrics.ram_used / metrics.ram_total) * 100).toFixed(1) : "0";
  push("RAM", "Usage %", ramPct);
  push("RAM", "Used", fmtBytes(metrics.ram_used));
  push("RAM", "Total", fmtBytes(metrics.ram_total));
  push("RAM", "Available", fmtBytes(metrics.ram_available));
  push("RAM", "Cached", fmtBytes(metrics.ram_cached));

  metrics.disks.forEach((d) => {
    const pct = d.total > 0 ? ((d.used / d.total) * 100).toFixed(1) : "0";
    push("Disk", `${d.mount} Usage %`, pct);
    push("Disk", `${d.mount} Used`, fmtBytes(d.used));
    push("Disk", `${d.mount} Total`, fmtBytes(d.total));
  });

  push("Network", "Download Rate B/s", String(metrics.network_rx));
  push("Network", "Upload Rate B/s", String(metrics.network_tx));

  if (metrics.gpu.present) {
    push("GPU", "Name", metrics.gpu.name);
    push("GPU", "Vendor", metrics.gpu.vendor);
    push("GPU", "Utilization %", metrics.gpu.utilization_pct != null ? String(metrics.gpu.utilization_pct) : "N/A");
    push("GPU", "VRAM Used MB", metrics.gpu.vram_used_mb != null ? String(metrics.gpu.vram_used_mb) : "N/A");
    push("GPU", "VRAM Total MB", metrics.gpu.vram_total_mb != null ? String(metrics.gpu.vram_total_mb) : "N/A");
    push("GPU", "Temperature C", metrics.gpu.temperature_c != null ? String(metrics.gpu.temperature_c) : "N/A");
  }

  return rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
}

export function ExportPanel({ metrics }: ExportPanelProps) {
  const handleExportJSON = async () => {
    try {
      const { save } = await import("@tauri-apps/plugin-dialog");
      const filePath = await save({ filters: [{ name: "JSON", extensions: ["json"] }] });
      if (!filePath) return;
      const jsonString = JSON.stringify(metrics, null, 2);
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("export_metrics_json", { metricsJson: jsonString, path: filePath });
    } catch {
      /* user cancelled or error */
    }
  };

  const handleExportCSV = async () => {
    try {
      const { save } = await import("@tauri-apps/plugin-dialog");
      const filePath = await save({ filters: [{ name: "CSV", extensions: ["csv"] }] });
      if (!filePath) return;
      const csvString = toCSV(metrics);
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("export_metrics_csv", { csv: csvString, path: filePath });
    } catch {
      /* user cancelled or error */
    }
  };

  const handleExportPDF = () => {
    window.print();
  };

  const btnClass =
    "rounded-lg px-4 py-2 text-xs font-medium transition-colors hover:opacity-80";

  return (
    <div
      className="rounded-xl border p-4"
      style={{
        background: "var(--color-bg-card)",
        borderColor: "var(--color-border)",
      }}
    >
      <div
        className="mb-3 text-sm font-medium"
        style={{ color: "var(--color-text)" }}
      >
        Export Metrics
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          onClick={handleExportJSON}
          className={btnClass}
          style={{
            background: "rgba(59,130,246,0.15)",
            color: "rgb(96,165,250)",
            border: "1px solid rgba(59,130,246,0.3)",
          }}
        >
          Export JSON
        </button>
        <button
          onClick={handleExportCSV}
          className={btnClass}
          style={{
            background: "rgba(16,185,129,0.15)",
            color: "rgb(52,211,153)",
            border: "1px solid rgba(16,185,129,0.3)",
          }}
        >
          Export CSV
        </button>
        <button
          onClick={handleExportPDF}
          className={btnClass}
          style={{
            background: "rgba(139,92,246,0.15)",
            color: "rgb(167,139,250)",
            border: "1px solid rgba(139,92,246,0.3)",
          }}
        >
          Export PDF
        </button>
      </div>
      <div
        className="mt-2 text-[11px] leading-relaxed"
        style={{ color: "var(--color-text-dim)" }}
      >
        PDF: This will open your system print dialog. Choose "Save as PDF" as the destination.
      </div>
    </div>
  );
}
