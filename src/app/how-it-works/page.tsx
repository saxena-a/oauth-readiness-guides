import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { CopyButton } from "@/components/copy-button";
import { DIFFICULTY_LABELS, type Difficulty } from "@/lib/schema";

export const metadata: Metadata = {
  title: "How it works",
  description: "How guides are researched, checked and scored.",
};

const TOPICS = [
  ["tracks", "Two tracks"],
  ["actors", "Who does each step"],
  ["evidence", "Evidence levels"],
  ["scoring", "Difficulty scoring"],
  ["probes", "Live probes"],
  ["sources", "Official sources only"],
  ["modes", "Curated and generated"],
  ["mcp", "Use it from your agent"],
] as const;

const TIER_MEANING: Record<Difficulty, string> = {
  1: "Self-serve. Nothing stands between a working app and production.",
  2: "One gate, such as an app review.",
  3: "Two gates, for example review plus business verification.",
  4: "Three gates, often including a security assessment.",
  5: "Every gate, or no self-serve path at all.",
};

export default function HowItWorks() {
  return (
    <div className="grid gap-10 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <aside className="hidden lg:block">
        <nav aria-label="Topics" className="sticky top-20 space-y-1 text-sm">
          {TOPICS.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="block rounded-md px-2 py-1 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-zinc-900"
            >
              {label}
            </a>
          ))}
        </nav>
      </aside>
      <article className="max-w-3xl min-w-0 space-y-12">
        <header className="space-y-3">
          <p className="text-sm font-medium text-zinc-500">Methodology</p>
          <h1 className="text-4xl font-semibold tracking-tight text-zinc-950">How it works</h1>
          <p className="text-lg text-zinc-600">
            Each guide answers one question: how long until your users can connect this app through
            OAuth? A model drafts the guide from official documentation; code decides what counts as
            evidence and how hard the app is.
          </p>
        </header>

        <Topic id="tracks" title="Two tracks">
          <p>
            Getting OAuth working and getting it approved are different jobs. <strong>Dev</strong>{" "}
            covers the steps to a first successful connection with your own account or test users.{" "}
            <strong>Production</strong> covers everything until any user can connect without
            warnings or user caps: app review, verification, security assessments, marketplace
            listings. Each track has its own time estimate.
          </p>
        </Topic>

        <Topic id="actors" title="Who does each step">
          <dl className="grid gap-3 sm:grid-cols-3">
            <Term name="Developer">Needs your account, judgment or legal identity.</Term>
            <Term name="Agent">Can be automated, by a script or a coding agent.</Term>
            <Term name="Provider">You are waiting on the provider, such as a review queue.</Term>
          </dl>
        </Topic>

        <Topic id="evidence" title="Evidence levels">
          <p>Every fact in a guide is a claim with one of three levels, assigned by code:</p>
          <dl className="grid gap-3">
            <Term name="Tested">
              Confirmed by a live probe, such as the authorize endpoint answering, or by a recorded
              manual check.
            </Term>
            <Term name="Sourced">
              Its quote was found word for word, ignoring case and spacing, in the page it cites.
            </Term>
            <Term name="Unverified">
              The model said it, but the quote could not be found. Shown and labelled, never hidden.
            </Term>
          </dl>
          <p>
            URLs the model invents are dropped: every link in a guide comes from a search result, a
            fetched page or a probe.
          </p>
        </Topic>

        <Topic id="scoring" title="Difficulty scoring">
          <p>
            Difficulty starts at 1 and gains a point for each gate the guide links to a claim:
            production review, business verification, a security assessment, and no self-serve path.
            Each reason names its claim and that claim&apos;s evidence level, so a gate backed only
            by an unverified claim is visible as such. A gate asserted without any claim is not
            scored; it becomes an open question instead.
          </p>
          <ol className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white">
            {([1, 2, 3, 4, 5] as const).map((tier) => (
              <li key={tier} className="flex gap-4 px-4 py-3">
                <span className="w-24 shrink-0 font-medium text-zinc-950">
                  {tier} {DIFFICULTY_LABELS[tier]}
                </span>
                <span>{TIER_MEANING[tier]}</span>
              </li>
            ))}
          </ol>
        </Topic>

        <Topic id="probes" title="Live probes">
          <p>
            While a guide is written, the app checks what it can without credentials: that cited
            docs pages load, OpenID discovery, how the authorize endpoint rejects a deliberately
            invalid client, and whether Composio offers managed auth and which tools it has. Every
            request goes through a guarded fetcher that blocks private networks, caps size and time,
            and never submits credentials.
          </p>
        </Topic>

        <Topic id="sources" title="Official sources only">
          <p>
            Research is limited to the vendor&apos;s own domains, verified in code rather than taken
            from search ranking, plus well-known platform docs for products documented by a parent
            company. Forums, blogs on other domains and Q&amp;A pages are excluded. Screenshots come
            from those official pages too.
          </p>
        </Topic>

        <Topic id="modes" title="Curated and generated">
          <p>
            <strong>Curated</strong> guides are committed to the repository and can carry manual
            verification records. <strong>Generated</strong> guides are created on demand from the{" "}
            <Link href="/#search" className="underline hover:text-zinc-950">
              search box
            </Link>{" "}
            and saved so the next visitor gets them instantly.
          </p>
        </Topic>

        <Topic id="mcp" title="Use it from your agent">
          <p>
            The same guides are available over the Model Context Protocol, so Claude, Cursor or any
            MCP client can look up an app, read its guide and generate new ones while you work. The
            server has three tools: <code className="font-mono text-sm">list_guides</code>,{" "}
            <code className="font-mono text-sm">get_guide</code> and{" "}
            <code className="font-mono text-sm">generate_guide</code>. Generation follows the same
            hourly limit as the website.
          </p>
          <Suspense fallback={<McpSetup mcpUrl="https://your-deployment.vercel.app/api/mcp" />}>
            <DeploymentMcpSetup />
          </Suspense>
        </Topic>
      </article>
    </div>
  );
}

