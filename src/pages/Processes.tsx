import { useEffect, useState, useMemo, useRef } from "react";
import type { MetricsUpdate, ProcessInfoExt } from "../types/metrics";

const PROTECTED = new Set([
  "smss.exe", "csrss.exe", "wininit.exe", "services.exe",
  "lsass.exe", "winlogon.exe", "svchost.exe", "System", "Idle",
]);

type SortKey = "name" | "pid" | "cpu" | "memory" | "disk_read_bytes" | "disk_write_bytes" | "publisher";

const COLUMNS: { key: SortKey; label: string; numeric: boolean }[] = [
  { key: "name", label: "Name", numeric: false },
  { key: "pid", label: "PID", numeric: true },
  { key: "cpu", label: "CPU%", numeric: true },
  { key: "memory", label: "RAM", numeric: true },
  { key: "disk_read_bytes", label: "Disk Read", numeric: true },
  { key: "disk_write_bytes", label: "Disk Write", numeric: true },
  { key: "publisher", label: "Publisher", numeric: false },
];

function fmtBytes(v: number): string {
  if (v === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(v) / Math.log(1024)), units.length - 1);
  return (v / 1024 ** i).toFixed(i > 0 ? 1 : 0) + " " + units[i];
}

export default function ProcessesPage() {
  const [processes, setProcesses] = useState<ProcessInfoExt[]>([]);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("cpu");
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedPid, setSelectedPid] = useState<number | null>(null);
  const [confirmPid, setConfirmPid] = useState<number | null>(null);
  const [killMsg, setKillMsg] = useState<{ ok: string } | { err: string } | null>(null);

  const prevRef = useRef<Map<number, { read: number; write: number; time: number }>>(new Map());
  const [diskRates, setDiskRates] = useState<Map<number, { readKbps: number; writeKbps: number }>>(new Map());

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      unlisten = await listen<MetricsUpdate>("metrics-update", (e) => {
        const procs = e.payload.processes_ext ?? [];
        setProcesses(procs);

        const now = Date.now();
        const prev = prevRef.current;
        const rates = new Map<number, { readKbps: number; writeKbps: number }>();
        for (const p of procs) {
          const prevEntry = prev.get(p.pid);
          if (prevEntry) {
            const dt = (now - prevEntry.time) / 1000;
            rates.set(p.pid, {
              readKbps: dt > 0 ? Math.max(0, (p.disk_read_bytes - prevEntry.read) / dt / 1024) : 0,
              writeKbps: dt > 0 ? Math.max(0, (p.disk_write_bytes - prevEntry.write) / dt / 1024) : 0,
            });
          }
          prev.set(p.pid, { read: p.disk_read_bytes, write: p.disk_write_bytes, time: now });
        }
        setDiskRates(rates);
      });
    })();
    return () => { unlisten?.(); };
  }, []);

  const filtered = useMemo(() => {
    let list = processes;
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) => p.name.toLowerCase().includes(q) || String(p.pid).includes(q)
      );
    }
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "name":
          cmp = a.name.localeCompare(b.name);
          break;
        case "pid":
          cmp = a.pid - b.pid;
          break;
        case "cpu":
          cmp = a.cpu - b.cpu;
          break;
        case "memory":
          cmp = a.memory - b.memory;
          break;
        case "disk_read_bytes":
          cmp = a.disk_read_bytes - b.disk_read_bytes;
          break;
        case "disk_write_bytes":
          cmp = a.disk_write_bytes - b.disk_write_bytes;
          break;
        case "publisher":
          cmp = (a.publisher ?? "").localeCompare(b.publisher ?? "");
          break;
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [processes, search, sortKey, sortAsc]);

  const selectedProcess = useMemo(
    () => processes.find((p) => p.pid === selectedPid) ?? null,
    [processes, selectedPid]
  );

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      const isNumeric = COLUMNS.find((c) => c.key === key)?.numeric ?? false;
      setSortAsc(isNumeric ? false : true);
    }
  }

  function sortArrow(key: SortKey): string {
    if (sortKey !== key) return "";
    return sortAsc ? " ▲" : " ▼";
  }

  async function handleKill(pid: number) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("kill_process", { pid });
      setConfirmPid(null);
      setKillMsg({ ok: `Process ${pid} terminated` });
      setTimeout(() => setKillMsg(null), 3000);
    } catch (err) {
      setConfirmPid(null);
      setKillMsg({ err: String(err) });
      setTimeout(() => setKillMsg(null), 5000);
    }
  }

  const killTarget = confirmPid != null ? processes.find((p) => p.pid === confirmPid) ?? null : null;

  const thClass =
    "sticky top-0 cursor-pointer select-none px-2 py-1.5 text-left text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap";
  const tdClass = "px-2 py-1 text-[11px] whitespace-nowrap";

  return (
    <div>
      <h1
        className="mb-3 text-lg font-semibold"
        style={{ color: "var(--color-text)" }}
      >
        Processes
      </h1>

      {/* Kill feedback */}
      {killMsg && (
        <div
          className="mb-2 rounded-lg px-3 py-1.5 text-xs"
          style={{
            background: "err" in killMsg ? "rgba(239,68,68,0.15)" : "rgba(34,197,94,0.15)",
            color: "err" in killMsg ? "rgb(239,68,68)" : "rgb(34,197,94)",
            border: "1px solid",
            borderColor: "err" in killMsg ? "rgba(239,68,68,0.3)" : "rgba(34,197,94,0.3)",
          }}
        >
          {"err" in killMsg ? killMsg.err : killMsg.ok}
        </div>
      )}

      {/* Search */}
      <div className="mb-2">
        <input
          type="text"
          placeholder="Search by name or PID"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none"
          style={{
            background: "var(--color-bg-card)",
            color: "var(--color-text)",
            borderColor: "var(--color-border)",
          }}
        />
      </div>

      {/* Table wrapper */}
      <div
        className="overflow-auto rounded-lg border"
        style={{
          borderColor: "var(--color-border)",
          maxHeight: selectedProcess ? "calc(100vh - 340px)" : "calc(100vh - 240px)",
        }}
      >
        <table
          className="w-full table-auto border-collapse"
          style={{ fontSize: 11 }}
        >
          <thead>
            <tr style={{ background: "var(--color-bg-card)" }}>
              {COLUMNS.map((col) => (
                <th
                  key={col.key}
                  className={thClass}
                  onClick={() => toggleSort(col.key)}
                  style={{ color: "var(--color-text-dim)", borderBottom: "1px solid var(--color-border)" }}
                >
                  {col.label}
                  {sortArrow(col.key)}
                </th>
              ))}
              <th
                className={thClass}
                style={{ color: "var(--color-text-dim)", borderBottom: "1px solid var(--color-border)" }}
              >
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td
                  colSpan={COLUMNS.length + 1}
                  className="px-2 py-8 text-center text-xs"
                  style={{ color: "var(--color-text-dim)" }}
                >
                  {search.trim()
                    ? "No processes match your search"
                    : "No process data available"}
                </td>
              </tr>
            )}
            {filtered.map((p, i) => {
              const isProtected = PROTECTED.has(p.name);
              const rate = diskRates.get(p.pid);
              return (
                <tr
                  key={p.pid}
                  className="transition-colors"
                  style={{
                    background:
                      selectedPid === p.pid
                        ? "rgba(59,130,246,0.08)"
                        : i % 2 === 0
                          ? "var(--color-bg-card)"
                          : "transparent",
                  }}
                  onMouseEnter={(e) => {
                    if (selectedPid !== p.pid) {
                      e.currentTarget.style.background = "rgba(255,255,255,0.03)";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (selectedPid !== p.pid) {
                      e.currentTarget.style.background =
                        i % 2 === 0 ? "var(--color-bg-card)" : "transparent";
                    }
                  }}
                  onDoubleClick={() => setSelectedPid(selectedPid === p.pid ? null : p.pid)}
                >
                  <td className={tdClass} style={{ color: "var(--color-text)", maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis" }}>
                    {isProtected && (
                      <span
                        className="mr-1 inline-block text-[10px]"
                        title="Protected system process"
                      >
                        🛡️
                      </span>
                    )}
                    {p.name}
                  </td>
                  <td className={tdClass} style={{ color: "var(--color-text-muted)" }}>
                    {p.pid}
                  </td>
                  <td className={tdClass} style={{ color: "var(--color-sky)" }}>
                    {p.cpu.toFixed(1)}
                  </td>
                  <td className={tdClass} style={{ color: "var(--color-text)" }}>
                    {fmtBytes(p.memory)}
                  </td>
                  <td className={tdClass} style={{ color: "var(--color-text-muted)" }}>
                    {rate != null ? `${rate.readKbps < 0.1 ? "<0.1" : rate.readKbps.toFixed(1)} KB/s` : fmtBytes(p.disk_read_bytes)}
                  </td>
                  <td className={tdClass} style={{ color: "var(--color-text-muted)" }}>
                    {rate != null ? `${rate.writeKbps < 0.1 ? "<0.1" : rate.writeKbps.toFixed(1)} KB/s` : fmtBytes(p.disk_write_bytes)}
                  </td>
                  <td className={tdClass} style={{ color: "var(--color-text-dim)", maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis" }}>
                    {p.publisher ?? "—"}
                  </td>
                  <td className={tdClass}>
                    <button
                      disabled={isProtected}
                      onClick={() => setConfirmPid(p.pid)}
                      className="rounded px-2 py-0.5 text-[10px] font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
                      style={{
                        background: isProtected
                          ? "var(--color-border)"
                          : "rgba(239,68,68,0.15)",
                        color: isProtected
                          ? "var(--color-text-dim)"
                          : "rgb(239,68,68)",
                        border: "1px solid",
                        borderColor: isProtected
                          ? "transparent"
                          : "rgba(239,68,68,0.3)",
                      }}
                    >
                      {isProtected ? "Protected" : "Kill"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Details panel */}
      {selectedProcess && (
        <div
          className="mt-2 rounded-lg border p-3"
          style={{
            background: "var(--color-bg-card)",
            borderColor: "var(--color-border)",
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: "var(--color-text-dim)" }}
            >
              Process Details
            </span>
            <button
              onClick={() => setSelectedPid(null)}
              className="rounded px-2 py-0.5 text-[11px] transition-colors"
              style={{
                color: "var(--color-text-dim)",
                background: "var(--color-border)",
              }}
            >
              Close
            </button>
          </div>
          <div
            className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs"
            style={{ color: "var(--color-text)" }}
          >
            <DetailRow label="Name" value={selectedProcess.name} />
            <DetailRow label="PID" value={String(selectedProcess.pid)} />
            <DetailRow
              label="CPU%"
              value={`${selectedProcess.cpu.toFixed(1)}%`}
              valueColor="var(--color-sky)"
            />
            <DetailRow
              label="RAM"
              value={fmtBytes(selectedProcess.memory)}
            />
            <DetailRow
              label="Disk Read"
              value={fmtBytes(selectedProcess.disk_read_bytes)}
            />
            <DetailRow
              label="Disk Write"
              value={fmtBytes(selectedProcess.disk_write_bytes)}
            />
            <DetailRow
              label="Publisher"
              value={selectedProcess.publisher ?? "—"}
            />
          </div>
        </div>
      )}

      {/* Confirm kill modal */}
      {confirmPid != null && killTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: "rgba(0,0,0,0.5)" }}
          onClick={() => setConfirmPid(null)}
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
              Kill Process
            </p>
            <p
              className="mb-4 text-xs leading-relaxed"
              style={{ color: "var(--color-text-muted)" }}
            >
              Are you sure you want to kill{" "}
              <span style={{ color: "var(--color-text)" }}>
                {killTarget.name}
              </span>{" "}
              (PID: {killTarget.pid})?
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmPid(null)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
                style={{
                  background: "var(--color-border)",
                  color: "var(--color-text)",
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => handleKill(confirmPid)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-white transition-colors"
                style={{ background: "rgb(239,68,68)" }}
              >
                Kill
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailRow({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <div className="flex items-baseline gap-2">
      <span style={{ color: "var(--color-text-dim)" }}>{label}</span>
      <span style={{ color: valueColor ?? "var(--color-text)" }}>{value}</span>
    </div>
  );
}
