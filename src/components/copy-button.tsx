"use client";

import { useEffect, useState } from "react";
import { BUTTON_CLASS } from "./button-styles";

type Status = "idle" | "copied" | "failed";

// Copies `text`, or the response body of `href` (fetched on click so large exports
// stay out of the page), or else the page address without its #fragment.
export function CopyButton({
  text,
  href,
  label,
  description,
  compact = false,
  tone = "light",
}: {
  text?: string;
  href?: string;
  label: string;
  description?: string;
  compact?: boolean;
  tone?: "light" | "dark";
}) {
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => {
    if (status === "idle") return;
    const reset = setTimeout(() => setStatus("idle"), 2000);
    return () => clearTimeout(reset);
  }, [status]);

  async function copy() {
    try {
      if (href !== undefined) await copyFrom(href);
      else await navigator.clipboard.writeText(text ?? pageAddress());
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  const shown = status === "copied" ? "Copied" : status === "failed" ? "Copy failed" : label;
  const className = compact ? (tone === "dark" ? COMPACT_DARK : COMPACT_LIGHT) : BUTTON_CLASS;
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={description === undefined ? undefined : `${label}: ${description}`}
      className={className}
    >
      <span aria-hidden={status !== "idle"}>{shown}</span>
      <span role="status" className="sr-only">
        {status === "copied" ? "Copied to clipboard." : status === "failed" ? "Copy failed." : ""}
      </span>
    </button>
  );
}

// Safari only allows clipboard writes started synchronously in the click, so the
// fetch is handed to the clipboard as a pending item where that is supported.
async function copyFrom(href: string): Promise<void> {
  const body = fetch(href).then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.text();
  });
  if (typeof ClipboardItem !== "undefined") {
    const blob = body.then((value) => new Blob([value], { type: "text/plain" }));
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
    return;
  }
  await navigator.clipboard.writeText(await body);
}

function pageAddress(): string {
  return window.location.href.split("#")[0] ?? window.location.href;
}

const COMPACT_LIGHT =
  "shrink-0 rounded-sm border border-zinc-200 bg-white px-1.5 py-0.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2";
const COMPACT_DARK =
  "shrink-0 rounded-sm border border-white/15 bg-white/5 px-1.5 py-0.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
