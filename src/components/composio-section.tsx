import { formatDate } from "@/lib/format";
import type { ComposioToolkit } from "@/lib/schema";
import { ComposioToolList } from "./composio-tools";
import { Section } from "./section";

export function ComposioSection({ toolkit }: { toolkit: ComposioToolkit }) {
  const facts = [
    toolkit.authSchemes.length > 0 ? `Auth: ${toolkit.authSchemes.join(", ")}` : null,
    toolkit.managedAuth ? "Composio-managed OAuth available" : "Bring your own OAuth app",
    `${toolkit.tools.length} ${toolkit.tools.length === 1 ? "tool" : "tools"}`,
  ].filter((fact) => fact !== null);

  return (
    <Section
      id="tools"
      title="Tools via Composio"
      description={`Actions an agent can call once a user connects, from the Composio API on ${formatDate(toolkit.checkedAt)}.`}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {facts.map((fact) => (
          <span
            key={fact}
            className="rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-zinc-700"
          >
            {fact}
          </span>
        ))}
        <a
          href={`https://docs.composio.dev/toolkits/${encodeURIComponent(toolkit.slug)}`}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="text-zinc-600 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-zinc-900"
        >
          Composio docs<span aria-hidden="true"> ↗</span>
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
      {toolkit.tools.length === 0 ? (
        <p className="text-sm text-zinc-600">Composio lists no tools for this toolkit.</p>
      ) : (
        <ComposioToolList tools={toolkit.tools} />
      )}
    </Section>
  );
}
