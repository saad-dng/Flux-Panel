import { useMemo } from "react";
import type { MetricsUpdate } from "../types/metrics";

export interface HealthScoreResult {
  score: number;
  label: "Excellent" | "Good" | "Fair" | "Poor";
  subscores: {
    temperature: number;
    storage: number;
    ram: number;
    background: number;
    diskHealth: number;
  };
  details: string[];
}

function scoreLabel(score: number): HealthScoreResult["label"] {
  if (score >= 90) return "Excellent";
  if (score >= 70) return "Good";
  if (score >= 40) return "Fair";
  return "Poor";
}

export function useHealthScore(metrics: MetricsUpdate): HealthScoreResult {
  return useMemo(() => {
    const details: string[] = [];

    const gpuTemp =
      metrics.gpu?.temperature_c != null
        ? Math.max(0, 100 - metrics.gpu.temperature_c)
        : 100;
    const temperature = gpuTemp;
    if (gpuTemp < 70) details.push(`GPU temperature is high (${metrics.gpu.temperature_c?.toFixed(0)}°C)`);

    const minFreePct =
      metrics.disks.length > 0
        ? Math.min(
            ...metrics.disks.map(
              (d) => (d.total > 0 ? ((d.total - d.used) / d.total) * 100 : 100),
            ),
          )
        : 100;
    const storage = minFreePct;
    if (minFreePct < 10) details.push(`Low disk space: ${minFreePct.toFixed(1)}% free`);

    const commitLimit = metrics.ram_total * 1.5;
    const ramScore = Math.max(
      0,
      100 -
        ((metrics.ram_total > 0
          ? (metrics.ram_used / metrics.ram_total) * 80
          : 0) +
          (commitLimit > 0
            ? (metrics.ram_committed / commitLimit) * 20
            : 0)),
    );
    const ram = ramScore;
    if (ramScore < 50) details.push(`RAM pressure is high (${(metrics.ram_total > 0 ? (metrics.ram_used / metrics.ram_total) * 100 : 0).toFixed(0)}% used)`);

    const bgCount = metrics.processes.filter(
      (p) => p.cpu < 1 && p.memory < 50 * 1024 * 1024,
    ).length;
    const bg = Math.max(0, 100 - Math.max(0, bgCount - 30) * 2);
    if (bgCount > 40) details.push(`High background process count (${bgCount})`);

    const anyPredicted = metrics.disk_smart.some((d) => d.predicted);
    const diskHealth = anyPredicted ? 0 : 100;
    if (anyPredicted) details.push("Disk failure predicted by S.M.A.R.T.");

    const score =
      temperature * 0.15 +
      storage * 0.20 +
      ram * 0.30 +
      bg * 0.15 +
      diskHealth * 0.20;

    return {
      score: Math.round(Math.max(0, Math.min(100, score))),
      label: scoreLabel(score),
      subscores: { temperature, storage, ram, background: bg, diskHealth },
      details,
    };
  }, [metrics]);
}
