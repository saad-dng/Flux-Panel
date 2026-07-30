import { useEffect, useState, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";

interface SessionEvent {
  timestamp: number;
  event_type: string;
  message: string;
  severity: string;
}

function fmtTime(ts: number): string {
  return new Date(ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function fmtDate(ts: number): string {
  return new Date(ts * 1000).toLocaleDateString();
}

function severityColor(sev: string): string {
  switch (sev) {
    case "warning": return "var(--color-amber)";
    case "error": return "var(--color-rose)";
    case "success": return "var(--color-emerald)";
    default: return "var(--color-text-muted)";
  }
}

function eventIcon(eventType: string): string {
  if (eventType.includes("session")) return "●";
  if (eventType.includes("cpu")) return "⚡";
  if (eventType.includes("gpu") || eventType.includes("temp")) return "🌡️";
  if (eventType.includes("benchmark")) return "📊";
  if (eventType.includes("achievement")) return "🏆";
  if (eventType.includes("insight")) return "💡";
  if (eventType.includes("process")) return "📋";
  return "•";
}

export default function TimelinePage() {
  const [events, setEvents] = useState<SessionEvent[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadEvents();
    const interval = setInterval(loadEvents, 3000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [events]);

  const loadEvents = async () => {
    try {
      const e = await invoke<SessionEvent[]>("get_session_events");
      setEvents(e.reverse());
    } catch { /* ignore */ }
  };

  return (
    <div className="space-y-4">
      <h1 className="mb-2 text-lg font-semibold" style={{ color: "var(--color-text)" }}>Session Timeline</h1>

      <div
        ref={scrollRef}
        className="overflow-y-auto rounded-xl border"
        style={{
          background: "var(--color-bg-card)",
          borderColor: "var(--color-border)",
          maxHeight: "calc(100vh - 180px)",
        }}
      >
        {events.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs" style={{ color: "var(--color-text-dim)" }}>
            No events recorded yet
          </div>
        ) : (
          <div className="relative">
            <div className="absolute left-6 top-0 bottom-0 w-px" style={{ background: "var(--color-border)" }} />
            {events.map((ev, i) => {
              const dateStr = i === 0 || fmtDate(ev.timestamp) !== fmtDate(events[i - 1].timestamp) ? fmtDate(ev.timestamp) : null;
              return (
                <div key={i}>
                  {dateStr && (
                    <div className="sticky top-0 z-10 px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider" style={{ background: "var(--color-bg-card)", color: "var(--color-text-dim)" }}>
                      {dateStr}
                    </div>
                  )}
                  <div className="flex gap-3 px-4 py-2.5">
                    <div className="relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px]" style={{ background: severityColor(ev.severity) + "20", color: severityColor(ev.severity) }}>
                      {eventIcon(ev.event_type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-xs" style={{ color: "var(--color-text)" }}>{ev.message}</span>
                        <span className="shrink-0 text-[10px]" style={{ color: "var(--color-text-dim)" }}>{fmtTime(ev.timestamp)}</span>
                      </div>
                      <div className="text-[10px]" style={{ color: "var(--color-text-dim)" }}>
                        {ev.event_type.replace(/_/g, " ")}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
