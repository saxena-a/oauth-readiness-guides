import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CopyLinkButton } from "@/components/copy-link-button";
import { EvidencePanel, ProbeLog } from "@/components/evidence-panel";
import { ModeBadge } from "@/components/guide-badges";
import { Gotchas, Requirements, Uncertainties } from "@/components/guide-lists";
import { OAuthDetails } from "@/components/oauth-details";
import { Track } from "@/components/track";
import { VerdictCard } from "@/components/verdict-card";
import { formatTimestamp } from "@/lib/format";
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

  return (
    <article className="space-y-8">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <ModeBadge meta={guide.meta} />
          <span className="text-sm text-zinc-600">
            {guide.meta.mode === "curated" ? "Curated" : "Generated"}{" "}
            <time dateTime={guide.meta.generatedAt}>{formatTimestamp(guide.meta.generatedAt)}</time>
          </span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">{guide.app.name}</h1>
        <p className="text-sm text-zinc-600">
          <a
            href={guide.app.website}
            className="underline"
            rel="noopener noreferrer nofollow"
            target="_blank"
          >
            {guide.app.website}
          </a>
          {guide.app.developerDocsUrl ? (
            <>
              {" · "}
              <a
                href={guide.app.developerDocsUrl}
                className="underline"
                rel="noopener noreferrer nofollow"
                target="_blank"
              >
                Developer docs
              </a>
            </>
          ) : null}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <CopyLinkButton />
          <a
            href={`/apps/${guide.app.slug}/guide.md`}
            download
            className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-900 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
          >
            Download Markdown
          </a>
        </div>
      </header>

      <VerdictCard summary={guide.summary} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Track
          id="dev-track"
          title="Track A: working in dev"
          description="To the first successful connection with your own account or test users."
          steps={guide.devTrack}
          claims={claims}
        />
        <Track
          id="production-track"
          title="Track B: approved for production"
          description="Until any user can connect without warnings or user caps."
          steps={guide.productionTrack}
          claims={claims}
        />
      </div>

      <Requirements requirements={guide.requirements} claims={claims} />
      <OAuthDetails oauth={guide.oauth} claims={claims} />
      <Gotchas gotchas={guide.gotchas} claims={claims} />
      <Uncertainties items={guide.uncertainties} />
      <EvidencePanel claims={guide.claims} sources={guide.sources} />
      <ProbeLog probes={guide.probes} />

      <p className="text-xs text-zinc-600">Model: {guide.meta.model}</p>
    </article>
  );
}
