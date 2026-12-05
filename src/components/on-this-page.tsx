const LINKS = [
  ["verdict", "Verdict"],
  ["visual", "Visual overview"],
  ["quick-start", "Quick start"],
  ["dev-track", "Dev steps"],
  ["production-track", "Production steps"],
  ["requirements", "Requirements"],
  ["oauth", "OAuth details"],
  ["tools", "Tools"],
  ["gotchas", "Gotchas"],
  ["uncertainties", "Open questions"],
  ["evidence", "Evidence"],
  ["probes", "Probe log"],
] as const;

// Sections that only some guides have are listed only when present.
export function OnThisPage({ omit = [] }: { omit?: readonly string[] }) {
  return (
    <nav aria-labelledby="on-this-page" className="text-sm">
      <h2
        id="on-this-page"
        className="mb-2 text-xs font-semibold tracking-wide text-zinc-500 uppercase"
      >
        On this page
      </h2>
      <ul className="space-y-1 border-l border-zinc-200">
        {LINKS.filter(([id]) => !omit.includes(id)).map(([id, label]) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="-ml-px block border-l border-transparent py-0.5 pl-3 text-zinc-600 hover:border-zinc-400 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-zinc-900"
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
