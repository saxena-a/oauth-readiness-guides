import Link from "next/link";
import { DIFFICULTY_LABELS, type Difficulty } from "@/lib/schema";

const TIERS: Difficulty[] = [1, 2, 3, 4, 5];

export function TierFilter({
  active,
  counts,
}: {
  active: Difficulty | null;
  counts: Record<Difficulty, number>;
}) {
  const total = TIERS.reduce((sum, tier) => sum + counts[tier], 0);
  const options = [
    { label: "All", href: "/#library", current: active === null, count: total },
    ...TIERS.map((tier) => ({
      label: DIFFICULTY_LABELS[tier],
      href: `/?tier=${tier}#library`,
      current: active === tier,
      count: counts[tier],
    })),
  ];
  return (
    <nav aria-label="Filter by difficulty" className="-mb-px overflow-x-auto">
      <ul className="flex">
        {options.map((option) => (
          <li key={option.label}>
            <Link
              href={option.href}
              aria-current={option.current ? "page" : undefined}
              scroll={false}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 ${
                option.current
                  ? "border-accent font-medium text-accent"
                  : "border-transparent text-zinc-600 hover:text-zinc-950"
              }`}
            >
              {option.label}
              <span className="font-mono text-xs text-zinc-400">{option.count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
