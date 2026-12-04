import { EVIDENCE_LABELS } from "@/lib/format";
import type { Claim } from "@/lib/schema";

const MARKERS: Record<Claim["evidence"], string> = { tested: "✓", sourced: "§", unverified: "?" };

export function ClaimRefs({
  ids,
  claims,
}: {
  ids: readonly string[];
  claims: ReadonlyMap<string, Claim>;
}) {
  const cited = ids.flatMap((id) => claims.get(id) ?? []);
  if (cited.length === 0) return null;
  return (
    <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
      {cited.map((claim) => (
        <a
          key={claim.id}
          href={`#claim-${claim.id}`}
          className="rounded border border-zinc-300 px-1 text-xs text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        >
          <span aria-hidden="true">{MARKERS[claim.evidence]} </span>
          {claim.id}
          <span className="sr-only">, {EVIDENCE_LABELS[claim.evidence]} claim</span>
        </a>
      ))}
    </span>
  );
}
