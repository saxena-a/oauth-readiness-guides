import Link from "next/link";
import { Suspense } from "react";
import { GuideCard } from "@/components/guide-card";
import { SearchForm } from "@/components/search-form";
import { EmptyNote } from "@/components/section";
import { TierFilter } from "@/components/tier-filter";
import type { GuideSummaryView } from "@/lib/guide-summary";
import { DifficultySchema, type Difficulty } from "@/lib/schema";
import { readGuideList } from "@/server/store/cached-guides";

const PILLARS = [
  {
    title: "Two timelines",
    body: "Working in dev and approved for production are separate tracks, because review is where launches stall.",
  },
  {
    title: "Evidence, not vibes",
    body: "A claim is sourced only if its quote is on the official page, and tested only if a live probe backs it.",
  },
  {
    title: "Agent or human",
    body: "Every step says whether an agent can do it, you must, or you are waiting on the provider.",
  },
] as const;

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <div className="space-y-20">
      <section
        id="search"
        aria-labelledby="intro-heading"
        className="relative -mx-4 -mt-10 scroll-mt-32 overflow-hidden border-b border-zinc-200 px-4 pt-16 pb-14 sm:-mx-6 sm:-mt-12 sm:px-6 sm:pt-20"
      >
        <div
          aria-hidden="true"
          className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_75%)] opacity-70"
        />
        <div className="relative mx-auto max-w-3xl animate-fade-up space-y-7 text-center">
          <p className="label-mono inline-flex items-center gap-2 rounded-sm border border-zinc-200 bg-white px-2 py-1 text-zinc-600">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
            Built from official docs · checked against live endpoints
          </p>
          <h1
            id="intro-heading"
            className="text-4xl font-semibold tracking-tight text-balance text-zinc-950 sm:text-6xl"
          >
            Know how long OAuth takes{" "}
            <span className="text-zinc-400">before you build the integration.</span>
          </h1>
          <p className="mx-auto max-w-xl text-lg text-pretty text-zinc-600">
            Steps, endpoints, review gates and approval time for any app, with every claim marked
            tested, sourced or unverified.
          </p>
          <SearchForm />
          <Suspense fallback={<StatsSkeleton />}>
            <Stats />
          </Suspense>
        </div>
      </section>

      <section id="library" aria-labelledby="library-heading" className="scroll-mt-32 space-y-6">
        <Suspense fallback={<LibrarySkeleton />}>
          <Library searchParams={searchParams} />
        </Suspense>
      </section>

      <section aria-labelledby="pillars-heading" className="space-y-6">
        <h2 id="pillars-heading" className="label-mono text-zinc-500">
          Why trust a guide
        </h2>
        <ul className="grid gap-px overflow-hidden rounded-md border border-zinc-200 bg-zinc-200 md:grid-cols-3">
          {PILLARS.map((pillar, index) => (
            <li key={pillar.title} className="space-y-2 bg-white p-6">
              <p className="label-mono text-zinc-400">0{index + 1}</p>
              <h3 className="font-semibold text-zinc-950">{pillar.title}</h3>
              <p className="text-sm text-zinc-600">{pillar.body}</p>
            </li>
          ))}
        </ul>
        <p className="text-sm text-zinc-600">
          <Link
            href="/how-it-works"
            className="font-medium text-accent underline-offset-2 hover:underline"
          >
            How guides are researched and scored →
          </Link>
        </p>
      </section>
    </div>
  );
}

