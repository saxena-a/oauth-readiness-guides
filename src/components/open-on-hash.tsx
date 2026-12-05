"use client";

import { useEffect } from "react";

// Opens a collapsed <details> when the URL points at it or at something inside
// it (such as a claim citation), then scrolls the target into view.
export function OpenOnHash({ detailsId }: { detailsId: string }) {
  useEffect(() => {
    function reveal() {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (hash === "") return;
      const details = document.getElementById(detailsId);
      const target = document.getElementById(hash);
      if (!(details instanceof HTMLDetailsElement) || target === null) return;
      if (target !== details.parentElement && !details.contains(target)) return;
      details.open = true;
      target.scrollIntoView({ block: "start" });
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [detailsId]);

  return null;
}
