"use client";

import { useState } from "react";

export function CopyLinkButton() {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        window.location.href.split("#")[0] ?? window.location.href,
      );
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <>
      <button type="button" onClick={copy} className={BUTTON_CLASS}>
        Copy link
      </button>
      <span role="status" className="text-sm text-zinc-600">
        {status === "copied"
          ? "Link copied."
          : status === "failed"
            ? "Copy failed. Copy the address bar instead."
            : ""}
      </span>
    </>
  );
}

const BUTTON_CLASS =
  "rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-900 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900";
