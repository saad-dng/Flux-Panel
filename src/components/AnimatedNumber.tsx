import { useEffect, useRef, useState } from "react";

interface Props {
  value: number;
  decimals?: number;
  suffix?: string;
  format?: (v: number) => string;
}

export function AnimatedNumber({ value, decimals = 0, suffix, format }: Props) {
  const [display, setDisplay] = useState(value);
  const raf = useRef<number>(0);
  const startTime = useRef<number>(0);
  const from = useRef(value);

  useEffect(() => {
    from.current = display;
    startTime.current = performance.now();
    const animate = (now: number) => {
      const t = Math.min((now - startTime.current) / 150, 1);
      const eased = t * (2 - t);
      const current = from.current + (value - from.current) * eased;
      setDisplay(current);
      if (t < 1) raf.current = requestAnimationFrame(animate);
    };
    raf.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf.current);
  }, [value]);

  const formatted = format
    ? format(display)
    : display.toFixed(decimals) + (suffix ?? "");

  return <span>{formatted}</span>;
}
