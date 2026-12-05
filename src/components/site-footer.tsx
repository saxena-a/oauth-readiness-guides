import Link from "next/link";
import { Logo } from "./site-header";

const COLUMNS: { title: string; links: { href: string; label: string; plain?: boolean }[] }[] = [
  {
    title: "Product",
    links: [
      { href: "/#library", label: "All guides" },
      { href: "/#search", label: "New guide" },
      { href: "/how-it-works", label: "How it works" },
    ],
  },
  {
    title: "Developers",
    links: [
      { href: "/how-it-works#mcp", label: "MCP server" },
      { href: "/api/guides", label: "JSON API", plain: true },
      { href: "/how-it-works#evidence", label: "Evidence levels" },
      { href: "/how-it-works#scoring", label: "Difficulty scoring" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-zinc-200 bg-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-[1.5fr_1fr_1fr] sm:px-6">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5 font-semibold tracking-tight text-zinc-950">
            <Logo />
            OAuth Readiness
          </div>
          <p className="max-w-sm text-sm text-zinc-600">
            How long it takes to get an OAuth app working in dev and approved for production, built
            from official documentation and checked against live endpoints.
          </p>
        </div>
        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title} className="space-y-3 text-sm">
            <h2 className="font-medium text-zinc-950">{column.title}</h2>
            <ul className="space-y-2">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    prefetch={link.plain === true ? false : undefined}
                    className="text-zinc-600 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-zinc-900"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-zinc-100">
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-zinc-500 sm:px-6">
          Not affiliated with any provider listed. Provider rules change: check the cited sources
          before you rely on a guide. Evidence levels and difficulty are computed in code, never
          taken from the model.
        </p>
      </div>
    </footer>
  );
}
