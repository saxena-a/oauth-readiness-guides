import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { CodeBlock } from "@/components/code-block";
import { CopyButton } from "@/components/copy-button";
import { Tabs } from "@/components/tabs";

export const metadata: Metadata = {
  title: "MCP server",
  description:
    "Use OAuth readiness guides from Claude, VS Code or any MCP client: look up an app, read its guide or research a new one.",
};

const PLACEHOLDER_URL = "https://your-deployment.vercel.app/api/mcp";

const TOOLS: {
  name: string;
  summary: string;
  input: { name: string; type: string; note: string } | null;
  readOnly: boolean;
  returns: string;
  prompt: string;
}[] = [
  {
    name: "get_guide",
    summary:
      "The full guide for one app as Markdown: verdict, difficulty, dev and production steps with who does each, requirements, endpoints, gotchas, open questions and evidence.",
    input: { name: "app", type: "string", note: "App name or website, e.g. Slack or notion.so" },
    readOnly: true,
    returns: "Markdown and the guide's shareable link, or a pointer to generate_guide",
    prompt: "How long will it take to get Gmail OAuth approved for production?",
  },
  {
    name: "list_guides",
    summary:
      "Every app with a guide, one line each: difficulty, dev and production time, and link.",
    input: {
      name: "difficulty",
      type: "Instant | Easy | Moderate | Hard | Gated",
      note: "Optional filter",
    },
    readOnly: true,
    returns: "One line per guide",
    prompt: "Which integrations in the library can I ship today without a review?",
  },
  {
    name: "generate_guide",
    summary:
      "Researches an app's official documentation live, probes its endpoints and writes a new guide. Returns an existing guide immediately.",
    input: { name: "app", type: "string", note: "App name or website, e.g. Zoom or daily.dev" },
    readOnly: false,
    returns: "The new guide as Markdown with its link, usually after one to four minutes",
    prompt: "We need a Calendly integration. What will the OAuth setup involve?",
  },
];

