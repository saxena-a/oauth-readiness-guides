import Link from "next/link";

const NAV_LINK =
  "rounded-md px-2.5 py-1.5 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-zinc-900";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 font-semibold tracking-tight text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        >
          <Logo />
          <span>OAuth Readiness</span>
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 text-sm sm:flex">
          <Link href="/#library" className={NAV_LINK}>
            Guides
          </Link>
          <Link href="/how-it-works" className={NAV_LINK}>
            How it works
          </Link>
          <Link href="/api/guides" prefetch={false} className={NAV_LINK}>
            API
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/#search"
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            <span aria-hidden="true">+</span> New guide
          </Link>
        </div>
      </div>
    </header>
  );
}

export function Logo() {
  return (
    <span
      aria-hidden="true"
      className="flex size-7 items-center justify-center rounded-lg bg-zinc-900 text-white shadow-sm"
    >
      <svg
        viewBox="0 0 16 16"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
      >
        <rect x="3" y="7" width="10" height="7" rx="1.5" />
        <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" strokeLinecap="round" />
        <path d="M6.5 10.5l1.2 1.2 2-2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
