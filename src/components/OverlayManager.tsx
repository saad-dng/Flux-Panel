import { useEffect } from "react";
import { register, unregister } from "@tauri-apps/plugin-global-shortcut";
import { invoke } from "@tauri-apps/api/core";

export default function OverlayManager() {
  useEffect(() => {
    (async () => {
      try {
        await register("Ctrl+Shift+O", async (event) => {
          if (event.state !== "Pressed") return;
          try {
            await invoke("toggle_overlay");
          } catch (e) {
            console.error("Toggle overlay failed:", e);
          }
        });
      } catch (e) {
        console.error("Failed to register global shortcut:", e);
      }
    })();

    return () => {
      (async () => {
        try {
          await unregister("Ctrl+Shift+O");
        } catch { /* ignore */ }
      })();
    };
  }, []);

  return null;
}
