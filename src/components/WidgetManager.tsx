import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";

const WIDGETS = [
  { label: "widget-cpu", route: "widget/cpu", defaultX: 40, defaultY: 40, w: 200, h: 95 },
  { label: "widget-gpu", route: "widget/gpu", defaultX: 260, defaultY: 40, w: 200, h: 95 },
  { label: "widget-ram", route: "widget/ram", defaultX: 480, defaultY: 40, w: 200, h: 95 },
];

export default function WidgetManager() {
  useEffect(() => {
    (async () => {
      let positions: Record<string, { x: number; y: number }> = {};
      try {
        positions = JSON.parse(await invoke("load_widget_config"));
      } catch { /* first run */ }

      for (const w of WIDGETS) {
        const pos = positions[w.label] || { x: w.defaultX, y: w.defaultY };
        try {
          await invoke("create_widget_window", {
            label: w.label,
            route: w.route,
            x: pos.x,
            y: pos.y,
            w: w.w,
            h: w.h,
          });
        } catch (e) {
          console.error(`Failed to create widget ${w.label}:`, e);
        }
      }
    })();
  }, []);

  return null;
}
