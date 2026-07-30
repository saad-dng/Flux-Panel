# Contributing to FluxPanel

Thanks for considering a contribution.

## Setup

Same prerequisites as the [Building from source](README.md#building-from-source)
section of the README: Rust with the **MSVC** toolchain (not GNU), Node.js,
Visual Studio Build Tools with the C++ workload, and the WebView2 Runtime.

```bash
git clone https://github.com/<your-username>/FluxPanel.git
cd FluxPanel
npm install
npm run tauri dev
```

## Before opening a PR

- Confirm `cargo tauri build` succeeds — a broken build is the fastest way
  to get a PR closed.
- Keep new sensor/metric code honest: if a stat isn't reliably available on
  some hardware, show "Not available" rather than a fabricated value. This
  project treats that as a hard rule, not a suggestion.
- Match the existing theme system if adding UI — new components should work
  across all themes, not just the default.

## Reporting issues

Include your Windows version, GPU vendor, and whether you're running the
installed app or a source build — sensor availability varies a lot by
hardware, and that context makes bugs much faster to diagnose.

## What's genuinely open for contribution

The [roadmap items in the README](README.md#not-yet-implemented-roadmap) —
wallpaper mode, a real plugin SDK, and any exploration of a safer approach to
an in-game FPS counter — are all things the core project intentionally
scoped out of v1. If you want to tackle one, open an issue first to discuss
approach before sinking time into it.
