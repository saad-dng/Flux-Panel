import type { ReactNode } from "react";

interface Props {
  title: string;
  children: ReactNode;
  className?: string;
}

export function MetricCard({ title, children, className = "" }: Props) {
  return (
    <div
      className={`rounded-xl border p-4 backdrop-blur-sm ${className}`}
      style={{
        background: "var(--color-bg-card)",
        borderColor: "var(--color-border)",
      }}
    >
      <div
        className="mb-1 text-xs font-semibold uppercase tracking-wider"
        style={{ color: "var(--color-text-dim)" }}
      >
        {title}
      </div>
      <div className="font-mono text-sm" style={{ color: "var(--color-text-muted)" }}>
        {children}
      </div>
    </div>
  );
}
