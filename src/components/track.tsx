import type { Claim, Step } from "@/lib/schema";
import { ClaimRefs } from "./claim-refs";
import { ActorBadge } from "./guide-badges";
import { EmptyNote } from "./section";

export function Track({
  id,
  title,
  description,
  steps,
  claims,
}: {
  id: string;
  title: string;
  description: string;
  steps: readonly Step[];
  claims: ReadonlyMap<string, Claim>;
}) {
  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="rounded-lg border border-zinc-200 bg-white p-5"
    >
      <h2 id={`${id}-heading`} className="text-lg font-semibold text-zinc-900">
        {title}
      </h2>
      <p className="text-sm text-zinc-600">{description}</p>
      {steps.length === 0 ? (
        <div className="mt-4">
          <EmptyNote>No steps.</EmptyNote>
        </div>
      ) : (
        <ol className="mt-4 space-y-4">
          {steps.map((step, index) => (
            <li key={step.id} className="flex gap-3">
              <span
                aria-hidden="true"
                className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-medium text-zinc-700"
              >
                {index + 1}
              </span>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-medium text-zinc-900">{step.title}</h3>
                  <ActorBadge actor={step.actor} />
                  {step.effortMinutes === undefined ? null : (
                    <span className="text-xs text-zinc-600">about {step.effortMinutes} min</span>
                  )}
                </div>
                <p className="text-sm text-zinc-700">
                  {step.detail}
                  <ClaimRefs ids={step.claimIds} claims={claims} />
                </p>
                {step.url === undefined ? null : (
                  <a
                    href={step.url}
                    className="text-sm break-all text-sky-800 underline hover:text-sky-950 focus-visible:outline-2 focus-visible:outline-zinc-900"
                    rel="noopener noreferrer nofollow"
                    target="_blank"
                  >
                    {step.url}
                  </a>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
