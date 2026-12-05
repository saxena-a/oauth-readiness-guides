import { formatDuration, formatTriState } from "@/lib/format";
import type { EvidenceCounts } from "@/lib/guide-summary";
import type { Duration, Guide } from "@/lib/schema";
import { EvidenceBar, EvidenceLegend } from "./evidence-summary";

export function VerdictCard({
  summary,
  evidence,
}: {
  summary: Guide["summary"];
  evidence: EvidenceCounts;
}) {
  return (
    <section
      id="verdict"
      aria-labelledby="verdict-heading"
      className="scroll-mt-32 overflow-hidden rounded-md border border-zinc-200 bg-white"
    >
      <h2 id="verdict-heading" className="sr-only">
        Verdict
      </h2>
      <div className="space-y-2 p-6">
        <p className="label-mono text-zinc-400">Verdict</p>
        <p className="text-lg leading-relaxed text-pretty text-zinc-900">{summary.verdict}</p>
      </div>
      <dl className="grid grid-cols-2 border-t border-zinc-100 sm:grid-cols-4">
        <Stat label="Dev" value={formatDuration(summary.devTime)} note={basis(summary.devTime)} />
        <Stat
          label="Production"
          value={formatDuration(summary.productionTime)}
          note={basis(summary.productionTime)}
        />
        <Stat label="Review" value={formatTriState(summary.reviewRequired)} />
        <Stat label="Composio" value={formatTriState(summary.composioManaged)} />
      </dl>
      <div className="flex flex-col gap-3 border-t border-zinc-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        {summary.difficultyReasons.length === 0 ? (
          <p className="text-sm text-zinc-500">No review, verification or audit found.</p>
        ) : (
          <ul aria-label="Why this difficulty" className="flex flex-wrap gap-1.5">
            {summary.difficultyReasons.map((reason) => (
              <li
                key={reason}
                className="rounded-sm border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs text-zinc-700"
              >
                {reason}
              </li>
            ))}
          </ul>
        )}
        <a
          href="#evidence"
          className="min-w-48 space-y-1.5 transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          <EvidenceBar counts={evidence} />
          <EvidenceLegend counts={evidence} />
        </a>
      </div>
    </section>
  );
}

function basis(duration: Duration): string | undefined {
  return duration.basis === "estimate" ? "estimate" : undefined;
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="border-zinc-100 px-6 py-4 not-first:border-l max-sm:nth-3:border-l-0 max-sm:nth-[n+3]:border-t">
      <dt className="label-mono text-zinc-500">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tracking-tight text-zinc-950 tabular-nums">
        {value}
        {note === undefined ? null : (
          <span className="ml-1.5 text-xs font-normal text-zinc-400">{note}</span>
        )}
      </dd>
    </div>
  );
}
