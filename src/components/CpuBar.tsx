import { AnimatedNumber } from "./AnimatedNumber";

export function CpuBar({ cores }: { cores: number[] }) {
  return (
    <div className="space-y-0.5">
      {cores.map((u, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="w-4 text-right text-[10px]" style={{ color: "var(--color-text-dim)" }}>
            {i}
          </span>
          <div className="flex-1 overflow-hidden rounded" style={{ background: "var(--color-border)" }}>
            <div
              className="h-2 rounded transition-[width] duration-300 ease-out"
              style={{
                width: `${Math.min(u, 100)}%`,
                background: "var(--color-sky)",
              }}
            />
          </div>
          <span className="w-10 text-right text-[10px]" style={{ color: "var(--color-text-muted)" }}>
            <AnimatedNumber value={u} decimals={1} suffix="%" />
          </span>
        </div>
      ))}
    </div>
  );
}
