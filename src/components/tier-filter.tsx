import Link from "next/link";
import { DIFFICULTY_LABELS, type Difficulty } from "@/lib/schema";

const TIERS: Difficulty[] = [1, 2, 3, 4, 5];

export function TierFilter({ active }: { active: Difficulty | null }) {
  const options: { label: string; href: string; current: boolean }[] = [
    { label: "All", href: "/#library", current: active === null },
    ...TIERS.map((tier) => ({
      label: DIFFICULTY_LABELS[tier],
      href: `/?tier=${tier}#library`,
      current: active === tier,
    })),
  ];
  return (
    <nav aria-label="Filter by difficulty">
      <ul className="flex flex-wrap gap-1 rounded-xl bg-zinc-100 p-1">
        {options.map((option) => (
          <li key={option.label}>
            <Link
              href={option.href}
              aria-current={option.current ? "page" : undefined}
              scroll={false}
              className={`inline-block rounded-lg px-3 py-1 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
                option.current
                  ? "bg-white font-medium text-zinc-950 shadow-xs"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              {option.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
