import { useNotifications } from "../contexts/notifications";
import { cn } from "../lib/utils";

const COOLDOWN_OPTIONS = [
  { label: "30s", value: 30 },
  { label: "1m", value: 60 },
  { label: "2m", value: 120 },
  { label: "5m", value: 300 },
];

function Slider({
  label,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div
        className="flex justify-between text-sm mb-1"
        style={{ color: "var(--color-text)" }}
      >
        <span>{label}</span>
        <span style={{ color: "var(--color-accent)" }}>
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-current"
        style={{ accentColor: "var(--color-accent)" }}
      />
      <div
        className="flex justify-between text-[10px] mt-0.5"
        style={{ color: "var(--color-text-dim)" }}
      >
        <span>
          {min}
          {unit}
        </span>
        <span>
          {max}
          {unit}
        </span>
      </div>
    </div>
  );
}

export function NotificationSettings({ className = "" }: { className?: string }) {
  const { thresholds, updateThresholds } = useNotifications();

  return (
    <div
      className={cn("rounded-xl border p-4 space-y-5", className)}
      style={{
        background: "var(--color-bg-card)",
        borderColor: "var(--color-border)",
      }}
    >
      <h2
        className="text-sm font-semibold tracking-wide"
        style={{ color: "var(--color-text)" }}
      >
        Notification Thresholds
      </h2>

      <Slider
        label="CPU Usage"
        value={thresholds.cpuPercent}
        min={50}
        max={100}
        unit="%"
        onChange={(v) => updateThresholds({ cpuPercent: v })}
      />

      <Slider
        label="GPU Temperature"
        value={thresholds.gpuTemp}
        min={60}
        max={100}
        unit="°C"
        onChange={(v) => updateThresholds({ gpuTemp: v })}
      />

      <Slider
        label="Disk Free Space"
        value={thresholds.diskFreePercent}
        min={1}
        max={20}
        unit="%"
        onChange={(v) => updateThresholds({ diskFreePercent: v })}
      />

      <div
        className="flex items-center justify-between rounded-lg px-3 py-2"
        style={{ background: "var(--color-bg)" }}
      >
        <div>
          <div className="text-sm" style={{ color: "var(--color-text)" }}>
            Network Disconnect Alert
          </div>
          <div className="text-[11px]" style={{ color: "var(--color-text-dim)" }}>
            Notify when no network activity detected
          </div>
        </div>
        <button
          onClick={() => updateThresholds({ networkDisconnected: !thresholds.networkDisconnected })}
          className={cn(
            "relative h-6 w-11 rounded-full transition-colors",
          )}
          style={{
            background: thresholds.networkDisconnected ? "var(--color-accent)" : "var(--color-border)",
          }}
        >
          <span
            className={cn(
              "absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform",
            )}
            style={{
              transform: thresholds.networkDisconnected ? "translateX(20px)" : "translateX(0)",
            }}
          />
        </button>
      </div>

      <div
        className="flex items-center justify-between rounded-lg px-3 py-2"
        style={{ background: "var(--color-bg)" }}
      >
        <div>
          <div className="text-sm" style={{ color: "var(--color-text)" }}>
            Memory Leak Detection
          </div>
          <div className="text-[11px]" style={{ color: "var(--color-text-dim)" }}>
            Alert on sustained RAM growth with low CPU
          </div>
        </div>
        <button
          onClick={() => updateThresholds({ memoryLeakEnabled: !thresholds.memoryLeakEnabled })}
          className="relative h-6 w-11 rounded-full transition-colors"
          style={{
            background: thresholds.memoryLeakEnabled ? "var(--color-accent)" : "var(--color-border)",
          }}
        >
          <span
            className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform"
            style={{
              transform: thresholds.memoryLeakEnabled ? "translateX(20px)" : "translateX(0)",
            }}
          />
        </button>
      </div>

      <div>
        <div
          className="text-sm mb-2"
          style={{ color: "var(--color-text)" }}
        >
          Alert Cooldown
        </div>
        <div className="flex gap-2">
          {COOLDOWN_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => updateThresholds({ cooldownSecs: opt.value })}
              className="flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
              style={{
                background:
                  thresholds.cooldownSecs === opt.value
                    ? "var(--color-accent-bg)"
                    : "transparent",
                color:
                  thresholds.cooldownSecs === opt.value
                    ? "var(--color-accent)"
                    : "var(--color-text-muted)",
                border: "1px solid",
                borderColor:
                  thresholds.cooldownSecs === opt.value
                    ? "var(--color-accent)"
                    : "var(--color-border)",
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
