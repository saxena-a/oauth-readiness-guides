"use client";

import { useEffect, useState } from "react";
import { BUTTON_CLASS } from "./button-styles";

type Status = "idle" | "copied" | "failed";

// Without `text`, copies the current page address (minus any #fragment).
export function CopyButton({
  text,
  label,
  description,
  compact = false,
}: {
  text?: string;
  label: string;
  description?: string;
  compact?: boolean;
}) {
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => {
    if (status === "idle") return;
    const reset = setTimeout(() => setStatus("idle"), 2000);
    return () => clearTimeout(reset);
  }, [status]);

  async function copy() {
    const value = text ?? window.location.href.split("#")[0] ?? window.location.href;
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  const shown = status === "copied" ? "Copied" : status === "failed" ? "Copy failed" : label;
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={description === undefined ? undefined : `${label}: ${description}`}
      className={compact ? COMPACT_CLASS : BUTTON_CLASS}
    >
      <span aria-hidden={status !== "idle"}>{shown}</span>
      <span role="status" className="sr-only">
        {status === "copied" ? "Copied to clipboard." : status === "failed" ? "Copy failed." : ""}
      </span>
    </button>
  );
}

const COMPACT_CLASS =
  "shrink-0 rounded border border-zinc-300 bg-white px-1.5 py-0.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900";
