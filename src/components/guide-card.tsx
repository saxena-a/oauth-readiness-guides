import Link from "next/link";
import { formatDuration } from "@/lib/format";
import type { Duration } from "@/lib/schema";
import type { GuideSummaryView } from "@/lib/guide-summary";
import { DifficultyMeter } from "./difficulty-meter";
import { EvidenceBar, EvidenceLegend } from "./evidence-summary";
import { Badge } from "./badge";
import { Monogram } from "./monogram";

export function GuideCard({ guide }: { guide: GuideSummaryView }) {
  return (
    <li className="group relative flex flex-col gap-4 bg-white p-5 transition-colors focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-accent hover:bg-zinc-50">
      <div className="flex items-start gap-3">
        <Monogram name={guide.name} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold text-zinc-950">
            <Link
              href={`/apps/${guide.slug}`}
              className="after:absolute after:inset-0 focus-visible:outline-none"
            >
              {guide.name}
            </Link>
          </h3>
          <p className="font-mono text-xs text-zinc-400">{guide.slug}</p>
        </div>
        <span
          aria-hidden="true"
          className="text-zinc-300 transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
        >
          →
        </span>
      </div>
      <p className="line-clamp-2 text-sm text-zinc-600">{guide.verdict}</p>
      <dl className="mt-auto grid grid-cols-[1fr_1fr_auto] items-end gap-3 border-t border-zinc-100 pt-4">
        <div>
          <dt className="label-mono text-zinc-400">Dev</dt>
          <dd className="text-sm font-medium text-zinc-900 tabular-nums">
            {formatDuration(guide.devTime)}
            <Basis duration={guide.devTime} />
          </dd>
        </div>
        <div>
          <dt className="label-mono text-zinc-400">Production</dt>
          <dd className="text-sm font-medium text-zinc-900 tabular-nums">
            {formatDuration(guide.productionTime)}
            <Basis duration={guide.productionTime} />
          </dd>
        </div>
        <div>
          <dt className="sr-only">Difficulty</dt>
          <dd>
            <DifficultyMeter difficulty={guide.difficulty} label={guide.difficultyLabel} />
          </dd>
        </div>
      </dl>
      <div className="space-y-2">
        <EvidenceBar counts={guide.evidence} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <EvidenceLegend counts={guide.evidence} />
          {guide.humanVerified ? <Badge tone="good">Human-checked</Badge> : null}
        </div>
      </div>
    </li>
  );
}

// An estimate is never shown as if a source stated it.
function Basis({ duration }: { duration: Duration }) {
  return duration.basis === "estimate" ? (
    <span className="ml-1 text-xs font-normal text-zinc-400">est.</span>
  ) : (
    <span className="sr-only"> (from sources)</span>
  );
}