export default function McpPage() {
  return (
    <div className="space-y-16">
      <header className="relative -mx-4 overflow-hidden border-b border-zinc-200 px-4 pb-12 sm:-mx-6 sm:px-6">
        <div
          aria-hidden="true"
          className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_70%)] opacity-60"
        />
        <div className="relative max-w-3xl animate-fade-up space-y-5">
          <p className="label-mono text-accent">Model Context Protocol</p>
          <h1 className="text-4xl font-semibold tracking-tight text-balance text-zinc-950 sm:text-5xl">
            OAuth readiness, inside your agent
          </h1>
          <p className="max-w-2xl text-lg text-pretty text-zinc-600">
            Ask Claude or your editor how hard an integration is before you build it. The agent
            reads the same guides as this site, with every claim&apos;s evidence level intact, and
            can research an app nobody has asked about yet.
          </p>
          <Suspense fallback={<Endpoint url={PLACEHOLDER_URL} />}>
            <DeploymentEndpoint />
          </Suspense>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-zinc-600">
            <Fact>No sign-in or API key</Fact>
            <Fact>Streamable HTTP, stateless</Fact>
            <Fact>3 tools</Fact>
          </ul>
        </div>
      </header>

      <Block id="setup" eyebrow="01" title="Connect your client">
        <Suspense fallback={<SetupTabs url={PLACEHOLDER_URL} />}>
          <DeploymentSetup />
        </Suspense>
      </Block>

      <Block id="tools" eyebrow="02" title="Tools">
        <ul className="grid gap-px overflow-hidden rounded-md border border-zinc-200 bg-zinc-200 lg:grid-cols-3">
          {TOOLS.map((tool) => (
            <li key={tool.name} className="flex flex-col gap-4 bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-mono text-sm font-semibold text-zinc-950">{tool.name}</h3>
                <span
                  className={`label-mono rounded-sm border px-1.5 py-0.5 ${
                    tool.readOnly
                      ? "border-zinc-200 text-zinc-500"
                      : "border-accent-line bg-accent-soft text-accent"
                  }`}
                >
                  {tool.readOnly ? "Read only" : "Researches live"}
                </span>
              </div>
              <p className="text-sm text-zinc-600">{tool.summary}</p>
              <dl className="mt-auto space-y-3 border-t border-zinc-100 pt-4 text-sm">
                {tool.input === null ? null : (
                  <div>
                    <dt className="label-mono text-zinc-500">Input</dt>
                    <dd className="mt-1">
                      <code className="font-mono text-zinc-950">{tool.input.name}</code>
                      <span className="font-mono text-xs text-zinc-500"> {tool.input.type}</span>
                      <span className="block text-xs text-zinc-500">{tool.input.note}</span>
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="label-mono text-zinc-500">Returns</dt>
                  <dd className="mt-1 text-zinc-700">{tool.returns}</dd>
                </div>
                <div>
                  <dt className="label-mono text-zinc-500">Try asking</dt>
                  <dd className="mt-1 text-zinc-950">“{tool.prompt}”</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </Block>

      <Block id="behaviour" eyebrow="03" title="What to expect">
        <dl className="grid gap-px overflow-hidden rounded-md border border-zinc-200 bg-zinc-200 sm:grid-cols-2">
          <Rule term="Evidence stays attached">
            Every claim in a returned guide is marked tested, sourced or unverified, computed in
            code. The server instructions ask the agent to tell you which facts are unverified.{" "}
            <Link
              href="/how-it-works#evidence"
              className="text-accent underline underline-offset-2"
            >
              Evidence levels
            </Link>
          </Rule>
          <Rule term="Reading is free">
            get_guide, list_guides and generate_guide for an app that already has a guide are never
            rate limited.
          </Rule>
          <Rule term="New guides are limited">
            Researching a new app uses the same hourly allowance per IP address as the website, and
            one run per app at a time.
          </Rule>
          <Rule term="Long calls">
            A new guide takes one to four minutes. Clients with a short tool timeout may stop
            waiting before it finishes; generating it on the website avoids that.
          </Rule>
        </dl>
      </Block>
    </div>
  );
}

// The page shows this deployment's own address so the snippets work when copied.
async function deploymentUrl(): Promise<string> {
  const host = (await headers()).get("host");
  if (host === null) return PLACEHOLDER_URL;
  const protocol = host.startsWith("localhost") ? "http" : "https";
  return `${protocol}://${host}/api/mcp`;
}

async function DeploymentEndpoint() {
  return <Endpoint url={await deploymentUrl()} />;
}

async function DeploymentSetup() {
  return <SetupTabs url={await deploymentUrl()} />;
}

function Endpoint({ url }: { url: string }) {
  return (
    <div className="flex max-w-xl items-center gap-3 rounded-md border border-zinc-200 bg-white p-1.5 pl-3 shadow-xs">
      <span className="label-mono shrink-0 text-zinc-500">Endpoint</span>
      <code className="min-w-0 flex-1 truncate font-mono text-sm text-zinc-950">{url}</code>
      <CopyButton text={url} label="Copy URL" description={url} />
    </div>
  );
}

function SetupTabs({ url }: { url: string }) {
  return (
    <Tabs
      label="MCP client"
      tabs={[
        {
          id: "claude-code",
          label: "Claude Code",
          content: (
            <>
              <p>Run once in a terminal; the tools are available in every session.</p>
              <CodeBlock
                label="Terminal"
                code={`claude mcp add --transport http oauth-readiness ${url}`}
              />
              <p>
                To share it with your team, add it to <code className="font-mono">.mcp.json</code>{" "}
                at the project root instead:
              </p>
              <CodeBlock
                label=".mcp.json"
                code={JSON.stringify(
                  { mcpServers: { "oauth-readiness": { type: "http", url } } },
                  null,
                  2,
                )}
              />
            </>
          ),
        },
        {
          id: "claude-app",
          label: "Claude.ai and Desktop",
          content: (
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                Open <strong className="font-medium text-zinc-950">Customize → Connectors</strong>,
                choose <strong className="font-medium text-zinc-950">Add</strong>, then{" "}
                <strong className="font-medium text-zinc-950">Add custom connector</strong>.
              </li>
              <li>
                Paste <code className="font-mono break-all text-zinc-950">{url}</code> and continue.
              </li>
              <li>
                Set the sign-in method to{" "}
                <strong className="font-medium text-zinc-950">No sign-in</strong> and add it.
              </li>
              <li>
                On Team and Enterprise plans, an owner adds it under Organization settings →
                Connectors.
              </li>
            </ol>
          ),
        },
        {
          id: "vscode",
          label: "VS Code (Copilot)",
          content: (
            <>
              <p>
                Run <strong className="font-medium text-zinc-950">Chat: Open Customizations</strong>
                , open MCP Servers, add a server of type{" "}
                <strong className="font-medium text-zinc-950">HTTP</strong> with this URL. Or add it
                to <code className="font-mono">~/.copilot/mcp-config.json</code>:
              </p>
              <CodeBlock
                label="~/.copilot/mcp-config.json"
                code={JSON.stringify(
                  { mcpServers: { "oauth-readiness": { type: "http", url } } },
                  null,
                  2,
                )}
              />
            </>
          ),
        },
        {
          id: "other",
          label: "Other clients",
          content: (
            <>
              <p>
                Any client that supports remote MCP servers over Streamable HTTP works. Most accept
                an entry of this shape; check your client&apos;s documentation for the file and key
                names.
              </p>
              <CodeBlock
                label="Common shape"
                code={JSON.stringify(
                  { mcpServers: { "oauth-readiness": { type: "http", url } } },
                  null,
                  2,
                )}
              />
              <p>Or call it directly over HTTP:</p>
              <CodeBlock
                label="curl"
                code={`curl -s ${url} \\
  -H 'content-type: application/json' \\
  -H 'accept: application/json, text/event-stream' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_guide","arguments":{"app":"Slack"}}}'`}
              />
            </>
          ),
        },
      ]}
    />
  );
}

function Block({
  id,
  eyebrow,
  title,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-32 space-y-5">
      <div className="flex items-baseline gap-3">
        <span className="label-mono text-zinc-400">{eyebrow}</span>
        <h2 id={`${id}-heading`} className="text-2xl font-semibold tracking-tight text-zinc-950">
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}

function Rule({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5 bg-white p-5">
      <dt className="font-medium text-zinc-950">{term}</dt>
      <dd className="text-sm text-zinc-600">{children}</dd>
    </div>
  );
}

function Fact({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
      {children}
    </li>
  );
}
