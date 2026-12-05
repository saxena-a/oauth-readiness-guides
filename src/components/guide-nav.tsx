import Link from "next/link";
import { DIFFICULTY_LABELS, type Difficulty } from "@/lib/schema";
import { readGuideList } from "@/server/store/cached-guides";

const TIERS: Difficulty[] = [1, 2, 3, 4, 5];

// Wiki-style sidebar: every guide, grouped by difficulty tier.
export async function GuideNav({ current }: { current: string }) {
  const guides = await readGuideList();
  if (!guides.ok) return null;
  return (
    <nav aria-label="All guides" className="space-y-5 text-sm">
      {TIERS.map((tier) => {
        const inTier = guides.value.filter((guide) => guide.difficulty === tier);
        if (inTier.length === 0) return null;
        return (
          <div key={tier} className="space-y-1.5">
            <h2 className="px-2 text-xs font-medium text-zinc-500">
              {DIFFICULTY_LABELS[tier]} <span className="text-zinc-400">{inTier.length}</span>
            </h2>
            <ul className="space-y-0.5">
              {inTier.map((guide) => {
                const active = guide.slug === current;
                return (
                  <li key={guide.slug}>
                    <Link
                      href={`/apps/${guide.slug}`}
                      aria-current={active ? "page" : undefined}
                      className={`block truncate rounded-md px-2 py-1 focus-visible:outline-2 focus-visible:outline-zinc-900 ${
                        active
                          ? "bg-zinc-900/5 font-medium text-zinc-950"
                          : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                      }`}
                    >
                      {guide.name}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