function Topic({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-20 space-y-4">
      <h2 id={`${id}-heading`} className="text-xl font-semibold tracking-tight text-zinc-950">
        {title}
      </h2>
      <div className="space-y-4 leading-relaxed text-zinc-700">{children}</div>
    </section>
  );
}

// Shows this deployment's own endpoint, so the snippets work when copied.
async function DeploymentMcpSetup() {
  const host = (await headers()).get("host") ?? "your-deployment.vercel.app";
  const protocol = host.startsWith("localhost") ? "http" : "https";
  return <McpSetup mcpUrl={`${protocol}://${host}/api/mcp`} />;
}

function McpSetup({ mcpUrl }: { mcpUrl: string }) {
  return (
    <>
      <Snippet
        label="Claude Code"
        code={`claude mcp add --transport http oauth-readiness ${mcpUrl}`}
      />
      <Snippet
        label="Cursor, VS Code and other clients (mcp.json)"
        code={JSON.stringify(
          { mcpServers: { "oauth-readiness": { type: "http", url: mcpUrl } } },
          null,
          2,
        )}
      />
      <p>
        In Claude.ai or Claude Desktop, add a custom connector with the URL{" "}
        <code className="font-mono text-sm break-all">{mcpUrl}</code>.
      </p>
    </>
  );
}

function Snippet({ label, code }: { label: string; code: string }) {
  return (
    <figure className="overflow-hidden rounded-xl bg-zinc-950">
      <figcaption className="flex items-center justify-between border-b border-white/10 px-4 py-2">
        <span className="text-xs text-zinc-400">{label}</span>
        <CopyButton text={code} label="Copy" description={label} compact />
      </figcaption>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-zinc-100">
        <code>{code}</code>
      </pre>
    </figure>
  );
}

function Term({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4">
      <dt className="font-medium text-zinc-950">{name}</dt>
      <dd className="mt-1 text-sm text-zinc-600">{children}</dd>
    </div>
  );
}
