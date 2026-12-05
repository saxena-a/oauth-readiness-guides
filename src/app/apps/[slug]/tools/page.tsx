import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ComposioToolList } from "@/components/composio-tools";
import { formatDate } from "@/lib/format";
import type { Guide } from "@/lib/schema";
import { SlugSchema } from "@/lib/slug";
import { readGuide } from "@/server/store/cached-guides";
import { curatedSlugs } from "@/server/store/guides";

async function loadGuide(slug: string): Promise<Guide> {
  if (!SlugSchema.safeParse(slug).success) notFound();
  const guide = await readGuide(slug);
  if (!guide.ok) throw new Error(`guide storage unavailable: ${guide.error}`);
  if (guide.value === null || guide.value.composio === null) notFound();
  return guide.value;
}

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return (await curatedSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/apps/[slug]/tools">): Promise<Metadata> {
  const guide = await loadGuide((await params).slug);
  return { title: `${guide.app.name} tools via Composio` };
}

export default async function ToolsPage({ params }: PageProps<"/apps/[slug]/tools">) {
  const guide = await loadGuide((await params).slug);
  const toolkit = guide.composio;
  if (toolkit === null) notFound();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <nav aria-label="Breadcrumb">
        <Link
          href={`/apps/${guide.app.slug}#tools`}
          className="text-sm text-zinc-600 transition-colors hover:text-accent focus-visible:outline-2"
        >
          ← {guide.app.name} guide
        </Link>
      </nav>
      <header className="space-y-2">
        <p className="label-mono text-zinc-500">Tools via Composio</p>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-950">
          {guide.app.name}{" "}
          <span className="font-mono text-xl font-normal text-zinc-400">
            {toolkit.tools.length}
          </span>
        </h1>
        <p className="text-sm text-zinc-600">
          Actions an agent can call once a user connects, listed by the Composio API on{" "}
          {formatDate(toolkit.checkedAt)}.{" "}
          <a
            href={`https://docs.composio.dev/toolkits/${encodeURIComponent(toolkit.slug)}`}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="text-accent underline-offset-2 hover:underline focus-visible:outline-2"
          >
            Composio docs<span aria-hidden="true"> ↗</span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
      </header>
      <ComposioToolList tools={toolkit.tools} />
    </div>
  );
}
