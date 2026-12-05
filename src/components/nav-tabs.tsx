"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Guides", match: (path: string) => path === "/" || path.startsWith("/apps") },
  { href: "/mcp", label: "MCP server", match: (path: string) => path.startsWith("/mcp") },
  {
    href: "/how-it-works",
    label: "How it works",
    match: (path: string) => path.startsWith("/how-it-works"),
  },
] as const;

export function NavTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="-mb-px flex gap-1 overflow-x-auto text-sm">
      {TABS.map((tab) => {
        const current = tab.match(pathname);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={current ? "page" : undefined}
            className={`border-b-2 px-3 py-2.5 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 ${
              current
                ? "border-accent text-accent"
                : "border-transparent text-zinc-600 hover:text-zinc-950"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
      <Link
        href="/api/guides"
        prefetch={false}
        className="border-b-2 border-transparent px-3 py-2.5 font-medium whitespace-nowrap text-zinc-600 transition-colors hover:text-zinc-950 focus-visible:outline-2 focus-visible:-outline-offset-2"
      >
        JSON API
      </Link>
    </nav>
  );
}
