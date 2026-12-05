import { Suspense } from "react";
import { GuideCard } from "@/components/guide-card";
import { SearchForm } from "@/components/search-form";
import { EmptyNote } from "@/components/section";
import { TierFilter } from "@/components/tier-filter";
import { DifficultySchema, type Difficulty } from "@/lib/schema";
import { listGuides } from "@/server/store/guides";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <div className="space-y-16">
      <section
        id="search"
        aria-labelledby="intro-heading"
        className="mx-auto max-w-2xl scroll-mt-24 space-y-6 pt-6 text-center"
      >
        <h1
          id="intro-heading"
          className="text-4xl font-semibold tracking-tight text-balance text-zinc-950 sm:text-5xl"
        >
          Ship OAuth without the guesswork
        </h1>
        <p className="text-lg text-zinc-600">
          Setup steps, endpoints and approval time for any app. Every claim sourced.
        </p>
        <SearchForm />
      </section>

      <section id="library" aria-labelledby="library-heading" className="scroll-mt-20 space-y-5">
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
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="library-heading" className="text-lg font-semibold tracking-tight">
          Library <span className="font-normal text-zinc-400">{guides.value.length}</span>
        </h2>
        <TierFilter active={active} />
      </div>
      {shown.length === 0 ? (
        <EmptyNote>
          {guides.value.length === 0 ? "No guides yet." : "No guides at this level yet."}
        </EmptyNote>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((guide) => (
            <GuideCard key={guide.slug} guide={guide} />
          ))}
        </ul>
      )}
    </>
  );
}
