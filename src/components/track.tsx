import type { Claim, GuideImage, Source, Step } from "@/lib/schema";
import { ClaimRefs } from "./claim-refs";
import { ActorBadge } from "./guide-badges";
import { Screenshot } from "./screenshot";
import { EmptyNote } from "./section";

export function Track({
  id,
  title,
  slug,
  steps,
  claims,
  images,
  sources,
}: {
  id: string;
  title: string;
  slug: string;
  steps: readonly Step[];
  claims: ReadonlyMap<string, Claim>;
  images: ReadonlyMap<string, GuideImage>;
  sources: ReadonlyMap<string, Source>;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="scroll-mt-20 rounded-2xl border border-zinc-200 bg-white p-6"
    >
      <h2 id={`${id}-heading`} className="text-lg font-semibold text-zinc-900">
        {title}
      </h2>
      {steps.length === 0 ? (
        <div className="mt-4">
          <EmptyNote>No steps.</EmptyNote>
        </div>
      ) : (
        <ol className="mt-4 space-y-4">
          {steps.map((step, index) => (
            <li key={step.id} id={step.id} className="flex scroll-mt-20 gap-3">
              <span
                aria-hidden="true"
                className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-xs font-semibold text-white"
              >
                {index + 1}
              </span>
              <div className="min-w-0 flex-1 space-y-1">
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
                {step.imageIds.length === 0 ? null : (
                  <div className="grid gap-2 pt-2 sm:grid-cols-2">
                    {step.imageIds.flatMap((imageId) => {
                      const image = images.get(imageId);
                      if (image === undefined) return [];
                      return [
                        <Screenshot
                          key={imageId}
                          src={`/apps/${slug}/images/${imageId}`}
                          alt={image.alt}
                          sourceUrl={sources.get(image.sourceId)?.url}
                        />,
                      ];
                    })}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
