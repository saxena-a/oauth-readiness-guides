import Link from "next/link";
import type { GuideSummaryView } from "@/lib/guide-summary";
import { DifficultyBadge } from "./guide-badges";
import { Badge } from "./badge";

export function GuideCard({ guide }: { guide: GuideSummaryView }) {
  return (
    <li className="relative rounded-lg border border-zinc-200 bg-white p-4 shadow-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-zinc-900 hover:border-zinc-400">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-zinc-900">
          <Link
            href={`/apps/${guide.slug}`}
            className="after:absolute after:inset-0 focus-visible:outline-none"
          >
            {guide.name}
          </Link>
        </h3>
        <DifficultyBadge difficulty={guide.difficulty} label={guide.difficultyLabel} />
      </div>
      <p className="mt-2 line-clamp-3 text-sm text-zinc-700">{guide.verdict}</p>
      <div className="mt-3 flex gap-2">
        <Badge>{guide.mode === "curated" ? "Curated" : "Generated"}</Badge>
        {guide.humanVerified ? <Badge tone="good">Human verified</Badge> : null}
      </div>
    </li>
  );
}
