import { displayHost, formatTimestamp, PROBE_LABELS } from "@/lib/format";
import type { Guide } from "@/lib/schema";
import { Badge } from "./badge";
import { EvidenceBadge } from "./guide-badges";
import { Collapsible } from "./collapsible";
import { OpenOnHash } from "./open-on-hash";
import { EmptyNote } from "./section";

export function EvidencePanel({ claims, sources }: Pick<Guide, "claims" | "sources">) {
  const sourcesById = new Map(sources.map((source) => [source.id, source]));
  return (
    <Collapsible id="evidence" title="Evidence" meta={`${claims.length} claims`}>
      <OpenOnHash detailsId="evidence-details" />
      {claims.length === 0 ? (
        <div className="px-5 py-4">
          <EmptyNote>No claims.</EmptyNote>
        </div>
      ) : (
        <ul className="divide-y divide-zinc-100">
          {claims.map((claim) => {
            const source =
              claim.sourceId === undefined ? undefined : sourcesById.get(claim.sourceId);
            return (
              <li
                key={claim.id}
                id={`claim-${claim.id}`}
                className="grid scroll-mt-32 gap-x-4 gap-y-1.5 px-5 py-3 text-sm target:bg-amber-50 sm:grid-cols-[7.5rem_minmax(0,1fr)]"
              >
                <div className="flex items-start gap-2 sm:flex-col sm:gap-1">
                  <span className="font-mono text-xs text-zinc-400">{claim.id}</span>
                  <EvidenceBadge evidence={claim.evidence} />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="text-zinc-900 [overflow-wrap:anywhere]">{claim.text}</p>
                  {claim.quote ? (
                    <p className="text-zinc-500 italic [overflow-wrap:anywhere]">“{claim.quote}”</p>
                  ) : null}
                  {source ? (
                    <a
                      href={source.url}
                      className="inline-block max-w-full truncate text-xs text-zinc-500 underline decoration-zinc-300 underline-offset-2 hover:text-zinc-900"
                      rel="noopener noreferrer nofollow"
                      target="_blank"
                    >
                      {displayHost(source.url)}
                      {source.kind === "official" ? " · official" : ""}
                    </a>
                  ) : claim.testedBy ? (
                    <p className="text-xs text-zinc-500">Tested by {claim.testedBy}</p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Collapsible>
  );
}

export function ProbeLog({ probes }: Pick<Guide, "probes">) {
  const passed = probes.filter((probe) => probe.ok).length;
  return (
    <Collapsible id="probes" title="Probe log" meta={`${passed}/${probes.length} passed`}>
      {probes.length === 0 ? (
        <div className="px-5 py-4">
          <EmptyNote>No probes ran.</EmptyNote>
        </div>
      ) : (
        <ul className="divide-y divide-zinc-100">
          {probes.map((probe) => (
            <li key={probe.id} className="space-y-1 px-5 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={probe.ok ? "good" : "bad"}>{probe.ok ? "Passed" : "Failed"}</Badge>
                <span className="font-medium text-zinc-900">{PROBE_LABELS[probe.name]}</span>
                <span className="text-xs text-zinc-400">{formatTimestamp(probe.ranAt)}</span>
              </div>
              <p className="font-mono text-xs break-all text-zinc-500">{probe.target}</p>
              <p className="text-zinc-700">{probe.observation}</p>
            </li>
          ))}
        </ul>
      )}
    </Collapsible>
  );
}
