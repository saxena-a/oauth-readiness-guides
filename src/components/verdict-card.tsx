import { formatBasis, formatDuration, formatTriState } from "@/lib/format";
import type { Guide } from "@/lib/schema";
import { DifficultyBadge } from "./guide-badges";

export function VerdictCard({ summary }: { summary: Guide["summary"] }) {
  const facts: [string, string, string?][] = [
    ["Working in dev", formatDuration(summary.devTime), formatBasis(summary.devTime)],
    [
      "Approved for production",
      formatDuration(summary.productionTime),
      formatBasis(summary.productionTime),
    ],
    ["Review required", formatTriState(summary.reviewRequired)],
    ["Composio managed", formatTriState(summary.composioManaged)],
  ];
  return (
    <section
      aria-labelledby="verdict-heading"
      className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="verdict-heading" className="text-sm font-medium text-zinc-600">
          Verdict
        </h2>
        <DifficultyBadge difficulty={summary.difficulty} label={summary.difficultyLabel} />
      </div>
      <p className="mt-2 text-lg text-zinc-900">{summary.verdict}</p>
      <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {facts.map(([label, value, note]) => (
          <div key={label}>
            <dt className="text-xs text-zinc-600">{label}</dt>
            <dd className="font-medium text-zinc-900">
              {value}
              {note ? (
                <span className="block text-xs font-normal text-zinc-600">{note}</span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      {summary.difficultyReasons.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-xs font-medium text-zinc-600">Why this difficulty</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-zinc-800">
            {summary.difficultyReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
