import { Routes, Route, useLocation } from "react-router-dom";
import { Sidebar } from "./components/Sidebar";
import { CommandPalette } from "./components/CommandPalette";
import StartupCheck from "./components/StartupCheck";
import Home from "./pages/Home";
import CPUPage from "./pages/CPU";
import GPUPage from "./pages/GPU";
import RAMPage from "./pages/RAM";
import StoragePage from "./pages/Storage";
import NetworkPage from "./pages/Network";
import ProcessesPage from "./pages/Processes";
import TemperaturePage from "./pages/Temperature";
import SettingsPage from "./pages/Settings";
import StartupAnalyzer from "./pages/StartupAnalyzer";
import WidgetView from "./pages/WidgetView";
import Overlay from "./pages/Overlay";
import WidgetManager from "./components/WidgetManager";
import OverlayManager from "./components/OverlayManager";
import BenchmarkPage from "./pages/Benchmark";
import TimelinePage from "./pages/Timeline";
import AchievementsPage from "./pages/Achievements";
import InsightsPage from "./pages/Insights";

export default function App() {
  return (
    <div className="flex min-h-dvh" style={{ background: "var(--color-bg)" }}>
      <AppShell />
    </div>
  );
}

function AppShell() {
  const location = useLocation();
  const isStandalone = location.pathname.startsWith("/widget") || location.pathname === "/overlay";

  return (
    <>
      {!isStandalone && <WidgetManager />}
      {!isStandalone && <OverlayManager />}
      {!isStandalone && <Sidebar />}
      {!isStandalone && <CommandPalette />}
      <main
        className="flex-1 overflow-x-hidden p-4"
        style={{ marginLeft: isStandalone ? 0 : "var(--sidebar-w)" }}
      >
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/cpu" element={<CPUPage />} />
          <Route path="/gpu" element={<GPUPage />} />
          <Route path="/ram" element={<RAMPage />} />
          <Route path="/storage" element={<StoragePage />} />
          <Route path="/network" element={<NetworkPage />} />
          <Route path="/processes" element={<ProcessesPage />} />
          <Route path="/temperature" element={<TemperaturePage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/startup" element={<StartupAnalyzer />} />
          <Route path="/benchmark" element={<BenchmarkPage />} />
          <Route path="/timeline" element={<TimelinePage />} />
          <Route path="/achievements" element={<AchievementsPage />} />
          <Route path="/insights" element={<InsightsPage />} />
          <Route path="/widget/:type" element={<WidgetView />} />
          <Route path="/overlay" element={<Overlay />} />
        </Routes>
      </main>
      <StartupCheck />
    </>
  );
}
