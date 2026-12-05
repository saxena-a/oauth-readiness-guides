import type { Difficulty, DifficultyLabel } from "@/lib/schema";

const FILLED: Record<Difficulty, string> = {
  1: "bg-emerald-500",
  2: "bg-emerald-500",
  3: "bg-amber-500",
  4: "bg-orange-500",
  5: "bg-rose-500",
};

// Five segments with the label beside them; the label carries the meaning.
export function DifficultyMeter({
  difficulty,
  label,
}: {
  difficulty: Difficulty;
  label: DifficultyLabel;
}) {
  return (
    <span className="flex flex-col items-end gap-1">
      <span className="label-mono text-zinc-700">
        {label}
        <span className="sr-only">, difficulty {difficulty} of 5</span>
      </span>
      <span aria-hidden="true" className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((step) => (
          <span
            key={step}
            className={`h-1.5 w-2.5 rounded-[1px] ${step <= difficulty ? FILLED[difficulty] : "bg-zinc-200"}`}
          />
        ))}
      </span>
    </span>
  );
}
