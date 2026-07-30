import { useEffect, useState } from "react";
import { useTheme, type ThemeName } from "../contexts/theme";
import type { MetricsUpdate, SensorDiagnostic } from "../types/metrics";
import { NotificationSettings } from "../components/NotificationSettings";

const THEME_LABELS: Record<ThemeName, string> = {
  dark: "Dark",
  light: "Light",
  oled: "OLED",
  cyberpunk: "Cyberpunk",
  matrix: "Matrix",
  synthwave: "Synthwave",
  glass: "Glass",
  nord: "Nord",
  catppuccin: "Catppuccin",
};

const THEME_PREVIEW: Record<ThemeName, string> = {
  dark: "var(--color-text)",
  light: "var(--color-text)",
  oled: "#00ff88",
  cyberpunk: "#ff00ff",
  matrix: "#00ff00",
  synthwave: "#f777da",
  glass: "#88ccff",
  nord: "#88c0d0",
  catppuccin: "#89b4fa",
};

export default function SettingsPage() {
  const { theme, setTheme, themes, accentColor, setAccentColor } = useTheme();
  const [sensors, setSensors] = useState<SensorDiagnostic[]>([]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      unlisten = await listen<MetricsUpdate>("metrics-update", (e) => {
        if (e.payload.sensors.length > 0) {
          setSensors(e.payload.sensors);
        }
      });
    })();
    return () => { unlisten?.(); };
  }, []);

  const detectedCount = sensors.filter((s) => s.detected).length;

  return (
    <div className="space-y-4">
      <h1 className="mb-2 text-lg font-semibold" style={{ color: "var(--color-text)" }}>Settings</h1>

      <NotificationSettings />

      {/* Theme Picker */}
      <div className="rounded-xl border p-4" style={{ background: "var(--color-bg-card)", borderColor: "var(--color-border)" }}>
        <div className="mb-3 text-sm font-medium" style={{ color: "var(--color-text)" }}>Theme</div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {themes.map((t) => (
            <button
              key={t}
              onClick={() => setTheme(t)}
              className="rounded-lg border px-3 py-2 text-xs font-medium transition-colors"
              style={{
                background: theme === t ? "var(--color-accent-bg)" : "var(--color-bg)",
                borderColor: theme === t ? "var(--color-accent)" : "var(--color-border)",
                color: theme === t ? "var(--color-accent)" : "var(--color-text-muted)",
              }}
            >
              <div className="mb-1 text-center text-base">{THEME_PREVIEW[t]}</div>
              {THEME_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      {/* Accent Color */}
      <div className="rounded-xl border p-4" style={{ background: "var(--color-bg-card)", borderColor: "var(--color-border)" }}>
        <div className="mb-3 text-sm font-medium" style={{ color: "var(--color-text)" }}>
          Custom Accent Color
          {accentColor && <span className="ml-2 text-xs font-normal" style={{ color: "var(--color-text-dim)" }}>({accentColor})</span>}
        </div>
        <div className="flex items-center gap-3">
          <input
            type="color"
            value={accentColor || "#38bdf8"}
            onChange={(e) => setAccentColor(e.target.value)}
            className="h-10 w-16 cursor-pointer rounded border"
            style={{ background: "var(--color-bg)", borderColor: "var(--color-border)" }}
          />
          <input
            type="text"
            value={accentColor}
            onChange={(e) => setAccentColor(e.target.value)}
            placeholder="#38bdf8"
            className="flex-1 rounded border bg-transparent px-3 py-1.5 text-xs outline-none"
            style={{ color: "var(--color-text)", borderColor: "var(--color-border)" }}
          />
          {accentColor && (
            <button
              onClick={() => setAccentColor("")}
              className="rounded px-3 py-1.5 text-xs font-medium transition-colors"
              style={{ background: "var(--color-border)", color: "var(--color-text-dim)" }}
            >
              Reset
            </button>
          )}
        </div>
        <div className="mt-2 text-[10px]" style={{ color: "var(--color-text-dim)" }}>
          Overrides the accent color for all themes. Leave empty to use the theme default.
        </div>
      </div>

      {/* Diagnostics */}
      <details className="rounded-xl border" style={{ background: "var(--color-bg-card)", borderColor: "var(--color-border)" }}>
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium transition-colors hover:opacity-80" style={{ color: "var(--color-text)" }}>
          Diagnostics
          {sensors.length > 0 && (
            <span className="ml-2 text-xs" style={{ color: "var(--color-text-dim)" }}>
              — {detectedCount}/{sensors.length} sensors detected
            </span>
          )}
        </summary>
        <div className="border-t px-4 pb-3 pt-2" style={{ borderColor: "var(--color-border)" }}>
          {sensors.length === 0 ? (
            <div className="py-4 text-center text-xs" style={{ color: "var(--color-text-dim)" }}>
              Waiting for data...
            </div>
          ) : (
            <div className="space-y-0.5">
              {sensors.map((s, i) => (
                <div key={i} className="flex items-center gap-3 rounded-lg px-3 py-2 text-xs" style={{ background: s.detected ? "var(--color-emerald)" + "0d" : "transparent" }}>
                  <span className="shrink-0 font-mono text-base" style={{ color: s.detected ? "var(--color-emerald)" : "var(--color-text-dim)" }}>
                    {s.detected ? "✓" : "✗"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium" style={{ color: "var(--color-text)" }}>{s.name}</div>
                    <div className="truncate" style={{ color: "var(--color-text-dim)" }}>
                      {s.source}
                      {s.note && !s.note.startsWith("Not") && !s.note.startsWith("Requires") && (
                        <span className="ml-1">— {s.note}</span>
                      )}
                    </div>
                  </div>
                  {s.note && (
                    <span className="hidden max-w-40 shrink-0 truncate text-right sm:inline" style={{ color: s.detected ? "var(--color-text-muted)" : "var(--color-rose)" }}>
                      {s.note}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
