import { NavLink } from "react-router-dom";
import {
  Monitor,
  Cpu,
  CpuIcon,
  MemoryStick,
  HardDrive,
  Network,
  List,
  Thermometer,
  Settings,
  Rocket,
  Gauge,
  Clock,
  Trophy,
  Lightbulb,
} from "lucide-react";

const links = [
  { to: "/", label: "Home", icon: Monitor },
  { to: "/cpu", label: "CPU", icon: Cpu },
  { to: "/gpu", label: "GPU", icon: CpuIcon },
  { to: "/ram", label: "RAM", icon: MemoryStick },
  { to: "/storage", label: "Storage", icon: HardDrive },
  { to: "/network", label: "Network", icon: Network },
  { to: "/processes", label: "Processes", icon: List },
  { to: "/temperature", label: "Temperature", icon: Thermometer },
  { to: "/benchmark", label: "Benchmark", icon: Gauge },
  { to: "/timeline", label: "Timeline", icon: Clock },
  { to: "/achievements", label: "Achievements", icon: Trophy },
  { to: "/insights", label: "Insights", icon: Lightbulb },
  { to: "/startup", label: "Startup", icon: Rocket },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar() {
  return (
    <aside
      className="fixed left-0 top-0 z-30 flex h-dvh flex-col border-r pt-4"
      style={{
        width: "var(--sidebar-w)",
        background: "var(--color-bg-sidebar)",
        borderColor: "var(--color-border)",
      }}
    >
      <div
        className="mb-6 px-4 text-sm font-bold tracking-wide"
        style={{ color: "var(--color-text)" }}
      >
        FluxPanel
      </div>
      <nav className="flex flex-1 flex-col gap-0.5 px-2 overflow-y-auto">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors shrink-0"
            style={({ isActive }) => ({
              background: isActive ? "var(--color-accent-bg)" : "transparent",
              color: isActive ? "var(--color-accent)" : "var(--color-text-muted)",
            })}
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="px-4 pb-3 text-[10px]" style={{ color: "var(--color-text-dim)" }}>
        Ctrl+P to search
      </div>
    </aside>
  );
}
