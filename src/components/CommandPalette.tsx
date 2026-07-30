import { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme, type ThemeName } from "../contexts/theme";
import { invoke } from "@tauri-apps/api/core";

interface PaletteItem {
  id: string;
  label: string;
  description: string;
  icon: string;
  action: () => void;
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [confirmAction, setConfirmAction] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { theme, setTheme, themes } = useTheme();

  const buildItems = useCallback((): PaletteItem[] => {
    const items: PaletteItem[] = [
      { id: "nav-home", label: "Go to Home", description: "Navigate to Pulse dashboard", icon: "🏠", action: () => { setOpen(false); navigate("/"); } },
      { id: "nav-cpu", label: "Go to CPU", description: "CPU detail page", icon: "⚡", action: () => { setOpen(false); navigate("/cpu"); } },
      { id: "nav-gpu", label: "Go to GPU", description: "GPU detail page", icon: "🎮", action: () => { setOpen(false); navigate("/gpu"); } },
      { id: "nav-ram", label: "Go to RAM", description: "RAM detail page", icon: "🧠", action: () => { setOpen(false); navigate("/ram"); } },
      { id: "nav-storage", label: "Go to Storage", description: "Storage detail page", icon: "💾", action: () => { setOpen(false); navigate("/storage"); } },
      { id: "nav-network", label: "Go to Network", description: "Network detail page", icon: "🌐", action: () => { setOpen(false); navigate("/network"); } },
      { id: "nav-processes", label: "Go to Processes", description: "Process list page", icon: "📋", action: () => { setOpen(false); navigate("/processes"); } },
      { id: "nav-temperature", label: "Go to Temperature", description: "Temperature page", icon: "🌡️", action: () => { setOpen(false); navigate("/temperature"); } },
      { id: "nav-benchmark", label: "Go to Benchmark", description: "Run system benchmarks", icon: "📊", action: () => { setOpen(false); navigate("/benchmark"); } },
      { id: "nav-timeline", label: "Go to Timeline", description: "Session timeline", icon: "📜", action: () => { setOpen(false); navigate("/timeline"); } },
      { id: "nav-achievements", label: "Go to Achievements", description: "View achievements", icon: "🏆", action: () => { setOpen(false); navigate("/achievements"); } },
      { id: "nav-settings", label: "Go to Settings", description: "Application settings", icon: "⚙️", action: () => { setOpen(false); navigate("/settings"); } },
      { id: "nav-startup", label: "Go to Startup Analyzer", description: "Manage startup programs", icon: "🚀", action: () => { setOpen(false); navigate("/startup"); } },
      ...themes.map((t: ThemeName) => ({
        id: `theme-${t}`,
        label: `Switch to ${t.charAt(0).toUpperCase() + t.slice(1)} theme`,
        description: "Change the application theme",
        icon: "🎨",
        action: () => { setTheme(t); setOpen(false); },
      })),
      { id: "run-benchmark", label: "Run Benchmark", description: "Start CPU/RAM/Disk benchmark", icon: "📊", action: () => { setOpen(false); navigate("/benchmark"); } },
      { id: "export-json", label: "Export Data (JSON)", description: "Export metrics as JSON", icon: "📤", action: () => { setOpen(false); document.dispatchEvent(new CustomEvent("fluxpanel-export", { detail: "json" })); } },
      { id: "export-csv", label: "Export Data (CSV)", description: "Export metrics as CSV", icon: "📤", action: () => { setOpen(false); document.dispatchEvent(new CustomEvent("fluxpanel-export", { detail: "csv" })); } },
      { id: "restart", label: "Restart Application", description: "Restart FluxPanel", icon: "🔄", action: () => { setConfirmAction("restart"); } },
      { id: "shutdown", label: "Shutdown Application", description: "Close FluxPanel", icon: "⏻", action: () => { setConfirmAction("shutdown"); } },
    ];
    return items;
  }, [navigate, theme, setTheme, themes]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "p") {
        e.preventDefault();
        setOpen((v) => !v);
        setQuery("");
        setSelectedIdx(0);
        setConfirmAction(null);
      }
      if (e.key === "Escape" && open) {
        setOpen(false);
        setConfirmAction(null);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open]);

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  const items = buildItems();
  const filtered = items.filter((item) => {
    if (!query) return true;
    const q = query.toLowerCase();
    return item.label.toLowerCase().includes(q) || item.description.toLowerCase().includes(q) || item.id.toLowerCase().includes(q);
  });

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSelectedIdx((i) => Math.min(i + 1, filtered.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setSelectedIdx((i) => Math.max(i - 1, 0)); }
    if (e.key === "Enter" && filtered[selectedIdx]) {
      filtered[selectedIdx].action();
    }
  };

  const handleConfirm = async () => {
    if (confirmAction === "restart") {
      try { await invoke("restart_app"); } catch { /* ignore */ }
    } else if (confirmAction === "shutdown") {
      try { await invoke("shutdown_app"); } catch { /* ignore */ }
    }
    setConfirmAction(null);
    setOpen(false);
  };

  if (!open) return null;

  if (confirmAction) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center" style={{ background: "rgba(0,0,0,0.6)" }}>
        <div className="w-96 rounded-xl border p-5 shadow-2xl" style={{ background: "var(--color-bg-card)", borderColor: "var(--color-border)" }}>
          <p className="mb-1 text-sm font-semibold" style={{ color: "var(--color-text)" }}>Confirm</p>
          <p className="mb-4 text-xs leading-relaxed" style={{ color: "var(--color-text-muted)" }}>
            Are you sure you want to {confirmAction === "restart" ? "restart" : "shutdown"} FluxPanel?
          </p>
          <div className="flex justify-end gap-2">
            <button onClick={() => setConfirmAction(null)} className="rounded-lg px-3 py-1.5 text-xs font-medium" style={{ background: "var(--color-border)", color: "var(--color-text)" }}>Cancel</button>
            <button onClick={handleConfirm} className="rounded-lg px-3 py-1.5 text-xs font-medium text-white" style={{ background: confirmAction === "shutdown" ? "rgb(239,68,68)" : "var(--color-accent)" }}>
              {confirmAction === "restart" ? "Restart" : "Shutdown"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh]" onClick={() => setOpen(false)} style={{ background: "rgba(0,0,0,0.5)" }}>
      <div className="w-full max-w-lg rounded-xl border shadow-2xl overflow-hidden" style={{ background: "var(--color-bg-card)", borderColor: "var(--color-border)" }} onClick={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          type="text"
          placeholder="Search commands, pages, themes..."
          value={query}
          onChange={(e) => { setQuery(e.target.value); setSelectedIdx(0); }}
          onKeyDown={handleKeyDown}
          className="w-full border-b bg-transparent px-4 py-3 text-sm outline-none"
          style={{ color: "var(--color-text)", borderColor: "var(--color-border)" }}
        />
        <div className="max-h-80 overflow-y-auto">
          {filtered.length === 0 && (
            <div className="px-4 py-6 text-center text-xs" style={{ color: "var(--color-text-dim)" }}>No results</div>
          )}
          {filtered.map((item, i) => (
            <button
              key={item.id}
              onClick={item.action}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors"
              style={{
                background: i === selectedIdx ? "var(--color-accent-bg)" : "transparent",
                color: i === selectedIdx ? "var(--color-accent)" : "var(--color-text)",
              }}
              onMouseEnter={() => setSelectedIdx(i)}
            >
              <span className="text-base">{item.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{item.label}</div>
                <div className="text-[11px] truncate" style={{ color: "var(--color-text-dim)" }}>{item.description}</div>
              </div>
            </button>
          ))}
        </div>
        <div className="border-t px-4 py-2 text-[10px]" style={{ color: "var(--color-text-dim)", borderColor: "var(--color-border)" }}>
          ↑↓ Navigate · Enter Select · Esc Close
        </div>
      </div>
    </div>
  );
}
