import { formatTimestamp, PROBE_LABELS } from "@/lib/format";
import type { Guide } from "@/lib/schema";
import { Badge } from "./badge";
import { EvidenceBadge } from "./guide-badges";
import { EmptyNote, Section } from "./section";

export function EvidencePanel({ claims, sources }: Pick<Guide, "claims" | "sources">) {
  const sourcesById = new Map(sources.map((source) => [source.id, source]));
  return (
    <Section id="evidence" title="Evidence">
      {claims.length === 0 ? (
        <EmptyNote>No claims.</EmptyNote>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
          {claims.map((claim) => {
            const source =
              claim.sourceId === undefined ? undefined : sourcesById.get(claim.sourceId);
            return (
              <li
                key={claim.id}
                id={`claim-${claim.id}`}
                className="scroll-mt-4 space-y-1 p-4 text-sm target:bg-amber-50"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-zinc-600">{claim.id}</span>
                  <EvidenceBadge evidence={claim.evidence} />
                  {claim.testedBy ? (
                    <span className="text-xs text-zinc-600">tested by {claim.testedBy}</span>
                  ) : null}
                </div>
                <p className="text-zinc-900">{claim.text}</p>
                {claim.quote ? (
                  <blockquote className="border-l-2 border-zinc-300 pl-3 text-zinc-700">
                    “{claim.quote}”
                  </blockquote>
                ) : null}
                {source ? (
                  <p className="text-xs text-zinc-600">
                    Source:{" "}
                    <a
                      href={source.url}
                      className="text-sky-800 underline hover:text-sky-950 focus-visible:outline-2 focus-visible:outline-zinc-900"
                      rel="noopener noreferrer nofollow"
                      target="_blank"
                    >
                      {source.title}
                    </a>{" "}
                    ({source.kind === "official" ? "official" : "third party"})
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

export function ProbeLog({ probes }: Pick<Guide, "probes">) {
  return (
    <Section id="probes" title="Probe log">
      {probes.length === 0 ? (
        <EmptyNote>No probes ran.</EmptyNote>
      ) : (
        <ul className="space-y-2">
          {probes.map((probe) => (
            <li key={probe.id} className="rounded-lg border border-zinc-200 bg-white p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={probe.ok ? "good" : "bad"}>{probe.ok ? "Passed" : "Failed"}</Badge>
                <span className="font-medium text-zinc-900">{PROBE_LABELS[probe.name]}</span>
                <span className="text-xs text-zinc-600">{formatTimestamp(probe.ranAt)}</span>
              </div>
              <p className="mt-1 font-mono text-xs break-all text-zinc-600">{probe.target}</p>
              <p className="mt-1 text-zinc-800">{probe.observation}</p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
