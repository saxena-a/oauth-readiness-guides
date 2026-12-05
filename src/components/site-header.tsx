import Link from "next/link";
import { CommandPalette } from "./command-palette";
import { NavTabs } from "./nav-tabs";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-zinc-50/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:gap-4 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          <Logo />
          <span className="hidden font-semibold tracking-tight text-zinc-950 sm:inline">
            OAuth Readiness
          </span>
          <span className="label-mono hidden rounded-sm border border-accent-line px-1.5 py-0.5 text-accent md:inline">
            Guides
          </span>
        </Link>
        <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2">
          <div className="min-w-0 flex-1 sm:flex-none">
            <CommandPalette />
          </div>
          <Link
            href="/mcp"
            className="hidden h-9 items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-800 transition-colors hover:border-zinc-300 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 md:inline-flex"
          >
            <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
            Use in Claude
          </Link>
          <Link
            href="/#search"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-zinc-900 px-3 text-sm font-medium text-white transition-colors hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <span aria-hidden="true">+</span>
            <span className="hidden sm:inline">New guide</span>
            <span className="sr-only sm:hidden">New guide</span>
          </Link>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-2 sm:px-4">
        <NavTabs />
      </div>
    </header>
  );
}

export function Logo() {
  return (
    <span
      aria-hidden="true"
      className="flex size-7 items-center justify-center rounded-sm bg-zinc-950 text-white"
    >
      <svg
        viewBox="0 0 16 16"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
      >
        <rect x="3" y="7" width="10" height="7" rx="1" />
        <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" strokeLinecap="round" />
        <path d="M6.5 10.5l1.2 1.2 2-2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
