import Link from "next/link";
import { DIFFICULTY_LABELS, type Difficulty } from "@/lib/schema";

const TIERS: Difficulty[] = [1, 2, 3, 4, 5];

export function TierFilter({ active }: { active: Difficulty | null }) {
  const options: { label: string; href: string; current: boolean }[] = [
    { label: "All", href: "/", current: active === null },
    ...TIERS.map((tier) => ({
      label: DIFFICULTY_LABELS[tier],
      href: `/?tier=${tier}`,
      current: active === tier,
    })),
  ];
  return (
    <nav aria-label="Filter by difficulty">
      <ul className="flex flex-wrap gap-2">
        {options.map((option) => (
          <li key={option.label}>
            <Link
              href={option.href}
              aria-current={option.current ? "page" : undefined}
              className={`inline-block rounded-full border px-3 py-1 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
                option.current
                  ? "border-zinc-900 bg-zinc-900 font-medium text-white"
                  : "border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50"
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
