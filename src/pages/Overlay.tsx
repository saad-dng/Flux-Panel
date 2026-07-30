import { useEffect, useState, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { MetricsUpdate } from "../types/metrics";

function fmtBytes(v: number): string {
  if (v === 0) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(v) / Math.log(1024));
  return (v / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0) + " " + u[i];
}

export default function Overlay() {
  const [m, setM] = useState<MetricsUpdate | null>(null);
  const [clickThrough, setClickThrough] = useState(true);

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";

    let unlisten: (() => void) | undefined;
    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      unlisten = await listen<MetricsUpdate>("metrics-update", (e) => {
        setM(e.payload);
      });
    })();
    return () => { unlisten?.(); };
  }, []);

  const toggleClickThrough = useCallback(async () => {
    const next = !clickThrough;
    setClickThrough(next);
    try {
      await invoke("set_click_through", { label: "overlay", enabled: next });
    } catch { /* ignore */ }
  }, [clickThrough]);

  const closeOverlay = useCallback(async () => {
    try {
      await invoke("hide_overlay");
    } catch { /* ignore */ }
  }, []);

  if (!m) {
    return <div className="overlay"><div className="overlay-loading">FluxPanel</div></div>;
  }

  const cpu = m.cpu_total.toFixed(1);
  const g = m.gpu;
  const gpuUtil = g.present && g.utilization_pct != null ? g.utilization_pct.toFixed(0) + "%" : "--";
  const gpuTemp = g.temperature_c != null ? g.temperature_c.toFixed(0) + "\u00B0C" : "--";
  const ramPct = m.ram_total > 0 ? (m.ram_used / m.ram_total * 100).toFixed(0) : "0";
  const netRx = fmtBytes(m.network_rx) + "/s";
  const netTx = fmtBytes(m.network_tx) + "/s";

  return (
    <div className="overlay">
      <div className="overlay-grid">
        <div className="overlay-item">
          <span className="overlay-label">CPU</span>
          <span className="overlay-value" style={{ color: parseFloat(cpu) > 80 ? "#f43f5e" : "#10b981" }}>{cpu}%</span>
        </div>
        <div className="overlay-item">
          <span className="overlay-label">GPU</span>
          <span className="overlay-value" style={{ color: "#a78bfa" }}>{gpuUtil}</span>
        </div>
        <div className="overlay-item">
          <span className="overlay-label">TEMP</span>
          <span className="overlay-value" style={{ color: gpuTemp !== "--" && parseFloat(gpuTemp) > 75 ? "#f59e0b" : "#06b6d4" }}>{gpuTemp}</span>
        </div>
        <div className="overlay-item">
          <span className="overlay-label">RAM</span>
          <span className="overlay-value" style={{ color: parseInt(ramPct) > 85 ? "#f43f5e" : "#14b8a6" }}>{ramPct}%</span>
        </div>
        <div className="overlay-item">
          <span className="overlay-label">&darr;</span>
          <span className="overlay-value-sm">{netRx}</span>
        </div>
        <div className="overlay-item">
          <span className="overlay-label">&uarr;</span>
          <span className="overlay-value-sm">{netTx}</span>
        </div>
      </div>
      <div className="overlay-actions">
        <button className="overlay-btn" onClick={toggleClickThrough} title={clickThrough ? "Click-through mode" : "Interactive mode"}>
          {clickThrough ? "\u2299" : "\u25CE"}
        </button>
        <button className="overlay-btn" onClick={closeOverlay} title="Close overlay">&#x2715;</button>
      </div>
    </div>
  );
}
