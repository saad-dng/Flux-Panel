import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

interface StoredAchievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  unlocked: boolean;
  unlocked_at: number | null;
}

function fmtDate(ts: number | null): string {
  if (!ts) return "";
  return new Date(ts * 1000).toLocaleDateString();
}

const ICON_MAP: Record<string, string> = {
  "clock": "⏰",
  "calendar": "📅",
  "flame": "🔥",
  "thermometer": "🌡️",
  "trophy": "🏆",
  "star": "⭐",
  "memory-stick": "🧠",
  "hard-drive": "💾",
  "list": "📋",
  "lightbulb": "💡",
};

export default function AchievementsPage() {
  const [achievements, setAchievements] = useState<StoredAchievement[]>([]);

  useEffect(() => {
    loadAchievements();
    const interval = setInterval(loadAchievements, 5000);
    return () => clearInterval(interval);
  }, []);

  const loadAchievements = async () => {
    try {
      const a = await invoke<StoredAchievement[]>("get_achievements");
      setAchievements(a);
    } catch { /* ignore */ }
  };

  const unlocked = achievements.filter((a) => a.unlocked).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="mb-2 text-lg font-semibold" style={{ color: "var(--color-text)" }}>Achievements</h1>
        <div className="text-xs" style={{ color: "var(--color-text-dim)" }}>
          {unlocked}/{achievements.length} unlocked
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {achievements.map((a) => (
          <div
            key={a.id}
            className="rounded-xl border p-4 transition-colors"
            style={{
              background: a.unlocked ? "var(--color-bg-card)" : "var(--color-bg)",
              borderColor: a.unlocked ? "var(--color-border)" : "var(--color-border)",
              opacity: a.unlocked ? 1 : 0.5,
            }}
          >
            <div className="flex items-start gap-3">
              <span className="text-2xl">{ICON_MAP[a.icon] || "🏅"}</span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium" style={{ color: a.unlocked ? "var(--color-text)" : "var(--color-text-dim)" }}>
                  {a.name}
                </div>
                <div className="text-xs mt-0.5" style={{ color: "var(--color-text-muted)" }}>
                  {a.description}
                </div>
                {a.unlocked && a.unlocked_at && (
                  <div className="text-[10px] mt-1" style={{ color: "var(--color-emerald)" }}>
                    Unlocked {fmtDate(a.unlocked_at)}
                  </div>
                )}
                {!a.unlocked && (
                  <div className="text-[10px] mt-1" style={{ color: "var(--color-text-dim)" }}>
                    Locked
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
