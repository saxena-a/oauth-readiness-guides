"use client";

import { useEffect, useState } from "react";

// Counts up while `running`; not a live region, so screen readers are not interrupted every second.
export function ElapsedTime({ running }: { running: boolean }) {
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(started);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running]);

  const seconds = Math.max(0, Math.floor((now - started) / 1000));
  const label = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <span className="font-mono text-xs text-zinc-500 tabular-nums">
      <span className="sr-only">Elapsed </span>
      {label}
    </span>
  );
}