async function Stats() {
  const guides = await readGuideList();
  if (!guides.ok) return null;
  const totals = countClaims(guides.value);
  const stats = [
    [guides.value.length, "guides"],
    [totals.tested + totals.sourced, "claims backed by a source or probe"],
    [totals.tested, "tested live"],
  ] as const;
  return (
    <dl className="mx-auto flex max-w-xl flex-wrap justify-center gap-x-8 gap-y-3 pt-2">
      {stats.map(([value, label]) => (
        <div key={label} className="flex items-baseline gap-2">
          <dt className="sr-only">{label}</dt>
          <dd className="font-mono text-xl font-semibold text-zinc-950 tabular-nums">{value}</dd>
          <dd className="text-sm text-zinc-500" aria-hidden="true">
            {label}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function countClaims(guides: readonly GuideSummaryView[]) {
  return guides.reduce(
    (sum, guide) => ({
      tested: sum.tested + guide.evidence.tested,
      sourced: sum.sourced + guide.evidence.sourced,
    }),
    { tested: 0, sourced: 0 },
  );
}

async function Library({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const { tier } = await searchParams;
  const parsedTier = DifficultySchema.safeParse(Number(tier));
  const active: Difficulty | null = parsedTier.success ? parsedTier.data : null;

  const guides = await readGuideList();
  if (!guides.ok) {
    return <p role="alert">The library is unavailable right now. Try again shortly.</p>;
  }
  const shown = guides.value.filter((guide) => active === null || guide.difficulty === active);

  const curated = shown.filter((guide) => guide.mode === "curated");
  const generated = shown.filter((guide) => guide.mode === "generated");
  const checked = guides.value.filter((guide) => guide.humanVerified).length;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200">
        <h2 id="library-heading" className="pb-3 text-2xl font-semibold tracking-tight">
          Library{" "}
          <span className="font-mono text-base font-normal text-zinc-400">
            {guides.value.length}
          </span>
        </h2>
        <TierFilter active={active} counts={tierCounts(guides.value)} />
      </div>
      {shown.length === 0 ? (
        <EmptyNote>
          {guides.value.length === 0 ? "No guides yet." : "No guides at this level yet."}
        </EmptyNote>
      ) : (
        <div className="space-y-12">
          <GuideGroup
            title="Curated library"
            description={`Seeded from official docs and kept in the repository. ${checked === 0 ? "None" : checked} checked against sources or hands-on by a person; those are marked.`}
            guides={curated}
          />
          <GuideGroup
            title="Generated by the agent"
            description="Researched live when someone asked for an app. Not reviewed by a person: read the evidence counts before relying on one."
            guides={generated}
          />
        </div>
      )}
    </>
  );
}

function GuideGroup({
  title,
  description,
  guides,
}: {
  title: string;
  description: string;
  guides: readonly GuideSummaryView[];
}) {
  if (guides.length === 0) return null;
  return (
    <section aria-label={title} className="space-y-4">
      <div className="space-y-1">
        <h3 className="flex items-baseline gap-2 font-semibold text-zinc-950">
          {title}
          <span className="font-mono text-sm font-normal text-zinc-400">{guides.length}</span>
        </h3>
        <p className="max-w-2xl text-sm text-zinc-600">{description}</p>
      </div>
      <ul className="grid gap-px overflow-hidden rounded-md border border-zinc-200 bg-zinc-200 sm:grid-cols-2 lg:grid-cols-3">
        {guides.map((guide) => (
          <GuideCard key={guide.slug} guide={guide} />
        ))}
        <GridFillers count={guides.length} />
      </ul>
    </section>
  );
}

// Empty cells finish the last row so the grid's hairlines stay unbroken at two and
// three columns.
function GridFillers({ count }: { count: number }) {
  const forTwo = count % 2;
  const forThree = (3 - (count % 3)) % 3;
  return Array.from({ length: Math.max(forTwo, forThree) }, (_, index) => (
    <li
      key={index}
      aria-hidden="true"
      className={`hidden bg-zinc-50 ${index < forTwo ? "sm:block" : ""} ${
        index < forThree ? "lg:block" : "lg:hidden"
      }`}
    />
  ));
}

function tierCounts(guides: readonly GuideSummaryView[]): Record<Difficulty, number> {
  const counts: Record<Difficulty, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const guide of guides) counts[guide.difficulty] += 1;
  return counts;
}

function StatsSkeleton() {
  return <div aria-hidden="true" className="mx-auto h-9 max-w-md" />;
}

function LibrarySkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <div className="h-11 border-b border-zinc-200" />
      <div className="grid gap-px overflow-hidden rounded-md border border-zinc-200 bg-zinc-200 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="h-44 animate-pulse bg-white" />
        ))}
      </div>
    </div>
  );
}
