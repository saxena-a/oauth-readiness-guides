import { ACTOR_LABELS } from "@/lib/format";
import type { Actor, Step } from "@/lib/schema";

const ACTOR_DOT: Record<Actor, string> = {
  developer: "bg-zinc-900 text-white",
  agent: "bg-accent text-white",
  provider: "bg-amber-500 text-white",
};

// Both tracks as one left-to-right journey. Every node links to its step below.
export function JourneyMap({
  devTrack,
  productionTrack,
}: {
  devTrack: readonly Step[];
  productionTrack: readonly Step[];
}) {
  const lanes = [
    { label: "Dev", steps: devTrack },
    { label: "Production", steps: productionTrack },
  ].filter((lane) => lane.steps.length > 0);
  if (lanes.length === 0) return null;

  return (
    <figure className="min-w-0 space-y-4 rounded-2xl border border-zinc-200 bg-white p-5">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-zinc-900">Journey</span>
        <span className="flex flex-wrap gap-3 text-xs text-zinc-500">
          {(Object.keys(ACTOR_DOT) as Actor[]).map((actor) => (
            <span key={actor} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={`size-2 rounded-full ${ACTOR_DOT[actor]}`} />
              {ACTOR_LABELS[actor]}
            </span>
          ))}
        </span>
      </figcaption>
      {lanes.map((lane) => (
        <div
          key={lane.label}
          className="grid min-w-0 gap-2 sm:grid-cols-[7rem_minmax(0,1fr)] sm:items-start"
        >
          <p className="pt-1.5 text-xs font-medium text-zinc-500">
            {lane.label}
            <span className="ml-1 text-zinc-400">{effortLabel(lane.steps)}</span>
          </p>
          <ol className="relative flex min-w-0 snap-x gap-2 overflow-x-auto pb-1">
            {lane.steps.map((step, index) => (
              <li key={step.id} className="flex shrink-0 snap-start items-center gap-2">
                {index === 0 ? null : <span aria-hidden="true" className="h-px w-4 bg-zinc-300" />}
                <a
                  href={`#${step.id}`}
                  className="relative flex w-52 items-start gap-2 rounded-xl border border-zinc-200 px-3 py-2 text-sm hover:border-zinc-400 focus-visible:outline-2 focus-visible:outline-zinc-900"
                >
                  <span
                    aria-hidden="true"
                    className={`mt-px flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${ACTOR_DOT[step.actor]}`}
                  >
                    {index + 1}
                  </span>
                  <span className="line-clamp-2 min-w-0 flex-1 leading-snug text-zinc-800">
                    {step.title}
                  </span>
                  <span className="sr-only">, {ACTOR_LABELS[step.actor]}</span>
                  {step.imageIds.length === 0 ? null : (
                    <span className="shrink-0 text-xs text-zinc-400" title="Has screenshots">
                      ▣<span className="sr-only">, has screenshots</span>
                    </span>
                  )}
                </a>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </figure>
  );
}

function effortLabel(steps: readonly Step[]): string {
  const minutes = steps.reduce((sum, step) => sum + (step.effortMinutes ?? 0), 0);
  if (minutes === 0) return "";
  return minutes < 90 ? `~${minutes} min` : `~${Math.round(minutes / 30) / 2} h`;
}
