import { EVIDENCE_LABELS } from "@/lib/format";
import type { EvidenceCounts } from "@/lib/guide-summary";
import type { Evidence } from "@/lib/schema";

const ORDER: Evidence[] = ["tested", "sourced", "unverified"];

const FILL: Record<Evidence, string> = {
  tested: "bg-emerald-500",
  sourced: "bg-sky-500",
  unverified: "bg-amber-400",
};

function describe(counts: EvidenceCounts): string {
  return ORDER.map((key) => `${counts[key]} ${EVIDENCE_LABELS[key].toLowerCase()}`).join(", ");
}

// A thin bar; the same counts are always available as text.
export function EvidenceBar({ counts }: { counts: EvidenceCounts }) {
  const total = ORDER.reduce((sum, key) => sum + counts[key], 0);
  return (
    <div title={describe(counts)}>
      <div aria-hidden="true" className="flex h-1 overflow-hidden rounded-full bg-zinc-100">
        {ORDER.map((key) =>
          counts[key] === 0 ? null : (
            <span
              key={key}
              className={FILL[key]}
              style={{ width: `${(counts[key] / Math.max(total, 1)) * 100}%` }}
            />
          ),
        )}
      </div>
      <p className="sr-only">Claims: {describe(counts)}.</p>
    </div>
  );
}

export function EvidenceLegend({ counts }: { counts: EvidenceCounts }) {
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-600">
      {ORDER.map((key) => (
        <span key={key} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={`size-1.5 rounded-full ${FILL[key]}`} />
          {counts[key]} {EVIDENCE_LABELS[key].toLowerCase()}
        </span>
      ))}
    </p>
  );
}
