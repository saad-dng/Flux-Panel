import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { MetricsUpdate } from "../types/metrics";

export interface ThresholdConfig {
  cpuPercent: number;
  cpuDuration: number;
  gpuTemp: number;
  diskFreePercent: number;
  networkDisconnected: boolean;
  memoryLeakEnabled: boolean;
  cooldownSecs: number;
}

export interface AlertLogEntry {
  id: string;
  timestamp: number;
  message: string;
}

const STORAGE_KEY = "fluxpanel-notification-thresholds";

const DEFAULT_THRESHOLDS: ThresholdConfig = {
  cpuPercent: 90,
  cpuDuration: 5,
  gpuTemp: 85,
  diskFreePercent: 5,
  networkDisconnected: true,
  memoryLeakEnabled: true,
  cooldownSecs: 60,
};

function loadThresholds(): ThresholdConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_THRESHOLDS, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return { ...DEFAULT_THRESHOLDS };
}

function saveThresholds(t: ThresholdConfig) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(t));
}

interface NotifCtx {
  thresholds: ThresholdConfig;
  updateThresholds: (patch: Partial<ThresholdConfig>) => void;
  alertLog: AlertLogEntry[];
}

const Ctx = createContext<NotifCtx>(null!);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [thresholds, setThresholds] = useState<ThresholdConfig>(loadThresholds);
  const [alertLog, setAlertLog] = useState<AlertLogEntry[]>([]);

  const cooldowns = useRef<Map<string, number>>(new Map());
  const ramHistory = useRef<{ ram: number; cpu: number; ts: number }[]>([]);

  const updateThresholds = useCallback((patch: Partial<ThresholdConfig>) => {
    setThresholds((prev) => {
      const next = { ...prev, ...patch };
      saveThresholds(next);
      return next;
    });
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        unlisten = await listen<MetricsUpdate>("metrics-update", (e) => {
          checkThresholds(e.payload);
        });
      } catch {
        // event system not available
      }
    })();
    return () => { unlisten?.(); };
  }, [thresholds]);

  async function sendAlert(id: string, message: string) {
    const now = Date.now();
    const last = cooldowns.current.get(id) ?? 0;
    if (now - last < thresholds.cooldownSecs * 1000) return;
    cooldowns.current.set(id, now);

    setAlertLog((prev) => [{ id, timestamp: now, message }, ...prev].slice(0, 200));

    try {
      const notif = await import("@tauri-apps/plugin-notification");
      if (notif.isPermissionGranted) {
        const granted = await notif.isPermissionGranted();
        if (!granted) {
          const perm = await notif.requestPermission();
          if (perm !== "granted") return;
        }
      }
      notif.sendNotification({ title: "FluxPanel Alert", body: message });
    } catch {
      // notification plugin not available
    }
  }

  function checkThresholds(m: MetricsUpdate) {
    const t = thresholds;

    if (m.cpu_total >= t.cpuPercent) {
      sendAlert("cpu-high", `CPU usage at ${m.cpu_total.toFixed(1)}% (threshold: ${t.cpuPercent}%)`);
    }

    if (m.gpu?.temperature_c != null && m.gpu.temperature_c >= t.gpuTemp) {
      sendAlert("gpu-temp", `GPU temperature at ${m.gpu.temperature_c.toFixed(0)}°C (threshold: ${t.gpuTemp}°C)`);
    }

    if (m.disks.length > 0) {
      const minFree = Math.min(...m.disks.map((d) => d.total > 0 ? ((d.total - d.used) / d.total) * 100 : 100));
      if (minFree < t.diskFreePercent) {
        sendAlert("disk-low", `Disk space critically low: ${minFree.toFixed(1)}% free (threshold: ${t.diskFreePercent}%)`);
      }
    }

    if (t.networkDisconnected && m.network_rx === 0 && m.network_tx === 0) {
      sendAlert("network-idle", "Network appears disconnected — no activity detected");
    }

    if (t.memoryLeakEnabled) {
      const now = Date.now();
      ramHistory.current.push({ ram: m.ram_used, cpu: m.cpu_total, ts: now });
      ramHistory.current = ramHistory.current.filter((h) => now - h.ts < 30000);

      if (ramHistory.current.length > 5) {
        const oldest = ramHistory.current[0];
        const latest = ramHistory.current[ramHistory.current.length - 1];
        const avgCpu =
          ramHistory.current.reduce((s, h) => s + h.cpu, 0) / ramHistory.current.length;
        const ramDelta = latest.ram - oldest.ram;

        if (ramDelta > m.ram_total * 0.05 && avgCpu < 20) {
          const mbGain = (ramDelta / (1024 * 1024)).toFixed(0);
          sendAlert("memory-leak", `Potential memory leak detected — RAM increased by ${mbGain} MB in 30s with low CPU activity`);
        }
      }
    }
  }

  return (
    <Ctx.Provider value={{ thresholds, updateThresholds, alertLog }}>
      {children}
    </Ctx.Provider>
  );
}

export function useNotifications() {
  return useContext(Ctx);
}
