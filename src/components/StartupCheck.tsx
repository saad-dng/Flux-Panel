import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

interface StartupCheckResult {
  webview2_ok: boolean;
  webview2_message: string;
  sqlite_writable: boolean;
  sqlite_message: string;
  admin_sensors_available: boolean;
  admin_sensors_message: string;
  is_admin: boolean;
}

export default function StartupCheck() {
  const [result, setResult] = useState<StartupCheckResult | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const r = await invoke<StartupCheckResult>("run_startup_checks");
        setResult(r);
        if (r.admin_sensors_available) {
          setDismissed(true);
        }
      } catch {
        setDismissed(true);
      }
    })();
  }, []);

  const hasIssues =
    result &&
    (!result.webview2_ok || !result.sqlite_writable);

  if (dismissed || !result || (!hasIssues && result.admin_sensors_available)) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-sm rounded-xl border p-4 shadow-2xl" style={{ background: "var(--color-bg-card)", borderColor: "var(--color-border)" }}>
      {!result.webview2_ok && (
        <div className="mb-2 flex items-start gap-2">
          <span className="text-base shrink-0">❌</span>
          <div className="text-xs" style={{ color: "var(--color-text)" }}>
            <strong>WebView2 Missing</strong>
            <p className="mt-0.5" style={{ color: "var(--color-text-muted)" }}>{result.webview2_message}</p>
          </div>
        </div>
      )}
      {!result.sqlite_writable && (
        <div className="mb-2 flex items-start gap-2">
          <span className="text-base shrink-0">❌</span>
          <div className="text-xs" style={{ color: "var(--color-text)" }}>
            <strong>Data Directory</strong>
            <p className="mt-0.5" style={{ color: "var(--color-text-muted)" }}>{result.sqlite_message}</p>
          </div>
        </div>
      )}
      {!result.admin_sensors_available && !result.is_admin && (
        <div className="mb-3 flex items-start gap-2">
          <span className="text-base shrink-0">⚠️</span>
          <div className="text-xs" style={{ color: "var(--color-text)" }}>
            <strong>Limited Sensor Access</strong>
            <p className="mt-0.5" style={{ color: "var(--color-text-muted)" }}>
              Not running as Administrator. Some sensor data may be unavailable. The app will function in degraded sensor mode.
            </p>
          </div>
        </div>
      )}
      <div className="flex justify-end gap-2">
        {!result.admin_sensors_available && !result.is_admin && (
          <button
            onClick={async () => {
              try { await invoke("relaunch_as_admin"); } catch { /* ignore */ }
            }}
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-white"
            style={{ background: "var(--color-accent)" }}
          >
            Relaunch as Admin
          </button>
        )}
        <button
          onClick={() => setDismissed(true)}
          className="rounded-lg px-3 py-1.5 text-xs font-medium"
          style={{ background: "var(--color-border)", color: "var(--color-text)" }}
        >
          {result.admin_sensors_available ? "OK" : "Continue Anyway"}
        </button>
      </div>
    </div>
  );
}
