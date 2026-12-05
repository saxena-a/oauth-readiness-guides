import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { BUTTON_CLASS } from "@/components/button-styles";
import { ComposioSection } from "@/components/composio-section";
import { CopyButton } from "@/components/copy-button";
import { EvidencePanel, ProbeLog } from "@/components/evidence-panel";
import { DifficultyBadge, ModeBadge } from "@/components/guide-badges";
import { Gotchas, Requirements, Uncertainties } from "@/components/guide-lists";
import { OAuthDetails } from "@/components/oauth-details";
import { GuideNav } from "@/components/guide-nav";
import { JourneyMap } from "@/components/journey-map";
import { OAuthFlow } from "@/components/oauth-flow";
import { OnThisPage } from "@/components/on-this-page";
import { QuickStart } from "@/components/quick-start";
import { Section } from "@/components/section";
import { Track } from "@/components/track";
import { VerdictCard } from "@/components/verdict-card";
import { formatDate } from "@/lib/format";
import { countEvidence } from "@/lib/guide-summary";
import { guideToMarkdown } from "@/lib/markdown";
import { quickStartConfig } from "@/lib/quick-start";
import type { Guide } from "@/lib/schema";
import { SlugSchema } from "@/lib/slug";
import { getGuide } from "@/server/store/guides";

async function loadGuide(slug: string): Promise<Guide> {
  if (!SlugSchema.safeParse(slug).success) notFound();
  const guide = await getGuide(slug);
  if (!guide.ok) throw new Error(`guide storage unavailable: ${guide.error}`);
  if (guide.value === null) notFound();
  return guide.value;
}

export async function generateMetadata({ params }: PageProps<"/apps/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const guide = await loadGuide(slug);
  return { title: `${guide.app.name} OAuth guide`, description: guide.summary.verdict };
}

export default async function GuidePage({ params }: PageProps<"/apps/[slug]">) {
  const { slug } = await params;
  const guide = await loadGuide(slug);
  const claims = new Map(guide.claims.map((claim) => [claim.id, claim]));
  const evidence = countEvidence(guide.claims);
  const images = new Map(guide.images.map((image) => [image.id, image]));
  const sources = new Map(guide.sources.map((source) => [source.id, source]));

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_12rem] xl:grid-cols-[13rem_minmax(0,1fr)_12rem]">
      <aside className="hidden xl:block">
        <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto pr-2 pb-6">
          <Suspense fallback={null}>
            <GuideNav current={guide.app.slug} />
          </Suspense>
        </div>
      </aside>
      <article className="min-w-0 space-y-12">
        <header className="space-y-5">
          <nav aria-label="Breadcrumb">
            <ol className="flex items-center gap-1.5 text-sm text-zinc-500">
              <li>
                <Link href="/#library" className="hover:text-zinc-950">
                  Guides
                </Link>
              </li>
              <li aria-hidden="true" className="text-zinc-300">
                /
              </li>
              <li>
                <Link
                  href={`/?tier=${guide.summary.difficulty}#library`}
                  className="hover:text-zinc-950"
                >
                  {guide.summary.difficultyLabel}
                </Link>
              </li>
              <li aria-hidden="true" className="text-zinc-300">
                /
              </li>
              <li aria-current="page" className="font-medium text-zinc-900">
                {guide.app.name}
              </li>
            </ol>
          </nav>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <h1 className="text-4xl font-semibold tracking-tight text-zinc-950">
                {guide.app.name}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">
                <DifficultyBadge
                  difficulty={guide.summary.difficulty}
                  label={guide.summary.difficultyLabel}
                />
                <ModeBadge meta={guide.meta} />
                <time dateTime={guide.meta.generatedAt}>{formatDate(guide.meta.generatedAt)}</time>
                <span aria-hidden="true">·</span>
                <ExternalLink href={guide.app.developerDocsUrl ?? guide.app.website}>
                  {guide.app.developerDocsUrl ? "Docs" : "Website"}
                </ExternalLink>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <CopyButton label="Copy link" />
              <CopyButton
                text={guideToMarkdown(guide)}
                label="Copy as Markdown"
                description="the whole guide, for a pull request, issue or coding agent"
              />
              <a href={`/apps/${guide.app.slug}/guide.md`} download className={BUTTON_CLASS}>
                .md
              </a>
              <a
                href={`/api/guides/${guide.app.slug}`}
                className={BUTTON_CLASS}
                rel="noopener"
                target="_blank"
              >
                JSON
              </a>
            </div>
          </div>
        </header>

        <VerdictCard summary={guide.summary} evidence={evidence} />
        <Section id="visual" title="Visual overview">
          <div className="grid gap-4">
            <JourneyMap devTrack={guide.devTrack} productionTrack={guide.productionTrack} />
            <OAuthFlow appName={guide.app.name} oauth={guide.oauth} />
          </div>
          {guide.images.length === 0 ? null : (
            <p className="text-xs text-zinc-500">
              {guide.images.length} screenshots from the official docs are shown with their steps.
            </p>
          )}
        </Section>
        <QuickStart config={quickStartConfig(guide)} />

        <div className="space-y-6">
          <Track
            id="dev-track"
            title="Dev"
            slug={guide.app.slug}
            steps={guide.devTrack}
            claims={claims}
            images={images}
            sources={sources}
          />
          <Track
            id="production-track"
            title="Production"
            slug={guide.app.slug}
            steps={guide.productionTrack}
            claims={claims}
            images={images}
            sources={sources}
          />
        </div>

        <Requirements slug={guide.app.slug} requirements={guide.requirements} claims={claims} />
        <OAuthDetails oauth={guide.oauth} claims={claims} />
        {guide.composio === null ? null : <ComposioSection toolkit={guide.composio} />}
        <Gotchas gotchas={guide.gotchas} claims={claims} />
        <Uncertainties items={guide.uncertainties} />
        <EvidencePanel claims={guide.claims} sources={guide.sources} />
        <ProbeLog probes={guide.probes} />

        <p className="text-xs text-zinc-400">
          Model <span className="font-mono">{guide.meta.model}</span> · difficulty and evidence
          computed in code
        </p>
      </article>

      <aside className="hidden lg:block">
        <div className="sticky top-20">
          <OnThisPage omit={guide.composio === null ? ["tools"] : []} />
        </div>
      </aside>
    </div>
  );
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="text-zinc-600 hover:text-zinc-950"
      rel="noopener noreferrer nofollow"
      target="_blank"
    >
      {children}
      <span aria-hidden="true">↗</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
