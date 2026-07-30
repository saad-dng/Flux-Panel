import { useEffect, useState } from "react";
import type { StartupEntry } from "../types/metrics";

const SLOW_PATTERNS = [
  "java", "jre", "node", "electron",
  "update", "onedrive", "dropbox",
  "synctoy", "adobe", "creative",
];

function estimateImpact(entry: StartupEntry): string {
  const cmd = entry.command.toLowerCase();
  if (!cmd || cmd === "unknown") return "Unknown";
  if (SLOW_PATTERNS.some((p) => cmd.includes(p))) return "High";
  if (cmd.endsWith(".exe") || cmd.endsWith(".lnk")) return "Medium";
  return "Low";
}

function impactColor(impact: string): string {
  switch (impact) {
    case "High": return "var(--color-rose)";
    case "Medium": return "var(--color-amber)";
    case "Low": return "var(--color-emerald)";
    default: return "var(--color-text-dim)";
  }
}

export default function StartupAnalyzer() {
  const [entries, setEntries] = useState<StartupEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [backups, setBackups] = useState<string[]>([]);
  const [confirmDisable, setConfirmDisable] = useState<StartupEntry | null>(null);
  const [msg, setMsg] = useState<{ ok: string } | { err: string } | null>(null);

  const loadEntries = async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const data = await invoke<StartupEntry[]>("read_startup_entries");
      setEntries(data);
    } catch {
      /* error */
    } finally {
      setLoading(false);
    }
  };

  const loadBackups = async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const list = await invoke<string[]>("list_startup_backups");
      setBackups(list);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    loadEntries();
    loadBackups();
  }, []);

  const showMsg = (m: { ok: string } | { err: string }) => {
    setMsg(m);
    setTimeout(() => setMsg(null), "err" in m ? 5000 : 3000);
  };

  const handleToggle = async (entry: StartupEntry, enable: boolean) => {
    if (!enable) {
      setConfirmDisable(entry);
      return;
    }
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("toggle_startup_entry", { entry, enable: true });
      setEntries((prev) =>
        prev.map((e) => (e.name === entry.name ? { ...e, enabled: true } : e))
      );
      showMsg({ ok: `Enabled ${entry.name}` });
    } catch (err) {
      showMsg({ err: String(err) });
    }
  };

  const confirmToggleOff = async () => {
    if (!confirmDisable) return;
    const entry = confirmDisable;
    setConfirmDisable(null);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("toggle_startup_entry", { entry, enable: false });
      setEntries((prev) =>
        prev.map((e) => (e.name === entry.name ? { ...e, enabled: false } : e))
      );
      showMsg({ ok: `Disabled ${entry.name}. A backup has been saved.` });
    } catch (err) {
      showMsg({ err: String(err) });
    }
  };

  const handleRestore = async (backupPath: string) => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("restore_startup_backup", { backupPath });
      showMsg({ ok: `Restored from ${backupPath.split("\\").pop() || backupPath}` });
      loadEntries();
      loadBackups();
    } catch (err) {
      showMsg({ err: String(err) });
    }
  };

  const tdClass = "px-3 py-2 text-[11px] whitespace-nowrap";

  return (
    <div className="space-y-4">
      <h1
        className="text-lg font-semibold"
        style={{ color: "var(--color-text)" }}
      >
        Startup Analyzer
      </h1>

      {/* Feedback */}
      {msg && (
        <div
          className="rounded-lg px-3 py-1.5 text-xs"
          style={{
            background: "err" in msg ? "rgba(239,68,68,0.15)" : "rgba(34,197,94,0.15)",
            color: "err" in msg ? "rgb(239,68,68)" : "rgb(34,197,94)",
            border: "1px solid",
            borderColor: "err" in msg ? "rgba(239,68,68,0.3)" : "rgba(34,197,94,0.3)",
          }}
        >
          {"err" in msg ? msg.err : msg.ok}
        </div>
      )}

      {/* Table */}
      <div
        className="overflow-auto rounded-lg border"
        style={{ borderColor: "var(--color-border)" }}
      >
        <table className="w-full border-collapse" style={{ fontSize: 11 }}>
          <thead>
            <tr style={{ background: "var(--color-bg-card)" }}>
              {["Name", "Command", "Source", "Impact", "Status"].map((h) => (
                <th
                  key={h}
                  className="sticky top-0 px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider"
                  style={{
                    color: "var(--color-text-dim)",
                    borderBottom: "1px solid var(--color-border)",
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td
                  colSpan={5}
                  className="px-3 py-8 text-center text-xs"
                  style={{ color: "var(--color-text-dim)" }}
                >
                  Loading…
                </td>
              </tr>
            )}
            {!loading && entries.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-3 py-8 text-center text-xs"
                  style={{ color: "var(--color-text-dim)" }}
                >
                  No startup entries found
                </td>
              </tr>
            )}
            {entries.map((entry, i) => {
              const impact = estimateImpact(entry);
              return (
                <tr
                  key={entry.name + i}
                  className="transition-colors"
                  style={{
                    background: i % 2 === 0 ? "var(--color-bg-card)" : "transparent",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "rgba(255,255,255,0.03)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background =
                      i % 2 === 0 ? "var(--color-bg-card)" : "transparent";
                  }}
                >
                  <td className={tdClass} style={{ color: "var(--color-text)" }}>
                    {entry.name}
                  </td>
                  <td
                    className={tdClass}
                    style={{ color: "var(--color-text-muted)", maxWidth: 300, overflow: "hidden", textOverflow: "ellipsis" }}
                    title={entry.command}
                  >
                    {entry.command}
                  </td>
                  <td className={tdClass} style={{ color: "var(--color-text-dim)" }}>
                    {entry.source}
                  </td>
                  <td className={tdClass}>
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                      style={{
                        background: `${impactColor(impact)}1a`,
                        color: impactColor(impact),
                      }}
                    >
                      {impact}
                    </span>
                  </td>
                  <td className={tdClass}>
                    <button
                      onClick={() => handleToggle(entry, !entry.enabled)}
                      className="relative h-5 w-9 rounded-full transition-colors"
                      style={{
                        background: entry.enabled ? "var(--color-emerald)" : "var(--color-border)",
                      }}
                    >
                      <span
                        className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform"
                        style={{
                          transform: entry.enabled ? "translateX(16px)" : "translateX(0)",
                        }}
                      />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Backups section */}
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
          Backups
        </div>
        {backups.length === 0 ? (
          <div className="text-xs" style={{ color: "var(--color-text-dim)" }}>
            No backup files found
          </div>
        ) : (
          <div className="space-y-1">
            {backups.map((bp, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-lg px-3 py-2 text-xs"
                style={{ background: "var(--color-bg)" }}
              >
                <span
                  className="truncate"
                  style={{ color: "var(--color-text-muted)" }}
                  title={bp}
                >
                  {bp}
                </span>
                <button
                  onClick={() => handleRestore(bp)}
                  className="rounded px-2.5 py-1 text-[10px] font-medium transition-colors hover:opacity-80"
                  style={{
                    background: "rgba(59,130,246,0.15)",
                    color: "rgb(96,165,250)",
                    border: "1px solid rgba(59,130,246,0.3)",
                  }}
                >
                  Restore
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirm disable modal */}
      {confirmDisable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: "rgba(0,0,0,0.5)" }}
          onClick={() => setConfirmDisable(null)}
        >
          <div
            className="w-96 rounded-xl border p-5 shadow-2xl"
            style={{
              background: "var(--color-bg-card)",
              borderColor: "var(--color-border)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <p
              className="mb-1 text-sm font-semibold"
              style={{ color: "var(--color-text)" }}
            >
              Disable Startup Entry
            </p>
            <p
              className="mb-4 text-xs leading-relaxed"
              style={{ color: "var(--color-text-muted)" }}
            >
              Disable{" "}
              <span style={{ color: "var(--color-text)" }}>
                {confirmDisable.name}
              </span>{" "}
              from starting with Windows?
            </p>
            <p
              className="mb-4 text-[11px]"
              style={{ color: "var(--color-text-dim)" }}
            >
              A backup will be saved so you can restore later.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmDisable(null)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
                style={{
                  background: "var(--color-border)",
                  color: "var(--color-text)",
                }}
              >
                Cancel
              </button>
              <button
                onClick={confirmToggleOff}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-white transition-colors"
                style={{ background: "rgb(239,68,68)" }}
              >
                Disable
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
