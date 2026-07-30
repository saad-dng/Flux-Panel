# FluxPanel

> Your PC. At a glance.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-Windows-0078D6.svg)
![Built with Tauri](https://img.shields.io/badge/built%20with-Tauri-24C8DB.svg)

FluxPanel is a system monitor for Windows that goes beyond raw numbers —
live, animated hardware stats, a process manager that's actually pleasant to
use, a gaming overlay, and plain-language insights about what's happening on
your machine, instead of just a wall of digits.

## Features

- **Pulse dashboard** — CPU, RAM, disk, network, temperature, power, and
  uptime at a glance, with smooth animated updates (no number "jumping").
- **CPU page** — live usage graph, per-core breakdown, cache/thread info, top
  CPU-consuming process.
- **GPU page** — full NVIDIA support via NVML (utilization, VRAM, temps,
  power, fan, clocks, encoder/decoder usage). AMD/Intel GPUs get best-effort
  coverage; unsupported stats are clearly labeled rather than faked.
- **Temperature page** with history (today's peak/average/max) and a
  **Diagnostics tab** showing exactly which sensors were detected on your
  specific machine.
- **RAM page** — live memory map plus top consumers by app.
- **Storage page** — radial usage charts, largest folders, SMART status,
  read/write speed sampling.
- **Process manager** — a real alternative to Task Manager: sortable,
  searchable, with a protected list guarding critical system processes from
  accidental kills.
- **Health Score** — a single 0–100 number combining temps, storage
  headroom, RAM pressure, background load, and disk health.
- **Notification Center** with configurable thresholds (high temp, low disk,
  battery, disconnects, memory-leak heuristic).
- **Startup Analyzer** — see and toggle what launches with Windows, with
  automatic backup of anything changed.
- **Export** — JSON, CSV, and simple PDF snapshots.
- **Floating widgets** — detachable, always-on-top mini views for CPU/GPU/RAM.
- **Gaming overlay** (`Ctrl+Shift+O`) — transparent, click-through, shows
  system metrics over a fullscreen game. Does **not** include an in-game FPS
  counter — that requires hooking DirectX/Vulkan swapchains, which carries
  real anti-cheat and stability risk, so it's intentionally out of scope.
- **Themes** — Dark, Light, OLED, Cyberpunk, Matrix, Synthwave, Glass, Nord,
  Catppuccin, plus custom accent colors.
- **Command palette** (`Ctrl+P`) for quick navigation and actions.
- **Benchmarks** — CPU/RAM/disk stress tests with history comparison.
- **Session timeline** and a lightweight **achievements** system.
- **Insights** — plain-language call-outs generated locally from metric
  thresholds and historical baselines. No external API calls, fully
  deterministic.

## Not yet implemented (roadmap)

- Live desktop wallpaper mode
- Full third-party plugin SDK (currently: widget layout customization only)
- In-game FPS overlay (see note above — needs a different, riskier approach)

## Screenshots

_Coming soon — Dashboard, CPU Detail, GPU Detail, Process Manager, Gaming
Overlay, Floating Widget, Theme Gallery, Benchmark Results, Session
Timeline, Insights._

## Installation

Grab the latest release from the **[Releases](../../releases)** page:

- **Installer** (`.msi` or setup `.exe`) — standard Windows install.
- **Portable** (`FluxPanel.exe`) — no install, just run it.

## Building from source

**Prerequisites:**
- [Rust](https://rustup.rs) with the **MSVC** toolchain (not GNU/MinGW —
  the GNU target hits a PE export-symbol limit on debug builds with Tauri's
  `cdylib` crate type; MSVC avoids this entirely)
- [Node.js](https://nodejs.org)
- [Visual Studio Build Tools](https://visualstudio.microsoft.com/downloads/)
  with the "Desktop development with C++" workload (provides the MSVC linker)
- [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)
  (preinstalled on most modern Windows systems)

```bash
git clone https://github.com/<your-username>/FluxPanel.git
cd FluxPanel
npm install
npm run tauri dev      # development
cargo tauri build       # production build + installer
```

## Tech stack

Tauri + Rust · React + TypeScript + Vite · Tailwind CSS + shadcn/ui ·
Recharts · Framer Motion · Zustand · SQLite

## Known limitations

- Windows only.
- Motherboard/VRM temperatures generally require a kernel-level sensor
  driver and aren't available in v1.
- GPU sensor coverage is strongest on NVIDIA; AMD/Intel support is best-effort.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT — see [LICENSE](LICENSE).
