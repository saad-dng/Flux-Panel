import { useEffect, useState } from "react";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { invoke } from "@tauri-apps/api/core";
import { useParams } from "react-router-dom";
import type { MetricsUpdate } from "../types/metrics";

export default function WidgetView() {
  const { type } = useParams<{ type: string }>();
  const [m, setM] = useState<MetricsUpdate | null>(null);

  useEffect(() => {
    if (!type) return;
    const configKey = `widget-${type}`;
    let unlisten: (() => void) | undefined;
    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      unlisten = await listen<MetricsUpdate>("metrics-update", (e) => {
        setM(e.payload);
      });
      const win = getCurrentWebviewWindow();
      let saveTimer: ReturnType<typeof setTimeout> | null = null;
      win.onMoved?.((event) => {
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(async () => {
          try {
            const existing = JSON.parse(await invoke("load_widget_config"));
            existing[configKey] = { x: event.payload.x, y: event.payload.y };
            await invoke("save_widget_config", { data: JSON.stringify(existing) });
          } catch {
            const obj: Record<string, unknown> = {};
            obj[configKey] = { x: event.payload.x, y: event.payload.y };
            await invoke("save_widget_config", { data: JSON.stringify(obj) });
          }
        }, 500);
      });
    })();
    return () => { unlisten?.(); };
  }, [type]);

  if (!type || !["cpu", "gpu", "ram"].includes(type)) {
    return <div className="widget"><div className="widget-loading">Unknown</div></div>;
  }

  const labels = { cpu: "CPU", gpu: "GPU", ram: "RAM" };
  if (!m) {
    return <div className="widget"><div className="widget-loading">{labels[type as keyof typeof labels]}</div></div>;
  }

  if (type === "cpu") {
    const cpu = m.cpu_total.toFixed(1);
    const pct = Math.min(parseFloat(cpu), 100);
    const color = pct > 80 ? "#f43f5e" : pct > 50 ? "#f59e0b" : "#10b981";
    return (
      <div className="widget" data-tauri-drag-region>
        <div className="widget-hdr" data-tauri-drag-region>CPU</div>
        <div className="widget-val" style={{ color }}>{cpu}%</div>
        <div className="widget-bar"><div className="widget-fill" style={{ width: `${pct}%`, background: color }} /></div>
        <div className="widget-sub">
          {m.cpu_frequencies.length > 0 && (m.cpu_frequencies[0] > 1000
            ? (m.cpu_frequencies[0] / 1000).toFixed(1) + " GHz"
            : m.cpu_frequencies[0] + " MHz")}
          {" · "}{m.cpu_frequencies.length}c
        </div>
      </div>
    );
  }

  if (type === "gpu") {
    const g = m.gpu;
    if (!g.present) {
      return <div className="widget" data-tauri-drag-region><div className="widget-hdr" data-tauri-drag-region>GPU</div><div className="widget-na">N/A</div></div>;
    }
    const util = g.utilization_pct != null ? g.utilization_pct.toFixed(0) : "--";
    const temp = g.temperature_c != null ? g.temperature_c.toFixed(0) + "\u00B0C" : "--";
    const vram = g.vram_used_mb != null && g.vram_total_mb != null
      ? (g.vram_used_mb / 1024).toFixed(1) + "/" + (g.vram_total_mb / 1024).toFixed(1) + "G"
      : "--";
    return (
      <div className="widget" data-tauri-drag-region>
        <div className="widget-hdr" data-tauri-drag-region>GPU</div>
        <div className="widget-row">
          <span className="widget-val-sm" style={{ color: parseInt(util) > 90 ? "#f43f5e" : "#a78bfa" }}>{util}%</span>
          <span className="widget-val-sm" style={{ color: temp !== "--" && parseFloat(temp) > 75 ? "#f59e0b" : "#06b6d4" }}>{temp}</span>
        </div>
        <div className="widget-sub">{vram}</div>
      </div>
    );
  }

  if (type === "ram") {
    const pct = m.ram_total > 0 ? (m.ram_used / m.ram_total * 100) : 0;
    const color = pct > 85 ? "#f43f5e" : pct > 60 ? "#f59e0b" : "#10b981";
    const usedG = (m.ram_used / (1024 * 1024 * 1024)).toFixed(1);
    const totalG = (m.ram_total / (1024 * 1024 * 1024)).toFixed(1);
    return (
      <div className="widget" data-tauri-drag-region>
        <div className="widget-hdr" data-tauri-drag-region>RAM</div>
        <div className="widget-val" style={{ color }}>{pct.toFixed(0)}%</div>
        <div className="widget-bar"><div className="widget-fill" style={{ width: `${pct}%`, background: color }} /></div>
        <div className="widget-sub">{usedG}G / {totalG}G</div>
      </div>
    );
  }

  return null;
}
