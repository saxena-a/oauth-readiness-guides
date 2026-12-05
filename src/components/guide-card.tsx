import Link from "next/link";
import { formatDuration } from "@/lib/format";
import type { GuideSummaryView } from "@/lib/guide-summary";
import { DifficultyBadge } from "./guide-badges";
import { EvidenceBar } from "./evidence-summary";

export function GuideCard({ guide }: { guide: GuideSummaryView }) {
  return (
    <li className="group relative rounded-2xl border border-zinc-200 bg-white p-5 transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-zinc-900 hover:border-zinc-300 hover:shadow-lg hover:shadow-zinc-900/5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-zinc-950">
          <Link
            href={`/apps/${guide.slug}`}
            className="after:absolute after:inset-0 focus-visible:outline-none"
          >
            {guide.name}
          </Link>
        </h3>
        <DifficultyBadge difficulty={guide.difficulty} label={guide.difficultyLabel} />
      </div>
      <dl className="mt-4 flex gap-6 text-sm">
        <div>
          <dt className="text-xs text-zinc-500">Dev</dt>
          <dd className="font-medium text-zinc-900">{formatDuration(guide.devTime)}</dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-500">Production</dt>
          <dd className="font-medium text-zinc-900">{formatDuration(guide.productionTime)}</dd>
        </div>
      </dl>
      <div className="mt-4">
        <EvidenceBar counts={guide.evidence} />
      </div>
    </li>
  );
}
