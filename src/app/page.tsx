import { Suspense } from "react";
import { GuideCard } from "@/components/guide-card";
import { SearchForm } from "@/components/search-form";
import { EmptyNote } from "@/components/section";
import { TierFilter } from "@/components/tier-filter";
import { DifficultySchema, type Difficulty } from "@/lib/schema";
import { listGuides } from "@/server/store/guides";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <div className="space-y-10">
      <section aria-labelledby="intro-heading" className="max-w-2xl space-y-4">
        <h1 id="intro-heading" className="text-3xl font-semibold tracking-tight">
          How long until your users can connect?
        </h1>
        <p className="text-zinc-700">
          Each guide separates two timelines: getting an OAuth app working in dev, and getting it
          approved so any user can connect. Every claim shows whether it was tested, sourced or is
          unverified.
        </p>
        <SearchForm />
      </section>

      <section aria-labelledby="library-heading" className="space-y-4">
        <h2 id="library-heading" className="text-xl font-semibold">
          Library
        </h2>
        <Suspense fallback={<EmptyNote>Loading guides…</EmptyNote>}>
          <Library searchParams={searchParams} />
        </Suspense>
      </section>
    </div>
  );
}

async function Library({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const { tier } = await searchParams;
  const parsedTier = DifficultySchema.safeParse(Number(tier));
  const active: Difficulty | null = parsedTier.success ? parsedTier.data : null;

  const guides = await listGuides();
  if (!guides.ok) {
    return <p role="alert">The library is unavailable right now. Try again shortly.</p>;
  }
  const shown = guides.value.filter((guide) => active === null || guide.difficulty === active);

  return (
    <div className="space-y-4">
      <TierFilter active={active} />
      {shown.length === 0 ? (
        <EmptyNote>
          {guides.value.length === 0
            ? "No guides yet. Search for an app above."
            : "No guides at this tier yet."}
        </EmptyNote>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((guide) => (
            <GuideCard key={guide.slug} guide={guide} />
          ))}
        </ul>
      )}
    </div>
  );
}
